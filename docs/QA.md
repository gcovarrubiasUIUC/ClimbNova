# Verification

## Movement review

The web workflow was exercised with a real climbing clip: select, name, analyze, open a timestamped placement cue, rename, reload, and reopen from Sessions with further inference blocked. A legacy profile at its old monthly limit completed four consecutive demo analyses and opened comparison. The mobile bundle was exported for iOS.

## Earlier prototype checks

- TypeScript: `npx tsc --noEmit` — passed.
- Lint: `npx expo lint` — passed.
- SDK dependency check: `EXPO_OFFLINE=1 npx expo install --check` — compatible with the installed SDK 57 package map. Online React Native Directory checks were unavailable in the build environment.
- Expo export: `npx expo export --platform ios --platform web` — both bundles built successfully.
- Expo development server: started with `CI=1 EXPO_OFFLINE=1 npx expo start --web --localhost` in the restricted build environment. Normal local use remains `npx expo start`.
- Browser interaction checks at a 390 × 844 viewport: onboarding skip, sample analysis, movement-to-scrubber cursor update, favorites after reload, usage increment, mock subscription unlock, comparison, weekly/monthly progress, search empty state and clear filters, settings navigation, profile persistence, and Pro persistence — passed with no JavaScript runtime errors.
- Boundary checks: mock YouTube input, camera vitals off (no vitals samples or vitals insights), and exhausted free allowance opening the paywall — passed.
- Visual review: home, results with marker, and comparison cards fit the iPhone-sized viewport. Charts adapt to available width; comparisons share time and value ranges.

The browser checks exercised the frontend and local metadata persistence. They do not substitute for an actual iPhone camera, native player, or native permission test.

## Appearance and bouldering update checks

- Light / Dark / System change rendered colors; System responds live to device color-scheme changes.
- Focus mode persists after reload and reduces Home metrics, guides Analyze through Video / Set up / Review, and displays one Results section at a time.
- Draft video and route details persist after reload; completed analyses clear the draft.
- Version-1 local state migrates to version 2 without losing sessions. Historical rope sessions retain their original type and appear under Earlier sessions.
- New sample and user-created sessions are bouldering. Camera and smartwatch are the only sensor controls.
- Browser video bytes survive reload in IndexedDB; the app restores a fresh playback object URL.
- Standard and Focus browser workflows passed at 390 × 844 with no JavaScript runtime errors. Light Home and setup visuals were inspected.

## Check on your iPhone

1. Run `npm install`, then `npx expo start --clear`. Open it in SDK 58 Expo Go.
2. Complete or skip onboarding; close and reopen to confirm it stays complete.
3. Choose a video from the photo library, preview it, and scrub. Run a demo analysis and tap movement rows to seek.
4. Record a video using the native camera, including microphone permission. Cancel once, then record a short clip.
5. Deny camera or library access once; verify the app explains how to enable it in Settings.
6. Rename a saved climb and restart. Verify the local state and selected native video reopen.
7. Open Share and Export. Confirm the native share sheet appears; cancel without sending to test safely.
8. Switch Light / Dark / System, change iPhone appearance, and reopen to confirm the saved preference. Enable Focus mode and try all three Analyze steps and four Results sections.
9. In Settings, delete local data. Confirm sessions and demo Pro reset and original photo-library videos remain.

## Known prototype limits

- All vitals, movement labels, efficiency scores, and AI insights are synthetic and not medical or performance measurements.
- YouTube input is a mock 90-second timeline and never fetches the source video.
- The Pro toggle and usage counter are local demonstration state, not verified purchase entitlements.
- Recording/selection is capped at five minutes to keep prototype storage manageable.
- Browser videos are saved in IndexedDB; native iPhone copies are stored in app documents. Clearing browser/app storage removes those copies.
- No cloud backup. Removing Expo Go or its app data can remove this prototype's local data.
- Very long histories currently use a scroll view; a later production version should use list virtualization and storage migrations.
