import { useEffect, useRef, useState } from "react";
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
import { HeightRouteStill } from "../../components/HeightRouteStill";
import { analyzeClimbSight } from "../../services/videoAnalysis/localAnalysis";
import { ClimbSightFeedback } from "../../components/ClimbSightFeedback";
import { VideoPreview } from "../../components/VideoPreview";
import { MovementTimeline } from "../../components/MovementTimeline";
import {
  readClimb,
  renameClimb,
  saveClimb,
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
  const request = useRef<AbortController | null>(null);
  const [updating, setUpdating] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  useEffect(() => () => request.current?.abort(), []);
  const report = climb?.movement;
  const ratio = report?.pathEfficiency ?? report?.efficiencySection?.ratio;
  const section = report?.efficiencySection;
  const cues = report?.suggestions ?? [];
  const primary =
    cues.find((c) => c.reason === "readjustment") ??
    cues.find((c) => c.reason === "indirect") ??
    cues[0];
  const [moreCues, setMoreCues] = useState(false);
  const [showReplay, setShowReplay] = useState(false);
  async function updateLegacy() {
    if (!climb?.video.uri || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setUpdating(true);
    setError("");
    try {
      const updated = await analyzeClimbSight(
        climb.video,
        controller.signal,
        report?.details?.heightM ? report.details.heightM * 100 : undefined,
      );
      if (controller.signal.aborted) return;
      if (!updated.routeStill)
        throw Error(
          "Restart the updated movement server on your computer, then try again.",
        );
      await saveClimb(
        climb.video,
        climb.name,
        climb.grade,
        { movement: updated },
        false,
      );
      if (!controller.signal.aborted)
        setClimb({ ...climb, movement: updated, plan: undefined });
    } catch (e) {
      if (!controller.signal.aborted)
        setError(
          e instanceof Error ? e.message : "Could not update this report.",
        );
    } finally {
      if (!controller.signal.aborted) setUpdating(false);
      request.current = null;
    }
  }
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
            <Text style={ui.heading}>Efficiency rating</Text>
            <Text style={[ui.heading, { fontSize: 36 }]}>
              {ratio == null ? "Unrated" : Math.round(100 * ratio) + "%"}
            </Text>
            <Text style={ui.body}>
              {ratio == null
                ? report
                  ? "Too little continuous body movement to score. Keep your hips and whole body in frame from start to finish."
                  : "This report contains hand contacts only. Generate a movement review below to score the clip."
                : section
                  ? `Path directness from ${section.startSec.toFixed(1)} to ${section.endSec.toFixed(1)} s. Other sections had tracking gaps.`
                  : "Whole-clip path directness. The score compares straight-line progress to your highest point with total body travel."}
            </Text>
            <Text style={ui.small}>
              {report
                ? `${report.moves.length} detected moves · ${report.quality} tracking quality · `
                : ""}
              {climb.video.durationSec.toFixed(1)} s
            </Text>
          </Card>
          <Section title="What to improve next" />
          <Card>
            <Text style={ui.heading}>
              {primary
                ? `${climbSightLimbLabel(primary.limb)} · ${primary.startSec.toFixed(1)} s`
                : "Next attempt"}
            </Text>
            <Text style={ui.body}>
              {primary?.suggestion ??
                (report && ratio != null
                  ? "Use the route still to pick an intermediate hand target and a supporting foothold before the next reach. Compare the same section on your next attempt."
                  : "Check that your hands and feet stay visible against the holds. A side-on obstruction or a moving camera can hide a placement.")}
            </Text>
            {primary && <Text style={ui.small}>{primary.observation}</Text>}
            {primary && climb.video.uri && (
              <Button
                compact
                label={`Replay cue at ${primary.startSec.toFixed(1)} s`}
                onPress={() => {
                  setShowReplay(true);
                  seek(primary.startSec);
                }}
              />
            )}
          </Card>
          {cues.length > 1 && (
            <Button
              compact
              variant="secondary"
              label={
                moreCues
                  ? "Hide additional suggestions"
                  : "See more placement suggestions"
              }
              onPress={() => setMoreCues(!moreCues)}
            />
          )}
          {moreCues &&
            cues
              .filter((c) => c !== primary)
              .map((cue) => {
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
                      {climbSightLimbLabel(cue.limb)} ·{" "}
                      {cue.startSec.toFixed(1)}–{cue.endSec.toFixed(1)} s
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
                        onPress={() => {
                          setShowReplay(true);
                          seek(cue.startSec);
                        }}
                      />
                    )}
                  </Card>
                );
              })}
          {showReplay && climb.video.uri && (
            <VideoPreview
              video={climb.video}
              cursor={cursor}
              onSeek={setCursor}
              seekRequest={seekRequest}
              onScrub={seek}
            />
          )}
          {report?.routeStill ? (
            <HeightRouteStill
              wall={report.routeStill}
              id={id}
              saved={climb.plan}
            />
          ) : (
            <Card>
              <Text style={ui.heading}>Route still</Text>
              <Text style={ui.body}>
                Generate the still and height-based plan from the saved video
                once. The result will be available here offline.
              </Text>
              <Button
                label="Generate updated movement review"
                disabled={!climb.video.uri}
                loading={updating}
                onPress={() => void updateLegacy()}
              />
            </Card>
          )}
          <Button
            label={
              showDetails
                ? "Hide tracked movements"
                : "View tracked movements and charts"
            }
            variant="secondary"
            onPress={() => {
              setShowDetails(!showDetails);
              if (!showDetails) setShowReplay(true);
            }}
          />
          {showDetails && (
            <>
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
                    {climb.route?.kind === "custom"
                      ? " · " + climb.route.name
                      : ""}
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
            </>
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
