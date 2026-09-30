import AsyncStorage from "@react-native-async-storage/async-storage";
import { StoredState } from "../../types";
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
    const data = JSON.parse(raw);
    if (
      data.version !== 1 ||
      !Array.isArray(data.sessions) ||
      !data.profile ||
      !data.subscription ||
      !data.settings
    )
      throw new Error("Saved data could not be read.");
    return data as StoredState;
  },
  save(state) {
    const data = JSON.stringify(state);
    writes = writes.catch(() => {}).then(() => AsyncStorage.setItem(KEY, data));
    return writes;
  },
};
