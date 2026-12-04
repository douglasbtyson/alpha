import { DarkTheme, DefaultTheme, Stack, ThemeProvider, router, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, type ReactElement } from "react";
import { View, useColorScheme } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { CheckBanner } from "../components/CheckBanner";
import { TopBar } from "../components/TopBar";
import { ActiveChecksProvider, useActiveChecks } from "../lib/activeChecks";
import { auditToOpen, jumpFor } from "../lib/autoOpen";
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
            <AutoOpen />
            <ThemeProvider value={theme}>
              <StatusBar style="auto" />
              <Stack
                screenLayout={({ children, route }) => <WithBanner route={route}>{children}</WithBanner>}
                screenOptions={{
                  // A compact title bar, a little shorter than the usual one (the Settings sheet keeps the standard one).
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
                <Stack.Screen name="report/[id]" options={{ title: "Audit" }} />
                <Stack.Screen name="history" options={{ title: "My Audits" }} />
                <Stack.Screen name="settings" options={{ title: "Settings", presentation: "modal", header: undefined }} />
                <Stack.Screen name="backtap" options={{ title: "Set up" }} />
                <Stack.Screen name="scan" options={{ title: "Auditing" }} />
                <Stack.Screen name="share" options={{ title: "Auditing" }} />
              </Stack>
            </ThemeProvider>
          </ActiveChecksProvider>
        </SettingsProvider>
      </ShareProvider>
    </SafeAreaProvider>
  );
}

/** Registers for "audit finished" notifications and opens the audit when one is tapped. */
function Notifications() {
  useNotifications();
  return null;
}

/**
 * Goes straight to an audit's screen as soon as it starts, however it was started (Back Tap, the
 * Share sheet, the computer), including when you come back to the app while one is running. Each
 * audit is opened once: go back from it and it stays in the status banner instead.
 */
function AutoOpen() {
  const path = usePathname();
  const { jobs, loaded, viewing } = useActiveChecks();
  const seen = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!loaded) {
      // Nothing heard yet, or a different server: what's running when the list arrives isn't new.
      seen.current = undefined;
      return;
    }
    const { open, seen: next } = auditToOpen(jobs, seen.current);
    if (!open) {
      seen.current = next;
      return;
    }
    const step = jumpFor(path, open, viewing);
    if (step === "wait") return;
    seen.current = next;
    if (step === "open") router.push({ pathname: "/report/[id]", params: { id: open.id } });
  }, [jobs, loaded, path, viewing]);
  return null;
}

/** Puts the audit-status banner under the title bar of every screen (but not for the audit already on screen). */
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
