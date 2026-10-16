import { useState } from "react";
import { Alert, Text, View } from "react-native";
import { router } from "expo-router";
import { usePremium } from "../hooks/usePremium";
import { demoPricing } from "../services/subscription";
import {
  Screen,
  Header,
  Card,
  Button,
  Icon,
  Pill,
  SegmentedControl,
} from "../components/Primitives";
import { PaywallFeatureRow } from "../components/PaywallFeatureRow";
import { useTheme } from "../providers/ThemeProvider";
export default function Paywall() {
  const { colors, ui } = useTheme();
  const { isPro, subscribe, restore } = usePremium();
  const [plan, setPlan] = useState<"Monthly" | "Annual">("Annual");
  return (
    <Screen>
      <Header
        title="A new perspective\non your climbing."
        subtitle="Meet ClimbNova Pro."
        back
      />
      <View style={{ alignItems: "center", paddingVertical: 8, gap: 14 }}>
        <View
          style={{
            padding: 18,
            borderRadius: 24,
            backgroundColor: colors.blueSoft,
          }}
        >
          <Icon name="sparkles" size={42} color={colors.blue} />
        </View>
        <Pill text="DEMO SUBSCRIPTION · NO CHARGE" color={colors.purple} />
      </View>
      <Card>
        <View style={ui.row}>
          <Text style={[ui.label, { flex: 1 }]}>YOUR TOOLKIT</Text>
          <Text style={[ui.label, { width: 62, textAlign: "center" }]}>
            FREE
          </Text>
          <Text
            style={[
              ui.label,
              { width: 42, textAlign: "center", color: colors.blue },
            ]}
          >
            PRO
          </Text>
        </View>
        {[
          { label: "Analyses per month", free: "3" },
          { label: "Full AI insights", free: "Basic" },
          { label: "Session comparison", free: "—" },
          { label: "Advanced trends", free: "—" },
          { label: "Export session data", free: "—" },
          { label: "Priority processing", free: "—" },
        ].map((f) => (
          <PaywallFeatureRow key={f.label} {...f} />
        ))}
        <Text style={ui.small}>
          Pro analyses are unlimited in this demo. Processing priority and all
          AI benefits are simulated.
        </Text>
      </Card>
      <SegmentedControl
        options={["Monthly", "Annual"] as const}
        value={plan}
        onChange={setPlan}
      />
      <Card style={{ borderColor: colors.blue, backgroundColor: colors.hero }}>
        <View style={ui.between}>
          <Text style={ui.heading}>{plan} Pro</Text>
          {plan === "Annual" && <Pill text={`SAVE ${demoPricing.savings}%`} />}
        </View>
        <Text style={{ color: colors.text, fontSize: 40, fontWeight: "800" }}>
          ${plan === "Annual" ? demoPricing.annual : demoPricing.monthly}
          <Text style={ui.body}> /{plan === "Annual" ? "year" : "month"}</Text>
        </Text>
        <Text style={ui.body}>
          {demoPricing.trialDays}-day free trial · illustrative offer
        </Text>
        <Text style={ui.small}>
          Sample USD pricing only. No trial starts, payment is collected, or
          automatic renewal occurs.
        </Text>
      </Card>
      <Button
        label={isPro ? "Demo Pro is active" : "Subscribe · activate demo Pro"}
        icon="sparkles-outline"
        onPress={() => {
          if (isPro) {
            if (router.canGoBack()) router.back();
            else router.replace("/(tabs)");
            return;
          }
          subscribe(plan === "Annual" ? "annual" : "monthly");
          Alert.alert(
            "Demo Pro activated",
            "Premium features are unlocked locally. You have not been charged.",
          );
          if (router.canGoBack()) router.back();
          else router.replace("/(tabs)");
        }}
      />
      <Button
        label="Restore purchases"
        variant="ghost"
        compact
        onPress={restore}
      />
      <View style={[ui.row, { justifyContent: "center" }]}>
        <Button
          label="Terms"
          variant="ghost"
          compact
          onPress={() =>
            Alert.alert(
              "Demo terms",
              "This is a student frontend prototype. Prices, offers, analyses, and subscriptions are simulated. No purchase contract is created.",
            )
          }
        />
        <Button
          label="Privacy"
          variant="ghost"
          compact
          onPress={() =>
            Alert.alert(
              "Privacy",
              "Selected videos are copied into app storage on this device. Nothing is uploaded by ClimbNova. Delete local data in Settings. Sharing or exporting is an action you choose.",
            )
          }
        />
      </View>
    </Screen>
  );
}
