# Frontend file manifest

All implementations are complete source files in this repository.

- `README.md`
- `app.json`
- `docs/INTEGRATIONS.md`
- `docs/QA.md`
- `docs/data-contract.md`
- `eslint.config.js`
- `package-lock.json`
- `package.json`
- `src/app/(tabs)/_layout.tsx`
- `src/app/(tabs)/analyze.tsx`
- `src/app/(tabs)/index.tsx`
- `src/app/(tabs)/profile.tsx`
- `src/app/(tabs)/progress.tsx`
- `src/app/(tabs)/sessions.tsx`
- `src/app/+not-found.tsx`
- `src/app/_layout.tsx`
- `src/app/compare.tsx`
- `src/app/onboarding.tsx`
- `src/app/paywall.tsx`
- `src/app/processing.tsx`
- `src/app/results/[id].tsx`
- `src/app/settings.tsx`
- `src/components/InsightCard.tsx`
- `src/components/LineChart.tsx`
- `src/components/MetricCard.tsx`
- `src/components/MovementTimeline.tsx`
- `src/components/PaywallFeatureRow.tsx`
- `src/components/PremiumGate.tsx`
- `src/components/Primitives.tsx`
- `src/components/ProgressStepper.tsx`
- `src/components/README.md`
- `src/components/SessionCard.tsx`
- `src/components/SignalQualityBadge.tsx`
- `src/components/VideoPreview.tsx`
- `src/components/VitalsCharts.tsx`
- `src/components/WallArt.tsx`
- `src/config/features.ts`
- `src/config/theme.ts`
- `src/data/mock/sessions.ts`
- `src/hooks/usePremium.ts`
- `src/providers/AppProvider.tsx`
- `src/services/README.md`
- `src/services/cameraVitals/index.ts`
- `src/services/heartRateWearable/index.ts`
- `src/services/localStorage/index.ts`
- `src/services/media/index.ts`
- `src/services/poseEstimation/index.ts`
- `src/services/recommendations/index.ts`
- `src/services/sessions/index.ts`
- `src/services/subscription/index.ts`
- `src/services/supabase/index.ts`
- `src/services/sync/index.ts`
- `src/services/videoAnalysis/index.ts`
- `src/types/index.ts`
- `src/utils/metrics.ts`
- `tsconfig.json`

The original root `App.tsx`, `index.ts`, and draft `src/types/session.ts` are replaced by Expo Router and `src/types/index.ts`. The old `src/screens` placeholder is replaced by `src/app`.

Appearance and accessibility additions:

- `src/providers/ThemeProvider.tsx`
- `src/components/FocusControls.tsx`
- `src/components/CameraSetupVisual.tsx`
- `src/services/localStorage/migrate.ts`
- `src/services/media/common.ts`
- `src/services/media/index.web.ts`
