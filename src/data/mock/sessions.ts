import {
  AnalysisInput,
  Insight,
  Movement,
  Session,
  StoredState,
  VitalsSample,
} from "../../types";
export function makeVitals(durationSec: number, seed = 0): VitalsSample[] {
  return Array.from({ length: 31 }, (_, i) => ({
    tSec: Math.round((durationSec * i) / 30),
    heartRateBpm: Math.round(108 + i * 1.9 + Math.sin(i * 0.55 + seed) * 9),
    respiratoryRateBrpm: Math.round(
      17 + i * 0.38 + Math.sin(i * 0.75 + seed) * 3,
    ),
    signalQuality: i >= 13 && i <= 17 ? "Poor" : i % 7 === 0 ? "Fair" : "Good",
  }));
}
export function makeMovements(duration: number): Movement[] {
  return Array.from({ length: 8 }, (_, i) => ({
    id: `move-${i}`,
    tSec: Math.round((duration * (i + 0.5)) / 9),
    endSec: Math.round((duration * (i + 1)) / 9),
    label:
      i === 5
        ? "Hesitation detected"
        : i === 1 || i === 6
          ? "High effort"
          : "Efficient",
    description:
      i === 5
        ? "Demo: 2.1 s pause before the next reach."
        : i === 1 || i === 6
          ? "Demo: a sustained reach through the next section."
          : "Demo: a continuous transition between holds.",
  }));
}
export function makeInsights(duration: number): Insight[] {
  return [
    {
      id: "breath",
      title: "A moment to reset",
      body: "Demo: your estimated respiratory rate rose before Move 4. Review your pacing into this section; the video signal is noisy during movement.",
      tSec: Math.round((duration * 3.5) / 9),
      premium: false,
      kind: "breathing",
    },
    {
      id: "pause",
      title: "Find the next foothold",
      body: "Demo: a 2.1 s hesitation appeared before Move 6. Preview the next foothold and compare another attempt.",
      tSec: Math.round((duration * 5.5) / 9),
      premium: false,
      kind: "movement",
    },
    {
      id: "heart",
      title: "Your final push",
      body: "Demo: estimated heart rate rose in the final section. Compare the same route on another day before drawing conclusions about effort.",
      tSec: Math.round(duration * 0.85),
      premium: true,
      kind: "heart",
    },
  ];
}
export function makeSession(
  input: AnalysisInput,
  id: string,
  date: string,
  seed = 0,
): Session {
  const durationSec = input.video.durationSec;
  return {
    ...input,
    id,
    date,
    durationSec,
    efficiencyScore: 68 + (seed % 18),
    favorite: false,
    movements: makeMovements(durationSec),
    vitals: input.cameraVitals ? makeVitals(durationSec, seed) : [],
    insights: makeInsights(durationSec).filter(
      (i) => input.cameraVitals || i.kind === "movement",
    ),
    isDemo: true,
  };
}
export function initialState(): StoredState {
  const names = [
    "Blue Horizon",
    "The Overhang",
    "Blue Horizon",
    "Quiet Ascent",
    "Final Crux",
    "The Overhang",
  ];
  const days = [0, 1, 3, 6, 11, 18];
  return {
    version: 2,
    draft: null,
    onboardingComplete: false,
    profile: {
      name: "Gaspar",
      preferredType: "Bouldering",
      experience: "Intermediate",
      typicalGrade: "V4",
      weeklyGoal: 3,
    },
    settings: {
      units: "Metric",
      notifications: false,
      theme: "System",
      focusMode: false,
    },
    subscription: {
      isPro: false,
      plan: "free",
      usageMonth: new Date().toISOString().slice(0, 7),
      analysesUsed: 0,
      provider: "mock",
    },
    sessions: names.map((name, i) =>
      makeSession(
        {
          routeName: name,
          grade: i === 3 ? "V2" : i === 4 ? "V5" : "V4",
          climbType: "Bouldering",
          cameraVitals: true,
          video: {
            kind: "demo",
            name: "Sample climb",
            durationSec: [84, 112, 96, 145, 123, 106][i],
          },
        },
        `sample-${i}`,
        new Date(Date.now() - days[i] * 86400000).toISOString(),
        14 - i * 2,
      ),
    ),
  };
}
