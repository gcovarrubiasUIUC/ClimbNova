import { useState } from "react";
import { Alert, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useApp } from "../../providers/AppProvider";
import { usePremium } from "../../hooks/usePremium";
import { shareSession, exportSession } from "../../services/media";
import {
  SegmentedControl,
  Screen,
  Header,
  Button,
  EmptyState,
  Section,
  Pill,
  Card,
  IconButton,
} from "../../components/Primitives";
import { VideoPreview } from "../../components/VideoPreview";
import { MetricCard } from "../../components/MetricCard";
import { MovementTimeline } from "../../components/MovementTimeline";
import { InsightCard } from "../../components/InsightCard";
import { useTheme } from "../../providers/ThemeProvider";
import { clock } from "../../utils/metrics";
export default function Results() {
  const { colors, ui, focusMode } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, toggleFavorite, ready } = useApp();
  const { isPro } = usePremium();
  const session = state.sessions.find((s) => s.id === id);
  const [cursor, setCursor] = useState(0);
  const [section, setSection] = useState("Overview");
  if (!ready)
    return (
      <Screen>
        <Text style={ui.body}>Loading session…</Text>
      </Screen>
    );
  if (!session)
    return (
      <Screen>
        <Header title="Session unavailable" back />
        <EmptyState
          title="This session is not on this device"
          body="It may have been deleted, or the link came from another device."
          action={
            <Button
              label="View sessions"
              onPress={() => router.replace("/(tabs)/sessions")}
            />
          }
        />
      </Screen>
    );
  const insights = session.insights.filter(
    (insight) => insight.kind === "movement",
  );
  const demoReport = { ...session, cameraVitals: false, vitals: [], insights };
  const run = async (action: () => Promise<void>) => {
    try {
      await action();
    } catch {
      Alert.alert("Could not complete action", "Please try again.");
    }
  };
  return (
    <Screen>
      <Header
        title={session.routeName}
        subtitle={`${session.climbType}${session.climbType !== "Bouldering" ? " · Earlier session" : ""} · ${new Date(session.date).toLocaleDateString()}`}
        back
        action={
          <IconButton
            icon={session.favorite ? "star" : "star-outline"}
            active={session.favorite}
            label="Toggle favorite"
            onPress={() => toggleFavorite(session.id)}
          />
        }
      />
      <View style={ui.between}>
        <Pill text={session.grade} />
        <Pill text="DEMO RESULTS" color={colors.purple} />
      </View>
      <VideoPreview video={session.video} cursor={cursor} onSeek={setCursor} />
      {focusMode && (
        <SegmentedControl
          options={["Overview", "Vitals", "Moves", "Insights"]}
          value={section}
          onChange={setSection}
        />
      )}
      {(!focusMode || section === "Overview") && (
        <>
          <Section title="The session at a glance" />
          <View style={ui.grid}>
            <MetricCard
              label="Duration"
              value={clock(session.durationSec)}
              icon="time-outline"
            />
            <MetricCard
              label="Detected moves · demo"
              value={session.movements.length}
              icon="footsteps-outline"
            />
          </View>
          <Card>
            <View style={ui.between}>
              <View style={{ flex: 1, gap: 5 }}>
                <Text style={ui.heading}>Efficiency · placeholder</Text>
                <Text style={ui.small}>
                  A demo score, not a validated measure.
                </Text>
              </View>
              <Text
                style={{ color: colors.blue, fontSize: 34, fontWeight: "700" }}
              >
                {session.efficiencyScore}
                <Text style={ui.small}>/100</Text>
              </Text>
            </View>
          </Card>
        </>
      )}
      {(!focusMode || section === "Vitals") && (
        <>
          <Section title="Vitals" />
          <Card>
            <Text style={ui.heading}>Heart rate</Text>
            <Text style={ui.body}>
              No Apple Watch heart-rate data is linked to this report.
            </Text>
            <Text style={ui.heading}>Respiratory rate</Text>
            <Text style={ui.body}>Respiratory rate was not recorded.</Text>
          </Card>
        </>
      )}
      {(!focusMode || section === "Moves") && (
        <>
          <Section title="Movement timeline" />
          <Text style={ui.small}>
            Tap a move to jump to that time in the video.
          </Text>
          <MovementTimeline
            movements={session.movements}
            marker={cursor}
            onSelect={setCursor}
          />
        </>
      )}
      {(!focusMode || section === "Insights") && (
        <>
          <Section
            title="AI insights"
            action={<Pill text="SIMULATED" color={colors.purple} />}
          />
          {insights.map((insight) => (
            <InsightCard
              key={insight.id}
              insight={insight}
              onSelect={setCursor}
            />
          ))}
        </>
      )}
      <Button
        label="Compare this session"
        variant="secondary"
        icon="git-compare-outline"
        onPress={() =>
          router.push(
            isPro
              ? { pathname: "/compare", params: { first: session.id } }
              : "/paywall",
          )
        }
      />
      <View style={ui.row}>
        <View style={{ flex: 1 }}>
          <Button
            label="Share"
            variant="secondary"
            icon="share-outline"
            onPress={() => void run(() => shareSession(demoReport))}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            label={isPro ? "Export JSON" : "Export · Pro"}
            variant="secondary"
            icon={isPro ? "download-outline" : "lock-closed-outline"}
            onPress={() =>
              isPro
                ? void run(() => exportSession(demoReport))
                : router.push("/paywall")
            }
          />
        </View>
      </View>
    </Screen>
  );
}
