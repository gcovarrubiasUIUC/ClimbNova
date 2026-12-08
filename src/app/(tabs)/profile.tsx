import { Text, View } from "react-native";
import { router } from "expo-router";
import { useApp } from "../../providers/AppProvider";
import { ClimbAvailability } from "../../components/FocusControls";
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
import { useTheme } from "../../providers/ThemeProvider";
export default function Profile() {
  const { colors, ui } = useTheme();
  const { state, updateProfile } = useApp();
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
      </View>
      <Field
        label="Name"
        value={profile.name}
        onChange={(name) => updateProfile({ name })}
        maxLength={40}
      />
      <ClimbAvailability />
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
      <Button
        label="Apple Watch workouts"
        icon="watch-outline"
        variant="secondary"
        onPress={() => router.push("/watch-workout")}
      />

      <Button
        label="Settings & privacy"
        icon="settings-outline"
        variant="secondary"
        onPress={() => router.push("/settings")}
      />
    </Screen>
  );
}
