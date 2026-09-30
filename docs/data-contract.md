# Frontend data contract

The source of truth is `src/types/index.ts`.

`Session` includes route, grade, climb type, video input, ISO date, duration, synthetic efficiency, favorite state, movements, vitals, and insights. All prototype sessions carry `isDemo: true`.

`VitalsSample` contains `tSec` (video-relative seconds), `heartRateBpm`, `respiratoryRateBrpm`, and `signalQuality` (Good / Fair / Poor). Future sensors must also retain video-relative `tSec` on every sample, plus explicit units. The placeholder sync service performs no alignment.

`Movement` and `Insight` carry video timestamps. The Results screen keeps one cursor for video playback, the movement timeline, and both charts. A camera-vitals toggle set to off produces no vitals samples and no vitals-related mock insights.

`Subscription` stores a mock entitlement and a UTC calendar-month usage counter. It represents no real purchase or billing agreement.
