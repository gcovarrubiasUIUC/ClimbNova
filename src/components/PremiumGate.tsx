import React from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { usePremium } from "../hooks/usePremium";
import { Button, Card, Icon, Pill } from "./Primitives";
import { useTheme } from "../providers/ThemeProvider";
export function PremiumGate({
  children,
  title = "Go a little deeper",
  description = "Unlock more ways to understand your climbing.",
  compact = false,
}: {
  children: React.ReactNode;
  title?: string;
  description?: string;
  compact?: boolean;
}) {
  const { colors, ui } = useTheme();
  const { isPro } = usePremium();
  if (isPro) return <>{children}</>;
  return (
    <Card style={{ borderColor: colors.accentBorder }}>
      <View style={ui.between}>
        <Icon name="lock-closed-outline" color={colors.purple} />
        <Pill text="CLIMBNOVA PRO" color={colors.purple} />
      </View>
      <Text style={ui.heading}>{title}</Text>
      <Text style={ui.body}>{description}</Text>
      {!compact && (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ gap: 8, opacity: 0.3 }}
        >
          <View
            style={{
              height: 9,
              width: "85%",
              backgroundColor: colors.muted,
              borderRadius: 8,
            }}
          />
          <View
            style={{
              height: 9,
              width: "65%",
              backgroundColor: colors.muted,
              borderRadius: 8,
            }}
          />
        </View>
      )}
      <Button
        label="Explore Pro"
        icon="arrow-forward"
        variant="secondary"
        onPress={() => router.push("/paywall")}
      />
    </Card>
  );
}
