# ClimbNova

A starter mobile app for climbing session analysis using video, heart rate, and grip pressure. This repository currently contains the app skeleton; sensing and AI features are planned and have not been implemented.

## Run the app

1. Install Node.js and the Expo Go app on your phone.
2. Clone this repository and open it in VS Code.
3. In a terminal at the repository root, run `npm install` and then `npm start`.
4. Scan the QR code with Expo Go. Your phone and computer should be on the same network.

The initial screen only shows the project name. No device permissions, account, cloud service, or sensor hardware are needed to run it.

## Structure

| Path | Planned purpose |
| --- | --- |
| `App.tsx` | Current entry screen |
| `src/screens/` | Future session, video selection, results, and history screens |
| `src/components/` | Reusable display components |
| `src/services/` | Future video, heart rate, grip sensor, and analysis adapters |
| `src/types/` | Shared app data shapes |
| `backend/` | Future Python API and video analysis code |
| `data/examples/` | Small, consented sample data for development |
| `docs/` | Data collection and architecture notes |

## Proposed first milestone

Choose one concrete feedback output and collect a short climbing video with permission. Record each event against elapsed video time in seconds. Define the units, sampling rate, sensor location, and clock alignment before adding heart rate or pressure streams. See `docs/data-contract.md`.

Keep raw climbing videos, personal health data, credentials, and `.env` files out of Git. Add only small, de-identified examples with permission.
