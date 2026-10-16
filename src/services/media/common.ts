import { Share } from "react-native";
import { Session, VideoInput } from "../../types";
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
export async function shareSession(session: Session) {
  await Share.share({
    message: `ClimbNova demo • ${session.routeName} (${session.grade})\n${session.movements.length} simulated moves • ${Math.round(session.durationSec)} seconds\nAll analysis and estimated vitals are synthetic demo data.`,
  });
}
