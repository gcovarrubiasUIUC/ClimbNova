import { Text, View, Pressable } from "react-native";
import { useApp } from "../providers/AppProvider";
import { useTheme } from "../providers/ThemeProvider";
import { Card, Icon, IconName, ToggleRow, Pill } from "./Primitives";
export function FocusToggle() {
  const { state, updateSettings } = useApp();
  return (
    <Card>
      <ToggleRow
        title="Focus mode"
        subtitle="One step at a time. Less text, clearer visuals."
        value={state.settings.focusMode}
        onChange={(focusMode) => updateSettings({ focusMode })}
      />
    </Card>
  );
}
export function VisualSteps({
  step,
  onSelect,
}: {
  step: number;
  onSelect: (n: number) => void;
}) {
  const { colors, ui } = useTheme();
  return (
    <View style={ui.row}>
      {(
        [
          { name: "Video", icon: "videocam-outline" },
          { name: "Set up", icon: "options-outline" },
          { name: "Review", icon: "checkmark-circle-outline" },
        ] as { name: string; icon: IconName }[]
      ).map((item, i) => (
        <Pressable
          key={item.name}
          accessibilityRole="button"
          accessibilityLabel={`Step ${i + 1}: ${item.name}`}
          accessibilityState={{ selected: step === i, disabled: i > step }}
          disabled={i > step}
          onPress={() => onSelect(i)}
          style={({ pressed }) => ({
            flex: 1,
            alignItems: "center",
            gap: 7,
            padding: 12,
            borderRadius: 16,
            backgroundColor: step === i ? colors.blueSoft : colors.card,
            borderWidth: 1,
            borderColor: step === i ? colors.blue : colors.line,
            opacity: pressed ? 0.65 : 1,
          })}
        >
          <Icon
            name={i < step ? "checkmark-circle" : item.icon}
            color={step === i ? colors.blue : colors.muted}
            size={24}
          />
          <Text style={{ color: colors.text, fontSize: 12, fontWeight: "600" }}>
            {i + 1}. {item.name}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
export function ClimbAvailability() {
  const { colors, ui } = useTheme();
  return (
    <View style={{ gap: 10 }}>
      <View style={ui.row}>
        <View
          style={{
            flex: 1,
            padding: 12,
            borderRadius: 14,
            backgroundColor: colors.blueSoft,
            borderWidth: 1,
            borderColor: colors.blue,
            gap: 5,
          }}
        >
          <Icon name="footsteps-outline" color={colors.blue} />
          <Text style={{ color: colors.text, fontWeight: "700", fontSize: 12 }}>
            Bouldering
          </Text>
          <Text style={ui.small}>Available</Text>
        </View>
        {["Top Rope", "Lead"].map((name) => (
          <View
            key={name}
            accessibilityLabel={`${name}, coming soon, unavailable`}
            style={{
              flex: 1,
              padding: 12,
              borderRadius: 14,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.line,
              gap: 5,
            }}
          >
            <Icon name="lock-closed-outline" size={18} />
            <Text
              style={{ color: colors.muted, fontWeight: "600", fontSize: 12 }}
            >
              {name}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 11 }}>
              Coming soon
            </Text>
          </View>
        ))}
      </View>
      <Pill text="BOULDERING ANALYSIS ONLY" />
    </View>
  );
}
