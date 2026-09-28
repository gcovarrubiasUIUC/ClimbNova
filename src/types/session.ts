/** Seconds elapsed since the session's chosen start time. */
export type ElapsedSeconds = number;

export type TimedSample<T> = {
  timeSeconds: ElapsedSeconds;
  value: T;
};

export type ClimbSession = {
  id: string;
  /** ISO 8601 UTC time; clock alignment details are stored separately. */
  startedAt: string;
  videoUri?: string;
  heartRate?: TimedSample<number>[]; // beats per minute
  gripPressure?: TimedSample<{ hand: 'left' | 'right'; value: number; unit: string }>[];
};
