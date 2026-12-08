import type { PlanSettings } from "../videoAnalysis/heightRoute";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { VideoInput } from "../../types";
import type { ClimbSightReport } from "../videoAnalysis/climbSight";
import type { HandHoldReport } from "../videoAnalysis/handHolds";
import type { AnalysisRoute } from "../videoAnalysis/wallRoute";

export interface SavedClimb {
  id: string;
  name: string;
  grade: string;
  date: string;
  video: VideoInput;
  movement?: ClimbSightReport;
  holds?: HandHoldReport;
  route?: AnalysisRoute;
  weightKg?: number;
  plan?: PlanSettings;
}

const prefix = "climbnova.movement.v1.";
let writes = Promise.resolve();
function serialize<T>(work: () => Promise<T>): Promise<T> {
  const result = writes.then(work);
  writes = result.then(
    () => {},
    () => {},
  );
  return result;
}

export async function readClimb(id: string): Promise<SavedClimb | null> {
  const raw = await AsyncStorage.getItem(prefix + id);
  return raw ? (JSON.parse(raw) as SavedClimb) : null;
}

export function saveClimb(
  video: VideoInput,
  name: string,
  grade: string,
  data: Pick<SavedClimb, "movement" | "holds" | "route" | "weightKg">,
  detailsEdited: boolean,
) {
  const id = video.localFileName || video.webVideoKey;
  if (!id) throw new Error("Choose a video saved on this device first.");
  return serialize(async () => {
    const previous = await readClimb(id);
    const climb: SavedClimb = {
      ...previous,
      ...data,
      plan:
        data.movement &&
        previous?.movement?.routeStill?.image !==
          data.movement.routeStill?.image
          ? undefined
          : previous?.plan,
      id,
      video: { ...video, uri: undefined },
      name:
        previous && !detailsEdited ? previous.name : name.trim() || video.name,
      grade: previous && !detailsEdited ? previous.grade : grade.trim(),
      date: previous?.date ?? new Date().toISOString(),
    };
    await AsyncStorage.setItem(prefix + id, JSON.stringify(climb));
    return id;
  });
}

export function savePlan(id: string, plan: PlanSettings) {
  return serialize(async () => {
    const climb = await readClimb(id);
    if (!climb) throw Error("Climb unavailable.");
    await AsyncStorage.setItem(prefix + id, JSON.stringify({ ...climb, plan }));
  });
}

export function renameClimb(id: string, name: string) {
  return serialize(async () => {
    const climb = await readClimb(id);
    if (!climb || !name.trim()) throw new Error("Enter a climb name.");
    climb.name = name.trim();
    await AsyncStorage.setItem(prefix + id, JSON.stringify(climb));
    return climb;
  });
}

async function keys() {
  return (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix));
}

export async function listClimbs() {
  await writes;
  const summaries: Pick<
    SavedClimb,
    "id" | "name" | "grade" | "date" | "video"
  >[] = [];
  const all = await keys();
  for (let i = 0; i < all.length; i += 12) {
    const batch = await AsyncStorage.multiGet(all.slice(i, i + 12));
    for (const [, raw] of batch) {
      if (!raw) continue;
      const { id, name, grade, date, video } = JSON.parse(raw) as SavedClimb;
      summaries.push({ id, name, grade, date, video });
    }
  }
  return summaries.sort((a, b) => b.date.localeCompare(a.date));
}

export function clearClimbs() {
  return serialize(async () => {
    const all = await keys();
    if (all.length) await AsyncStorage.multiRemove(all);
  });
}
