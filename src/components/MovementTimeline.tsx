import { Pressable, Text, View } from "react-native";
import { Movement } from "../types";
import { useTheme } from "../providers/ThemeProvider";
import { clock } from "../utils/metrics";
import { Icon } from "./Primitives";

export interface HandHoldMarker {
  kind: "hand-hold" | "limb-move";
  id: string;
  tSec: number;
  endSec: number;
  label: string;
  detail?: string;
}

export function MovementTimeline({
  movements,
  marker,
  onSelect,
  seekEnabled = true,
}: {
  movements: readonly (Movement | HandHoldMarker)[];
  marker: number;
  onSelect: (t: number) => void;
  seekEnabled?: boolean;
}) {
  const { colors, ui } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      {movements.map((move, i) => {
        const measured = "kind" in move;
        const active = marker >= move.tSec && marker <= move.endSec;
        const time = measured
          ? `${Number(move.tSec.toFixed(2))} s`
          : clock(move.tSec);
        return (
          <Pressable
            key={move.id}
            accessibilityRole="button"
            accessibilityLabel={`Move ${i + 1}, ${move.label}, ${time}`}
            disabled={!seekEnabled}
            onPress={() => onSelect(move.tSec)}
            style={({ pressed }) => [
              ui.card,
              {
                padding: 13,
                flexDirection: "row",
                alignItems: "center",
                opacity: pressed ? 0.6 : 1,
                borderColor: active ? colors.blue : colors.line,
              },
            ]}
          >
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: 10,
                backgroundColor: colors.raised,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ color: colors.text, fontWeight: "700" }}>
                {i + 1}
              </Text>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text
                style={{
                  color: measured
                    ? colors.blue
                    : move.label === "Efficient"
                      ? colors.green
                      : colors.amber,
                  fontSize: 13,
                  fontWeight: "600",
                }}
              >
                {move.label}
              </Text>
              <Text style={ui.small}>
                {time} ·{" "}
                {measured
                  ? move.kind === "limb-move"
                    ? "estimated limb movement"
                    : "predicted hand hold"
                  : "simulated movement"}
                {measured && move.detail ? ` · ${move.detail}` : ""}
              </Text>
            </View>
            <Icon
              name={active ? "radio-button-on" : "play-circle-outline"}
              color={active ? colors.blue : colors.muted}
            />
          </Pressable>
        );
      })}
    </View>
  );
}
