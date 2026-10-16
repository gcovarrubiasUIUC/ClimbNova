import { createContext, useContext, useMemo } from "react";
import { useColorScheme } from "react-native";
import {
  createStyles,
  darkColors,
  lightColors,
  Palette,
} from "../config/theme";
import { useApp } from "./AppProvider";
interface Theme {
  colors: Palette;
  ui: ReturnType<typeof createStyles>;
  isDark: boolean;
  focusMode: boolean;
}
const ThemeContext = createContext<Theme | null>(null);
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const { state } = useApp();
  const isDark =
    state.settings.theme === "System"
      ? system === "dark"
      : state.settings.theme === "Dark";
  const focusMode = state.settings.focusMode;
  const value = useMemo(() => {
    const colors = isDark ? darkColors : lightColors;
    return { colors, ui: createStyles(colors, focusMode), isDark, focusMode };
  }, [isDark, focusMode]);
  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}
export function useTheme() {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error("ThemeProvider is missing");
  return theme;
}
