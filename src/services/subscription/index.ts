import { Subscription } from "../../types";
import { monthKey } from "../../utils/metrics";
export interface SubscriptionService {
  subscribe(current: Subscription, plan: "monthly" | "annual"): Subscription;
  restore(current: Subscription): Subscription;
  refresh(current: Subscription): Subscription;
}
// REPLACE HERE: RevenueCat purchase/restore calls and verified entitlement listener. Never trust this demo flag for real access.
export const subscriptionService: SubscriptionService = {
  subscribe: (current, plan) => ({ ...current, isPro: true, plan }),
  restore: (current) => current,
  refresh: (current) =>
    current.usageMonth === monthKey()
      ? current
      : { ...current, usageMonth: monthKey(), analysesUsed: 0 },
};
export const demoPricing = {
  monthly: 7.99,
  annual: 59.99,
  savings: 37,
  trialDays: 7,
};
