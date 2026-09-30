import { Text, View } from "react-native";
import { SignalQuality } from "../types";
import { colors } from "../config/theme";
export function SignalQualityBadge({ quality }: { quality: SignalQuality }) {
  const color =
    quality === "Good"
      ? colors.green
      : quality === "Fair"
        ? colors.amber
        : colors.red;
  return (
    <View
      accessibilityLabel={`Signal quality ${quality}`}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        flexWrap: "wrap",
      }}
    >
      <View
        style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: color }}
      />
      <Text style={{ color, fontSize: 10, fontWeight: "600" }}>
        Signal · {quality}
      </Text>
    </View>
  );
}
