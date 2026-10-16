import { StoredState } from "../../types";
/** Keep the same storage key so the upgrade never discards existing session history. */
export function migrateStoredState(data: unknown): StoredState {
  if (!data || typeof data !== "object")
    throw new Error("Saved data could not be read.");
  const saved = data as StoredState;
  if (
    ![1, 2].includes(saved.version) ||
    !Array.isArray(saved.sessions) ||
    !saved.profile ||
    !saved.subscription ||
    !saved.settings
  )
    throw new Error("Saved data could not be read.");
  const theme = ["Light", "Dark", "System"].includes(saved.settings.theme)
    ? saved.settings.theme
    : "System";
  return {
    ...saved,
    version: 2,
    // Older rope sessions retain their original labels. Only new analysis is restricted.
    profile: {
      ...saved.profile,
      preferredType: "Bouldering",
      typicalGrade: /^5\./.test(saved.profile.typicalGrade)
        ? "V0"
        : saved.profile.typicalGrade,
    },
    settings: {
      ...saved.settings,
      theme,
      focusMode: saved.settings.focusMode === true,
    },
    draft: saved.draft?.climbType === "Bouldering" ? saved.draft : null,
  };
}
