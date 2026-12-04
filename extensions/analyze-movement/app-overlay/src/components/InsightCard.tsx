import { Text, View } from "react-native";
import { Insight, SignalQuality } from "../types";
import { Button, Card, Icon } from "./Primitives";
import { PremiumGate } from "./PremiumGate";
import { SignalQualityBadge } from "./SignalQualityBadge";
import { useTheme } from "../providers/ThemeProvider";
import { clock } from "../utils/metrics";
export function InsightCard({
  insight,
  quality,
  onSelect,
}: {
  insight: Insight;
  quality?: SignalQuality;
  onSelect: (t: number) => void;
}) {
  const { ui, colors } = useTheme();
  const content = (
    <Card>
      <View style={ui.row}>
        <Icon
          name={
            insight.kind === "heart"
              ? "heart-outline"
              : insight.kind === "breathing"
                ? "pulse-outline"
                : "footsteps-outline"
          }
          color={colors.purple}
        />
        <Text style={[ui.heading, { fontSize: 16, flex: 1 }]}>
          {insight.title}
        </Text>
      </View>
      <Text style={ui.body}>{insight.body}</Text>
      {insight.kind !== "movement" && quality && (
        <SignalQualityBadge quality={quality} />
      )}
      <Button
        compact
        variant="ghost"
        label={`Review at ${clock(insight.tSec)}`}
        onPress={() => onSelect(insight.tSec)}
      />
    </Card>
  );
  return insight.premium ? (
    <PremiumGate
      title="Your final push"
      description="Unlock the complete demo insight for this attempt."
    >
      {content}
    </PremiumGate>
  ) : (
    content
  );
}
