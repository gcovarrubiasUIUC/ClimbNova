# Live Apple Watch workouts

Open **Home → Apple Watch workout → Start workout** on iPhone. On the first workout, follow the Health prompts on both devices. Allow heart-rate access and permission to save workouts. ClimbNova starts an indoor climbing session on the watch. Wear the watch until the first reading arrives.

The phone displays elapsed time, current BPM, workout average, and peak. Each reading includes its age. After 20 seconds without a reading, the UI clears the live number and labels the last measurement. The watch continues recording if you navigate away or the phone temporarily disconnects. End the workout on either device. Once Apple Health syncs, the ten most recent ClimbNova workouts are available on this screen.

## Install a device build

Use an iPhone with iOS 17+ and a paired Apple Watch with watchOS 10+. The native build includes a Swift watch app and HealthKit permissions for both targets. Expo Go runs the video demo; install the signed ClimbNova build for the watch workflow.

**From Windows using EAS Build** (registered devices and an Apple Developer team with signing access):

1. In the repository root, run `npm ci`. In `app.json`, set `expo.ios.appleTeamId` to your developer team ID and verify that your team can provision `expo.ios.bundleIdentifier`. The default is `com.gcovarrubias.climbnova`. The watch ID inherits it and appends `.watchkitapp`.
2. Run `npx eas-cli@latest login` and `npx eas-cli@latest init` to link your Expo project. Register the iPhone and paired watch for ad hoc provisioning. Use `npx eas-cli@latest device:create` for device registration and verify the devices in your Apple Developer account.
3. Run `npx eas-cli@latest build --platform ios --profile watch-preview`. Follow signing prompts for both targets. The internal build profile bundles the JavaScript so tracking can run at the gym without Metro.
4. Install the signed build on iPhone. In the iPhone Watch app, install ClimbNova under **Available Apps** if it did not install automatically. Enable Developer Mode if the device requests it.

**From macOS using Xcode**:

1. Install dependencies with `npm ci`, set your Apple team and bundle ID as above, and run `npx expo prebuild --platform ios` with CocoaPods installed.
2. Open `ios/ClimbNova.xcworkspace` in Xcode. Select the same signing team on the ClimbNova and ClimbNovaWatch targets. Verify the HealthKit entitlement on both and the Workout processing background mode on the watch.
3. Build and run the ClimbNova scheme on the paired iPhone. For a Debug build, run `npx expo start` from the project root. Confirm ClimbNova is installed on the watch.

## Data flow

- The iPhone asks HealthKit to wake the companion with an indoor climbing configuration. The watch owns the workout and uses its live workout builder to read heart rate.
- HealthKit workout mirroring sends timestamped BPM and session statistics to the phone. After a disconnection the phone attaches the new mirror when the watch reconnects.
- Ending the session finalizes the workout in Apple Health. The recent list queries only workouts marked by ClimbNova. This live path works independently of the Python API and does not upload Health data. The [file import API](../backend/README.md) remains available for Assignment 2 analysis.
- Camera estimates in video analysis and the existing demo session history are separate from these measurements.

## Device acceptance check

Start from the phone, allow access, and compare several successive BPM readings on the watch and phone. Navigate away during the workout and return. Temporarily disconnect the devices and reconnect. End once from the phone and once from the watch. Verify each workout appears once in Apple Health and in the recent list after sync. With heart-rate access disabled, the app should show a waiting state without inventing a value. Confirm the video demo still opens in Expo Go.

[Apple multidevice workout sample](https://developer.apple.com/documentation/healthkit/building-a-multidevice-workout-app) · [Expo internal distribution](https://docs.expo.dev/build/internal-distribution/)
