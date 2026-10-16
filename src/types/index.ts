export type SignalQuality = "Good" | "Fair" | "Poor";
export type ClimbType = "Bouldering" | "Top Rope" | "Lead";
export type ExperienceLevel = "New climber" | "Intermediate" | "Advanced";
export interface VitalsSample {
  tSec: number;
  heartRateBpm: number;
  respiratoryRateBrpm: number;
  signalQuality: SignalQuality;
}
export interface Movement {
  id: string;
  tSec: number;
  endSec: number;
  label: "Efficient" | "High effort" | "Hesitation detected";
  description: string;
}
export interface Insight {
  id: string;
  title: string;
  body: string;
  tSec: number;
  premium: boolean;
  kind: "breathing" | "movement" | "heart";
}
export interface VideoInput {
  kind: "local" | "youtube" | "demo";
  uri?: string;
  /** Native document filename; allows rebasing after an iOS container move. */
  localFileName?: string;
  webVideoKey?: string;
  name: string;
  durationSec: number;
}
export interface AnalysisInput {
  routeName: string;
  grade: string;
  climbType: "Bouldering";
  cameraVitals: boolean;
  video: VideoInput;
}
export interface Session extends Omit<AnalysisInput, "climbType"> {
  /** Legacy rope sessions remain readable; new analyses are bouldering only. */
  climbType: ClimbType;
  id: string;
  date: string;
  durationSec: number;
  efficiencyScore: number;
  favorite: boolean;
  movements: Movement[];
  vitals: VitalsSample[];
  insights: Insight[];
  isDemo: true;
}
export interface UserProfile {
  name: string;
  preferredType: "Bouldering";
  experience: ExperienceLevel;
  typicalGrade: string;
  weeklyGoal: number;
}
export interface Subscription {
  isPro: boolean;
  plan: "free" | "monthly" | "annual";
  usageMonth: string;
  analysesUsed: number;
  provider: "mock";
}
export type ThemePreference = "Light" | "Dark" | "System";
export interface AppSettings {
  theme: ThemePreference;
  focusMode: boolean;
  units: "Metric" | "Imperial";
  notifications: boolean;
}
export interface StoredState {
  version: 2;
  draft: AnalysisInput | null;
  onboardingComplete: boolean;
  profile: UserProfile;
  sessions: Session[];
  subscription: Subscription;
  settings: AppSettings;
}
export interface FutureSample {
  tSec: number;
  value: number;
  unit: string;
}
export interface DeviceStatus {
  connected: boolean;
  available: false;
  message: string;
}
