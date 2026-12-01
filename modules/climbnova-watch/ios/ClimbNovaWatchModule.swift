import ExpoModulesCore
import HealthKit
import UIKit

public class ClimbNovaWatchSubscriber: ExpoAppDelegateSubscriber {
  public func application(_ application: UIApplication,
                          didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    if #available(iOS 17.0, *) { PhoneWorkout.shared.install() }
    return true
  }
}

public class ClimbNovaWatchModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ClimbNovaWatch")
    Function("isSupported") {
      if #available(iOS 17.0, *) { return HKHealthStore.isHealthDataAvailable() }
      return false
    }
    AsyncFunction("snapshot") { () -> [String: Any] in
      if #available(iOS 17.0, *) { return PhoneWorkout.shared.snapshot }
      return ["phase": "unsupported"]
    }.runOnQueue(.main)
    AsyncFunction("start") { (promise: Promise) in
      guard #available(iOS 17.0, *) else { return promise.reject("UNSUPPORTED", "Requires iOS 17 or later.") }
      PhoneWorkout.shared.start(promise)
    }.runOnQueue(.main)
    AsyncFunction("stop") {
      if #available(iOS 17.0, *) { PhoneWorkout.shared.stop() }
    }.runOnQueue(.main)
    AsyncFunction("history") { (promise: Promise) in
      guard #available(iOS 17.0, *) else { return promise.resolve([] as [[String: Any]]) }
      PhoneWorkout.shared.history(promise)
    }.runOnQueue(.main)
  }
}

@available(iOS 17.0, *)
private final class PhoneWorkout: NSObject, HKWorkoutSessionDelegate {
  static let shared = PhoneWorkout()
  private let store = HKHealthStore()
  private let heart = HKQuantityType(.heartRate)
  private let unit = HKUnit.count().unitDivided(by: .minute())
  private var session: HKWorkoutSession?
  private var attempt = UUID()
  private(set) var snapshot: [String: Any] = ["phase": "idle"]

  func install() {
    store.workoutSessionMirroringStartHandler = { incoming in
      DispatchQueue.main.async {
        // HealthKit can install a new session object after a disconnection.
        self.attempt = UUID()
        self.session = incoming
        incoming.delegate = self
        self.snapshot = ["phase": "tracking"]
        if let start = incoming.startDate { self.snapshot["startedAt"] = start.timeIntervalSince1970 }
        self.apply(incoming.state)
      }
    }
  }

  func start(_ promise: Promise) {
    guard session == nil, snapshot["phase"] as? String != "starting" else {
      return promise.reject("BUSY", "A workout is already starting or running.")
    }
    let id = UUID()
    attempt = id
    snapshot = ["phase": "starting"]
    let workout = HKObjectType.workoutType()
    store.requestAuthorization(toShare: [workout], read: [heart, workout]) { ok, error in
      DispatchQueue.main.async {
        guard self.attempt == id else { return promise.resolve(nil) }
        guard ok else {
          self.snapshot = ["phase": "error", "message": error?.localizedDescription ?? "Health access could not be requested."]
          return promise.resolve(nil)
        }
        let config = HKWorkoutConfiguration()
        config.activityType = .climbing
        config.locationType = .indoor
        self.store.startWatchApp(with: config) { launched, error in
          DispatchQueue.main.async {
            if self.attempt == id && !launched {
              self.snapshot = ["phase": "error", "message": error?.localizedDescription ?? "Open ClimbNova on your paired watch and try again."]
            }
          }
        }
        // Waking the watch succeeds before the workout or its permissions are ready.
        DispatchQueue.main.asyncAfter(deadline: .now() + 60) {
          guard self.attempt == id, self.snapshot["phase"] as? String == "starting" else { return }
          self.snapshot = ["phase": "error", "message": "Open ClimbNova on your watch and check Health permissions."]
        }
        promise.resolve(nil)
      }
    }
  }

  func stop() {
    guard let session, [.running, .paused, .prepared].contains(session.state) else { return }
    snapshot["phase"] = "finishing"
    session.stopActivity(with: Date())
  }

  private func apply(_ state: HKWorkoutSessionState) {
    switch state {
    case .running, .paused: snapshot["phase"] = "tracking"
    case .stopped: snapshot["phase"] = "finishing"
    case .ended:
      snapshot["phase"] = "ended"
      session = nil
    default: break
    }
  }

  func workoutSession(_ s: HKWorkoutSession, didChangeTo to: HKWorkoutSessionState,
                      from: HKWorkoutSessionState, date: Date) {
    DispatchQueue.main.async {
      guard self.session === s else { return }
      self.apply(to)
      if let start = s.startDate { self.snapshot["startedAt"] = start.timeIntervalSince1970 }
      if to == .ended { self.snapshot["endedAt"] = date.timeIntervalSince1970 }
    }
  }

  func workoutSession(_ s: HKWorkoutSession, didReceiveDataFromRemoteWorkoutSession packets: [Data]) {
    DispatchQueue.main.async {
      guard self.session === s else { return }
      for data in packets {
        guard let p = try? JSONDecoder().decode([String: Double].self, from: data),
              let bpm = p["bpm"], bpm.isFinite, bpm > 0,
              let time = p["measuredAt"], time >= (self.snapshot["measuredAt"] as? Double ?? 0) else { continue }
        for key in ["bpm", "measuredAt", "meanBpm", "maxBpm", "startedAt"] {
          if let value = p[key] { self.snapshot[key] = value }
        }
      }
    }
  }

  func workoutSession(_ s: HKWorkoutSession, didDisconnectFromRemoteDeviceWithError error: Error?) {
    DispatchQueue.main.async {
      guard self.session === s else { return }
      self.session = nil
      self.snapshot["phase"] = "disconnected"
    }
  }

  func workoutSession(_ s: HKWorkoutSession, didFailWithError error: Error) {
    DispatchQueue.main.async {
      guard self.session === s else { return }
      self.session = nil
      self.snapshot = ["phase": "error", "message": error.localizedDescription]
    }
  }

  func history(_ promise: Promise) {
    let predicate = HKQuery.predicateForObjects(withMetadataKey: "ClimbNovaWorkout", allowedValues: ["climbing"])
    let order = NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: false)
    let query = HKSampleQuery(sampleType: HKObjectType.workoutType(), predicate: predicate,
                              limit: 10, sortDescriptors: [order]) { _, results, error in
      if let error { return promise.reject("HISTORY", error.localizedDescription) }
      let rows = (results as? [HKWorkout] ?? []).map { workout -> [String: Any] in
        var row: [String: Any] = ["id": workout.uuid.uuidString, "startedAt": workout.startDate.timeIntervalSince1970,
                                   "durationSec": workout.duration]
        let stats = workout.statistics(for: self.heart)
        row["meanBpm"] = stats?.averageQuantity()?.doubleValue(for: self.unit)
        row["maxBpm"] = stats?.maximumQuantity()?.doubleValue(for: self.unit)
        return row
      }
      promise.resolve(rows)
    }
    store.execute(query)
  }
}
