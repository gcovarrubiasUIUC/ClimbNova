import { useEffect, useState } from "react";
import { Text } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  Screen,
  Header,
  Button,
  Card,
  Field,
  Section,
} from "../../components/Primitives";
import { ClimbSightFeedback } from "../../components/ClimbSightFeedback";
import { VideoPreview } from "../../components/VideoPreview";
import { MovementTimeline } from "../../components/MovementTimeline";
import {
  readClimb,
  renameClimb,
  type SavedClimb,
} from "../../services/localStorage/movementHistory";
import { restoreVideo } from "../../services/media";
import { climbSightLimbLabel } from "../../services/videoAnalysis/climbSight";
import { useTheme } from "../../providers/ThemeProvider";

export default function MovementReview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <SavedReview key={id} id={id} />;
}

function SavedReview({ id }: { id: string }) {
  const { ui } = useTheme();
  const [climb, setClimb] = useState<SavedClimb | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [cursor, setCursor] = useState(0);
  const [seekRequest, setSeekRequest] = useState<{ seconds: number }>();
  const seek = (seconds: number) => {
    setCursor(seconds);
    setSeekRequest({ seconds });
  };
  useEffect(() => {
    let active = true;
    async function load() {
      const stored = await readClimb(id);
      if (!stored) throw new Error("This climb is no longer on this device.");
      const video = await restoreVideo(stored.video).catch(() => stored.video);
      if (active) {
        setClimb({ ...stored, video });
        setName(stored.name);
      }
    }
    void load().catch((e) => {
      if (active) setError(e.message);
    });
    return () => {
      active = false;
    };
  }, [id]);
  const report = climb?.movement;
  return (
    <Screen>
      <Header
        title="Movement analysis"
        subtitle={
          climb
            ? [climb.name, climb.grade].filter(Boolean).join(" · ")
            : undefined
        }
        back
      />
      {error ? (
        <Text accessibilityRole="alert" style={ui.body}>
          {error}
        </Text>
      ) : null}
      {!climb && !error && <Text style={ui.body}>Opening saved climb…</Text>}
      {climb && (
        <>
          <Card>
            <Text style={ui.heading}>
              {report
                ? `${report.moves.length} detected moves`
                : "Handhold analysis"}
            </Text>
            {report && (
              <Text style={ui.body}>
                Path efficiency ·{" "}
                {report.pathEfficiency === null
                  ? "Unavailable"
                  : Math.round(100 * report.pathEfficiency) + "%"}
              </Text>
            )}
            <Text style={ui.small}>
              {climb.video.name} · {climb.video.durationSec.toFixed(1)} s ·{" "}
              {new Date(climb.date).toLocaleDateString()}
            </Text>
          </Card>
          {climb.video.uri ? (
            <VideoPreview
              video={climb.video}
              cursor={cursor}
              onSeek={setCursor}
              seekRequest={seekRequest}
              onScrub={seek}
            />
          ) : (
            <Text style={ui.small}>
              Video unavailable on this device. Your recorded results are below.
            </Text>
          )}
          <Section title="What to improve next" />
          {report && (
            <Text style={ui.small}>
              Tracking quality: {report.quality}. Check each suggested placement
              against the replay and the holds available on your route.
            </Text>
          )}
          {report?.suggestions.length ? (
            report.suggestions.map((cue) => {
              const side =
                cue.limb === "left_hand"
                  ? "L"
                  : cue.limb === "right_hand"
                    ? "R"
                    : null;
              const contact = climb.holds?.events.find(
                (e) =>
                  e.hand === side &&
                  e.startSec <= cue.endSec &&
                  cue.endSec <= e.endSec,
              );
              return (
                <Card key={cue.limb}>
                  <Text style={ui.heading}>
                    {climbSightLimbLabel(cue.limb)} · {cue.startSec.toFixed(1)}–
                    {cue.endSec.toFixed(1)} s
                  </Text>
                  <Text style={ui.body}>{cue.observation}</Text>
                  <Text style={ui.body}>{cue.suggestion}</Text>
                  {contact && (
                    <Text style={ui.small}>
                      Wall tracking associated the end of this reach with{" "}
                      {contact.holdId}.
                    </Text>
                  )}
                  {climb.video.uri && (
                    <Button
                      compact
                      label={`Review at ${cue.startSec.toFixed(1)} s`}
                      onPress={() => seek(cue.startSec)}
                    />
                  )}
                </Card>
              );
            })
          ) : (
            <Text style={ui.body}>
              {report
                ? "There is too little reliable placement evidence for an individual cue. Film the full climber with hands and feet visible throughout the move."
                : "Run Analyze movement on this clip for hand and foot placement suggestions."}
            </Text>
          )}
          {report && (
            <ClimbSightFeedback
              report={report}
              weightKg={climb.weightKg}
              handContacts={climb.holds?.events.length}
              cursor={cursor}
              onSeek={seek}
            />
          )}
          {climb.holds && (
            <Card>
              <Section title="Tracked handholds" />
              <Text style={ui.body}>
                {climb.holds.events.length} estimated contacts
                {climb.route?.kind === "custom" ? " · " + climb.route.name : ""}
              </Text>
              <MovementTimeline
                marker={cursor}
                onSelect={seek}
                seekEnabled={!!climb.video.uri}
                movements={climb.holds.events.map((event, i) => ({
                  kind: "hand-hold",
                  id: String(i),
                  tSec: event.startSec,
                  endSec: event.endSec,
                  label: `${event.hand === "L" ? "Left" : "Right"} hand · ${event.holdId}`,
                }))}
              />
            </Card>
          )}
          <Field label="Climb name" value={name} onChange={setName} />
          <Button
            label="Save name"
            disabled={!name.trim() || climb.name === name.trim()}
            onPress={async () => {
              try {
                const updated = await renameClimb(id, name);
                setClimb({ ...updated, video: climb.video });
                setName(updated.name);
                setError("");
              } catch {
                setError("Could not save the climb name. Try again.");
              }
            }}
          />
        </>
      )}
      <Button
        label="View saved climbs"
        variant="secondary"
        onPress={() => router.navigate("/(tabs)/sessions")}
      />
    </Screen>
  );
}
