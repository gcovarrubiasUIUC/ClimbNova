import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { Session } from "../types";
import { useTheme } from "../providers/ThemeProvider";
import { clock, metrics } from "../utils/metrics";
import { Icon, IconButton, Pill } from "./Primitives";
import { SignalQualityBadge } from "./SignalQualityBadge";
export function SessionCard({
  session,
  onFavorite,
}: {
  session: Session;
  onFavorite: () => void;
}) {
  const { colors, ui } = useTheme();
  const m = metrics(session);
  return (
    <View style={ui.card}>
      <View style={ui.between}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`View ${session.routeName} details`}
          onPress={() =>
            router.push({
              pathname: "/results/[id]",
              params: { id: session.id },
            })
          }
          style={({ pressed }) => [
            ui.row,
            { flex: 1, opacity: pressed ? 0.55 : 1 },
          ]}
        >
          <View
            style={{
              width: 44,
              height: 48,
              backgroundColor: colors.blueSoft,
              borderRadius: 12,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name="triangle-outline" color={colors.blue} />
          </View>
          <View style={{ flexShrink: 1, gap: 3 }}>
            <Text style={[ui.heading, { fontSize: 17 }]}>
              {session.routeName}
            </Text>
            <Text style={ui.small}>
              {new Date(session.date).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              })}{" "}
              · {session.climbType}
              {session.climbType !== "Bouldering" ? " · Earlier session" : ""}
            </Text>
          </View>
        </Pressable>
        <IconButton
          icon={session.favorite ? "star" : "star-outline"}
          active={session.favorite}
          label={session.favorite ? "Remove favorite" : "Favorite session"}
          onPress={onFavorite}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${session.routeName}`}
        onPress={() =>
          router.push({ pathname: "/results/[id]", params: { id: session.id } })
        }
        style={({ pressed }) => ({ gap: 12, opacity: pressed ? 0.55 : 1 })}
      >
        <View style={ui.between}>
          <Pill text={session.grade} />
          <Text style={ui.body}>
            {clock(session.durationSec)} · {session.efficiencyScore}% demo
            efficiency
          </Text>
          <Icon name="arrow-forward" color={colors.blue} />
        </View>
        {session.vitals.length > 0 ? (
          <View style={[ui.between, { flexWrap: "wrap" }]}>
            <Text style={ui.small}>
              Avg estimated heart rate · {m.avgHr} bpm
            </Text>
            <SignalQualityBadge quality={m.quality} />
          </View>
        ) : (
          <Text style={ui.small}>Camera vitals off</Text>
        )}
      </Pressable>
    </View>
  );
}
