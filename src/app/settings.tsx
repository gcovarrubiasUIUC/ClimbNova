import { Alert, Text } from "react-native";
import { router } from "expo-router";
import { useApp } from "../providers/AppProvider";
import {
  Screen,
  Header,
  Card,
  Section,
  Button,
  SegmentedControl,
  ToggleRow,
} from "../components/Primitives";
import { useTheme } from "../providers/ThemeProvider";
export default function Settings() {
  const { ui } = useTheme();
  const { state, updateSettings, deleteData, reloadDemo } = useApp();
  return (
    <Screen>
      <Header
        title="Settings"
        subtitle="Keep ClimbNova working your way."
        back
      />
      <Section title="Preferences" />
      <Card>
        <Text style={ui.body}>
          Units preference (saved for future distance metrics)
        </Text>
        <SegmentedControl
          options={["Metric", "Imperial"] as const}
          value={state.settings.units}
          onChange={(units) => updateSettings({ units })}
        />
        <ToggleRow
          title="Notifications"
          subtitle="Preference only · no notifications are sent"
          value={state.settings.notifications}
          onChange={(notifications) => updateSettings({ notifications })}
        />
        <Text style={ui.heading}>Appearance</Text>
        <SegmentedControl
          options={["Light", "Dark", "System"] as const}
          value={state.settings.theme}
          onChange={(theme) => updateSettings({ theme })}
        />
        <ToggleRow
          title="Focus mode"
          subtitle="Larger text, a simpler home, and one step at a time."
          value={state.settings.focusMode}
          onChange={(focusMode) => updateSettings({ focusMode })}
        />
      </Card>
      <Section title="Privacy & data" />
      <Card>
        <Text style={ui.heading}>Your climbs stay with you</Text>
        <Text style={ui.body}>
          Selected and recorded videos are copied into this app’s storage.
          Session results, favorites, profile, theme, Focus mode, analysis
          drafts, and movement reports are saved on this device. Tapping Analyze
          movement sends the clip to your computer for processing. Uninstalling
          the app or clearing Expo Go’s data may remove them.
        </Text>
        <Text style={ui.small}>
          Estimated vitals and AI feedback are synthetic demo data. YouTube
          links are placeholders. No camera-based physiological measurements are
          performed.
        </Text>
        <Button
          label="Delete all local data"
          variant="secondary"
          icon="trash-outline"
          onPress={() =>
            Alert.alert(
              "Delete local ClimbNova data?",
              "Removes saved sessions, copied videos, profile preferences, and movement reports. Your original photo-library videos stay in the library.",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Delete",
                  style: "destructive",
                  onPress: () =>
                    void deleteData()
                      .then(() =>
                        Alert.alert(
                          "Deleted",
                          "Local ClimbNova data has been cleared.",
                        ),
                      )
                      .catch(() =>
                        Alert.alert("Could not delete", "Please try again."),
                      ),
                },
              ],
            )
          }
        />
      </Card>
      <Section title="Prototype tools" />
      <Button
        label="Restore sample sessions"
        variant="secondary"
        onPress={() =>
          Alert.alert(
            "Replace session history?",
            "This replaces current session cards with the sample dataset.",
            [
              { text: "Cancel", style: "cancel" },
              { text: "Restore demo", onPress: reloadDemo },
            ],
          )
        }
      />

      <Button
        label="Replay onboarding"
        variant="secondary"
        onPress={() => router.push("/onboarding")}
      />
      <Section title="Support" />
      <Button
        label="Help & camera setup"
        variant="secondary"
        icon="help-circle-outline"
        onPress={() =>
          Alert.alert(
            "Get started",
            "Analyze → Choose from library, Record, YouTube, or Try a sample climb. Select a grade and start the simulated analysis. Use bright light and a steady, safely positioned phone. If video permission is denied, enable it in iPhone Settings for Expo Go.",
          )
        }
      />
      <Button
        label="About ClimbNova"
        variant="secondary"
        onPress={() =>
          Alert.alert(
            "ClimbNova · frontend prototype",
            "Built for bouldering exploration. Expo SDK 58. Demo sessions use simulated analysis.",
          )
        }
      />
      <Button
        label="Sign out"
        variant="ghost"
        onPress={() =>
          Alert.alert(
            "Local profile",
            "No account is signed in. Authentication will be added later. Your local data stays on this device.",
          )
        }
      />
    </Screen>
  );
}
