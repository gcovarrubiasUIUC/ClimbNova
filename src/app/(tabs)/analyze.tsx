import { useState } from "react";
import { Alert, Linking, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { useApp } from "../../providers/AppProvider";
import { usePremium } from "../../hooks/usePremium";
import { selectVideo, youtubeVideo } from "../../services/media";
import { VideoInput, ClimbType } from "../../types";
import { features } from "../../config/features";
import {
  Screen,
  Header,
  Card,
  Button,
  Field,
  SegmentedControl,
  ToggleRow,
  Section,
  Icon,
  Pill,
  DemoNotice,
} from "../../components/Primitives";
import { VideoPreview } from "../../components/VideoPreview";
import { colors, ui } from "../../config/theme";
export default function Analyze() {
  const { state, setDraft } = useApp();
  const premium = usePremium();
  const [video, setVideo] = useState<VideoInput | null>(null);
  const [cursor, setCursor] = useState(0);
  const [url, setUrl] = useState("");
  const [showUrl, setShowUrl] = useState(false);
  const [busy, setBusy] = useState(false);
  const [route, setRoute] = useState("");
  const [grade, setGrade] = useState(state.profile.typicalGrade);
  const [type, setType] = useState<ClimbType>(state.profile.preferredType);
  const [vitals, setVitals] = useState<boolean>(features.cameraVitals);
  const [checks, setChecks] = useState<boolean[]>([false, false, false, false]);
  const pick = async (record: boolean) => {
    setBusy(true);
    try {
      const v = await selectVideo(record);
      if (v) {
        setVideo(v);
        setCursor(0);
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
    if (!premium.canAnalyze) {
      router.push("/paywall");
      return;
    }
    if (!video) {
      Alert.alert(
        "Add a video",
        "Select, record, link, or use a sample video first.",
      );
      return;
    }
    setDraft({
      routeName: route.trim() || "Untitled climb",
      grade: grade.trim() || "Ungraded",
      climbType: type,
      cameraVitals: vitals,
      video,
    });
    router.push("/processing");
  };
  return (
    <Screen>
      <Header
        title="Analyze a climb"
        subtitle="Your next insight starts with a video."
      />
      <DemoNotice />
      <Card>
        <View style={ui.between}>
          <Text style={ui.heading}>Bring your own beta</Text>
          <Icon name="videocam-outline" color={colors.blue} />
        </View>
        <Text style={ui.body}>
          Select or record up to 5 minutes. Videos stay on your device.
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
            Links use a simulated 90-second preview. No video is downloaded or
            analyzed.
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
      <Section title="The climb" />
      <SegmentedControl
        options={["Bouldering", "Top Rope", "Lead"] as const}
        value={type}
        onChange={(t) => {
          setType(t);
          setGrade(t === "Bouldering" ? "V4" : "5.10a");
        }}
      />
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
        placeholder={type === "Bouldering" ? "V4" : "5.10a"}
        maxLength={12}
      />
      <Section title="Data sources" />
      <Card>
        <ToggleRow
          title="Estimated camera vitals"
          subtitle="Heart rate + respiratory rate · simulated"
          value={vitals}
          onChange={setVitals}
        />
        {features.showFutureSensors && (
          <>
            <View style={{ height: 1, backgroundColor: colors.line }} />
            <View style={ui.between}>
              <Text style={ui.body}>Grip-force sensor</Text>
              <Pill text="COMING SOON" color={colors.muted} />
            </View>
            <View style={ui.between}>
              <Text style={ui.body}>Smartwatch heart rate</Text>
              <Pill text="COMING SOON" color={colors.muted} />
            </View>
          </>
        )}
      </Card>
      <Section title="Camera setup" />
      <Card>
        {[
          "Even, bright lighting",
          "Full body in frame at a safe distance",
          "Face and torso visible",
          "Phone steady and out of the fall zone",
        ].map((label, i) => (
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
            <Text style={[ui.body, { flex: 1 }]}>{label}</Text>
          </Pressable>
        ))}
      </Card>
      <Text style={ui.small}>
        {premium.isPro
          ? "Unlimited demo analyses"
          : `${premium.remaining} of 3 free analyses remaining this month`}
      </Text>
      <View
        style={{ height: 4, backgroundColor: colors.line, borderRadius: 3 }}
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
          premium.canAnalyze ? "Analyze Climb" : "Explore Pro · limit reached"
        }
        icon="sparkles-outline"
        disabled={busy}
        onPress={start}
      />
    </Screen>
  );
}
