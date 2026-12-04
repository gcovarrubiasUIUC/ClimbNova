import { Text, View } from "react-native";
import { useTheme } from "../providers/ThemeProvider";
import { Icon } from "./Primitives";
export const processingSteps = [
  "Preparing the clip preview",
  "Loading sample moves",
  "Preparing demo insights",
  "Saving the demo report",
];
export function ProgressStepper({ step }: { step: number }) {
  const { colors, ui } = useTheme();
  return (
    <View style={{ gap: 22 }}>
      {processingSteps.map((label, i) => (
        <View key={label} style={ui.row}>
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: 16,
              backgroundColor: i <= step ? colors.blueSoft : colors.card,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon
              name={
                i < step
                  ? "checkmark"
                  : i === step
                    ? "radio-button-on"
                    : "ellipse-outline"
              }
              color={i <= step ? colors.blue : colors.muted}
              size={17}
            />
          </View>
          <Text
            style={{
              color: i <= step ? colors.text : colors.muted,
              fontSize: 15,
            }}
          >
            {label}
          </Text>
        </View>
      ))}
    </View>
  );
}
