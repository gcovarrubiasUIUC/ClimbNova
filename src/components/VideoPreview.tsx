import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Text, View } from "react-native";
import Slider from "@react-native-community/slider";
import { useVideoPlayer, VideoView, type VideoPlayer } from "expo-video";
import { useEvent, useEventListener } from "expo";
import { VideoInput } from "../types";
import { useTheme } from "../providers/ThemeProvider";
import { clock } from "../utils/metrics";
import { IconButton, Pill } from "./Primitives";
import { WallArt } from "./WallArt";
interface Props {
  video: VideoInput;
  cursor: number;
  onSeek: (value: number) => void;
  seekRequest?: { seconds: number };
  onScrub?: (value: number) => void;
}
function seekLocalVideo(player: VideoPlayer, seconds: number) {
  player.currentTime = seconds;
}

function LocalPlayer({ video, cursor, onSeek, seekRequest, onScrub }: Props) {
  const { colors, ui } = useTheme();
  const appliedSeek = useRef<Props["seekRequest"]>(undefined);
  const player = useVideoPlayer(video.uri || null, (p) => {
    p.timeUpdateEventInterval = 0.25;
  });
  useFocusEffect(useCallback(() => () => player.pause(), [player]));
  const { isPlaying } = useEvent(player, "playingChange", {
    isPlaying: player.playing,
  });
  const { status } = useEvent(player, "statusChange", {
    status: player.status,
  });
  useEventListener(player, "timeUpdate", ({ currentTime }) =>
    onSeek(currentTime),
  );
  useEffect(() => {
    if (!onScrub && Math.abs(player.currentTime - cursor) > 0.6)
      player.seekBy(cursor - player.currentTime);
  }, [cursor, onScrub, player]);
  useEffect(() => {
    if (
      seekRequest &&
      seekRequest !== appliedSeek.current &&
      status === "readyToPlay"
    ) {
      appliedSeek.current = seekRequest;
      seekLocalVideo(player, seekRequest.seconds);
    }
  }, [player, seekRequest, status]);
  return (
    <View style={{ gap: 10 }}>
      <VideoView
        player={player}
        nativeControls={false}
        contentFit="contain"
        style={{ width: "100%", height: 210, backgroundColor: "#000" }}
      />
      {status === "error" ? (
        <Text style={[ui.small, { color: colors.red, paddingHorizontal: 12 }]}>
          Video unavailable. Choose the original clip again in Analyze.
        </Text>
      ) : (
        <View style={{ paddingHorizontal: 12 }}>
          <IconButton
            icon={isPlaying ? "pause" : "play"}
            label={isPlaying ? "Pause video" : "Play video"}
            onPress={() => (isPlaying ? player.pause() : player.play())}
          />
        </View>
      )}
    </View>
  );
}
export function VideoPreview(props: Props) {
  const { colors, ui } = useTheme();
  const { video, cursor, onSeek } = props;
  const [playing, setPlaying] = useState(false);
  useFocusEffect(useCallback(() => () => setPlaying(false), []));
  useEffect(() => {
    if (!playing || video.kind === "local") return;
    const timer = setInterval(() => {
      if (cursor >= video.durationSec) {
        setPlaying(false);
        return;
      }
      onSeek(Math.min(cursor + 0.5, video.durationSec));
    }, 500);
    return () => clearInterval(timer);
  }, [playing, cursor, onSeek, video]);
  return (
    <View
      style={{
        borderRadius: 18,
        overflow: "hidden",
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.line,
      }}
    >
      {video.kind === "local" ? (
        <LocalPlayer {...props} />
      ) : (
        <View style={{ backgroundColor: colors.hero }}>
          <WallArt height={190} />
          <View style={{ position: "absolute", top: 12, left: 12 }}>
            <Pill
              text={
                video.kind === "youtube"
                  ? "YOUTUBE · MOCK PREVIEW"
                  : "SAMPLE VIDEO PLACEHOLDER"
              }
            />
          </View>
          <View style={{ position: "absolute", bottom: 12, right: 12 }}>
            <IconButton
              icon={playing ? "pause" : "play"}
              label={playing ? "Pause demo timeline" : "Play demo timeline"}
              onPress={() => {
                if (cursor >= video.durationSec) onSeek(0);
                setPlaying((p) => !p);
              }}
            />
          </View>
        </View>
      )}
      <View style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 6 }}>
        <View style={ui.between}>
          <Text numberOfLines={1} style={[ui.small, { flex: 1 }]}>
            {video.name}
          </Text>
          <Text style={ui.small}>
            {clock(cursor)} / {clock(video.durationSec)}
          </Text>
        </View>
        <Slider
          accessibilityLabel="Video time"
          accessibilityValue={{
            min: 0,
            max: video.durationSec,
            now: cursor,
            text: clock(cursor),
          }}
          minimumValue={0}
          maximumValue={Math.max(video.durationSec, 1)}
          value={cursor}
          onValueChange={props.onScrub ?? onSeek}
          minimumTrackTintColor={colors.blue}
          maximumTrackTintColor={colors.line}
          thumbTintColor={colors.blue}
        />
      </View>
    </View>
  );
}
