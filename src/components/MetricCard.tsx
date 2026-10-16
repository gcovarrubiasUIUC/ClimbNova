import { Text, View } from "react-native";
import { useTheme } from "../providers/ThemeProvider";
import { SignalQuality } from "../types";
import { SignalQualityBadge } from "./SignalQualityBadge";
import { Icon, IconName } from "./Primitives";
export function MetricCard({
  label,
  value,
  unit,
  quality,
  icon,
  note,
}: {
  label: string;
  value: string | number;
  unit?: string;
  quality?: SignalQuality;
  icon?: IconName;
  note?: string;
}) {
  const { colors, ui } = useTheme();
  return (
    <View
      style={[
        ui.card,
        { flexGrow: 1, flexBasis: "46%", minWidth: 130, padding: 15 },
      ]}
    >
      <View style={ui.between}>
        <Text style={[ui.small, { flex: 1 }]}>{label}</Text>
        {icon && <Icon name={icon} size={17} color={colors.blue} />}
      </View>
      <Text style={{ color: colors.text, fontWeight: "700", fontSize: 28 }}>
        {value}{" "}
        <Text style={{ fontSize: 12, color: colors.muted, fontWeight: "400" }}>
          {unit}
        </Text>
      </Text>
      {quality && <SignalQualityBadge quality={quality} />}
      {note && <Text style={ui.small}>{note}</Text>}
    </View>
  );
}
