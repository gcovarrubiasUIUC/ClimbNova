import React from "react";
import {
  ActivityIndicator,
  ColorValue,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useTheme } from "../providers/ThemeProvider";
export type IconName = React.ComponentProps<typeof Ionicons>["name"];
export function Icon({
  name,
  color,
  size = 21,
}: {
  name: IconName;
  color?: ColorValue;
  size?: number;
}) {
  const { colors } = useTheme();
  color = color ?? colors.muted;
  return <Ionicons name={name} style={{ color }} size={size} />;
}
export function Screen({ children }: { children: React.ReactNode }) {
  const { ui } = useTheme();
  return (
    <SafeAreaView style={ui.page} edges={["top", "left", "right"]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={ui.content}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}
export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const { ui } = useTheme();
  return <View style={[ui.card, style]}>{children}</View>;
}
export function Button({
  label,
  onPress,
  icon,
  variant = "primary",
  disabled,
  loading,
  compact,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  variant?: "primary" | "secondary" | "ghost";
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor:
            variant === "primary"
              ? colors.primary
              : variant === "secondary"
                ? colors.raised
                : "transparent",
          opacity: disabled || loading ? 0.45 : pressed ? 0.65 : 1,
          paddingVertical: compact ? 10 : 16,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator
          color={variant === "primary" ? colors.onPrimary : colors.text}
        />
      ) : (
        icon && (
          <Icon
            name={icon}
            color={
              variant === "primary"
                ? colors.onPrimary
                : variant === "ghost"
                  ? colors.blue
                  : colors.text
            }
            size={19}
          />
        )
      )}
      <Text
        style={{
          color:
            variant === "primary"
              ? colors.onPrimary
              : variant === "ghost"
                ? colors.blue
                : colors.text,
          fontSize: compact ? 13 : 15,
          fontWeight: "700",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
export const PrimaryButton = Button;
export function IconButton({
  icon,
  onPress,
  label,
  active,
}: {
  icon: IconName;
  onPress: () => void;
  label: string;
  active?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? colors.line : colors.raised,
      })}
    >
      <Icon name={icon} color={active ? colors.blue : colors.text} />
    </Pressable>
  );
}
export function Header({
  title,
  subtitle,
  back = false,
  action,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  action?: React.ReactNode;
}) {
  const { ui } = useTheme();
  return (
    <View style={{ gap: 16 }}>
      {back && (
        <View style={ui.between}>
          <IconButton
            icon="arrow-back"
            label="Go back"
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace("/(tabs)")
            }
          />
          {action}
        </View>
      )}
      <View style={ui.between}>
        <View style={{ flex: 1, gap: 5 }}>
          <Text style={ui.title}>{title}</Text>
          {subtitle && <Text style={ui.body}>{subtitle}</Text>}
        </View>
        {!back && action}
      </View>
    </View>
  );
}
export function Section({
  title,
  action,
}: {
  title: string;
  action?: React.ReactNode;
}) {
  const { ui } = useTheme();
  return (
    <View style={ui.between}>
      <Text style={ui.heading}>{title}</Text>
      {action}
    </View>
  );
}
export function Pill({ text, color }: { text: string; color?: string }) {
  const { colors } = useTheme();
  color = color ?? colors.blue;
  return (
    <View
      style={{
        backgroundColor: `${color}18`,
        borderRadius: 8,
        paddingHorizontal: 9,
        paddingVertical: 5,
        alignSelf: "flex-start",
      }}
    >
      <Text
        style={{ color, fontSize: 11, fontWeight: "700", letterSpacing: 0.4 }}
      >
        {text}
      </Text>
    </View>
  );
}
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 5,
        backgroundColor: colors.card,
        padding: 5,
        borderRadius: 14,
      }}
    >
      {options.map((option) => (
        <Pressable
          key={option}
          accessibilityRole="button"
          accessibilityState={{ selected: value === option }}
          onPress={() => onChange(option)}
          style={({ pressed }) => ({
            flexGrow: 1,
            paddingVertical: 11,
            paddingHorizontal: 10,
            alignItems: "center",
            borderRadius: 10,
            backgroundColor: value === option ? colors.blueSoft : "transparent",
            opacity: pressed ? 0.55 : 1,
          })}
        >
          <Text
            style={{
              color: value === option ? colors.text : colors.muted,
              fontWeight: "600",
              fontSize: 12,
            }}
          >
            {option}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
export function ToggleRow({
  title,
  subtitle,
  value,
  onChange,
  disabled,
}: {
  title: string;
  subtitle?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const { colors, ui } = useTheme();
  return (
    <View style={ui.between}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={{ color: colors.text, fontSize: 14, fontWeight: "600" }}>
          {title}
        </Text>
        {subtitle && <Text style={ui.small}>{subtitle}</Text>}
      </View>
      <Switch
        accessibilityLabel={title}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ false: colors.line, true: colors.blue }}
        thumbColor="white"
      />
    </View>
  );
}
export function Field({
  label,
  value,
  onChange,
  placeholder,
  maxLength = 100,
  editable = true,
}: {
  label: string;
  value: string;
  onChange: (s: string) => void;
  placeholder?: string;
  maxLength?: number;
  editable?: boolean;
}) {
  const { colors, ui } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text style={ui.small}>{label}</Text>
      <TextInput
        editable={editable}
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        style={ui.input}
        maxLength={maxLength}
      />
    </View>
  );
}
export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  const { colors, ui } = useTheme();
  return (
    <Card style={{ alignItems: "center", paddingVertical: 36 }}>
      <Icon name="trail-sign-outline" size={38} color={colors.blue} />
      <Text style={ui.heading}>{title}</Text>
      <Text style={[ui.body, { textAlign: "center" }]}>{body}</Text>
      {action}
    </Card>
  );
}
export function DemoNotice() {
  const { colors, ui } = useTheme();
  return (
    <View style={[ui.row, { alignItems: "flex-start" }]}>
      <Icon name="flask-outline" size={16} color={colors.purple} />
      <Text style={[ui.small, { flex: 1 }]}>
        Demo analysis · synthetic results. Estimated camera vitals can be noisy
        during climbing.
      </Text>
    </View>
  );
}
const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    paddingHorizontal: 17,
    borderRadius: 13,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
});
