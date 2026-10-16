import { useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { useApp } from "../../providers/AppProvider";
import {
  Screen,
  Header,
  Card,
  Section,
  SegmentedControl,
  Button,
  Icon,
  Pill,
  DemoNotice,
} from "../../components/Primitives";
import { LineChart } from "../../components/LineChart";
import { SignalQualityBadge } from "../../components/SignalQualityBadge";
import { PremiumGate } from "../../components/PremiumGate";
import { useTheme } from "../../providers/ThemeProvider";
import { average, metrics, quality, weeklySessions } from "../../utils/metrics";
export default function Progress() {
  const { colors, ui } = useTheme();
  const { state, updateProfile } = useApp();
  const boulders = state.sessions.filter((s) => s.climbType === "Bouldering");
  const [now] = useState(Date.now);
  const [period, setPeriod] = useState<"Weekly" | "Monthly">("Weekly");
  const sessions = weeklySessions(boulders, period === "Weekly" ? 7 : 30)
    .slice()
    .reverse();
  const vitals = sessions.flatMap((s) => s.vitals);
  const start = now - (period === "Weekly" ? 7 : 30) * 86400000;
  const end = (period === "Weekly" ? 7 : 30) * 86400;
  const points = (get: (s: (typeof sessions)[number]) => number) =>
    sessions.map((s) => ({
      tSec: (new Date(s.date).getTime() - start) / 1000,
      value: get(s),
    }));
  const labels = [
    new Date(start).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    }),
    "",
    "Today",
  ];
  const vgrades = sessions
    .filter((s) => s.climbType === "Bouldering" && /^V\d+$/.test(s.grade))
    .map((s) => Number(s.grade.slice(1)));
  const hardest = vgrades.length ? `V${Math.max(...vgrades)}` : "—";
  const week = weeklySessions(boulders);
  return (
    <Screen>
      <Header
        title="Find your upward trend"
        subtitle="Small changes. Stronger climbing."
      />
      <SegmentedControl
        options={["Weekly", "Monthly"] as const}
        value={period}
        onChange={setPeriod}
      />
      <DemoNotice />
      <Card>
        <View style={ui.between}>
          <Text style={ui.heading}>Demo efficiency</Text>
          <Pill text="PLACEHOLDER" />
        </View>
        <Text style={{ color: colors.text, fontSize: 36, fontWeight: "700" }}>
          {sessions.length
            ? average(sessions.map((s) => s.efficiencyScore))
            : "—"}
          <Text style={ui.small}> /100</Text>
        </Text>
        <LineChart
          data={points((s) => s.efficiencyScore)}
          duration={end}
          labels={labels}
        />
      </Card>
      <PremiumGate
        title="Follow your rhythm over time"
        description="Unlock estimated vitals trends and compare your attempts."
      >
        <Card>
          <Text style={ui.heading}>Avg estimated heart rate</Text>
          {vitals.length > 0 && (
            <SignalQualityBadge quality={quality(vitals)} />
          )}
          <LineChart
            data={points((s) => metrics(s).avgHr).filter((p) => p.value > 0)}
            duration={end}
            labels={labels}
          />
          <Text style={ui.small}>bpm · synthetic demo estimates</Text>
        </Card>
        <Card>
          <Text style={ui.heading}>Avg estimated respiratory rate</Text>
          {vitals.length > 0 && (
            <SignalQualityBadge quality={quality(vitals)} />
          )}
          <LineChart
            data={points((s) => metrics(s).avgRr).filter((p) => p.value > 0)}
            duration={end}
            labels={labels}
            color={colors.purple}
          />
          <Text style={ui.small}>breaths/min · synthetic demo estimates</Text>
        </Card>
      </PremiumGate>
      <Card>
        <View style={ui.between}>
          <Text style={ui.heading}>Hardest bouldering grade</Text>
          <Pill text={hardest} />
        </View>
        <LineChart
          data={points((s) =>
            s.climbType === "Bouldering" && /^V\d+$/.test(s.grade)
              ? Number(s.grade.slice(1))
              : -1,
          ).filter((p) => p.value >= 0)}
          duration={end}
          labels={labels}
          color={colors.green}
          yDomain={[0, Math.max(6, ...vgrades) + 1]}
        />
        <Text style={ui.small}>V-scale · grades are entered by you.</Text>
      </Card>
      <Section title="Personal bests" />
      <View style={ui.grid}>
        <Card style={{ flex: 1 }}>
          <Icon name="trophy-outline" color={colors.amber} />
          <Text style={ui.heading}>
            {boulders.length
              ? Math.max(...boulders.map((s) => s.efficiencyScore))
              : "—"}{" "}
            /100
          </Text>
          <Text style={ui.small}>Best demo efficiency</Text>
        </Card>
        <Card style={{ flex: 1 }}>
          <Icon name="footsteps-outline" color={colors.blue} />
          <Text style={ui.heading}>
            {boulders.length
              ? Math.max(...boulders.map((s) => s.movements.length))
              : 0}{" "}
            moves
          </Text>
          <Text style={ui.small}>Longest demo sequence</Text>
        </Card>
      </View>
      <Section title="Your weekly goal" />
      <Card>
        <View style={ui.between}>
          <Text style={ui.heading}>
            {week.length} / {state.profile.weeklyGoal} sessions
          </Text>
          <Icon name="flag-outline" color={colors.green} />
        </View>
        <View
          style={{ height: 6, borderRadius: 4, backgroundColor: colors.line }}
        >
          <View
            style={{
              height: 6,
              borderRadius: 4,
              backgroundColor: colors.green,
              width: `${Math.min(100, (week.length / state.profile.weeklyGoal) * 100)}%`,
            }}
          />
        </View>
        <SegmentedControl
          options={["2 sessions", "3 sessions", "5 sessions"]}
          value={`${state.profile.weeklyGoal} sessions`}
          onChange={(v) => updateProfile({ weeklyGoal: Number(v[0]) })}
        />
      </Card>
      <Section title="Milestones" />
      <View style={ui.grid}>
        {[
          {
            name: "First ascent",
            icon: "flag-outline" as const,
            earned: boulders.length > 0,
          },
          {
            name: "Consistent",
            icon: "flame-outline" as const,
            earned: week.length >= 3,
          },
          {
            name: "Ten climbs",
            icon: "medal-outline" as const,
            earned: boulders.length >= 10,
          },
        ].map((b) => (
          <Card
            key={b.name}
            style={{
              flex: 1,
              minWidth: 90,
              alignItems: "center",
              opacity: b.earned ? 1 : 0.4,
            }}
          >
            <Icon name={b.icon} color={colors.amber} size={26} />
            <Text style={[ui.small, { textAlign: "center" }]}>{b.name}</Text>
            <Text style={{ fontSize: 10, color: colors.muted }}>
              {b.earned ? "Earned · demo" : "Keep climbing"}
            </Text>
          </Card>
        ))}
      </View>
      <Button
        label="Compare sessions"
        variant="secondary"
        onPress={() => router.push("/compare")}
      />
    </Screen>
  );
}
