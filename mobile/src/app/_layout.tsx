import { DarkTheme, DefaultTheme, Stack, ThemeProvider, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, type ReactElement } from "react";
import { Keyboard, View, useColorScheme } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BackForward } from "../components/BackForward";
import { CheckBanner } from "../components/CheckBanner";
import { WithSettings, usePagePath } from "../components/SettingsPanel";
import { SetupReminder } from "../components/SetupReminder";
import { Sounds } from "../components/Sounds";
import { TopBar, goToMyScoops } from "../components/TopBar";
import { ActiveChecksProvider, useActiveChecks } from "../lib/activeChecks";
import { auditToOpen, jumpFor } from "../lib/autoOpen";
import { useKeepAwake } from "../lib/keepAwake";
import { finishedBetween, followFrom, keepLanding } from "../lib/landing";
import { keptTitle } from "../lib/scoopCache";
import { leaverOf } from "../lib/travel";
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
            <FollowFinished />
            <SetupReminder />
            <KeepAwakeWhileAuditing />
            {/* The hum in the background, the pulse while a scoop runs, and the boop when one is done (the owner asked for these in December 2026). */}
            <Sounds />
            <ThemeProvider value={theme}>
              <StatusBar style="auto" />
              {/* Settings is a glass screen in the 3D sky: opening it zooms every page out to half its size behind it (the owner asked for this in December 2026). */}
              <WithSettings>
              <Stack
                screenLayout={({ children, route }) => <WithBanner route={route}>{children}</WithBanner>}
                screenOptions={{
                  // No title bar (the owner asked to remove it in December 2026): a strip of the starry sky with the spheres floating in
                  // it and, at the top right, the menu button, three thick gray bars (TopBar.tsx).
                  header: (props) => <TopBar {...props} />,
                  // iOS 26 makes the title bar see-through by default, which lets screens slide under it.
                  headerTransparent: false,
                  headerStyle: { backgroundColor: c.surface },
                  headerTintColor: c.accent,
                  headerTitleStyle: { color: c.text },
                  contentStyle: { backgroundColor: c.bg },
                }}
              >
                {/* Scoops and HQ don't use the iPhone's own swipe back, which slides one screen over another: a swipe moves the
                    view through the 3D sky instead (the owner asked in December 2026 that screens never overlap; lib/travel.ts). */}
                <Stack.Screen name="index" options={{ title: "troonooz", gestureEnabled: false }} />
                {/* Opened along the arm from HQ (`via`), a scoop's screen has no slide of its own: the move along the arm is its animation (lib/travel.ts). */}
                <Stack.Screen name="report/[id]" options={({ route }) => ({ title: "Scoop", gestureEnabled: false, animation: alongArm(route.params) ? "none" : "default" })} />
                {/* HQ lives on the left of the scoops, so it slides in from the left, unless the view moves to it along a scoop's arm. */}
                <Stack.Screen name="history" options={({ route }) => ({ title: "HQ", gestureEnabled: false, animation: alongArm(route.params) ? "none" : "slide_from_left" })} />
                {/* Settings is no longer a page: a link that still comes here opens the Settings screen over the page underneath (app/settings.tsx). */}
                <Stack.Screen name="settings" options={{ title: "Settings", headerShown: false, animation: "none" }} />
                <Stack.Screen name="backtap" options={{ title: "Double-tap scoop" }} />
                {/* Opened by a connect link (troonooz://connect?server=…), which the owner sends from Settings' People card. */}
                <Stack.Screen name="connect" options={{ title: "Connect" }} />
                <Stack.Screen name="scan" options={{ title: "Starting the scoop" }} />
                <Stack.Screen name="share" options={{ title: "Starting the scoop" }} />
              </Stack>
              {/* The yellow back and forward arrows at the bottom of the screen, over every screen. */}
              <BackForward />
              </WithSettings>
            </ThemeProvider>
          </ActiveChecksProvider>
        </SettingsProvider>
      </ShareProvider>
    </SafeAreaProvider>
  );
}

/** Whether a screen was opened along the arm between HQ and a scoop (lib/travel.ts). */
function alongArm(params: unknown): boolean {
  return Boolean(params && typeof params === "object" && typeof (params as { via?: unknown }).via === "string");
}

/** Registers for "scoop finished" notifications and opens the scoop when one is tapped. */
function Notifications() {
  useNotifications();
  return null;
}

/**
 * Goes to HQ as soon as a scoop starts, however it was started (Back Tap, the Share sheet, the
 * computer): scoops in progress show on its top line, with no screen of their own (the owner asked for
 * this in December 2026, in place of the Getting the scoop screen). Also when the app opens on its
 * main screen while one is running. Each scoop is shown once: leave HQ and it stays on its line.
 */
function AutoOpen() {
  // (Settings open over the page counts as Settings: it isn't closed under you while you type.)
  const path = usePagePath();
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

/**
 * When a scoop is complete, it's animated into its place and the view follows it there (the owner
 * asked for this in December 2026; lib/landing.ts): its place is its row in its section on HQ,
 * Posts or Products. HQ does this itself while it's on screen. From a scoop's page, the view first
 * pulls back and travels along the arm to HQ, where the in-progress block still holds the scoop,
 * and then HQ changes to its section and the scoop moves down onto its row. Not from any other
 * page or with Settings open (nothing moves under you there), not while you're typing (Ask AI), and
 * not with Reduce Motion, which has no move through the sky: the scoop is simply in its list.
 */
function FollowFinished() {
  const path = usePagePath();
  const { jobs } = useActiveChecks();
  const { reduceMotion } = useSettings();
  const before = useRef(jobs);
  const now = useRef({ path, reduceMotion });
  now.current = { path, reduceMotion };
  useEffect(() => {
    const was = before.current;
    before.current = jobs;
    const landing = finishedBetween(was, jobs, keptTitle, Date.now());
    if (!landing || now.current.reduceMotion || Keyboard.isVisible()) return;
    if (followFrom(now.current.path, Boolean(leaverOf("scoop"))) !== "travel") return;
    keepLanding(landing);
    void goToMyScoops();
  }, [jobs]);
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
 * Puts the scoop-status banner under the title bar of the screens that aren't scoops or HQ
 * (Settings' pages): not HQ, whose in-progress line says what's running instead, so its list never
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
