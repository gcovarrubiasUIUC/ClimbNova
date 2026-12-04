import { useEffect, useRef, useState } from "react";
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from "react-native";
import Svg, { Circle, G, Line, Text as SvgText } from "react-native-svg";
import { useTheme } from "../providers/ThemeProvider";
import { selectWallPhoto } from "../services/media/selectWallPhoto";
import { prepareWallPhoto } from "../services/videoAnalysis/localAnalysis";
import {
  buildRoutePreview,
  limbNames,
  limbs,
  readyPose,
  samePoint,
  uniquePoints,
  type Limb,
  type Pose,
  type RoutePreview,
} from "../services/videoAnalysis/routePreview";
import {
  routeColors,
  wallPointLimit,
  type AnalysisRoute,
  type RouteColor,
  type WallPoint,
  type WallReference,
} from "../services/videoAnalysis/wallRoute";
import { Button, Section } from "./Primitives";

type CustomRoute = Extract<AnalysisRoute, { kind: "custom" }>;
type Mark = Limb | "Finish" | "Handholds" | "Footholds";
const marks: Mark[] = [...limbs, "Finish", "Handholds", "Footholds"];
const limbLabels: Record<Limb, string> = {
  LH: "LH · Left hand",
  RH: "RH · Right hand",
  LF: "LF · Left foot",
  RF: "RF · Right foot",
};
const limbColor: Record<Limb, string> = {
  LH: "#075985",
  RH: "#1d4ed8",
  LF: "#047857",
  RF: "#166534",
};
const maxIntermediate = wallPointLimit - 3;
const tapRadius = 16;
const doubleTapMs = 450;

export function WallRouteEditor({
  onConfirm,
  onDemo,
  initialReference,
}: {
  onConfirm: (route: CustomRoute) => void;
  onDemo: () => void;
  initialReference?: { wall: WallReference; name: string };
}) {
  const { colors, ui } = useTheme();
  const [wall, setWall] = useState<WallReference | null>(
    initialReference?.wall ?? null,
  );
  const [name, setName] = useState(initialReference?.name ?? "");
  const [color, setColor] = useState<RouteColor>();
  const [added, setAdded] = useState<WallPoint[]>([]);
  const [excluded, setExcluded] = useState<WallPoint[]>([]);
  const [footholds, setFootholds] = useState<WallPoint[]>([]);
  const [start, setStart] = useState<Partial<Pose>>({});
  const [finish, setFinish] = useState<WallPoint>();
  const [active, setActive] = useState<Mark>("Handholds");
  const [preview, setPreview] = useState<RoutePreview | null>(null);
  const [step, setStep] = useState(0);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const lastTap = useRef<{ x: number; y: number; time: number } | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const candidates =
    wall && color ? wall.suggestions[color].slice(0, maxIntermediate) : [];
  const suggested = candidates.filter(
    (point) => !excluded.some((removed) => samePoint(point, removed)),
  );
  const contacts = Object.values(start);
  const anchors = finish ? [...contacts, finish] : contacts;
  const pose = readyPose(start);
  const editingHolds = active === "Handholds" || active === "Footholds";
  const doubleTap =
    Platform.OS === "web" ? "Double-click or double-tap" : "Double-tap";
  const moved = preview?.moves[step - 1];
  const displayPose = moved?.pose ?? start;
  const visibleLimbs = moved ? [moved.limb] : limbs;
  const intermediates = uniquePoints([...suggested, ...added]).filter(
    (point) => !anchors.some((anchor) => samePoint(point, anchor)),
  );
  const validFinish = Boolean(
    pose &&
    finish &&
    !samePoint(pose.LH, finish) &&
    !samePoint(pose.RH, finish),
  );

  const clearPreview = () => {
    setPreview(null);
    setStep(0);
    setError("");
  };

  const pickPhoto = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    const controller = new AbortController();
    request.current = controller;
    let release: (() => void) | undefined;
    try {
      const photo = await selectWallPhoto(controller.signal);
      release = photo?.release;
      if (!photo || controller.signal.aborted) return;
      const result = await prepareWallPhoto(
        photo.uri,
        photo.name,
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setWall(result);
        setName(photo.name);
        setColor(undefined);
        setAdded([]);
        setExcluded([]);
        setFootholds([]);
        setStart({});
        setFinish(undefined);
        setActive("Handholds");
        lastTap.current = null;
        clearPreview();
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(
          cause instanceof Error
            ? cause.message
            : "Could not prepare the wall photo.",
        );
      }
    } finally {
      release?.();
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  };

  const markPoint = (locationX: number, locationY: number, time: number) => {
    if (
      !size.width ||
      !size.height ||
      !Number.isFinite(locationX) ||
      !Number.isFinite(locationY)
    )
      return;
    const x = Math.max(0, Math.min(1, locationX / size.width));
    const y = Math.max(0, Math.min(1, locationY / size.height));
    const distance = (point: WallPoint) =>
      Math.hypot((point[0] - x) * size.width, (point[1] - y) * size.height);
    const nearby = [...anchors, ...footholds, ...added, ...candidates]
      .map((point) => ({ point, distance: distance(point) }))
      .sort((a, b) => a.distance - b.distance)[0];
    const point: WallPoint =
      nearby && nearby.distance < tapRadius
        ? nearby.point
        : [Number(x.toFixed(4)), Number(y.toFixed(4)), 0.029];
    if (editingHolds) {
      const previous = lastTap.current;
      if (
        !previous ||
        time - previous.time > doubleTapMs ||
        Math.hypot(locationX - previous.x, locationY - previous.y) > tapRadius
      ) {
        lastTap.current = { x: locationX, y: locationY, time };
        return;
      }
      lastTap.current = null;
      if (anchors.some((anchor) => samePoint(point, anchor))) {
        setError(
          "Select its LH, RH, LF, RF, or Finish button to move that marker.",
        );
        return;
      }
      clearPreview();
      if (active === "Footholds") {
        const remaining = footholds.filter((foot) => !samePoint(foot, point));
        if (remaining.length < footholds.length) setFootholds(remaining);
        else if (footholds.length < wallPointLimit)
          setFootholds([...footholds, point]);
        else setError("Remove a foothold before adding another one.");
        return;
      }
      const wasExcluded = excluded.some((removed) => samePoint(removed, point));
      if (added.some((manual) => samePoint(manual, point))) {
        setAdded(added.filter((manual) => !samePoint(manual, point)));
      } else if (suggested.some((candidate) => samePoint(candidate, point))) {
        setExcluded([...excluded, point]);
      } else if (suggested.length + added.length >= maxIntermediate) {
        setError("Remove an existing hold before adding another one.");
      } else if (wasExcluded) {
        setExcluded(excluded.filter((removed) => !samePoint(removed, point)));
      } else {
        setAdded([...added, point]);
      }
      return;
    }

    clearPreview();
    if (active === "Finish") {
      setFinish(point);
      setActive("Handholds");
    } else {
      setStart({ ...start, [active]: point });
      setActive(marks[marks.indexOf(active) + 1]);
    }
  };

  const markPhoto = (event: GestureResponderEvent) => {
    if (Platform.OS === "web") {
      const mouse = event.nativeEvent as unknown as MouseEvent;
      const frame = (
        event.currentTarget as unknown as HTMLElement
      ).getBoundingClientRect();
      markPoint(
        mouse.clientX - frame.left,
        mouse.clientY - frame.top,
        event.timeStamp,
      );
    } else {
      markPoint(
        event.nativeEvent.locationX,
        event.nativeEvent.locationY,
        event.timeStamp,
      );
    }
  };

  const previewRoute = () => {
    if (!wall || !pose || !finish) return;
    const next = buildRoutePreview(
      pose,
      finish,
      intermediates,
      wall.width / wall.height,
      footholds,
    );
    if (!next) {
      setError(
        "No sequence fits the current reach limits. Add a missing handhold or foothold, or check the start and finish.",
      );
      return;
    }
    setPreview(next);
    setStep(0);
    setError("");
  };

  const confirmRoute = () => {
    if (!wall || !pose || !finish || !validFinish) return;
    const handholds = uniquePoints([
      pose.LH,
      pose.RH,
      finish,
      ...intermediates,
    ]);
    onConfirm({
      kind: "custom",
      referenceId: wall.id,
      points: handholds,
      finishIndex: handholds.findIndex((point) => samePoint(point, finish)),
      name: `${name}${color ? ` · ${color} holds` : ""}`,
    });
  };

  return (
    <>
      <Section title="1. Plan your route" />
      <Text style={ui.body}>
        {initialReference && name === initialReference.name
          ? "This frame comes from your selected video. Select the hold color and mark the route on this frame to continue."
          : "Choose a wall photo and a hold color. Review the suggested holds, then mark the four starting contacts and the finish."}
      </Text>
      <Button
        label={wall ? "Choose a different wall photo" : "Choose a wall photo"}
        loading={busy}
        onPress={() => void pickPhoto()}
      />
      {busy && (
        <Text accessibilityLiveRegion="polite" style={ui.small}>
          Preparing wall photo…
        </Text>
      )}
      {wall && (
        <>
          <Text style={ui.small}>Wall reference: {name}</Text>
          <View style={styles.buttons}>
            {routeColors.map((choice) => (
              <Button
                key={choice}
                label={choice[0].toUpperCase() + choice.slice(1)}
                variant={choice === color ? "primary" : "secondary"}
                disabled={busy}
                compact
                onPress={() => {
                  if (choice === color) return;
                  setColor(choice);
                  setAdded([]);
                  setExcluded([]);
                  setFootholds([]);
                  lastTap.current = null;
                  clearPreview();
                }}
              />
            ))}
          </View>
          {color && (
            <Text style={ui.small}>
              {suggested.length} suggested {color} holds
              {added.length > 0 ? ` · ${added.length} added` : ""}
            </Text>
          )}
          <View style={styles.buttons}>
            {marks.map((mark) => {
              const label =
                mark === "Finish"
                  ? "Finish"
                  : mark === "Handholds"
                    ? "Edit holds"
                    : mark === "Footholds"
                      ? "Edit footholds"
                      : limbLabels[mark];
              const placed =
                mark === "Finish"
                  ? Boolean(finish)
                  : mark !== "Handholds" &&
                    mark !== "Footholds" &&
                    Boolean(start[mark]);
              return (
                <Button
                  key={mark}
                  label={placed && mark !== "Handholds" ? `${label} ✓` : label}
                  variant={active === mark ? "primary" : "secondary"}
                  compact
                  disabled={busy}
                  onPress={() => {
                    setActive(mark);
                    lastTap.current = null;
                    clearPreview();
                  }}
                />
              );
            })}
          </View>
          <Text style={ui.small}>
            {active === "Handholds"
              ? `${doubleTap} to add or remove a handhold. Select LH to mark the starting position.`
              : active === "Footholds"
                ? `${doubleTap} to add or remove an optional foothold for the preview.`
                : `Tap the ${active === "Finish" ? "finish hold" : `${limbNames[active].toLowerCase()} starting hold`}.${active === "RH" ? " Both hands may share a hold." : ""}`}
          </Text>
          <Button
            label="Preview estimated moves"
            variant="secondary"
            disabled={busy || !validFinish}
            onPress={previewRoute}
          />
          {preview && (
            <>
              <Text style={ui.body}>
                {preview.moves.length} suggested moves to reach the finish ·{" "}
                {preview.moves.filter((move) => move.limb.endsWith("H")).length}{" "}
                hands,{" "}
                {preview.moves.filter((move) => move.limb.endsWith("F")).length}{" "}
                feet
              </Text>
              <Text style={ui.small}>
                Estimated from the photo · LH → RH → LF → RF
              </Text>
              {moved && moved.staying.length > 0 && (
                <Text style={ui.small}>
                  {moved.staying.join(", ")}{" "}
                  {moved.staying.length === 1 ? "stays" : "stay"} in place
                  before this move.
                </Text>
              )}
              <Text accessibilityLiveRegion="polite" style={ui.body}>
                {moved
                  ? `Step ${step} of ${preview.moves.length} · ${limbNames[moved.limb]} moves`
                  : "Step 0 · Starting position"}
              </Text>
              <View style={styles.buttons}>
                <Button
                  label="Previous step"
                  compact
                  variant="secondary"
                  disabled={step === 0}
                  onPress={() => setStep(step - 1)}
                />
                <Button
                  label="Next step"
                  compact
                  variant="secondary"
                  disabled={step === preview.moves.length}
                  onPress={() => setStep(step + 1)}
                />
              </View>
            </>
          )}
          <Pressable
            testID="wall-photo-map"
            accessibilityRole="button"
            accessibilityLabel={
              editingHolds
                ? "Wall photo. Double-tap to add or remove a hold."
                : "Wall photo. Tap to place the selected contact."
            }
            onLayout={(event) => setSize(event.nativeEvent.layout)}
            onPress={markPhoto}
            disabled={busy}
            style={{
              width: "100%",
              maxWidth: 680,
              aspectRatio: wall.width / wall.height,
              backgroundColor: colors.raised,
              borderRadius: 10,
              overflow: "hidden",
              ...(Platform.OS === "web" ? { touchAction: "manipulation" } : {}),
            }}
          >
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Image
                source={{ uri: wall.preview }}
                style={StyleSheet.absoluteFill}
                resizeMode="stretch"
              />
              <Svg
                style={StyleSheet.absoluteFill}
                width="100%"
                height="100%"
                viewBox={`0 0 ${wall.width} ${wall.height}`}
              >
                {suggested.map(([x, y], index) => (
                  <Circle
                    key={`candidate-${index}`}
                    cx={x * wall.width}
                    cy={y * wall.height}
                    r="11"
                    fill="none"
                    stroke="#facc15"
                    strokeWidth="4"
                  />
                ))}
                {added.map(([x, y], index) => (
                  <Circle
                    key={`point-${index}`}
                    cx={x * wall.width}
                    cy={y * wall.height}
                    r="15"
                    fill="none"
                    stroke="#0ea5e9"
                    strokeWidth="5"
                  />
                ))}
                {footholds.map(([x, y], index) => (
                  <Circle
                    key={`foot-${index}`}
                    cx={x * wall.width}
                    cy={y * wall.height}
                    r="16"
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="5"
                    strokeDasharray="7,4"
                  />
                ))}
                {finish && (
                  <Circle
                    cx={finish[0] * wall.width}
                    cy={finish[1] * wall.height}
                    r="25"
                    fill="none"
                    stroke="#f97316"
                    strokeWidth="6"
                  />
                )}
                {moved && (
                  <G>
                    <Line
                      x1={moved.from[0] * wall.width}
                      y1={moved.from[1] * wall.height}
                      x2={moved.to[0] * wall.width}
                      y2={moved.to[1] * wall.height}
                      stroke="white"
                      strokeWidth="6"
                      strokeDasharray="12,8"
                    />
                    <Circle
                      cx={moved.from[0] * wall.width}
                      cy={moved.from[1] * wall.height}
                      r="9"
                      fill="none"
                      stroke="white"
                      strokeWidth="3"
                    />
                  </G>
                )}
                {visibleLimbs.map((limb) => {
                  const point = displayPose[limb];
                  if (!point) return null;
                  const x = point[0] * wall.width;
                  const y = point[1] * wall.height;
                  const side = limb.startsWith("L") ? -1 : 1;
                  const heightOffset = limb.endsWith("F") ? 19 : -19;
                  const labelX = Math.max(
                    25,
                    Math.min(wall.width - 25, x + 24 * side),
                  );
                  const labelY = Math.max(
                    25,
                    Math.min(wall.height - 25, y + heightOffset),
                  );
                  return (
                    <G key={limb}>
                      <Line
                        x1={x}
                        y1={y}
                        x2={labelX}
                        y2={labelY}
                        stroke="white"
                        strokeWidth="2.5"
                      />
                      <Circle
                        cx={labelX}
                        cy={labelY}
                        r="20"
                        fill={limbColor[limb]}
                        stroke={moved?.limb === limb ? "#facc15" : "white"}
                        strokeWidth={moved?.limb === limb ? 5 : 2.5}
                      />
                      <SvgText
                        x={labelX}
                        y={labelY + 6}
                        fill="white"
                        fontSize="17"
                        fontWeight="700"
                        textAnchor="middle"
                      >
                        {limb}
                      </SvgText>
                    </G>
                  );
                })}
              </Svg>
            </View>
          </Pressable>
          <Button
            label="Confirm route and continue"
            disabled={busy || !validFinish}
            onPress={confirmRoute}
          />
        </>
      )}
      {error ? (
        <Text
          accessibilityRole="alert"
          style={[ui.body, { color: colors.red }]}
        >
          {error}
        </Text>
      ) : null}
      <Button
        label="Use the Route 4 demo"
        variant="ghost"
        compact
        disabled={busy}
        onPress={onDemo}
      />
    </>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
});
