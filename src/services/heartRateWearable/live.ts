import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

export type WorkoutPhase =
  | "idle"
  | "starting"
  | "tracking"
  | "finishing"
  | "ended"
  | "disconnected"
  | "error"
  | "unsupported";

export interface LiveWorkout {
  phase: WorkoutPhase;
  startedAt?: number;
  endedAt?: number;
  measuredAt?: number;
  bpm?: number;
  meanBpm?: number;
  maxBpm?: number;
  message?: string;
}

export interface SavedWorkout {
  id: string;
  startedAt: number;
  durationSec: number;
  meanBpm?: number;
  maxBpm?: number;
}

interface WatchModule {
  isSupported(): boolean;
  snapshot(): Promise<LiveWorkout>;
  start(): Promise<void>;
  stop(): Promise<void>;
  history(): Promise<SavedWorkout[]>;
}

const bridge =
  Platform.OS === "ios"
    ? requireOptionalNativeModule<WatchModule>("ClimbNovaWatch")
    : null;

export const watch = bridge?.isSupported() ? bridge : null;

export function workoutTime(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}
