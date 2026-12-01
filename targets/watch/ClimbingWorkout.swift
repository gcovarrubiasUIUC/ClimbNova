import HealthKit
import SwiftUI

@MainActor
final class ClimbingWorkout: NSObject, ObservableObject, HKWorkoutSessionDelegate, HKLiveWorkoutBuilderDelegate {
  static let shared = ClimbingWorkout()
  private let store = HKHealthStore()
  private let heart = HKQuantityType(.heartRate)
  private let unit = HKUnit.count().unitDivided(by: .minute())
  private var session: HKWorkoutSession?
  private var builder: HKLiveWorkoutBuilder?
  private var starting = false
  @Published private(set) var active = false
  @Published private(set) var finishing = false
  @Published private(set) var bpm: Double?
  @Published private(set) var message = "Start a climbing workout in ClimbNova on your iPhone."

  private func attach(_ s: HKWorkoutSession) -> HKLiveWorkoutBuilder {
    let b = s.associatedWorkoutBuilder()
    session = s
    builder = b
    s.delegate = self
    b.delegate = self
    return b
  }

  func start(_ config: HKWorkoutConfiguration) async {
    guard config.activityType == .climbing, !starting, !finishing else { return }
    if let existing = session, let builder {
      do {
        try await existing.startMirroringToCompanionDevice()
        publishReading(builder)
      } catch { message = "Recording on watch. Reopen ClimbNova on your iPhone." }
      return
    }
    starting = true
    defer { starting = false }
    message = "Checking Health access…"
    bpm = nil
    do {
      let type = HKObjectType.workoutType()
      try await store.requestAuthorization(toShare: [type], read: [heart, type])
      guard store.authorizationStatus(for: type) == .sharingAuthorized else {
        message = "Allow ClimbNova to save workouts in Health, then start again on iPhone."
        return
      }
      let s = try HKWorkoutSession(healthStore: store, configuration: config)
      let b = attach(s)
      b.dataSource = HKLiveWorkoutDataSource(healthStore: store, workoutConfiguration: config)
      let start = Date()
      s.startActivity(with: start)
      try await b.beginCollection(at: start)
      try await b.addMetadata(["ClimbNovaWorkout": "climbing"])
      guard session === s, !finishing else { return }
      active = true
      message = "Climbing"
      do {
        try await s.startMirroringToCompanionDevice()
        publishReading(b)
      } catch {
        if session === s { message = "Recording on watch. Reopen ClimbNova on your iPhone." }
      }
    } catch {
      builder?.discardWorkout()
      session?.end()
      clear(error.localizedDescription)
    }
  }

  func recover() async {
    do {
      guard let s = try await store.recoverActiveWorkoutSession() else { return }
      let b = attach(s)
      b.dataSource = HKLiveWorkoutDataSource(healthStore: store, workoutConfiguration: s.workoutConfiguration)
      active = true
      if s.state == .stopped {
        await finish(s, at: s.endDate ?? Date())
      } else {
        message = "Climbing"
        publishReading(b)
      }
    } catch { message = error.localizedDescription }
  }

  func stop() {
    guard let session, !finishing else { return }
    session.stopActivity(with: Date())
  }

  private func clear(_ text: String) {
    session = nil
    builder = nil
    active = false
    finishing = false
    bpm = nil
    message = text
  }

  private func finish(_ s: HKWorkoutSession, at date: Date) async {
    guard session === s, let builder, !finishing else { return }
    finishing = true
    message = "Saving…"
    do {
      try await builder.endCollection(at: date)
      _ = try await builder.finishWorkout()
      s.end()
      clear("Workout saved to Apple Health.")
    } catch {
      s.end()
      clear("Could not save workout: \(error.localizedDescription)")
    }
  }

  private func publishReading(_ b: HKLiveWorkoutBuilder) {
    guard b === builder, let session, let stats = b.statistics(for: heart),
          let q = stats.mostRecentQuantity(), let time = stats.mostRecentQuantityDateInterval()?.end else { return }
    let value = q.doubleValue(for: unit)
    guard value.isFinite, value > 0 else { return }
    bpm = value
    var packet = ["bpm": value, "measuredAt": time.timeIntervalSince1970]
    packet["startedAt"] = session.startDate?.timeIntervalSince1970
    packet["meanBpm"] = stats.averageQuantity()?.doubleValue(for: unit)
    packet["maxBpm"] = stats.maximumQuantity()?.doubleValue(for: unit)
    guard let data = try? JSONEncoder().encode(packet) else { return }
    // A missed live packet is superseded by the next reading. HealthKit keeps the workout.
    session.sendToRemoteWorkoutSession(data: data) { _, _ in }
  }

  nonisolated func workoutBuilder(_ b: HKLiveWorkoutBuilder, didCollectDataOf types: Set<HKSampleType>) {
    guard types.contains(HKQuantityType(.heartRate)) else { return }
    Task { @MainActor in self.publishReading(b) }
  }

  nonisolated func workoutBuilderDidCollectEvent(_ builder: HKLiveWorkoutBuilder) {}

  nonisolated func workoutSession(_ s: HKWorkoutSession, didChangeTo state: HKWorkoutSessionState,
                                  from: HKWorkoutSessionState, date: Date) {
    Task { @MainActor in
      guard self.session === s else { return }
      if state == .stopped { await self.finish(s, at: date) }
      if state == .ended, !self.finishing { self.clear("Workout ended.") }
    }
  }

  nonisolated func workoutSession(_ s: HKWorkoutSession, didFailWithError error: Error) {
    Task { @MainActor in
      guard self.session === s else { return }
      self.builder?.discardWorkout()
      s.end()
      self.clear(error.localizedDescription)
    }
  }
}
