import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { router } from "expo-router";
import { useApp } from "../providers/AppProvider";
import {
  Screen,
  Header,
  Card,
  Button,
  EmptyState,
  Pill,
} from "../components/Primitives";
import { ProgressStepper } from "../components/ProgressStepper";
import { WallArt } from "../components/WallArt";
import { useTheme } from "../providers/ThemeProvider";
export default function Processing() {
  const { colors, ui } = useTheme();
  const app = useApp();
  const [initial] = useState(app.draft);
  const [analyze] = useState(() => app.analyze);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!initial) return;
    let active = true;
    const timers = [1, 2, 3].map((i) => setTimeout(() => setStep(i), i * 1100));
    const finish = setTimeout(() => {
      void analyze(initial!)
        .then((session) => {
          if (active)
            router.replace({
              pathname: "/results/[id]",
              params: { id: session.id },
            });
        })
        .catch((e) => {
          if (active) setError((e as Error).message);
        });
    }, 4600);
    return () => {
      active = false;
      timers.forEach(clearTimeout);
      clearTimeout(finish);
    };
  }, [initial, analyze]);
  if (!initial)
    return (
      <Screen>
        <Header title="Ready when you are" back />
        <EmptyState
          title="No climb selected"
          body="Choose a video from the Analyze tab."
          action={
            <Button
              label="Choose a video"
              onPress={() => router.replace("/(tabs)/analyze")}
            />
          }
        />
      </Screen>
    );
  return (
    <Screen>
      <Header
        title="Finding your flow"
        subtitle="Preparing a simulated session…"
      />
      <WallArt height={200} />
      <Card>
        <View style={ui.between}>
          <Pill text="DEMO PROCESSING" color={colors.purple} />
          <ActivityIndicator color={colors.blue} />
        </View>
        <Text style={ui.heading}>{initial.routeName}</Text>
        <ProgressStepper step={step} cameraVitals={initial.cameraVitals} />
        <View
          style={{ height: 5, backgroundColor: colors.line, borderRadius: 4 }}
        >
          <View
            style={{
              height: 5,
              borderRadius: 4,
              backgroundColor: colors.blue,
              width: `${(step + 1) * 25}%`,
            }}
          />
        </View>
        <Text style={ui.small}>
          These stages are simulated. Your video is not being analyzed or
          uploaded.
        </Text>
      </Card>
      {error && <Text style={{ color: colors.red }}>{error}</Text>}
      <Button
        label={error ? "Return to Analyze" : "Cancel"}
        variant="ghost"
        onPress={() => router.replace("/(tabs)/analyze")}
      />
    </Screen>
  );
}
