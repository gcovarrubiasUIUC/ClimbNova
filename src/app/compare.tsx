import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useApp } from "../providers/AppProvider";
import { Session } from "../types";
import {
  Screen,
  Header,
  Card,
  Section,
  EmptyState,
  Pill,
  Icon,
  DemoNotice,
} from "../components/Primitives";
import { PremiumGate } from "../components/PremiumGate";
import { SignalQualityBadge } from "../components/SignalQualityBadge";
import { LineChart } from "../components/LineChart";
import { useTheme } from "../providers/ThemeProvider";
import { clock, metrics } from "../utils/metrics";
function Pick({
  title,
  id,
  onChange,
  sessions,
}: {
  title: string;
  id: string;
  onChange: (id: string) => void;
  sessions: Session[];
}) {
  const { colors, ui } = useTheme();
  return (
    <Card>
      <Text style={ui.heading}>{title}</Text>
      {sessions.map((s) => (
        <Pressable
          key={s.id}
          accessibilityRole="button"
          accessibilityState={{ selected: id === s.id }}
          onPress={() => onChange(s.id)}
          style={({ pressed }) => [
            ui.between,
            { paddingVertical: 8, opacity: pressed ? 0.5 : 1 },
          ]}
        >
          <View style={{ flex: 1, gap: 3 }}>
            <Text
              style={{
                color: id === s.id ? colors.text : colors.muted,
                fontWeight: "600",
              }}
            >
              {s.routeName} · {s.grade}
            </Text>
            <Text style={ui.small}>
              {new Date(s.date).toLocaleDateString()}
            </Text>
          </View>
          <Icon
            name={id === s.id ? "radio-button-on" : "radio-button-off"}
            color={id === s.id ? colors.blue : colors.muted}
          />
        </Pressable>
      ))}
    </Card>
  );
}
function Comparison() {
  const { colors, ui } = useTheme();
  const { state } = useApp();
  const boulders = state.sessions.filter((s) => s.climbType === "Bouldering");
  const { first } = useLocalSearchParams<{ first?: string }>();
  const [aId, setA] = useState(first || boulders[0]?.id || "");
  const selected = boulders.find((s) => s.id === aId);
  const [bId, setB] = useState(
    boulders.find((s) => s.id !== aId && s.routeName === selected?.routeName)
      ?.id ||
      boulders.find((s) => s.id !== aId)?.id ||
      "",
  );
  const a = boulders.find((s) => s.id === aId),
    b = boulders.find((s) => s.id === bId);
  if (boulders.length < 2)
    return (
      <EmptyState
        title="Two attempts, more perspective"
        body="Add at least two sessions to compare your climbs."
      />
    );
  const end = Math.max(a?.durationSec || 0, b?.durationSec || 0);
  return (
    <>
      <Pick
        title="Attempt A"
        id={aId}
        sessions={boulders}
        onChange={(id) => {
          setA(id);
          if (id === bId) setB(boulders.find((s) => s.id !== id)?.id || "");
        }}
      />
      <Pick
        title="Attempt B"
        id={bId}
        sessions={boulders.filter((s) => s.id !== aId)}
        onChange={setB}
      />
      {a && b && (
        <>
          <Text style={ui.small}>
            {a.routeName === b.routeName
              ? "Same route · compare your attempts"
              : "Different routes · route difficulty may explain differences."}
          </Text>
          <Section title="Side by side" />
          <View style={{ flexDirection: "row", gap: 10 }}>
            {[a, b].map((s, i) => {
              const m = metrics(s);
              return (
                <Card key={s.id} style={{ flex: 1, padding: 12 }}>
                  <Pill
                    text={`ATTEMPT ${i ? "B" : "A"}`}
                    color={i ? colors.purple : colors.blue}
                  />
                  <Text style={[ui.heading, { fontSize: 15 }]}>
                    {s.routeName}
                  </Text>
                  <Text style={ui.body}>
                    {clock(s.durationSec)} · {s.grade}
                  </Text>
                  <Text style={ui.small}>Demo efficiency</Text>
                  <Text style={ui.heading}>{s.efficiencyScore}/100</Text>
                  <Text style={ui.small}>Avg estimated heart rate</Text>
                  <Text style={ui.heading}>
                    {s.vitals.length ? `${m.avgHr} bpm` : "Off"}
                  </Text>
                  {s.vitals.length > 0 && (
                    <SignalQualityBadge quality={m.quality} />
                  )}
                  <Text style={ui.small}>Avg estimated respiratory rate</Text>
                  <Text style={ui.heading}>
                    {s.vitals.length ? `${m.avgRr} br/min` : "Off"}
                  </Text>
                  {s.vitals.length > 0 && (
                    <SignalQualityBadge quality={m.quality} />
                  )}
                </Card>
              );
            })}
          </View>
          <Text style={ui.small}>
            Both columns share the same video-time axis. No multimodal alignment
            is performed.
          </Text>
          {(["heartRateBpm", "respiratoryRateBrpm"] as const).map((key) => (
            <View key={key} style={{ gap: 10 }}>
              <Text style={ui.heading}>
                {key === "heartRateBpm"
                  ? "Estimated heart rate"
                  : "Estimated respiratory rate"}
              </Text>
              <View style={{ flexDirection: "row", gap: 10 }}>
                {[a, b].map((s, i) => (
                  <Card key={s.id} style={{ flex: 1, padding: 8 }}>
                    <Text style={ui.small}>Attempt {i ? "B" : "A"}</Text>
                    {s.vitals.length > 0 ? (
                      <>
                        <SignalQualityBadge quality={metrics(s).quality} />
                        <LineChart
                          data={s.vitals.map((v) => ({
                            tSec: v.tSec,
                            value: v[key],
                          }))}
                          duration={end}
                          yDomain={[
                            Math.floor(
                              Math.min(
                                ...a.vitals.concat(b.vitals).map((v) => v[key]),
                              ) / 5,
                            ) *
                              5 -
                              5,
                            Math.ceil(
                              Math.max(
                                ...a.vitals.concat(b.vitals).map((v) => v[key]),
                              ) / 5,
                            ) *
                              5 +
                              5,
                          ]}
                          color={i ? colors.purple : colors.blue}
                        />
                      </>
                    ) : (
                      <Text style={ui.small}>Camera vitals off</Text>
                    )}
                  </Card>
                ))}
              </View>
            </View>
          ))}
          <DemoNotice />
        </>
      )}
    </>
  );
}
export default function Compare() {
  return (
    <Screen>
      <Header title="Find what changed" subtitle="Session comparison" back />
      <PremiumGate
        title="One route. Two perspectives."
        description="Compare demo movement and estimated vitals across attempts."
      >
        <Comparison />
      </PremiumGate>
    </Screen>
  );
}
