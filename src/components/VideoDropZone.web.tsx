import { storeWebVideo } from "../services/media/index.web";
import { useState, type DragEvent } from "react";
import { useTheme } from "../providers/ThemeProvider";
import type { VideoDropProps } from "./videoDropTypes";

function readDuration(uri: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    const cleanup = () => {
      clearTimeout(timeout);
      video.onloadedmetadata = video.onerror = null;
      video.removeAttribute("src");
    };
    const invalid = () => {
      cleanup();
      reject(
        new Error(
          "This browser cannot open that video. Try a WebM or MP4 copy.",
        ),
      );
    };
    const timeout = setTimeout(invalid, 12000);
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const duration = video.duration;
      if (!Number.isFinite(duration) || duration <= 0) return invalid();
      cleanup();
      resolve(duration);
    };
    video.onerror = invalid;
    video.src = uri;
  });
}

export function VideoDropZone({ disabled, onVideo, onError }: VideoDropProps) {
  const { colors } = useTheme();
  const [highlight, setHighlight] = useState(false);
  const [reading, setReading] = useState(false);
  const drop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setHighlight(false);
    if (disabled || reading) return;
    const files = event.dataTransfer.files;
    if (files.length !== 1) return onError("Drop one video at a time.");
    const file = files[0];
    if (!/\.(mov|mp4|m4v|webm|avi|mkv)$/i.test(file.name)) {
      return onError("Drop a video file, such as an MP4, MOV, or WebM.");
    }
    if (file.size > 150 * 1024 * 1024)
      return onError("Choose a video smaller than 150 MB.");
    setReading(true);
    const uri = URL.createObjectURL(file);
    const release = () => URL.revokeObjectURL(uri);
    try {
      const durationSec = await readDuration(uri);
      if (durationSec > 300)
        throw new Error("Choose a video that is five minutes or shorter.");
      const video = await storeWebVideo(file, file.name, durationSec);
      release();
      onVideo(video);
    } catch (cause) {
      release();
      onError(
        cause instanceof Error ? cause.message : "Could not read the video.",
      );
    } finally {
      setReading(false);
    }
  };
  return (
    <div
      aria-label="Video drop area"
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled && !reading) setHighlight(true);
      }}
      onDragLeave={() => setHighlight(false)}
      onDrop={(event) => void drop(event)}
      style={{
        border: `2px dashed ${highlight ? colors.blue : colors.line}`,
        borderRadius: 12,
        color: colors.text,
        textAlign: "center",
        padding: 24,
        background: highlight ? colors.raised : "transparent",
        opacity: disabled ? 0.6 : 1,
      }}
    >
      {reading ? "Reading video…" : "Drop one video here"}
    </div>
  );
}
