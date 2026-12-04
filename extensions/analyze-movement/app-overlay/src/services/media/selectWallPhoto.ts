import * as ImagePicker from "expo-image-picker";
import type { SelectedWallPhoto } from "./wallPhoto";

export async function selectWallPhoto(
  signal: AbortSignal,
): Promise<SelectedWallPhoto | null> {
  if (signal.aborted) return null;
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: false,
  });
  if (picked.canceled || signal.aborted) return null;
  const photo = picked.assets[0];
  const extension =
    photo.uri.match(/\.(heic|heif|jpe?g|png|webp)(?:\?|$)/i)?.[1] || "jpg";
  return { uri: photo.uri, name: photo.fileName || `wall.${extension}` };
}
