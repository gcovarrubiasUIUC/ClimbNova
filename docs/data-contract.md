# Frontend data contract

The source of truth is `src/types/index.ts`.

`Session` includes route, grade, climb type, video input, ISO date, duration, synthetic efficiency, favorite state, movements, vitals, and insights. All prototype sessions carry `isDemo: true`.

`VitalsSample` contains `tSec` (video-relative seconds), `heartRateBpm`, `respiratoryRateBrpm`, and `signalQuality` (Good / Fair / Poor). Future sensors must also retain video-relative `tSec` on every sample, plus explicit units. The placeholder sync service performs no alignment.

`Movement` and `Insight` carry video timestamps. The Results screen keeps one cursor for video playback, the movement timeline, and both charts. A camera-vitals toggle set to off produces no vitals samples and no vitals-related mock insights.

`Subscription` stores a mock entitlement and a UTC calendar-month usage counter. It represents no real purchase or billing agreement.

## Measured heart-rate sessions

The heart-rate API has a separate measured-data contract in `src/services/heartRateWearable/api.ts`. The report includes UTC timestamps, raw and smoothed BPM, and minute features. Its `tSec` starts at the first watch sample. To align with a video, subtract the known video start time from each absolute sample time. The demo `Session.vitals` type includes respiration and signal quality, which the watch export does not supply.
