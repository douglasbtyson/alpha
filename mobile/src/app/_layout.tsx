import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import type { ReactElement } from "react";
import { View, useColorScheme } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { CheckBanner } from "../components/CheckBanner";
import { TopBar } from "../components/TopBar";
import { ActiveChecksProvider, useActiveChecks } from "../lib/activeChecks";
import { useNotifications } from "../lib/notifications";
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
          <ActiveChecksProvider>
            <Notifications />
            <ThemeProvider value={theme}>
              <StatusBar style="auto" />
              <Stack
                screenLayout={({ children, route }) => <WithBanner route={route}>{children}</WithBanner>}
                screenOptions={{
                  // A compact title bar, half the usual height (the Settings sheet keeps the standard one).
                  header: (props) => <TopBar {...props} />,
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
                <Stack.Screen name="history" options={{ title: "Recent checks" }} />
                <Stack.Screen name="settings" options={{ title: "Settings", presentation: "modal", header: undefined }} />
                <Stack.Screen name="backtap" options={{ title: "Set up" }} />
                <Stack.Screen name="scan" options={{ title: "Checking" }} />
                <Stack.Screen name="share" options={{ title: "Checking" }} />
              </Stack>
            </ThemeProvider>
          </ActiveChecksProvider>
        </SettingsProvider>
      </ShareProvider>
    </SafeAreaProvider>
  );
}

/** Registers for "check finished" notifications and opens the check when one is tapped. */
function Notifications() {
  useNotifications();
  return null;
}

/** Puts the check-status banner under the title bar of every screen (but not for the check already on screen). */
function WithBanner({ route, children }: { route: { name: string }; children: ReactElement }) {
  const { viewing } = useActiveChecks();
  if (route.name === "scan" || route.name === "share") return children;
  return (
    <View style={{ flex: 1 }}>
      <CheckBanner viewing={viewing} />
      {children}
    </View>
  );
}
