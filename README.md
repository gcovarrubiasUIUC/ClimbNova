# ClimbNova

A climbing and bouldering app built with React Native, Expo SDK 58, Expo Router, and TypeScript. The native iPhone and Apple Watch apps support **live heart-rate tracking** for indoor climbing. Local videos can be analyzed by the ClimbSight pose model running on your computer. A separate Python API imports real Apple Watch heart-rate exports, stores sessions locally in SQLite, and calculates the SE 498 Assignment 2 features. See the [heart-rate backend setup and example](backend/README.md).

## Test the movement version on iPhone

From the repository folder in Windows PowerShell, run each command after the previous one succeeds.

```powershell
git pull --ff-only
npm.cmd ci
npm.cmd run movement:setup
npm.cmd run movement:phone
```

Scan the QR code with your iPhone on the same Wi-Fi, then use **Analyze → Choose from library → Analyze movement**. The report shows moves, path efficiency when tracking supports it, and timestamps to check against your clip. The [iPhone setup guide](extensions/analyze-movement/README.md#test-on-iphone-with-expo-go) includes the Windows Python install command and Wi-Fi troubleshooting.

## Start a live Apple Watch workout

Install the signed phone and watch apps, then open **Home → Apple Watch workout → Start workout**. View live BPM on the phone and end the session on either device. See the [device setup guide for Windows and Mac](docs/apple-watch.md).

## Run the video demo in VS Code and on iPhone

1. Install Node.js (LTS), Git, VS Code, and Expo Go on your iPhone with SDK 58 support.
2. Clone `https://github.com/gcovarrubiasUIUC/ClimbNova.git` if you have not already. Open the **ClimbNova** folder in VS Code.
3. If you already cloned the skeleton, commit or stash any personal edits first, then use VS Code **Terminal → New Terminal**:

   ```sh
   git pull
   npm ci
   npx expo start --go --clear
   ```

4. Keep your computer and iPhone on the same Wi-Fi network. Scan the terminal QR code with the iPhone Camera app and tap **Open in Expo Go**. Keep the terminal running. Allow local network access if iOS asks.
5. Follow or skip onboarding. Open **Analyze → Try a sample climb → Generate simulated report** to see the complete demo workflow.
6. For real local videos, use the movement startup commands above. Choose **Choose from library** or **Record**, then tap **Analyze movement**.

Regular startup is `npx expo start`. To stop, press **Ctrl+C**. If a network blocks LAN access, try `npx expo start --tunnel` and follow Expo's tunnel dependency prompt. A tunnel shares the development server; it is optional.

`npm run web` is also available for layout previews. iPhone video permissions, recording, file sharing, and physical-device playback should be checked in Expo Go.

## What is included

- Five tabs: Home, Analyze, Sessions, Progress, Profile.
- Onboarding, simulated Processing, Results, Settings, Paywall, Session Compare, and a missing-route screen.
- Real native video selection/recording and local playback; a mock YouTube preview without download.
- Shared video timestamps on movement markers and both estimated-vitals charts.
- Search, climb-type/grade filters, favorites, empty states, goals, badges, and weekly/monthly views.
- Local persistence for sessions, profile, onboarding, settings, favorites, usage, and demo Pro access.
- Three free demo analyses per UTC calendar month; seed sessions do not consume the allowance.
- A mock paywall. **Subscribe activates a local flag only. No payment, real trial, or automatic renewal occurs.**
- Native share for a demo summary and Pro-gated JSON export. Export excludes local video paths.

Estimated heart and respiratory rate values are synthetic and display signal quality. Demo efficiency scores and demo movement classifications are placeholders, not validated measures of climbing skill or effort.

## Source map

| Location                        | Responsibility                                                      |
| ------------------------------- | ------------------------------------------------------------------- |
| `src/app/(tabs)/`               | Main tabs                                                           |
| `src/app/results/[id].tsx`      | Video, shared cursor, charts, timeline, insights                    |
| `src/app/`                      | Non-tab stack screens and root navigation                           |
| `src/components/`               | Reusable controls, metric cards, SVG charts, video and premium UI   |
| `src/config/theme.ts`           | Colors and shared visual styles                                     |
| `src/config/features.ts`        | Premium and coming-soon feature flags                               |
| `src/types/index.ts`            | Session, Movement, VitalsSample, Insight, UserProfile, Subscription |
| `src/providers/AppProvider.tsx` | App state, hydration, session actions, local saving                 |
| `src/hooks/usePremium.ts`       | Premium access and free-tier usage                                  |
| `src/services/`                 | Typed service interfaces and implementations                        |
| `src/data/mock/sessions.ts`     | Synthetic demo fixtures, imported only by services                  |
| `docs/INTEGRATIONS.md`          | Where future models, sensors, purchases, and cloud services connect |
| `docs/QA.md`                    | Checks and physical-device checklist                                |

Screens never import mock fixtures directly. Service modules return typed data; the provider exposes state and actions to the screens.

## Editing and verification

```sh
npm run typecheck
npm run lint
npm run format
npx expo export --platform ios --platform web
```

Install future packages with `npx expo install package-name` so Expo resolves SDK-compatible versions. Keep SDK 58 until you deliberately upgrade the Expo Go environment too.

## Local data

AsyncStorage holds session metadata and preferences. Native videos are copied to `climbnova-videos` inside app documents, so saved sessions can reopen them. YouTube links are stored as metadata and never downloaded. The prototype limits selected/recorded videos to five minutes. Exported JSON files are written to temporary cache for the share sheet.

**Settings → Delete all local data** removes local sessions, copied videos, profile, settings, and demo subscription state. Original photo-library videos are not deleted. Reinstalling Expo Go or clearing its data can remove this local prototype's data. Browser video copies persist in IndexedDB; iPhone video copies persist in app documents. Clearing browser storage also removes browser copies.

Settings also lets you replay onboarding, restore sample sessions, or reset demo Pro to Free. Restoring sample sessions replaces the visible history; it does not restore original user videos.

## Appearance, Focus mode, and supported climbs

Settings includes Light, Dark, and System appearance. System follows device appearance changes. Focus mode is available on Home and Settings: larger text, a simpler Home, a three-step Analyze workflow, and separate Overview / Vitals / Moves / Insights panels on Results. Camera setup has an illustrated guide and icon checklist. These preferences, draft video details, sessions, favorites, profile, and demo subscription are stored locally. No cloud persistence is enabled.

New analyses support **Bouldering only**. Top Rope and Lead are marked Coming soon. Previous rope sessions are preserved in Sessions → Earlier sessions; new sample sessions and progress/comparison metrics use bouldering. Camera vitals are simulated. The heart-rate backend accepts watch exports independently of the demo screens. The native watch workflow saves workouts to Apple Health.

The version-2 migration retains the existing local storage key and prior session records. `src/services/localStorage/migrate.ts` supplies preference defaults and migrates the profile to bouldering. Native media restoration rebases saved file names against the current documents directory.
