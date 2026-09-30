import { Alert, Text, View } from "react-native";
import { router } from "expo-router";
import { useApp } from "../../providers/AppProvider";
import { usePremium } from "../../hooks/usePremium";
import { gripForceService } from "../../services/gripForce";
import { heartRateWearableService } from "../../services/heartRateWearable";
import {
  Screen,
  Header,
  Card,
  Field,
  SegmentedControl,
  Section,
  Button,
  Icon,
  Pill,
} from "../../components/Primitives";
import { colors, ui } from "../../config/theme";
export default function Profile() {
  const { state, updateProfile } = useApp();
  const { isPro, remaining } = usePremium();
  const profile = state.profile;
  return (
    <Screen>
      <Header
        title="Your profile"
        action={
          <Button
            compact
            label="Settings"
            variant="ghost"
            onPress={() => router.push("/settings")}
          />
        }
      />
      <View style={{ alignItems: "center", gap: 12, paddingVertical: 8 }}>
        <View
          style={{
            width: 84,
            height: 84,
            borderRadius: 42,
            backgroundColor: colors.blueSoft,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 1,
            borderColor: colors.blue,
          }}
        >
          <Text style={{ fontSize: 32, color: colors.blue, fontWeight: "700" }}>
            {profile.name.slice(0, 1).toUpperCase() || "C"}
          </Text>
        </View>
        <Pill
          text={isPro ? "DEMO PRO MEMBER" : "FREE EXPLORER"}
          color={isPro ? colors.purple : colors.blue}
        />
      </View>
      <Field
        label="Name"
        value={profile.name}
        onChange={(name) => updateProfile({ name })}
        maxLength={40}
      />
      <Text style={ui.small}>Preferred climbing type</Text>
      <SegmentedControl
        options={["Bouldering", "Top Rope", "Lead"] as const}
        value={profile.preferredType}
        onChange={(preferredType) => updateProfile({ preferredType })}
      />
      <Text style={ui.small}>Experience level</Text>
      <SegmentedControl
        options={["New climber", "Intermediate", "Advanced"] as const}
        value={profile.experience}
        onChange={(experience) => updateProfile({ experience })}
      />
      <Field
        label="Typical grade"
        value={profile.typicalGrade}
        onChange={(typicalGrade) => updateProfile({ typicalGrade })}
        maxLength={12}
      />
      <Section title="Connected devices" />
      <Card>
        <View style={ui.between}>
          <View style={ui.row}>
            <Icon name="videocam-outline" color={colors.blue} />
            <Text style={{ color: colors.text, fontWeight: "600" }}>
              Camera vitals
            </Text>
          </View>
          <Pill text="ACTIVE · DEMO" color={colors.green} />
        </View>
        <Text style={ui.small}>
          Estimated heart and respiratory rate. Synthetic data until the camera
          models are connected.
        </Text>
      </Card>
      {[
        { name: "Smartwatch", service: heartRateWearableService },
        { name: "Grip sensor", service: gripForceService },
      ].map((device) => (
        <Card key={device.name}>
          <View style={ui.between}>
            <View style={{ gap: 4 }}>
              <Text style={ui.heading}>{device.name}</Text>
              <Text style={ui.small}>
                Not connected · {device.service.getStatus().message}
              </Text>
            </View>
            <Button
              compact
              label="Connect"
              variant="secondary"
              onPress={() =>
                Alert.alert(
                  "Coming soon",
                  `${device.name} integration is a future feature. No connection is attempted.`,
                )
              }
            />
          </View>
        </Card>
      ))}
      <Card style={{ borderColor: "#344067" }}>
        <View style={ui.between}>
          <Text style={ui.heading}>
            {isPro ? "ClimbNova Pro" : "ClimbNova Free"}
          </Text>
          <Icon name="sparkles-outline" color={colors.purple} />
        </View>
        <Text style={ui.body}>
          {isPro
            ? "Local demo access. No active paid subscription."
            : `${remaining} of 3 free demo analyses left this month.`}
        </Text>
        <Button
          label={isPro ? "View demo subscription" : "Explore Pro"}
          onPress={() => router.push("/paywall")}
        />
      </Card>
      <Button
        label="Settings & privacy"
        icon="settings-outline"
        variant="secondary"
        onPress={() => router.push("/settings")}
      />
    </Screen>
  );
}
