import { Text, View } from "react-native";
import { router } from "expo-router";
import { useApp } from "../../providers/AppProvider";
import { usePremium } from "../../hooks/usePremium";
import {
  Screen,
  Button,
  Card,
  Icon,
  IconButton,
  Section,
  Pill,
  DemoNotice,
  EmptyState,
} from "../../components/Primitives";
import { MetricCard } from "../../components/MetricCard";
import { SessionCard } from "../../components/SessionCard";
import { PremiumGate } from "../../components/PremiumGate";
import { WallArt } from "../../components/WallArt";
import { useTheme } from "../../providers/ThemeProvider";
import { average, quality, streak, weeklySessions } from "../../utils/metrics";
import { FocusToggle } from "../../components/FocusControls";
export default function Home() {
  const { colors, ui, focusMode } = useTheme();
  const { state, toggleFavorite, storageError } = useApp();
  const { isPro, remaining } = usePremium();
  const week = weeklySessions(
    state.sessions.filter((s) => s.climbType === "Bouldering"),
  );
  const samples = week.flatMap((s) => s.vitals);
  return (
    <Screen>
      <View style={ui.between}>
        <View style={ui.row}>
          <Icon name="triangle" color={colors.blue} size={22} />
          <Text
            style={{
              color: colors.text,
              fontSize: 18,
              fontWeight: "800",
              letterSpacing: -0.5,
            }}
          >
            ClimbNova
          </Text>
        </View>
        <IconButton
          icon="person-outline"
          label="Open profile"
          onPress={() => router.push("/(tabs)/profile")}
        />
      </View>
      <View style={{ gap: 7 }}>
        <Text style={ui.label}>YOUR NEXT MOVE STARTS HERE</Text>
        <Text style={ui.title}>
          Hey, {state.profile.name.split(" ")[0] || "Climber"}.
        </Text>
        <Text style={ui.body}>Climb with intention. Find your flow.</Text>
      </View>
      {storageError && (
        <Card>
          <Text style={{ color: colors.amber }}>{storageError}</Text>
        </Card>
      )}
      <Card
        style={{
          padding: 0,
          overflow: "hidden",
          backgroundColor: colors.hero,
          borderColor: colors.accentBorder,
        }}
      >
        <View style={{ padding: 20, paddingBottom: 0, gap: 10 }}>
          <Pill text="SEE YOUR CLIMB DIFFERENTLY" />
          <Text style={[ui.heading, { fontSize: 25, lineHeight: 31 }]}>
            Every move has{`\n`}a story.
          </Text>
          <Text style={[ui.body, { maxWidth: 245 }]}>
            Bring your climb into focus with video and estimated camera vitals.
          </Text>
        </View>
        <WallArt height={150} />
        <View style={{ padding: 16, paddingTop: 0 }}>
          <Button
            label="Analyze New Climb"
            icon="add"
            onPress={() => router.push("/(tabs)/analyze")}
          />
        </View>
      </Card>
      <Button
        label="Apple Watch workout"
        icon="watch-outline"
        variant="secondary"
        onPress={() => router.push("/watch-workout")}
      />
      <FocusToggle />
      <View style={ui.between}>
        <View style={ui.row}>
          <Icon name="flame-outline" color={colors.amber} />
          <Text style={{ color: colors.text, fontWeight: "600" }}>
            {streak(state.sessions.filter((s) => s.climbType === "Bouldering"))}{" "}
            day streak
          </Text>
        </View>
        <Text style={ui.small}>
          {isPro ? "Demo Pro active" : `${remaining} / 3 free analyses left`}
        </Text>
      </View>
      <Section
        title="This week"
        action={<Pill text="LAST 7 DAYS" color={colors.muted} />}
      />
      <View style={ui.grid}>
        <MetricCard
          label="Sessions"
          value={week.length}
          icon="albums-outline"
        />
        <MetricCard
          label="Time on the wall"
          value={Math.round(week.reduce((a, s) => a + s.durationSec, 0) / 60)}
          unit="min"
          icon="time-outline"
        />
        {!focusMode && (
          <>
            <MetricCard
              label="Avg estimated heart rate"
              value={
                samples.length
                  ? average(samples.map((s) => s.heartRateBpm))
                  : "—"
              }
              unit="bpm"
              quality={samples.length ? quality(samples) : undefined}
            />
            <MetricCard
              label="Avg estimated respiratory rate"
              value={
                samples.length
                  ? average(samples.map((s) => s.respiratoryRateBrpm))
                  : "—"
              }
              unit="br/min"
              quality={samples.length ? quality(samples) : undefined}
            />
          </>
        )}
      </View>
      {!focusMode && (
        <Card>
          <View style={ui.between}>
            <View style={{ gap: 6 }}>
              <Text style={ui.body}>Demo efficiency score</Text>
              <Text style={ui.small}>
                Placeholder · not a validated measure
              </Text>
            </View>
            <Text
              style={{ fontSize: 30, color: colors.blue, fontWeight: "700" }}
            >
              {week.length ? average(week.map((s) => s.efficiencyScore)) : "—"}
              <Text style={ui.small}> /100</Text>
            </Text>
          </View>
        </Card>
      )}
      <Section
        title="Recent session"
        action={
          <Button
            label="View all"
            compact
            variant="ghost"
            onPress={() => router.push("/(tabs)/sessions")}
          />
        }
      />
      {state.sessions[0] ? (
        <SessionCard
          session={state.sessions[0]}
          onFavorite={() => toggleFavorite(state.sessions[0].id)}
        />
      ) : (
        <EmptyState
          title="Your first climb awaits"
          body="Select a video to try a demo analysis."
        />
      )}
      {!focusMode && (
        <PremiumGate
          title="Same route. New perspective."
          description="Compare two attempts and discover what changed."
        >
          <Card>
            <Text style={ui.heading}>Compare your attempts</Text>
            <Button
              label="Open comparison"
              variant="secondary"
              onPress={() => router.push("/compare")}
            />
          </Card>
        </PremiumGate>
      )}
      <DemoNotice />
    </Screen>
  );
}
