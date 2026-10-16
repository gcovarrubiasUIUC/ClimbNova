import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Alert, AppState } from "react-native";
import {
  AnalysisInput,
  AppSettings,
  ExperienceLevel,
  Session,
  StoredState,
  UserProfile,
} from "../types";
import { sessionSeedService } from "../services/sessions";
import { localStorageService } from "../services/localStorage";
import { subscriptionService } from "../services/subscription";
import { videoAnalysisService } from "../services/videoAnalysis";
import { deleteLocalVideos } from "../services/media";
import { features, FREE_ANALYSES_PER_MONTH } from "../config/features";
interface AppContextValue {
  state: StoredState;
  ready: boolean;
  storageError: string | null;
  draft: AnalysisInput | null;
  setDraft: (input: AnalysisInput | null) => void;
  updateProfile: (profile: Partial<UserProfile>) => void;
  updateSettings: (settings: Partial<AppSettings>) => void;
  finishOnboarding: (level: ExperienceLevel) => void;
  toggleFavorite: (id: string) => void;
  analyze: (input: AnalysisInput) => Promise<Session>;
  subscribe: (plan: "monthly" | "annual") => void;
  restore: () => void;
  resetPro: () => void;
  deleteData: () => Promise<void>;
  reloadDemo: () => void;
}
const Context = createContext<AppContextValue | null>(null);
export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<StoredState>(() =>
    sessionSeedService.getInitialState(),
  );
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const draft = state.draft;
  const setDraft = useCallback(
    (input: AnalysisInput | null) => setState((s) => ({ ...s, draft: input })),
    [],
  );
  const running = useRef(false);
  useEffect(() => {
    let active = true;
    localStorageService
      .load()
      .then((saved) => {
        if (active && saved)
          setState({
            ...saved,
            subscription: subscriptionService.refresh(saved.subscription),
          });
      })
      .catch(() => {
        if (active)
          setStorageError(
            "Saved data could not be loaded. Demo data is shown. Use Settings to reset local data.",
          );
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!ready || storageError) return;
    localStorageService
      .save(state)
      .catch(() =>
        setStorageError(
          "Changes could not be saved on this device. Free some storage, then reopen the app.",
        ),
      );
  }, [state, ready, storageError]);
  useEffect(() => {
    const listener = AppState.addEventListener("change", (status) => {
      if (status === "active")
        setState((s) => ({
          ...s,
          subscription: subscriptionService.refresh(s.subscription),
        }));
    });
    return () => listener.remove();
  }, []);
  const value: AppContextValue = {
    state,
    ready,
    storageError,
    draft,
    setDraft,
    updateProfile: (profile) =>
      setState((s) => ({ ...s, profile: { ...s.profile, ...profile } })),
    updateSettings: (settings) =>
      setState((s) => ({ ...s, settings: { ...s.settings, ...settings } })),
    finishOnboarding: (experience) =>
      setState((s) => ({
        ...s,
        onboardingComplete: true,
        profile: { ...s.profile, experience },
      })),
    toggleFavorite: (id) =>
      setState((s) => ({
        ...s,
        sessions: s.sessions.map((item) =>
          item.id === id ? { ...item, favorite: !item.favorite } : item,
        ),
      })),
    async analyze(input) {
      if (running.current) throw new Error("An analysis is already running.");
      const sub = subscriptionService.refresh(stateRef.current.subscription);
      if (
        features.premium &&
        !sub.isPro &&
        sub.analysesUsed >= FREE_ANALYSES_PER_MONTH
      )
        throw new Error(
          "Your three free demo analyses are used for this month.",
        );
      running.current = true;
      try {
        const session = await videoAnalysisService.analyze(input);
        setState((s) => ({
          ...s,
          sessions: [session, ...s.sessions],
          subscription: {
            ...subscriptionService.refresh(s.subscription),
            analysesUsed: sub.analysesUsed + 1,
          },
        }));
        setDraft(null);
        return session;
      } finally {
        running.current = false;
      }
    },
    subscribe: (plan) =>
      setState((s) => ({
        ...s,
        subscription: subscriptionService.subscribe(s.subscription, plan),
      })),
    restore: () =>
      Alert.alert(
        "Demo purchases",
        stateRef.current.subscription.isPro
          ? "Your locally saved demo Pro access is active."
          : "No local demo purchase found. No store account is connected.",
      ),
    resetPro: () =>
      setState((s) => ({
        ...s,
        subscription: { ...s.subscription, isPro: false, plan: "free" },
      })),
    async deleteData() {
      await deleteLocalVideos();
      const empty = sessionSeedService.getInitialState();
      empty.sessions = [];
      empty.onboardingComplete = true;
      empty.profile.name = "Climber";
      await localStorageService.save(empty);
      setStorageError(null);
      setState(empty);
      setDraft(null);
    },
    reloadDemo: () =>
      setState((s) => ({
        ...s,
        sessions: sessionSeedService.getInitialState().sessions,
      })),
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useApp() {
  const value = useContext(Context);
  if (!value) throw new Error("AppProvider is missing");
  return value;
}
