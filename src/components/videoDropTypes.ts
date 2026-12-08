import type { VideoInput } from "../types";

export interface VideoDropProps {
  disabled: boolean;
  onVideo: (video: VideoInput) => void;
  onError: (message: string) => void;
}
