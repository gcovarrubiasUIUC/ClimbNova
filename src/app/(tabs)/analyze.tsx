import { useState, useEffect } from "react";
import { Alert, Linking, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { useApp } from "../../providers/AppProvider";
import { usePremium } from "../../hooks/usePremium";
import { selectVideo, youtubeVideo } from "../../services/media";
import { features } from "../../config/features";
import { VideoInput } from "../../types";
import {
  Screen,
  Header,
  Card,
  Button,
  Field,
  Section,
  ToggleRow,
  Icon,
} from "../../components/Primitives";
import { VideoPreview } from "../../components/VideoPreview";
import { useTheme } from "../../providers/ThemeProvider";
import { ClimbAvailability, VisualSteps } from "../../components/FocusControls";
import {
  CameraSetupVisual,
  cameraTips,
} from "../../components/CameraSetupVisual";
export default function Analyze() {
  const { colors, ui, focusMode } = useTheme();
  const { state, setDraft } = useApp();
  const premium = usePremium();
  const [video, setVideo] = useState<VideoInput | null>(
    state.draft?.video ?? null,
  );
  const [cursor, setCursor] = useState(0);
  const [url, setUrl] = useState("");
  const [showUrl, setShowUrl] = useState(false);
  const [busy, setBusy] = useState(false);
  const [route, setRoute] = useState(state.draft?.routeName ?? "");
  const [grade, setGrade] = useState(
    state.draft?.grade ?? state.profile.typicalGrade,
  );
  const [step, setStep] = useState(0);
  const [vitals, setVitals] = useState(
    state.draft?.cameraVitals ?? features.cameraVitals,
  );
  const [checks, setChecks] = useState<boolean[]>([false, false, false, false]);
  useEffect(() => {
    if (video)
      setDraft({
        routeName: route,
        grade,
        climbType: "Bouldering",
        cameraVitals: video.kind !== "local" && vitals,
        video,
      });
  }, [video, route, grade, vitals, setDraft]);
  const pick = async (record: boolean) => {
    setBusy(true);
    try {
      const v = await selectVideo(record);
      if (v) {
        setVideo(v);
        setCursor(0);
        setDraft({
          routeName: route,
          grade,
          climbType: "Bouldering",
          cameraVitals: false,
          video: v,
        });
        router.push({ pathname: "/hand-holds", params: { useDraft: "1" } });
      }
    } catch (e) {
      Alert.alert(
        "Video selection",
        e instanceof Error ? e.message : "Could not select video.",
        [
          { text: "OK" },
          { text: "Open Settings", onPress: () => void Linking.openSettings() },
        ],
      );
    } finally {
      setBusy(false);
    }
  };
  const start = () => {
    if (!video) {
      Alert.alert(
        "Add a video",
        "Select, record, link, or use a sample video first.",
      );
      return;
    }
    if (video.kind === "local") {
      router.push({ pathname: "/hand-holds", params: { useDraft: "1" } });
      return;
    }
    if (!premium.canAnalyze) {
      router.push("/paywall");
      return;
    }
    setDraft({
      routeName: route.trim() || "Untitled climb",
      grade: grade.trim() || "Ungraded",
      climbType: "Bouldering",
      cameraVitals: vitals,
      video,
    });
    router.push("/processing");
  };
  return (
    <Screen>
      <Header
        title="Analyze a boulder"
        subtitle="Your next insight starts with a video."
      />
      {focusMode && <VisualSteps step={step} onSelect={setStep} />}
      {(!focusMode || step === 0) && (
        <>
          <Card>
            <View style={ui.between}>
              <Text style={ui.heading}>Bring your own beta</Text>
              <Icon name="videocam-outline" color={colors.blue} />
            </View>
            <Text style={ui.body}>
              Select or record up to 5 minutes to open video analysis.
            </Text>
            <Button
              label="Choose from library"
              icon="cloud-upload-outline"
              loading={busy}
              onPress={() => void pick(false)}
            />
            <View style={ui.row}>
              <View style={{ flex: 1 }}>
                <Button
                  label="Record"
                  icon="videocam-outline"
                  variant="secondary"
                  disabled={busy}
                  onPress={() => void pick(true)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  label="YouTube"
                  icon="logo-youtube"
                  variant="secondary"
                  onPress={() => setShowUrl((s) => !s)}
                />
              </View>
            </View>
            <Button
              label="Try a sample climb"
              variant="ghost"
              compact
              onPress={() => {
                setVideo({
                  kind: "demo",
                  name: "Sample climb · demo",
                  durationSec: 84,
                });
                setCursor(0);
                setRoute("Blue Horizon");
                setGrade("V4");
              }}
            />
          </Card>
          {showUrl && (
            <Card>
              <Field
                label="YouTube video URL"
                value={url}
                onChange={setUrl}
                placeholder="https://www.youtube.com/watch?v=…"
                maxLength={500}
              />
              <Text style={ui.small}>
                Links use a simulated 90-second preview. No video is downloaded
                or analyzed.
              </Text>
              <Button
                label="Use this link"
                variant="secondary"
                onPress={() => {
                  try {
                    setVideo(youtubeVideo(url));
                    setCursor(0);
                  } catch (e) {
                    Alert.alert("Check the link", (e as Error).message);
                  }
                }}
              />
            </Card>
          )}
          {video && (
            <VideoPreview video={video} cursor={cursor} onSeek={setCursor} />
          )}
        </>
      )}
      {(!focusMode || step === 1) && (
        <>
          <Section title="The boulder" />
          <ClimbAvailability />
          <Field
            label="Route / problem name"
            value={route}
            onChange={setRoute}
            placeholder="e.g. Blue Horizon"
          />
          <Field
            label="Grade"
            value={grade}
            onChange={setGrade}
            placeholder="V4"
            maxLength={12}
          />
          <Section title="Data sources" />
          <Card>
            {video?.kind !== "local" && (
              <ToggleRow
                title="Estimated camera vitals"
                subtitle="Demo heart rate and respiratory rate"
                value={vitals}
                onChange={setVitals}
              />
            )}
            <Button
              label="Open Apple Watch workout"
              variant="secondary"
              onPress={() => router.push("/watch-workout")}
            />
          </Card>
          <Section title="Camera setup" />
          <CameraSetupVisual />
          <Card>
            {cameraTips.map(({ title: label, icon }, i) => (
              <Pressable
                key={label}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: checks[i] }}
                onPress={() =>
                  setChecks((c) => c.map((v, j) => (j === i ? !v : v)))
                }
                style={({ pressed }) => [
                  ui.row,
                  { minHeight: 36, opacity: pressed ? 0.6 : 1 },
                ]}
              >
                <Icon
                  name={checks[i] ? "checkbox" : "square-outline"}
                  color={checks[i] ? colors.blue : colors.muted}
                />
                <Icon name={icon} color={colors.blue} />
                <Text style={[ui.body, { flex: 1 }]}>{label}</Text>
              </Pressable>
            ))}
          </Card>
        </>
      )}
      {focusMode && step === 2 && (
        <Card>
          <Text style={ui.heading}>
            {route || "Untitled boulder"} · {grade}
          </Text>
          <Text style={ui.body}>{video?.name}</Text>
          <Text style={ui.body}>
            Bouldering ·{" "}
            {video?.kind === "local" ? "Movement analysis" : "Simulated report"}
          </Text>
          <Text style={ui.small}>
            {checks.filter(Boolean).length} / 4 setup checks complete. Review
            your camera position before recording.
          </Text>
        </Card>
      )}
      {focusMode && step < 2 && (
        <Button
          label={step === 0 ? "Next: Set up" : "Next: Review"}
          disabled={!video || busy}
          onPress={() => setStep(step + 1)}
        />
      )}
      {focusMode && step > 0 && (
        <Button
          label="Previous step"
          variant="ghost"
          onPress={() => setStep(step - 1)}
        />
      )}
      {(!focusMode || step === 2) &&
        (video?.kind === "local" ? (
          <Button
            label="Open movement analysis"
            onPress={start}
            disabled={busy}
          />
        ) : (
          <>
            <Text style={ui.small}>
              {premium.isPro
                ? "Unlimited demo analyses"
                : `${premium.remaining} of 3 free analyses remaining this month`}
            </Text>
            <View
              style={{
                height: 4,
                backgroundColor: colors.line,
                borderRadius: 3,
              }}
            >
              <View
                style={{
                  height: 4,
                  backgroundColor: colors.blue,
                  width: `${premium.isPro ? 100 : Math.min(100, (premium.subscription.analysesUsed / 3) * 100)}%`,
                  borderRadius: 3,
                }}
              />
            </View>
            <Button
              label={
                premium.canAnalyze
                  ? "Generate simulated report"
                  : "Explore Pro · limit reached"
              }
              icon="sparkles-outline"
              disabled={busy}
              onPress={start}
            />
          </>
        ))}
    </Screen>
  );
}
