import AsyncStorage from "@react-native-async-storage/async-storage";
import { StoredState } from "../../types";
import { migrateStoredState } from "./migrate";
import { restoreVideo } from "../media";
const KEY = "climbnova.frontend.v1";
let writes = Promise.resolve();
export interface LocalStorageService {
  load(): Promise<StoredState | null>;
  save(state: StoredState): Promise<void>;
}
export const localStorageService: LocalStorageService = {
  async load() {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const data = migrateStoredState(JSON.parse(raw));
    const sessions = await Promise.all(
      data.sessions.map(async (session) => ({
        ...session,
        video: await restoreVideo(session.video),
      })),
    );
    const draft = data.draft
      ? { ...data.draft, video: await restoreVideo(data.draft.video) }
      : null;
    return { ...data, sessions, draft };
  },
  save(state) {
    const data = JSON.stringify(state);
    writes = writes.catch(() => {}).then(() => AsyncStorage.setItem(KEY, data));
    return writes;
  },
};
