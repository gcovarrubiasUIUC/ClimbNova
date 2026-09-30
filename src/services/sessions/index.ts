import { initialState } from "../../data/mock/sessions";
import { StoredState } from "../../types";
export interface SessionSeedService {
  getInitialState(): StoredState;
}
export const sessionSeedService: SessionSeedService = {
  getInitialState: initialState,
};
