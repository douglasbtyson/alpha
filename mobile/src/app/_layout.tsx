import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SettingsProvider } from "../lib/settings";
import { ShareProvider } from "../lib/share";
import { useColors } from "../lib/theme";

export default function RootLayout() {
  const scheme = useColorScheme();
  const c = useColors();
  const base = scheme === "dark" ? DarkTheme : DefaultTheme;
  const theme = { ...base, colors: { ...base.colors, primary: c.accent, background: c.bg, card: c.surface, text: c.text, border: c.border } };
  return (
    <SafeAreaProvider>
      {/* First, so a share from another app is picked up however troonooz was opened. */}
      <ShareProvider>
        <SettingsProvider>
          <ThemeProvider value={theme}>
            <StatusBar style="auto" />
            <Stack
              screenOptions={{
                // iOS 26 makes the title bar see-through by default, which lets screens slide under it.
                headerTransparent: false,
                headerStyle: { backgroundColor: c.surface },
                headerTintColor: c.accent,
                headerTitleStyle: { color: c.text },
                contentStyle: { backgroundColor: c.bg },
              }}
            >
              <Stack.Screen name="index" options={{ title: "troonooz" }} />
              <Stack.Screen name="report/[id]" options={{ title: "Check" }} />
              <Stack.Screen name="settings" options={{ title: "Settings", presentation: "modal" }} />
              <Stack.Screen name="backtap" options={{ title: "Set up" }} />
              <Stack.Screen name="scan" options={{ title: "Checking" }} />
              <Stack.Screen name="share" options={{ title: "Checking" }} />
            </Stack>
          </ThemeProvider>
        </SettingsProvider>
      </ShareProvider>
    </SafeAreaProvider>
  );
}
