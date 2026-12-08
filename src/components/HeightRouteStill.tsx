import { useMemo, useState } from "react";
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from "react-native";
import Svg, { Circle, Line, Text as SvgText } from "react-native-svg";
import { Button, Card, Field } from "./Primitives";
import { useTheme } from "../providers/ThemeProvider";
import {
  initialRoute,
  planReaches,
  type WallStill,
  type PlanSettings,
} from "../services/videoAnalysis/heightRoute";
import { savePlan } from "../services/localStorage/movementHistory";

const tools = ["Start", "Finish", "Handhold", "Foothold", "Remove"] as const;
type Tool = (typeof tools)[number];
export function HeightRouteStill({
  wall,
  id,
  saved,
}: {
  wall: WallStill;
  id: string;
  saved?: PlanSettings;
}) {
  const { ui } = useTheme();
  const [settings, setSettings] = useState(
    () => saved ?? initialRoute(wall, wall.calibrationCm),
  );
  const [heightText, setHeightText] = useState(String(settings.heightCm));
  const [edit, setEdit] = useState(false),
    [tool, setTool] = useState<Tool>("Start");
  const [message, setMessage] = useState(""),
    [selected, setSelected] = useState(0);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const height = Number(heightText.trim().replace(",", "."));
  const valid = height >= 80 && height <= 250;
  const plan = useMemo(
    () => (valid ? planReaches(wall, { ...settings, heightCm: height }) : []),
    [settings, wall, valid, height],
  );
  const current = plan[Math.min(selected, plan.length - 1)];
  const aspect = wall.width / wall.height,
    w = 400,
    h = w / aspect;
  const { holds, start, finish } = settings;
  const footIndex = current?.foot;
  const sharedFoot =
    footIndex != null &&
    (footIndex === start || plan.some((s) => s.to === footIndex))
      ? holds[footIndex]
      : undefined;
  const footX = sharedFoot
    ? Math.max(9, Math.min(w - 9, sharedFoot.x * w + 11))
    : 0;
  const footY = sharedFoot
    ? Math.max(9, Math.min(h - 9, sharedFoot.y * h - 10))
    : 0;
  function change(next: PlanSettings) {
    setSettings(next);
    setSelected(0);
    setMessage("");
  }
  function tap(e: GestureResponderEvent) {
    if (!edit || !size.width) return;
    let x = e.nativeEvent.locationX / size.width,
      y = e.nativeEvent.locationY / size.height;
    if (Platform.OS === "web") {
      const box = (
        e.currentTarget as unknown as HTMLElement
      ).getBoundingClientRect();
      const mouse = e.nativeEvent as unknown as MouseEvent;
      x = (mouse.clientX - box.left) / box.width;
      y = (mouse.clientY - box.top) / box.height;
    }
    if (!Number.isFinite(x + y)) return;
    x = Math.max(0, Math.min(1, x));
    y = Math.max(0, Math.min(1, y));
    const distances = holds.map((p) =>
      Math.hypot((p.x - x) * size.width, (p.y - y) * size.height),
    );
    const nearest = Math.min(...distances);
    let i = nearest <= 16 ? distances.indexOf(nearest) : -1;
    if (tool === "Remove") {
      if (i < 0) return;
      const shift = (index: number) =>
        index === i ? -1 : index > i ? index - 1 : index;
      change({
        ...settings,
        holds: holds.filter((_, j) => j !== i),
        start: shift(start),
        finish: shift(finish),
      });
      return;
    }
    const next = [...holds];
    const kind = tool === "Foothold" ? "foot" : "hand";
    if (i < 0) {
      if (next.length >= 48) {
        setMessage("Remove a marker before adding another.");
        return;
      }
      i = next.length;
      next.push({ x, y, kind });
    } else if (next[i].kind !== kind) {
      next[i] = { ...next[i], kind: "both" };
    }
    change({
      ...settings,
      holds: next,
      start: tool === "Start" ? i : start,
      finish: tool === "Finish" ? i : finish,
    });
  }
  return (
    <Card>
      <Text style={ui.heading}>
        Suggested route for {valid ? height + " cm" : "your height"}
      </Text>
      <Text style={ui.small}>
        Numbers show hand targets in order. Green F marks the suggested foothold
        for the selected reach. S marks the start.
      </Text>
      <Pressable
        accessibilityLabel="Wall route still"
        disabled={!edit}
        onLayout={(e) => setSize(e.nativeEvent.layout)}
        onPress={tap}
        style={{
          width: "100%",
          aspectRatio: aspect,
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Image
            source={{ uri: wall.image }}
            resizeMode="stretch"
            style={StyleSheet.absoluteFill}
          />
          <Svg
            width="100%"
            height="100%"
            viewBox={`0 0 ${w} ${h}`}
            style={StyleSheet.absoluteFill}
          >
            {plan.map((s) => (
              <Line
                key={s.to}
                x1={holds[s.from].x * w}
                y1={holds[s.from].y * h}
                x2={holds[s.to].x * w}
                y2={holds[s.to].y * h}
                stroke={current === s ? "#fff" : "#facc15"}
                strokeDasharray="5,3"
                strokeWidth={3}
              />
            ))}
            {holds.map((p, i) => {
              const foot = current?.foot === i,
                n = plan.findIndex((s) => s.to === i),
                label =
                  i === start
                    ? "S"
                    : n >= 0
                      ? String(n + 1)
                      : i === finish
                        ? "E"
                        : foot
                          ? "F"
                          : "";
              return (
                <Circle
                  key={i}
                  cx={p.x * w}
                  cy={p.y * h}
                  r={label ? 9 : 5}
                  stroke={foot ? "#35ecac" : "#ffd849"}
                  fill={label ? "#15212a" : "transparent"}
                  strokeWidth={label ? 3 : 1.6}
                />
              );
            })}
            {holds.map((p, i) => {
              const n = plan.findIndex((s) => s.to === i),
                label =
                  i === start
                    ? "S"
                    : n >= 0
                      ? String(n + 1)
                      : i === finish
                        ? "E"
                        : current?.foot === i
                          ? "F"
                          : "";
              return label ? (
                <SvgText
                  key={i}
                  x={p.x * w}
                  y={p.y * h + 4}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="bold"
                  fill="white"
                >
                  {label}
                </SvgText>
              ) : null;
            })}
            {sharedFoot && (
              <>
                <Circle
                  cx={footX}
                  cy={footY}
                  r={7}
                  fill="#15392f"
                  stroke="#35ecac"
                  strokeWidth={2}
                />
                <SvgText
                  x={footX}
                  y={footY + 3.5}
                  textAnchor="middle"
                  fontSize={10}
                  fill="white"
                >
                  F
                </SvgText>
              </>
            )}
          </Svg>
        </View>
      </Pressable>
      {current ? (
        <>
          <Text style={ui.heading}>
            Reach {plan.indexOf(current) + 1} of {plan.length}
          </Text>
          <Text style={ui.body}>
            {current.foot !== null
              ? "Try setting a foot on F before the reach. "
              : "Check for a supporting foothold before you move. "}
            Move a hand from{" "}
            {current.from === start
              ? "S"
              : plan.findIndex((s) => s.to === current.from) + 1}{" "}
            to {plan.indexOf(current) + 1}, approximately {current.distanceCm}{" "}
            cm in the image plane.
          </Text>
          {plan.length > 1 && (
            <View style={ui.row}>
              <Button
                label="Previous reach"
                compact
                disabled={selected === 0}
                onPress={() => setSelected(selected - 1)}
              />
              <Button
                label="Next reach"
                compact
                disabled={selected >= plan.length - 1}
                onPress={() => setSelected(selected + 1)}
              />
            </View>
          )}
        </>
      ) : (
        <Text style={ui.body}>
          {!valid
            ? "Enter a height between 80 and 250 cm."
            : "No connected sequence fits these markers and reach limits. Adjust the route color, add intermediate holds, or mark the start and finish."}
        </Text>
      )}
      <Text style={ui.small}>
        The plan favors fewer, shorter reaches with foot support. Check hold
        color, grip and wall angle on the wall. Scale uses{" "}
        {wall.heightAssumed ? "an assumed" : "the recorded climber’s"} height of{" "}
        {wall.calibrationCm} cm.
      </Text>
      {(edit || !current) && (
        <>
          <Text style={ui.small}>
            Choose your route color to include unused holds. Selecting a source
            resets the markers.
          </Text>
          <View style={[ui.row, { flexWrap: "wrap" }]}>
            {[
              "Contacts",
              ...Object.keys(wall.colors).filter(
                (c) => wall.colors[c].length >= 2,
              ),
            ].map((c) => (
              <Button
                key={c}
                label={c}
                compact
                variant={settings.source === c ? "primary" : "secondary"}
                onPress={() => change(initialRoute(wall, settings.heightCm, c))}
              />
            ))}
          </View>
        </>
      )}
      <Button
        label={edit ? "Close route editor" : "Adjust height or holds"}
        variant="secondary"
        onPress={() => setEdit(!edit)}
      />
      {edit && (
        <>
          <Field
            label="Height to plan for (cm)"
            value={heightText}
            onChange={(v) => {
              setHeightText(v);
              setSelected(0);
              setMessage("");
            }}
            maxLength={5}
          />
          <Text style={ui.small}>
            Choose a marker, then tap its location on the still.
          </Text>
          <View style={[ui.row, { flexWrap: "wrap" }]}>
            {tools.map((t) => (
              <Button
                key={t}
                label={t}
                compact
                variant={t === tool ? "primary" : "secondary"}
                onPress={() => setTool(t)}
              />
            ))}
          </View>
          <Button
            label="Save route plan"
            disabled={!valid}
            onPress={async () => {
              try {
                await savePlan(id, { ...settings, heightCm: height });
                setMessage("Route plan saved on this device.");
              } catch {
                setMessage("Could not save the route plan. Try again.");
              }
            }}
          />
        </>
      )}
      {!!message && <Text style={ui.small}>{message}</Text>}
    </Card>
  );
}
