import { useState } from "react";
import { Linking, Text, View } from "react-native";
import Svg, { Circle, Line, Path } from "react-native-svg";
import { useTheme } from "../providers/ThemeProvider";
import {
  joints,
  type MovementDetails,
  type MovementSample,
} from "../services/videoAnalysis/climbSight";
import { LineChart } from "./LineChart";
import { Button, Section, SegmentedControl } from "./Primitives";

const views = ["Trajectory", "Speed", "Joint angles", "Calories"] as const;
const compendium = "https://pacompendium.com/sports/";
const climbingMet = [5.8, 8.8];

function CentreTrajectory({
  samples,
  heightM,
  cursor,
  onSeek,
  maxGapSec,
}: {
  samples: MovementSample[];
  heightM: number | null;
  cursor: number;
  maxGapSec: number;
  onSeek: (time: number) => void;
}) {
  const { colors, ui } = useTheme();
  const points = samples.flatMap(({ x, y, tSec }) =>
    x === null || y === null ? [] : [{ x, y, tSec }],
  );
  if (!points.length)
    return (
      <Text style={ui.small}>
        No reliable centre-of-mass positions were found.
      </Text>
    );

  const width = 380;
  const height = 235;
  const padding = 17;
  const minX = Math.min(...points.map((point) => point.x));
  const maxX = Math.max(...points.map((point) => point.x));
  const minY = Math.min(...points.map((point) => point.y));
  const maxY = Math.max(...points.map((point) => point.y));
  const span = (distance: number) =>
    `${(distance * (heightM ?? 1)).toFixed(2)} ${heightM ? "m" : "body heights"}`;
  const scale = Math.min(
    (width - 2 * padding) / Math.max(0.06, maxX - minX),
    (height - 2 * padding) / Math.max(0.06, maxY - minY),
  );
  const xAt = (x: number) => width / 2 + scale * (x - (minX + maxX) / 2);
  const yAt = (y: number) => height / 2 - scale * (y - (minY + maxY) / 2);
  const selected = points.reduce((best, point) =>
    Math.abs(point.tSec - cursor) < Math.abs(best.tSec - cursor) ? point : best,
  );
  const path = points
    .map((point, index) => {
      const continuous =
        index > 0 && point.tSec - points[index - 1].tSec <= maxGapSec;
      return `${continuous ? "L" : "M"}${xAt(point.x)},${yAt(point.y)}`;
    })
    .join(" ");

  return (
    <>
      <Text style={ui.small}>
        Vertical span {span(maxY - minY)} · Side to side {span(maxX - minX)}
      </Text>
      <View
        style={{
          borderRadius: 12,
          backgroundColor: colors.raised,
          overflow: "hidden",
        }}
      >
        <Svg
          width="100%"
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          accessibilityLabel="Centre-of-mass trajectory"
        >
          <Line
            x1={xAt(0)}
            x2={xAt(0)}
            y1={padding}
            y2={height - padding}
            stroke={colors.line}
            strokeDasharray="4 4"
          />
          <Line
            x1={padding}
            x2={width - padding}
            y1={yAt(0)}
            y2={yAt(0)}
            stroke={colors.line}
            strokeDasharray="4 4"
          />
          <Path
            d={path}
            fill="none"
            stroke={colors.blue}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Circle
            cx={xAt(points[0].x)}
            cy={yAt(points[0].y)}
            r={4}
            fill={colors.blue}
          />
          {Math.abs(selected.tSec - cursor) <= maxGapSec / 2 && (
            <Circle
              cx={xAt(selected.x)}
              cy={yAt(selected.y)}
              r={6}
              fill={colors.amber}
              stroke={colors.card}
              strokeWidth={2}
            />
          )}
          {points.map((point) => (
            <Circle
              key={point.tSec}
              cx={xAt(point.x)}
              cy={yAt(point.y)}
              r={10}
              fill="transparent"
              onPress={() => onSeek(point.tSec)}
            />
          ))}
        </Svg>
      </View>
    </>
  );
}

function JointRanges({ ranges }: { ranges: MovementDetails["jointRanges"] }) {
  const { colors, ui } = useTheme();
  const value = (range?: [number, number]) =>
    range ? `${Math.round(range[0])}°–${Math.round(range[1])}°` : "—";
  return (
    <>
      <Section title="Joint angle ranges" />
      <Text style={ui.small}>
        5th–95th percentile across reliable pose samples.
      </Text>
      <View style={{ gap: 6 }}>
        <View style={ui.row}>
          <Text style={[ui.label, { flex: 1.2 }]}>Joint</Text>
          <Text style={[ui.label, { flex: 1 }]}>Left</Text>
          <Text style={[ui.label, { flex: 1 }]}>Right</Text>
        </View>
        {joints.map((joint) => (
          <View
            key={joint}
            style={[
              ui.row,
              {
                paddingVertical: 7,
                borderTopWidth: 1,
                borderColor: colors.line,
              },
            ]}
          >
            <Text style={[ui.body, { flex: 1.2, textTransform: "capitalize" }]}>
              {joint}
            </Text>
            <Text style={[ui.body, { flex: 1 }]}>
              {value(ranges[`left_${joint}`])}
            </Text>
            <Text style={[ui.body, { flex: 1 }]}>
              {value(ranges[`right_${joint}`])}
            </Text>
          </View>
        ))}
      </View>
    </>
  );
}

function ClimbingCalories({
  duration,
  weightKg,
}: {
  duration: number;
  weightKg?: number;
}) {
  const { ui } = useTheme();
  const kcal = weightKg
    ? climbingMet.map((met) => (met * weightKg * duration) / 3600)
    : undefined;
  return (
    <>
      <Section title="Estimated calories" />
      <Text style={ui.body}>Video duration · {duration.toFixed(1)} s</Text>
      {kcal ? (
        <Text style={ui.heading}>
          {kcal[1] < 1
            ? "Less than 1 kcal"
            : `${Math.round(kcal[0])}–${Math.round(kcal[1])} kcal`}
        </Text>
      ) : (
        <Text style={ui.small}>
          Enter your weight above to see the estimate.
        </Text>
      )}
      <Text style={ui.small}>
        Rough total using adult climbing reference values from 5.8 to 8.8 MET
        for the full clip, including pauses.
      </Text>
      <Button
        label="Adult Compendium reference"
        variant="ghost"
        compact
        onPress={() => void Linking.openURL(compendium)}
      />
    </>
  );
}

export function MovementAnalysisDetails({
  details,
  duration,
  weightKg,
  cursor,
  onSeek,
}: {
  details?: MovementDetails;
  duration: number;
  weightKg?: number;
  cursor: number;
  onSeek: (time: number) => void;
}) {
  const { colors, ui } = useTheme();
  const [view, setView] = useState<(typeof views)[number]>(() =>
    details ? "Trajectory" : "Calories",
  );
  const maxGapSec = (details?.intervalSec ?? 0.2) * 1.6;
  const scale = details?.heightM ?? 1;
  const speeds = (details?.samples ?? []).flatMap(({ tSec, bodySpeed }) =>
    bodySpeed === null ? [] : [{ tSec, value: bodySpeed * scale }],
  );
  const intensity = (details?.samples ?? []).flatMap(({ tSec, intensity }) =>
    intensity === null ? [] : [{ tSec, value: intensity }],
  );
  const topSpeed =
    Math.ceil(Math.max(0.2, ...speeds.map((point) => point.value)) * 5) / 5;
  return (
    <>
      {details && (
        <SegmentedControl options={views} value={view} onChange={setView} />
      )}
      {details && view === "Trajectory" && (
        <>
          <Section title="Centre of mass" />
          <Text style={ui.small}>
            Estimated horizontal and vertical path. Tap a point to jump to that
            moment.
          </Text>
          <CentreTrajectory
            samples={details.samples}
            heightM={details.heightM}
            cursor={cursor}
            onSeek={onSeek}
            maxGapSec={maxGapSec}
          />
        </>
      )}
      {details && view === "Speed" && (
        <>
          <Section title="Body movement speed" />
          <Text style={ui.small}>
            {details.heightM
              ? "Estimated m/s scaled using your height."
              : "Estimated speed in body heights per second."}
          </Text>
          <LineChart
            data={speeds}
            duration={duration}
            marker={cursor}
            onSelect={onSeek}
            maxGapSec={maxGapSec}
            yDomain={[0, topSpeed]}
            yDecimals={1}
          />
          <Section title="Relative movement intensity" />
          <Text style={ui.small}>
            0–100 scale based on hand and foot speeds in this clip.
          </Text>
          <LineChart
            data={intensity}
            duration={duration}
            marker={cursor}
            onSelect={onSeek}
            maxGapSec={maxGapSec}
            yDomain={[0, 100]}
            color={colors.purple}
          />
        </>
      )}
      {details && view === "Joint angles" && (
        <JointRanges ranges={details.jointRanges} />
      )}
      {(!details || view === "Calories") && (
        <ClimbingCalories duration={duration} weightKg={weightKg} />
      )}
    </>
  );
}
