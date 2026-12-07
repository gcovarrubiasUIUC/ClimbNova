# Future integration map

The Analyze tab uses the local ClimbSight service for recorded and selected clips. Sample and YouTube preview sessions use demo data. The [local heart-rate API](../backend/README.md) accepts exported Apple Watch readings and stores measured sessions in SQLite. The typed client is available for native and web callers.

| Future capability                 | Connection point                          | Expected boundary                                                                                                       |
| --------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Video movement analysis | `src/services/videoAnalysis/localAnalysis.ts` | POST the selected clip to `/api/climbsight` and parse its movement report. See the [setup guide](../extensions/analyze-movement/README.md). |
| Camera heart rate and respiration | `src/services/cameraVitals/index.ts`      | Return `VitalsSample[]`, each with `tSec`, `heartRateBpm`, `respiratoryRateBrpm`, `signalQuality`                       |
| AI feedback                       | `src/services/recommendations/index.ts`   | Return timestamped `Insight[]`; use validated observations                                                              |
| Pose estimation                   | `src/services/poseEstimation/index.ts`    | Placeholder only; introduce typed landmarks before integration                                                          |
| Smartwatch heart rate             | `src/services/heartRateWearable/index.ts` | HealthKit live workouts and the optional export API client; see [device setup](apple-watch.md)                                                      |
| Multimodal synchronization        | `src/services/sync/index.ts`              | Placeholder only; future clock offsets and alignment                                                                    |
| RevenueCat                        | `src/services/subscription/index.ts`      | Replace mock subscribe/restore with store purchases and verified entitlement updates; convert provider methods to async |
| Supabase auth/database            | `src/services/supabase/index.ts`          | Disabled placeholder; introduce authentication and row-level security before remote persistence                         |
| Local persistence                 | `src/services/localStorage/index.ts`      | Versioned state load/save; queued writes prevent older saves overwriting new ones                                       |
| Native media                      | `src/services/media/index.ts`             | Local picker, recording, file copies, export and sharing; no upload                                                     |

Use `usePremium()` for `isPro`, `canAnalyze`, `remaining`, `subscribe`, and `restore`. Wrap a feature with `<PremiumGate title="Session comparison">...</PremiumGate>` to lock its UI. `features.premium = false` enables all UI features for development; these client flags are not real entitlement security.

The Expo demo runs without credentials. Supply the local API bearer token at runtime when using the heart-rate client. Public mobile bundles cannot safely hold backend or service-role secrets.

## Data semantics

- `Session.video.durationSec` and all `tSec` values use seconds relative to video start.
- Every vitals sample has a signal quality: Good, Fair, or Poor.
- The current result cursor only drives video playback and display markers. It does not perform multimodal synchronization.
- Heart rate uses bpm; respiratory rate uses breaths/min. These values stay labeled **estimated**.
- The current summary signal badge conservatively shows the lowest quality found anywhere in the displayed dataset.
- Demo scores, movements, and insights are synthetic. The movement report estimates path efficiency from the tracked body trajectory. The app has no validated overall climbing technique score.
- State migrations live in `src/services/localStorage/migrate.ts`; version 2 preserves earlier sessions and adds appearance, Focus mode, and saved drafts.
- New analysis input is restricted to Bouldering at both the TypeScript and service boundaries.
- Browser video storage lives in `src/services/media/index.web.ts` (IndexedDB); metadata stays in AsyncStorage.
