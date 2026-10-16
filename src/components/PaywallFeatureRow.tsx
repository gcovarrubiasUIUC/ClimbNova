import { Text, View } from "react-native";
import { useTheme } from "../providers/ThemeProvider";
import { Icon } from "./Primitives";
export function PaywallFeatureRow({
  label,
  free,
}: {
  label: string;
  free: string;
}) {
  const { colors, ui } = useTheme();
  return (
    <View
      style={[
        ui.row,
        {
          paddingVertical: 12,
          borderBottomWidth: 1,
          borderBottomColor: colors.line,
        },
      ]}
    >
      <Text style={[ui.body, { color: colors.text, flex: 1 }]}>{label}</Text>
      <Text style={[ui.small, { width: 62, textAlign: "center" }]}>{free}</Text>
      <View style={{ width: 42, alignItems: "center" }}>
        <Icon name="checkmark" color={colors.blue} size={19} />
      </View>
    </View>
  );
}
