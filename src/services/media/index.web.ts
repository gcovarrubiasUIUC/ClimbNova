import * as ImagePicker from "expo-image-picker";
import { Session, VideoInput } from "../../types";
export { youtubeVideo, shareSession } from "./common";
const urls = new Map<string, string>();
async function mediaStore<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("climbnova-media-v1", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("videos");
    request.onerror = () =>
      reject(new Error("Local video storage is unavailable in this browser."));
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction("videos", mode);
      const result = operation(transaction.objectStore("videos"));
      transaction.oncomplete = () => {
        db.close();
        resolve(result.result);
      };
      transaction.onabort = transaction.onerror = () => {
        db.close();
        reject(
          new Error(
            "Could not save the video locally. Check available storage.",
          ),
        );
      };
    };
  });
}
export async function selectVideo(record: boolean): Promise<VideoInput | null> {
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["videos"],
    allowsEditing: false,
    videoMaxDuration: 300,
  };
  const result = record
    ? await ImagePicker.launchCameraAsync(options)
    : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return null;
  const asset = result.assets[0];
  // The web picker forwards HTMLVideoElement.duration in seconds.
  const durationSec = asset.duration;
  if (
    !durationSec ||
    !Number.isFinite(durationSec) ||
    durationSec <= 0 ||
    durationSec > 300
  )
    throw new Error("Choose a readable video up to five minutes.");
  const blob = asset.file || (await (await fetch(asset.uri)).blob());
  return storeWebVideo(
    blob,
    asset.fileName || asset.file?.name || "Local climb.mp4",
    durationSec,
  );
}

export async function storeWebVideo(
  blob: Blob,
  name: string,
  durationSec: number,
): Promise<VideoInput> {
  const key = `video-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await mediaStore("readwrite", (store) => store.put(blob, key));
  const uri = URL.createObjectURL(blob);
  urls.set(key, uri);
  return {
    kind: "local",
    uri,
    webVideoKey: key,
    name,
    durationSec,
  };
}
export async function restoreVideo(video: VideoInput): Promise<VideoInput> {
  if (video.kind !== "local" || !video.webVideoKey) return video;
  const key = video.webVideoKey;
  if (urls.has(key)) return { ...video, uri: urls.get(key) };
  const blob = await mediaStore<Blob | undefined>("readonly", (store) =>
    store.get(key),
  );
  if (!blob) return { ...video, uri: undefined };
  const uri = URL.createObjectURL(blob);
  urls.set(key, uri);
  return { ...video, uri };
}
export async function deleteLocalVideos() {
  await mediaStore("readwrite", (store) => store.clear());
  urls.forEach((uri) => URL.revokeObjectURL(uri));
  urls.clear();
}
export async function exportSession(session: Session) {
  const text = JSON.stringify(
    {
      ...session,
      video: {
        ...session.video,
        uri: undefined,
        localFileName: undefined,
        webVideoKey: undefined,
      },
      disclaimer:
        "Synthetic demo analysis, not actual physiological measurements.",
    },
    null,
    2,
  );
  const uri = URL.createObjectURL(
    new Blob([text], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = uri;
  link.download = `ClimbNova-${session.id}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(uri), 1000);
}
