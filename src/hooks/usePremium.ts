import { useApp } from "../providers/AppProvider";
import { features, FREE_ANALYSES_PER_MONTH } from "../config/features";
import { subscriptionService } from "../services/subscription";
export function usePremium() {
  const app = useApp();
  const subscription = subscriptionService.refresh(app.state.subscription);
  const isPro = !features.premium || subscription.isPro;
  return {
    isPro,
    subscription,
    remaining: Math.max(0, FREE_ANALYSES_PER_MONTH - subscription.analysesUsed),
    canAnalyze: isPro || subscription.analysesUsed < FREE_ANALYSES_PER_MONTH,
    subscribe: app.subscribe,
    restore: app.restore,
  };
}
