import { useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { useApp } from "../providers/AppProvider";
import { ExperienceLevel } from "../types";
import {
  Screen,
  Button,
  Card,
  Icon,
  IconName,
  Pill,
  SegmentedControl,
} from "../components/Primitives";
import { WallArt } from "../components/WallArt";
import { useTheme } from "../providers/ThemeProvider";
const slides: { tag: string; title: string; body: string; icon: IconName }[] = [
  {
    tag: "MEET CLIMBNOVA",
    title: "Understand every\nmove.",
    body: "Review climbing videos, explore estimated camera vitals, and build a picture of your climbing. This prototype uses clearly labeled, synthetic analysis.",
    icon: "sparkles-outline",
  },
  {
    tag: "SET YOUR SCENE",
    title: "A better view.\nA clearer signal.",
    body: "Use even lighting and a steady phone. Keep your face, torso, and climbing area visible. Place your phone outside the fall zone. Estimated vitals can be noisy during movement.",
    icon: "videocam-outline",
  },
  {
    tag: "YOU ARE IN CONTROL",
    title: "Your videos.\nYour device.",
    body: "We ask for photo access when you select a video, and camera access when you record. Videos and demo sessions stay locally on this device. No account or upload is required.",
    icon: "shield-checkmark-outline",
  },
  {
    tag: "MAKE IT YOURS",
    title: "Where are you\non your journey?",
    body: "Pick a starting point. You can change this later in your profile.",
    icon: "trail-sign-outline",
  },
];
export default function Onboarding() {
  const { colors, ui } = useTheme();
  const { state, finishOnboarding } = useApp();
  const [step, setStep] = useState(0);
  const [level, setLevel] = useState<ExperienceLevel>(state.profile.experience);
  const slide = slides[step];
  const finish = () => {
    finishOnboarding(level);
    router.replace("/(tabs)");
  };
  return (
    <Screen>
      <View style={ui.between}>
        <Text style={{ color: colors.text, fontSize: 18, fontWeight: "800" }}>
          ClimbNova
        </Text>
        <Button label="Skip" compact variant="ghost" onPress={finish} />
      </View>
      <View style={{ paddingVertical: 22, gap: 26 }}>
        <WallArt height={210} />
        <Pill text={slide.tag} />
        <Text style={[ui.title, { fontSize: 37, lineHeight: 43 }]}>
          {slide.title}
        </Text>
        <Text style={[ui.body, { fontSize: 16, lineHeight: 25 }]}>
          {slide.body}
        </Text>
        {step === 3 ? (
          <SegmentedControl
            options={["New climber", "Intermediate", "Advanced"] as const}
            value={level}
            onChange={setLevel}
          />
        ) : (
          <Card>
            <Icon name={slide.icon} color={colors.blue} size={29} />
            <Text style={ui.small}>
              {step === 0
                ? "AI and sensor models will be connected in a future version."
                : step === 1
                  ? "Signal quality is shown as Good, Fair, or Poor alongside estimated vitals."
                  : "Permissions are requested only when you use video selection or recording."}
            </Text>
          </Card>
        )}
        <View style={[ui.row, { justifyContent: "center" }]}>
          {slides.map((_, i) => (
            <View
              key={i}
              style={{
                width: i === step ? 24 : 7,
                height: 7,
                borderRadius: 5,
                backgroundColor: i === step ? colors.blue : colors.line,
              }}
            />
          ))}
        </View>
        <Button
          label={step === 3 ? "Let’s climb" : "Continue"}
          icon="arrow-forward"
          onPress={() => (step === 3 ? finish() : setStep((s) => s + 1))}
        />
        {step > 0 && (
          <Button
            label="Back"
            variant="ghost"
            onPress={() => setStep((s) => s - 1)}
          />
        )}
      </View>
    </Screen>
  );
}
