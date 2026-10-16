import { ActivityIndicator, View } from "react-native";
import { Redirect, Tabs } from "expo-router";
import { useApp } from "../../providers/AppProvider";
import { Icon, IconName } from "../../components/Primitives";
import { useTheme } from "../../providers/ThemeProvider";
export default function TabLayout() {
  const { colors } = useTheme();
  const { ready, state } = useApp();
  if (!ready)
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.bg,
          justifyContent: "center",
        }}
      >
        <ActivityIndicator color={colors.blue} />
      </View>
    );
  if (!state.onboardingComplete) return <Redirect href="/onboarding" />;
  const tabs: { name: string; title: string; icon: IconName }[] = [
    { name: "index", title: "Home", icon: "home-outline" },
    { name: "analyze", title: "Analyze", icon: "scan-outline" },
    { name: "sessions", title: "Sessions", icon: "albums-outline" },
    { name: "progress", title: "Progress", icon: "stats-chart-outline" },
    { name: "profile", title: "Profile", icon: "person-outline" },
  ];
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.bg,
          borderTopColor: colors.line,
        },
        tabBarActiveTintColor: colors.blue,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 10, fontWeight: "600" },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      {tabs.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarIcon: ({ color }) => <Icon name={t.icon} color={color} />,
          }}
        />
      ))}
    </Tabs>
  );
}
