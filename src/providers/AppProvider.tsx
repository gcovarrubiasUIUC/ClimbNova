import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { clearClimbs } from "../services/localStorage/movementHistory";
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
import { videoAnalysisService } from "../services/videoAnalysis";
import { deleteLocalVideos } from "../services/media";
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
  deleteData: () => Promise<void>;
  reloadDemo: () => void;
}
const Context = createContext<AppContextValue | null>(null);
export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<StoredState>(() =>
    sessionSeedService.getInitialState(),
  );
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
        if (active && saved) setState(saved);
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
      running.current = true;
      try {
        const session = await videoAnalysisService.analyze(input);
        setState((s) => ({
          ...s,
          sessions: [session, ...s.sessions],
        }));
        setDraft(null);
        return session;
      } finally {
        running.current = false;
      }
    },
    async deleteData() {
      await clearClimbs();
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
