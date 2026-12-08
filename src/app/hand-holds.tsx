import { useCallback, useEffect, useRef, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  Button,
  Card,
  Field,
  Header,
  Screen,
  Section,
  ToggleRow,
} from "../components/Primitives";
import { MovementTimeline } from "../components/MovementTimeline";
import { ClimbSightFeedback } from "../components/ClimbSightFeedback";
import { VideoPreview } from "../components/VideoPreview";
import { VideoDropZone } from "../components/VideoDropZone";
import { WallRouteEditor } from "../components/WallRouteEditor";
import { useTheme } from "../providers/ThemeProvider";
import { useApp } from "../providers/AppProvider";
import {
  saveClimb,
  readClimb,
  type SavedClimb,
} from "../services/localStorage/movementHistory";
import { selectVideo } from "../services/media";
import {
  HandHoldReport,
  findMatchedHolds,
  matchReportVideo,
  parseHandHoldReport,
} from "../services/videoAnalysis/handHolds";
import {
  analyzeClimbSight,
  analyzeLocalVideo,
  prepareWallVideoFrame,
} from "../services/videoAnalysis/localAnalysis";
import { WallAlignmentError } from "../services/videoAnalysis/localAnalysisRequest";
import type { ClimbSightReport } from "../services/videoAnalysis/climbSight";
import type {
  AnalysisRoute,
  WallReference,
} from "../services/videoAnalysis/wallRoute";
import { VideoInput } from "../types";

export default function HandHoldReview() {
  const { colors, ui } = useTheme();
  const { useDraft } = useLocalSearchParams<{ useDraft?: string }>();
  const { draft } = useApp();
  const [report, setReport] = useState<HandHoldReport | null>(null);
  const [video, setVideo] = useState<VideoInput | null>(() =>
    useDraft === "1" && draft?.video.kind === "local" && draft.video.uri
      ? draft.video
      : null,
  );
  const [climbName, setClimbName] = useState(
    (useDraft === "1" && draft?.routeName.trim()) ||
      video?.name.replace(/\.[^.]+$/, "") ||
      "",
  );
  const [grade, setGrade] = useState(
    useDraft === "1" ? (draft?.grade ?? "") : "",
  );
  const [metadataDirty, setMetadataDirty] = useState(false);
  const [savedId, setSavedId] = useState("");
  const [saveError, setSaveError] = useState("");
  type ReportData = Pick<
    SavedClimb,
    "movement" | "holds" | "weightKg" | "route"
  >;
  const pendingSave = useRef<ReportData>({});
  async function persist(selected: VideoInput, name: string, data: ReportData) {
    pendingSave.current = { ...pendingSave.current, ...data };
    try {
      const id = await saveClimb(
        selected,
        name,
        grade,
        pendingSave.current,
        metadataDirty,
      );
      pendingSave.current = {};
      setSavedId(id);
      setMetadataDirty(false);
      setSaveError("");
      return id;
    } catch {
      setSaveError(
        "Could not save this analysis on your device. Free some space and retry.",
      );
    }
  }
  const [climbSight, setClimbSight] = useState<ClimbSightReport | null>(null);
  const [climbSightError, setClimbSightError] = useState("");
  const [runningClimbSight, setRunningClimbSight] = useState(false);
  const [multiPerson, setMultiPerson] = useState(false);
  const [heightInput, setHeightInput] = useState("");
  const [weightInput, setWeightInput] = useState("");
  const heightCm = Number(heightInput.trim().replace(",", "."));
  const weight = Number(weightInput.trim().replace(",", "."));
  const weightKg = Number.isFinite(weight) && weight > 0 ? weight : undefined;
  const [cursor, setCursor] = useState(0);
  const [seekRequest, setSeekRequest] = useState<{ seconds: number }>();
  const [text, setText] = useState("");
  const [importing, setImporting] = useState(false);
  const [manual, setManual] = useState(false);
  const [route, setRoute] = useState<AnalysisRoute | null>(null);
  const [busy, setBusy] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [alignmentFailed, setAlignmentFailed] = useState(false);
  const [frameReference, setFrameReference] = useState<{
    wall: WallReference;
    name: string;
  }>();
  const [preparingFrame, setPreparingFrame] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [reviewedFinish, setReviewedFinish] = useState<number>();
  const request = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      request.current?.abort();
    },
    [],
  );

  const resetPlayback = () => {
    setCursor(0);
    setSeekRequest({ seconds: 0 });
    setConfirmed(false);
    setReviewedFinish(undefined);
  };

  const activateReport = (value: unknown) => {
    const parsed = parseHandHoldReport(value);
    setReport(parsed);
    setError("");
    setImporting(false);
    resetPlayback();
  };

  const importReport = () => {
    try {
      if (text.length > 600000) throw new Error("This report is too large.");
      activateReport(JSON.parse(text));
      setText("");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not read the report.",
      );
    }
  };

  const runAnalysis = async (selected: VideoInput, selectedRoute = route) => {
    if (request.current || !selectedRoute) return;
    const controller = new AbortController();
    request.current = controller;
    setRunning(true);
    setError("");
    setAlignmentFailed(false);
    setReport(null);
    try {
      const result = await analyzeLocalVideo(
        selected,
        controller.signal,
        selectedRoute,
      );
      if (!controller.signal.aborted) {
        const finishHoldId =
          result.finishHoldId ??
          (selectedRoute.kind === "custom"
            ? `H${selectedRoute.finishIndex + 1}`
            : undefined);
        const holds = { ...result, finishHoldId };
        activateReport(holds);
        const id = await persist(
          selected,
          selected.uri === video?.uri
            ? climbName
            : selected.name.replace(/\.[^.]+$/, ""),
          { holds, route: selectedRoute },
        );
        if (id && !controller.signal.aborted)
          router.push({ pathname: "/movement/[id]", params: { id } });
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        setAlignmentFailed(cause instanceof WallAlignmentError);
        setError(
          cause instanceof Error
            ? cause.message
            : "Video analysis could not finish.",
        );
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setRunning(false);
      }
    }
  };

  const prepareVideoReference = async () => {
    if (request.current || !video) return;
    const controller = new AbortController();
    request.current = controller;
    setPreparingFrame(true);
    setError("");
    try {
      const wall = await prepareWallVideoFrame(video, controller.signal);
      if (controller.signal.aborted) return;
      setFrameReference({ wall, name: `${video.name} · video frame` });
      setRoute(null);
      setAlignmentFailed(false);
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(
          cause instanceof Error
            ? cause.message
            : "Could not prepare a frame from this video.",
        );
      }
    } finally {
      if (request.current === controller) request.current = null;
      if (!controller.signal.aborted) setPreparingFrame(false);
    }
  };

  const acceptVideo = (selected: VideoInput) => {
    if (request.current) return;
    setVideo(selected);
    setClimbName(selected.name.replace(/\.[^.]+$/, ""));
    setSavedId("");
    setSaveError("");
    pendingSave.current = {};
    setClimbSight(null);
    setClimbSightError("");
    resetPlayback();
    if (!manual) void runAnalysis(selected);
  };

  const runClimbSight = async () => {
    if (request.current || !video) return;
    const height = heightInput.trim() ? heightCm : undefined;
    if (height !== undefined && !(height >= 80 && height <= 250)) {
      setClimbSightError(
        "Enter a height between 80 and 250 cm, or leave it blank.",
      );
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setClimbSight(null);
    setRunningClimbSight(true);
    setClimbSightError("");
    try {
      const key = video.localFileName || video.webVideoKey;
      const prior = key ? (await readClimb(key))?.movement : null;
      if (controller.signal.aborted) return;
      const result =
        prior?.routeStill &&
        prior.multiPerson === multiPerson &&
        (prior.details?.heightM ?? null) ===
          (height === undefined ? null : height / 100)
          ? prior
          : await analyzeClimbSight(
              video,
              controller.signal,
              height,
              multiPerson,
            );
      if (!controller.signal.aborted) {
        setClimbSight(result);
        const id = await persist(video, climbName, {
          movement: result,
          weightKg,
        });
        if (id && !controller.signal.aborted)
          router.push({ pathname: "/movement/[id]", params: { id } });
      }
    } catch (cause) {
      if (!controller.signal.aborted)
        setClimbSightError(
          cause instanceof Error
            ? cause.message
            : "Movement analysis could not finish this video.",
        );
    } finally {
      if (request.current === controller) {
        request.current = null;
        setRunningClimbSight(false);
      }
    }
  };

  const chooseVideo = async () => {
    setBusy(true);
    setError("");
    try {
      const selected = await selectVideo(false);
      if (selected) acceptVideo(selected);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not select the video.",
      );
    } finally {
      setBusy(false);
    }
  };

  const seekTo = useCallback((seconds: number) => {
    setCursor(seconds);
    setSeekRequest({ seconds });
  }, []);

  const configureRoute = (chosen: AnalysisRoute | null) => {
    setRoute(chosen);
    setReport(null);
    setError("");
    setAlignmentFailed(false);
    setFrameReference(undefined);
    resetPlayback();
    if (video && chosen) void runAnalysis(video, chosen);
  };
  const canChooseVideo = manual || route !== null;
  const match = report && video ? matchReportVideo(report, video) : null;
  const playbackReady =
    match === "match" || (match === "confirm-name" && confirmed);
  const holdLabel = (holdId: string) =>
    holdId === report?.finishHoldId ? "Finish" : holdId;
  const matchedHolds = findMatchedHolds(report?.events ?? []);
  const finish = matchedHolds.find(
    (match) => match.holdId === report?.finishHoldId,
  );
  const latestFinishContact = report?.finishHoldId
    ? report.events.findLast((event) => event.holdId === report.finishHoldId)
    : undefined;
  const finishTime = finish?.startSec ?? reviewedFinish;
  const reviewTime =
    latestFinishContact?.startSec ?? report?.events.at(-1)?.endSec ?? 0;
  const movements = (report?.events ?? []).map((event) => ({
    kind: "hand-hold" as const,
    id: `${event.hand}-${event.startSec}`,
    tSec: event.startSec,
    endSec: event.endSec,
    label: `${event.hand === "L" ? "Left hand" : "Right hand"} → ${holdLabel(event.holdId)}`,
  }));

  return (
    <Screen>
      <Header
        title="Climb Analysis"
        subtitle="Review limb movements and tracked handholds on the same climb."
      />
      <Button
        label="Back to Analyze"
        variant="secondary"
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace("/(tabs)/analyze")
        }
      />
      {video && (
        <Card>
          <Section title="Movement analysis" />
          <Text style={ui.small}>Selected video: {video.name}</Text>
          <Field
            label="Climb name"
            value={climbName}
            editable={!running && !runningClimbSight}
            onChange={(v) => {
              setClimbName(v);
              setMetadataDirty(true);
            }}
            placeholder="Name this climb"
          />
          <Field
            label="Climb grade"
            value={grade}
            editable={!running && !runningClimbSight}
            onChange={(v) => {
              setGrade(v);
              setMetadataDirty(true);
            }}
            placeholder="Optional"
            maxLength={12}
          />
          {savedId && !saveError && !running && !runningClimbSight && (
            <>
              <Text style={ui.small}>Saved on this device in Sessions.</Text>
              {metadataDirty && (
                <Button
                  label="Save climb details"
                  onPress={() => void persist(video, climbName, {})}
                />
              )}
              <Button
                label="Move on to movement analysis"
                onPress={async () => {
                  const id = metadataDirty
                    ? await persist(video, climbName, {})
                    : savedId;
                  if (id)
                    router.push({ pathname: "/movement/[id]", params: { id } });
                }}
              />
            </>
          )}
          {saveError && (
            <>
              <Text accessibilityRole="alert" style={ui.body}>
                {saveError}
              </Text>
              <Button
                label="Retry saving"
                disabled={running || runningClimbSight}
                onPress={() =>
                  void persist(video, climbName, pendingSave.current)
                }
              />
            </>
          )}
          <View style={ui.row}>
            <View style={{ flex: 1 }}>
              <Field
                label="Height (cm)"
                value={heightInput}
                onChange={setHeightInput}
                placeholder="Optional"
                maxLength={7}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Weight (kg)"
                value={weightInput}
                onChange={setWeightInput}
                placeholder="Optional"
                maxLength={7}
              />
            </View>
          </View>
          <ToggleRow
            title="Multiple people visible"
            subtitle="Enable climber selection when other people are in frame. Single-climber tracking is faster."
            value={multiPerson}
            onChange={setMultiPerson}
            disabled={runningClimbSight}
          />
          <Text style={ui.small}>
            Analyze movement sends this clip to the analyzer on your computer.
            Height scales distances and speeds. Weight is used for the calorie
            estimate.
          </Text>
          <Button
            label={
              runningClimbSight
                ? "Analyzing movements…"
                : climbSight
                  ? "Open movement review"
                  : "Analyze movement"
            }
            loading={runningClimbSight}
            disabled={busy || running || preparingFrame}
            onPress={() => void runClimbSight()}
          />
          {runningClimbSight && (
            <Button
              label="Cancel movement analysis"
              variant="secondary"
              onPress={() => {
                request.current?.abort();
                request.current = null;
                setRunningClimbSight(false);
              }}
            />
          )}
          {climbSightError ? (
            <Text
              accessibilityRole="alert"
              style={[ui.small, { color: colors.red }]}
            >
              {climbSightError}
            </Text>
          ) : null}
          {!route && !manual && !frameReference && (
            <Button
              label="Mark holds on a video frame"
              variant="secondary"
              loading={preparingFrame}
              disabled={runningClimbSight}
              onPress={() => void prepareVideoReference()}
            />
          )}
        </Card>
      )}
      {video && (climbSight || !report || playbackReady) && (
        <VideoPreview
          key={video.uri}
          video={video}
          cursor={cursor}
          onSeek={setCursor}
          seekRequest={seekRequest}
          onScrub={seekTo}
        />
      )}
      {climbSight && (
        <Card>
          <ClimbSightFeedback
            report={climbSight}
            handContacts={playbackReady ? report?.events.length : undefined}
            weightKg={weightKg}
            cursor={cursor}
            onSeek={seekTo}
          />
        </Card>
      )}
      <Card>
        {!manual && !route && (
          <WallRouteEditor
            key={frameReference?.wall.id ?? "wall-photo"}
            initialReference={frameReference}
            onConfirm={configureRoute}
            onDemo={() => configureRoute({ kind: "demo" })}
          />
        )}
        {!manual && route && (
          <>
            <Section title="2. Analyze your climb" />
            <Text style={ui.body}>
              {route.kind === "custom"
                ? `${route.name} · ${route.points.length} confirmed handholds`
                : "Demo reference · Route 4 black holds"}
            </Text>
            <Text style={ui.small}>
              Choose a climb filmed on this wall. Analysis starts automatically.
            </Text>
            <Button
              label="Change wall photo or route"
              variant="ghost"
              compact
              disabled={busy || running || preparingFrame || runningClimbSight}
              onPress={() => configureRoute(null)}
            />
          </>
        )}
        {canChooseVideo && (
          <>
            <VideoDropZone
              disabled={busy || running || preparingFrame || runningClimbSight}
              onVideo={acceptVideo}
              onError={setError}
            />
            <Button
              label={
                video ? "Choose a different video" : "Choose a climbing video"
              }
              loading={busy}
              disabled={running || preparingFrame || runningClimbSight}
              onPress={() => void chooseVideo()}
            />
          </>
        )}
        {running && (
          <>
            <Text accessibilityLiveRegion="polite" style={ui.body}>
              Analyzing hand holds… This can take a few minutes.
            </Text>
            <Button
              label="Cancel analysis"
              variant="secondary"
              onPress={() => {
                request.current?.abort();
                request.current = null;
                setRunning(false);
              }}
            />
          </>
        )}
        {!manual &&
          route &&
          !running &&
          !preparingFrame &&
          !runningClimbSight &&
          video &&
          !report && (
            <Button
              label="Analyze this video"
              variant="secondary"
              onPress={() => void runAnalysis(video)}
            />
          )}
        <Button
          label={
            manual ? "Return to automatic analysis" : "Use an existing report"
          }
          variant="ghost"
          disabled={running || busy || preparingFrame || runningClimbSight}
          onPress={() => {
            setManual(!manual);
            setImporting(false);
            setReport(null);
            setError("");
            setAlignmentFailed(false);
            resetPlayback();
          }}
        />
        {manual && (
          <>
            <Button
              label={importing ? "Hide report import" : "Paste a report"}
              variant="secondary"
              onPress={() => {
                setImporting(!importing);
                setError("");
              }}
            />
          </>
        )}
        {importing && (
          <>
            <TextInput
              accessibilityLabel="Hand-hold report JSON"
              value={text}
              onChangeText={setText}
              multiline
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="Paste the JSON exported by the Python analyzer"
              placeholderTextColor={colors.muted}
              style={[
                ui.body,
                {
                  minHeight: 105,
                  padding: 8,
                  borderWidth: 1,
                  borderColor: colors.line,
                  borderRadius: 8,
                  textAlignVertical: "top",
                },
              ]}
            />
            <Button
              label="Load report"
              disabled={!text.trim()}
              onPress={importReport}
            />
          </>
        )}
        {report && (
          <Text style={ui.small}>
            Report for {report.videoName} · {report.events.length} candidate
            events
          </Text>
        )}
        {error ? (
          <Text
            accessibilityRole="alert"
            style={[ui.body, { color: colors.red }]}
          >
            {error}
          </Text>
        ) : null}
        {!manual && video && alignmentFailed && (
          <Button
            label={
              preparingFrame
                ? "Preparing reference frame…"
                : "Use a frame from this video"
            }
            variant="secondary"
            loading={preparingFrame}
            disabled={busy || runningClimbSight}
            onPress={() => void prepareVideoReference()}
          />
        )}
        {match === "duration-mismatch" && (
          <Text
            accessibilityRole="alert"
            style={[ui.body, { color: colors.red }]}
          >
            The clip duration differs from the report. Choose the original,
            untrimmed video.
          </Text>
        )}
        {match === "confirm-name" && !confirmed && (
          <>
            <Text style={ui.body}>
              The file name differs from the report. Confirm this is the
              original clip before pairing it.
            </Text>
            <Button
              label="Use this video"
              variant="secondary"
              onPress={() => setConfirmed(true)}
            />
          </>
        )}
      </Card>
      {report && (
        <Card>
          <Section title="Video feedback" />
          {finishTime !== undefined && (
            <Button
              label={`Finish reached · ${finishTime.toFixed(2)} s${finish ? "" : " · manually confirmed"}`}
              compact
              disabled={!playbackReady}
              onPress={() => seekTo(finishTime)}
            />
          )}
          {report.finishHoldId && finishTime === undefined && (
            <>
              <Text style={ui.small}>
                {latestFinishContact
                  ? "A hand was detected on the finish. Review whether both hands matched."
                  : "No hand was reliably detected on the marked finish. Review the video to verify it."}
              </Text>
              <Button
                label="Review finish"
                variant="secondary"
                compact
                disabled={!playbackReady}
                onPress={() => seekTo(reviewTime)}
              />
              {playbackReady && (
                <Button
                  label="Confirm finish at current frame"
                  variant="ghost"
                  compact
                  onPress={() =>
                    setReviewedFinish(
                      Math.min(report.videoDurationSec, Math.max(0, cursor)),
                    )
                  }
                />
              )}
            </>
          )}
          {reviewedFinish !== undefined && (
            <Button
              label="Undo finish confirmation"
              variant="ghost"
              compact
              onPress={() => setReviewedFinish(undefined)}
            />
          )}
          {matchedHolds
            .filter((match) => match.holdId !== report.finishHoldId)
            .slice(-4)
            .map((match) => (
              <Button
                key={`${match.holdId}-${match.startSec}`}
                label={`Both hands → ${match.holdId} · ${match.startSec.toFixed(2)} s`}
                compact
                variant="secondary"
                disabled={!playbackReady}
                onPress={() => seekTo(match.startSec)}
              />
            ))}
          {report.events[0]?.startSec > 1.5 && (
            <Text style={ui.small}>
              The model found no reliable starting hold before{" "}
              {report.events[0].startSec.toFixed(1)} s. Review the video to
              verify the start.
            </Text>
          )}
          <Section title="Hand-hold timeline" />
          <Text style={ui.small}>
            {playbackReady
              ? "Tap an event to jump to that time."
              : "Pair the original video to enable playback."}{" "}
            Events are model predictions and may miss obscured hands.
          </Text>
          {movements.length ? (
            <View style={{ gap: 8 }}>
              <MovementTimeline
                movements={movements}
                marker={cursor}
                onSelect={seekTo}
                seekEnabled={playbackReady}
              />
            </View>
          ) : (
            <Text style={ui.body}>
              The model did not find any stable hand-hold candidates in this
              clip.
            </Text>
          )}
        </Card>
      )}
    </Screen>
  );
}
