import { DarkTheme, DefaultTheme, Stack, ThemeProvider, router, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, type ReactElement } from "react";
import { View, useColorScheme } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BackForward } from "../components/BackForward";
import { CheckBanner } from "../components/CheckBanner";
import { Logo } from "../components/Logo";
import { SetupReminder } from "../components/SetupReminder";
import { Sounds } from "../components/Sounds";
import { BIG_TITLE, TopBar, TopBarButton, TopBarCaret, TopBarMenuButton, TopBarUpload, goToMyScoops } from "../components/TopBar";
import { ActiveChecksProvider, useActiveChecks } from "../lib/activeChecks";
import { auditToOpen, jumpFor } from "../lib/autoOpen";
import { useKeepAwake } from "../lib/keepAwake";
import { useNotifications } from "../lib/notifications";
import { SettingsProvider, useSettings } from "../lib/settings";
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
            <SetupReminder />
            <KeepAwakeWhileAuditing />
            {/* The hum in the background, the pulse while a scoop runs, and the boop when one is done (the owner asked for these in December 2026). */}
            <Sounds />
            <ThemeProvider value={theme}>
              <StatusBar style="auto" />
              <Stack
                screenLayout={({ children, route }) => <WithBanner route={route}>{children}</WithBanner>}
                screenOptions={{
                  // A compact title bar, a little shorter than the usual one (the Settings sheet keeps the standard one).
                  header: (props) => <TopBar {...props} />,
                  // My HQ (the list of past scoops; called Home until the owner renamed it in December 2026) on the left of every screen,
                  // never Back (the owner asked for this in December 2026), but My HQ itself, where Back returns to the main screen; the
                  // yellow arrows go back.
                  headerLeft: () => <TopBarButton label="My HQ" accessibilityLabel="My HQ, your scoops" onPress={goToMyScoops} />,
                  // The menu (three bars, for Settings) is on the right of every screen's title bar.
                  headerRight: () => <TopBarMenuButton accessibilityLabel="Settings" onPress={() => router.push("/settings")} />,
                  // iOS 26 makes the title bar see-through by default, which lets screens slide under it.
                  headerTransparent: false,
                  headerStyle: { backgroundColor: c.surface },
                  headerTintColor: c.accent,
                  headerTitleStyle: { color: c.text },
                  contentStyle: { backgroundColor: c.bg },
                }}
              >
                {/* A scoop's screens show the troonooz logo in the title bar (the owner asked for it in December 2026), or, once
                    the scoop is known, Media for a post scoop and Market for a product scoop (lib/barWord.ts, set by CheckView). */}
                <Stack.Screen name="index" options={{ title: "troonooz", headerTitle: () => <Logo /> }} />
                {/* Opened along the arm from My HQ (`via`), a scoop's screen has no slide of its own: the move along the arm is its animation (lib/travel.ts). */}
                <Stack.Screen name="report/[id]" options={({ route }) => ({ title: "Scoop", headerTitle: () => <Logo />, animation: alongArm(route.params) ? "none" : "default" })} />
                {/* Upload on the left of My HQ's title bar, in place of Back, and its title 30% larger (the owner asked for both in
                    December 2026). My HQ lives on the left of the scoops, so it slides in from the left, unless the view moves to it
                    along a scoop's arm. */}
                <Stack.Screen
                  name="history"
                  options={({ route }) => ({
                    title: "My HQ",
                    headerTitleStyle: { color: c.text, fontSize: BIG_TITLE },
                    headerLeft: () => <TopBarUpload />,
                    animation: alongArm(route.params) ? "none" : "slide_from_left",
                  })}
                />
                {/* A yellow back arrow on the left closes Settings (the owner asked for it in December 2026). */}
                <Stack.Screen
                  name="settings"
                  options={{ title: "Settings", presentation: "modal", header: undefined, headerLeft: () => <TopBarCaret accessibilityLabel="Back" onPress={() => router.back()} />, headerRight: () => null }}
                />
                <Stack.Screen name="backtap" options={{ title: "Double-tap scoop" }} />
                {/* Opened by a connect link (troonooz://connect?server=…), which the owner sends from Settings' People card. */}
                <Stack.Screen name="connect" options={{ title: "Connect" }} />
                <Stack.Screen name="scan" options={{ title: "Starting the scoop" }} />
                <Stack.Screen name="share" options={{ title: "Starting the scoop" }} />
              </Stack>
              {/* The yellow back and forward arrows at the bottom of the screen, over every screen. */}
              <BackForward />
            </ThemeProvider>
          </ActiveChecksProvider>
        </SettingsProvider>
      </ShareProvider>
    </SafeAreaProvider>
  );
}

/** Whether a screen was opened along the arm between My HQ and a scoop (lib/travel.ts). */
function alongArm(params: unknown): boolean {
  return Boolean(params && typeof params === "object" && typeof (params as { via?: unknown }).via === "string");
}

/** Registers for "scoop finished" notifications and opens the scoop when one is tapped. */
function Notifications() {
  useNotifications();
  return null;
}

/**
 * Goes to My HQ as soon as a scoop starts, however it was started (Back Tap, the Share sheet, the
 * computer): scoops in progress show on its top line, with no screen of their own (the owner asked for
 * this in December 2026, in place of the Getting the scoop screen). Also when the app opens on its
 * main screen while one is running. Each scoop is shown once: leave My HQ and it stays on its line.
 */
function AutoOpen() {
  const path = usePathname();
  const { jobs, loaded } = useActiveChecks();
  const seen = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!loaded) {
      // Nothing heard yet, or a different server: start again with the next list.
      seen.current = undefined;
      return;
    }
    const { open, seen: next, first } = auditToOpen(jobs, seen.current);
    if (!open) {
      seen.current = next;
      return;
    }
    const step = jumpFor(path, first);
    if (step === "wait") return;
    seen.current = next;
    if (step === "open") void goToMyScoops();
  }, [jobs, loaded, path]);
  return null;
}

/** Keeps the screen on while a scoop runs (or is being sent) and troonooz is open. */
function KeepAwakeWhileAuditing() {
  const path = usePathname();
  const { jobs } = useActiveChecks();
  useKeepAwake(jobs.some((j) => j.status === "running") || path === "/scan" || path === "/share");
  return null;
}

/**
 * Puts the scoop-status banner under the title bar of the screens that aren't scoops or My HQ
 * (Settings' pages): not My HQ, whose in-progress line says what's running instead, so its list never
 * jumps as the banner comes and goes, and not a scoop's screen (the owner asked for both in December 2026).
 */
function WithBanner({ route, children }: { route: { name: string }; children: ReactElement }) {
  const { viewing } = useActiveChecks();
  // Not on a scoop's screen either (the main screen shows one too): the owner asked for no banners there in December 2026.
  if (route.name === "scan" || route.name === "share" || route.name === "history" || route.name === "index" || route.name === "report/[id]") return children;
  return (
    <View style={{ flex: 1 }}>
      <CheckBanner viewing={viewing} />
      {children}
    </View>
  );
}
