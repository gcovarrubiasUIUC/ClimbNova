# ClimbNova

A frontend-only climbing and bouldering app built with React Native, Expo SDK 57, Expo Router, and TypeScript. The interface previews **synthetic demo analysis**. It does not run AI, computer vision, rPPG, pose estimation, sensor integrations, cloud authentication, payments, or a database.

## Run in VS Code and on iPhone

1. Install Node.js (LTS), Git, VS Code, and Expo Go on your iPhone with SDK 57 support.
2. Clone `https://github.com/gcovarrubiasUIUC/ClimbNova.git` if you have not already. Open the **ClimbNova** folder in VS Code.
3. If you already cloned the skeleton, commit or stash any personal edits first, then use VS Code **Terminal → New Terminal**:

   ```sh
   git pull
   npm install
   npx expo start --clear
   ```

4. Keep your computer and iPhone on the same Wi-Fi network. Scan the terminal QR code with the iPhone Camera app and tap **Open in Expo Go**. Keep the terminal running. Allow local network access if iOS asks.
5. Follow or skip onboarding. Open **Analyze → Try a sample climb → Analyze Climb** to see the complete demo workflow.
6. To test a real local video, choose **Choose from library** or **Record**. Permission prompts appear only when needed. The video preview is real; all analysis remains simulated.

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

Estimated heart and respiratory rate values are synthetic and display signal quality. Efficiency scores and movement classifications are placeholders, not validated measures of climbing skill or effort.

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

Install future packages with `npx expo install package-name` so Expo resolves SDK-compatible versions. Keep SDK 57 until you deliberately upgrade the Expo Go environment too.

## Local data

AsyncStorage holds session metadata and preferences. Native videos are copied to `climbnova-videos` inside app documents, so saved sessions can reopen them. YouTube links are stored as metadata and never downloaded. The prototype limits selected/recorded videos to five minutes. Exported JSON files are written to temporary cache for the share sheet.

**Settings → Delete all local data** removes local sessions, copied videos, profile, settings, and demo subscription state. Original photo-library videos are not deleted. Reinstalling Expo Go or clearing its data can remove this local prototype's data. In the browser, picked-file URLs are preview-only and are not durable across reloads; the iPhone flow stores actual local copies.

Settings also lets you replay onboarding, restore sample sessions, or reset demo Pro to Free. Restoring sample sessions replaces the visible history; it does not restore original user videos.
