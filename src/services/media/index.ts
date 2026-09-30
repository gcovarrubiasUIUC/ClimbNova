import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Platform, Share } from "react-native";
import { Session, VideoInput } from "../../types";
const mediaDir = () => `${FileSystem.documentDirectory}climbnova-videos/`;
export async function selectVideo(record: boolean): Promise<VideoInput | null> {
  const permission = record
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted)
    throw new Error(
      `Allow ${record ? "camera" : "photo library"} access in iPhone Settings to continue.`,
    );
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
  if (!asset.duration || asset.duration <= 0)
    throw new Error(
      "This video has no readable duration. Please select another clip.",
    );
  if (asset.duration > 300000)
    throw new Error("Choose a clip up to five minutes for this prototype.");
  const name = asset.fileName || "Recorded climb.mov";
  // Files stay on device. Future upload must be an explicit, separate service operation.
  if (Platform.OS === "web")
    return {
      kind: "local",
      uri: asset.uri,
      name,
      durationSec: asset.duration / 1000,
    };
  await FileSystem.makeDirectoryAsync(mediaDir(), { intermediates: true });
  const ext =
    asset.uri
      .split("?")[0]
      .split(".")
      .pop()
      ?.match(/^[a-z0-9]+$/i)?.[0] || "mov";
  const uri = `${mediaDir()}${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  await FileSystem.copyAsync({ from: asset.uri, to: uri });
  return { kind: "local", uri, name, durationSec: asset.duration / 1000 };
}
export function youtubeVideo(text: string): VideoInput {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    throw new Error("Enter a full YouTube URL beginning with https://.");
  }
  const allowed = [
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "youtu.be",
  ];
  if (url.protocol !== "https:" || !allowed.includes(url.hostname))
    throw new Error("Please use a valid https:// YouTube video URL.");
  const id =
    url.hostname === "youtu.be"
      ? url.pathname.slice(1)
      : url.searchParams.get("v") ||
        url.pathname.match(/^\/(?:shorts|embed)\/([^/]+)/)?.[1];
  if (!id || !/^[\w-]{11}$/.test(id))
    throw new Error("Use a link to an individual YouTube video.");
  return {
    kind: "youtube",
    uri: url.toString(),
    name: "YouTube preview · demo only",
    durationSec: 90,
  };
}
export async function deleteLocalVideos() {
  if (Platform.OS !== "web")
    await FileSystem.deleteAsync(mediaDir(), { idempotent: true });
}
export async function shareSession(session: Session) {
  await Share.share({
    message: `ClimbNova demo • ${session.routeName} (${session.grade})\n${session.movements.length} simulated moves • ${Math.round(session.durationSec)} seconds\nAll analysis and estimated vitals are synthetic demo data.`,
  });
}
export async function exportSession(session: Session) {
  const data = JSON.stringify(
    {
      ...session,
      video: { ...session.video, uri: undefined },
      disclaimer:
        "Synthetic demo analysis, not actual physiological measurements.",
    },
    null,
    2,
  );
  if (Platform.OS === "web") {
    await Share.share({ message: data });
    return;
  }
  const uri = `${FileSystem.cacheDirectory}ClimbNova-${session.id}.json`;
  await FileSystem.writeAsStringAsync(uri, data);
  if (await Sharing.isAvailableAsync())
    await Sharing.shareAsync(uri, {
      mimeType: "application/json",
      UTI: "public.json",
      dialogTitle: "Export demo session",
    });
  else await Share.share({ message: data });
}
