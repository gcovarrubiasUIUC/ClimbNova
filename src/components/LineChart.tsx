import { Text, View } from "react-native";
import { useState } from "react";
import Svg, { Circle, Line, Path, Text as SvgText } from "react-native-svg";
import { useTheme } from "../providers/ThemeProvider";
import { clock } from "../utils/metrics";
export interface ChartPoint {
  tSec: number;
  value: number;
}
export function LineChart({
  data,
  color,
  duration,
  marker,
  onSelect,
  labels,
  yDomain,
  yDecimals = 0,
  maxGapSec,
}: {
  data: ChartPoint[];
  color?: string;
  duration?: number;
  marker?: number;
  onSelect?: (t: number) => void;
  labels?: string[];
  yDomain?: [number, number];
  yDecimals?: number;
  maxGapSec?: number;
}) {
  const { colors } = useTheme();
  color = color ?? colors.blue;
  const [width, setWidth] = useState(330);
  const W = Math.max(width, 150),
    H = 138,
    L = 30,
    R = 10,
    T = 12,
    B = 27;
  const end = Math.max(duration || data.at(-1)?.tSec || 1, 1);
  const min =
    yDomain?.[0] ??
    Math.floor(
      (Math.min(...data.map((d) => d.value), 0 === data.length ? 0 : Infinity) -
        5) /
        5,
    ) * 5;
  const max =
    yDomain?.[1] ??
    Math.max(
      min + 10,
      Math.ceil((Math.max(...data.map((d) => d.value), 0) + 5) / 5) * 5,
    );
  const x = (t: number) =>
    L + ((W - L - R) * Math.min(end, Math.max(0, t))) / end;
  const y = (v: number) => H - B - ((H - T - B) * (v - min)) / (max - min);
  const path = data
    .map((d, i) => {
      const continuous =
        i > 0 &&
        (maxGapSec === undefined || d.tSec - data[i - 1].tSec <= maxGapSec);
      return `${continuous ? "L" : "M"}${x(d.tSec)},${y(d.value)}`;
    })
    .join(" ");
  const selected =
    marker === undefined
      ? null
      : data.reduce<ChartPoint | null>(
          (best, d) =>
            !best || Math.abs(d.tSec - marker) < Math.abs(best.tSec - marker)
              ? d
              : best,
          null,
        );
  if (!data.length)
    return (
      <View style={{ height: 110, justifyContent: "center" }}>
        <Text style={{ color: colors.muted, fontSize: 12 }}>
          No samples for this period.
        </Text>
      </View>
    );
  return (
    <View
      accessibilityLabel="Time-series chart"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ width: "100%" }}
    >
      <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
        {[min, (min + max) / 2, max].map((v) => (
          <Line
            key={`l${v}`}
            x1={L}
            y1={y(v)}
            x2={W - R}
            y2={y(v)}
            stroke={colors.line}
            strokeDasharray="3 5"
          />
        ))}
        {[min, max].map((v) => (
          <SvgText key={v} x={0} y={y(v) + 4} fill={colors.muted} fontSize={9}>
            {v.toFixed(yDecimals)}
          </SvgText>
        ))}
        <Path
          d={path}
          stroke={color}
          strokeWidth={2.5}
          fill="none"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {marker !== undefined && (
          <Line
            x1={x(marker)}
            x2={x(marker)}
            y1={T}
            y2={H - B}
            stroke={colors.text}
            strokeDasharray="3 3"
          />
        )}
        {selected &&
          (maxGapSec === undefined ||
            Math.abs(selected.tSec - (marker ?? 0)) <= maxGapSec / 2) && (
            <Circle
              cx={x(selected.tSec)}
              cy={y(selected.value)}
              r={4}
              fill={color}
              stroke={colors.bg}
              strokeWidth={2}
            />
          )}
        {[0, end / 2, end].map((t, i) => (
          <SvgText
            key={i}
            x={x(t)}
            y={H - 5}
            textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"}
            fontSize={9}
            fill={colors.muted}
          >
            {labels?.[i] ?? clock(t)}
          </SvgText>
        ))}
        {onSelect &&
          data.map((d, i) => (
            <Circle
              key={`hit${i}`}
              cx={x(d.tSec)}
              cy={y(d.value)}
              r={9}
              fill="transparent"
              onPress={() => onSelect(d.tSec)}
            />
          ))}
      </Svg>
    </View>
  );
}
