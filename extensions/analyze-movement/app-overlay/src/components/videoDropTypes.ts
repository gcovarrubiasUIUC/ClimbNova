import type { VideoInput } from "../types";

export interface VideoDropProps {
  disabled: boolean;
  onVideo: (video: VideoInput, release: () => void) => void;
  onError: (message: string) => void;
}
