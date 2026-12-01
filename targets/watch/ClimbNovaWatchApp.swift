import SwiftUI
import WatchKit
import HealthKit

@main
struct ClimbNovaWatchApp: App {
  @WKApplicationDelegateAdaptor(WatchDelegate.self) private var delegate
  @ObservedObject private var workout = ClimbingWorkout.shared

  var body: some Scene {
    WindowGroup {
      ScrollView {
        VStack(spacing: 8) {
          Text("ClimbNova").font(.headline)
          Text(workout.message).multilineTextAlignment(.center)
          if workout.active {
            if let bpm = workout.bpm {
              Text("\(Int(bpm.rounded())) BPM").font(.title2).monospacedDigit()
            }
            Button("End workout") { workout.stop() }.disabled(workout.finishing)
          }
        }
      }
    }
  }
}

final class WatchDelegate: NSObject, WKApplicationDelegate {
  func handle(_ workoutConfiguration: HKWorkoutConfiguration) {
    Task { @MainActor in await ClimbingWorkout.shared.start(workoutConfiguration) }
  }

  func handleActiveWorkoutRecovery() {
    Task { @MainActor in await ClimbingWorkout.shared.recover() }
  }
}
