import { Session, UserProfile } from "../../types";
export interface CloudService {
  available: boolean;
  getUser(): Promise<UserProfile | null>;
  saveSession(session: Session): Promise<void>;
}
// REPLACE HERE: future authenticated Supabase client + row-level security. No credentials or network calls exist now.
export const supabaseService: CloudService = {
  available: false,
  getUser: async () => null,
  saveSession: async () => {
    throw new Error(
      "Cloud storage is not connected. Sessions are saved locally.",
    );
  },
};
