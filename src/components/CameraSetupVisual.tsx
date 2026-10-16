import { Text, View } from "react-native";
import Svg, { Rect, Circle, Path, Line } from "react-native-svg";
import { useTheme } from "../providers/ThemeProvider";
import { Card, Icon, IconName } from "./Primitives";
export const cameraTips: { title: string; icon: IconName }[] = [
  { title: "Bright, even light", icon: "sunny-outline" },
  { title: "Full body in frame", icon: "body-outline" },
  { title: "Face and torso visible", icon: "eye-outline" },
  {
    title: "Steady phone, outside the fall zone",
    icon: "phone-portrait-outline",
  },
];
export function CameraSetupVisual() {
  const { colors, ui } = useTheme();
  return (
    <Card>
      <View
        accessibilityRole="image"
        accessibilityLabel="Camera setup: keep the entire climber in frame with the phone outside the fall zone."
      >
        <Svg width="100%" height={155} viewBox="0 0 320 155">
          <Rect
            x={110}
            y={8}
            width={170}
            height={135}
            rx={14}
            fill={colors.blueSoft}
            stroke={colors.blue}
            strokeDasharray="5 4"
          />
          <Path
            d="M130 126 L174 55 225 121 264 38"
            fill="none"
            stroke={colors.artLine}
            strokeWidth={10}
            strokeLinecap="round"
          />
          <Circle cx={197} cy={43} r={10} fill={colors.artPerson} />
          <Path
            d="M197 58 L190 94 M196 66 L173 54 M198 66 L224 47 M190 94 L176 122 M190 94 L214 120"
            stroke={colors.artPerson}
            strokeWidth={7}
            strokeLinecap="round"
          />
          <Rect
            x={27}
            y={51}
            width={36}
            height={60}
            rx={7}
            fill={colors.raised}
            stroke={colors.blue}
            strokeWidth={2}
          />
          <Circle cx={45} cy={60} r={3} fill={colors.blue} />
          <Path
            d="M35 111 L22 141 M54 111 L68 141"
            stroke={colors.muted}
            strokeWidth={3}
          />
          <Line
            x1={72}
            y1={75}
            x2={105}
            y2={75}
            stroke={colors.blue}
            strokeDasharray="4 4"
          />
          <Circle cx={306} cy={22} r={11} fill={colors.amber} />
        </Svg>
      </View>
      <View style={ui.row}>
        <Icon name="shield-checkmark-outline" color={colors.green} />
        <Text style={[ui.body, { flex: 1 }]}>
          Whole climber in view. Phone out of the fall zone.
        </Text>
      </View>
    </Card>
  );
}
