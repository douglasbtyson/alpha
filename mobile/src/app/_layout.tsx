import AsyncStorage from "@react-native-async-storage/async-storage";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, router, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, type ReactElement } from "react";
import { View, useColorScheme } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BackForward } from "../components/BackForward";
import { CheckBanner } from "../components/CheckBanner";
import { Logo } from "../components/Logo";
import { TopBar, TopBarButton, TopBarCaret, TopBarMenuButton, goToMain, goToMyScoops } from "../components/TopBar";
import { ActiveChecksProvider, useActiveChecks } from "../lib/activeChecks";
import { auditToOpen, jumpFor } from "../lib/autoOpen";
import { useKeepAwake } from "../lib/keepAwake";
import { askForNotifications, notificationPermission, notificationsAvailable, useNotifications } from "../lib/notifications";
import { setupSteps } from "../lib/setup";
import { checkSetup } from "../lib/setupStatus";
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
            <FirstRunSetup />
            <KeepAwakeWhileAuditing />
            <ThemeProvider value={theme}>
              <StatusBar style="auto" />
              <Stack
                screenLayout={({ children, route }) => <WithBanner route={route}>{children}</WithBanner>}
                screenOptions={{
                  // A compact title bar, a little shorter than the usual one (the Settings sheet keeps the standard one).
                  header: (props) => <TopBar {...props} />,
                  // Home (the list of past scoops) on the left of every screen, never Back (the owner asked for this in December 2026), but Home
                  // itself, where Back returns to the main screen; the yellow arrows go back.
                  headerLeft: () => <TopBarButton label="Home" accessibilityLabel="Home, your scoops" onPress={goToMyScoops} />,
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
                {/* A scoop's screens show the troonooz logo in the title bar (the owner asked for it in December 2026). */}
                <Stack.Screen name="index" options={{ title: "troonooz", headerTitle: () => <Logo /> }} />
                <Stack.Screen name="report/[id]" options={{ title: "Scoop", headerTitle: () => <Logo /> }} />
                {/* Back to the main screen (the scoop running now, else the most recent one): the owner asked for it in December 2026. */}
                <Stack.Screen
                  name="history"
                  options={{ title: "Home", headerLeft: () => <TopBarButton label="Back" accessibilityLabel="Back to the scoop" onPress={goToMain} /> }}
                />
                {/* A yellow back arrow on the left closes Settings (the owner asked for it in December 2026). */}
                <Stack.Screen
                  name="settings"
                  options={{ title: "Settings", presentation: "modal", header: undefined, headerLeft: () => <TopBarCaret accessibilityLabel="Back" onPress={() => router.back()} />, headerRight: () => null }}
                />
                <Stack.Screen name="backtap" options={{ title: "Double-tap scoop" }} />
                <Stack.Screen name="scan" options={{ title: "Getting the scoop" }} />
                <Stack.Screen name="share" options={{ title: "Getting the scoop" }} />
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

/** Registers for "scoop finished" notifications and opens the scoop when one is tapped. */
function Notifications() {
  useNotifications();
  return null;
}

/**
 * Goes straight to a scoop's screen as soon as it starts, however it was started (Back Tap, the
 * Share sheet, the computer), including when you come back to the app while one is running. Each
 * scoop is opened once: go back from it and it stays in the status banner instead.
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

/** Where first-run setup has got to on this iPhone, so each part happens once. */
const FIRST_RUN = { asked: "troonooz.setup.askedNotifications", shown: "troonooz.setup.shownSetup" };
type FirstRunStep = "idle" | "working" | "asked" | "done";

/**
 * Sets up double-tap scoops as far as iOS lets an app, the first time troonooz opens: asks to send
 * notifications, registers this iPhone with your troonooz server, and, once connected, opens the
 * Double-tap scoop page if a step still needs doing (iOS doesn't let apps choose their banner style,
 * add a shortcut or turn on Back Tap, so that page makes each of those one or two taps). Only on the
 * home screen and never while a scoop is running, so it doesn't get in the way.
 */
function FirstRunSetup() {
  const path = usePathname();
  const { ready, client } = useSettings();
  const { jobs, loaded } = useActiveChecks();
  const busy = jobs.some((j) => j.status === "running");
  const now = useRef({ path, busy });
  now.current = { path, busy };
  const step = useRef<FirstRunStep>("idle");

  useEffect(() => {
    if (!notificationsAvailable || !ready || path !== "/" || busy || step.current === "working" || step.current === "done") return;
    if (step.current === "asked" && (!client || !loaded)) return;
    const was: FirstRunStep = step.current;
    step.current = "working";
    void (async () => {
      let next: FirstRunStep = was;
      try {
        const [asked, shown] = await Promise.all([AsyncStorage.getItem(FIRST_RUN.asked), AsyncStorage.getItem(FIRST_RUN.shown)]);
        if (!asked) {
          await AsyncStorage.setItem(FIRST_RUN.asked, new Date().toISOString());
          if ((await notificationPermission()) === "undetermined") await askForNotifications();
        }
        next = "asked";
        // The rest needs your troonooz server (the shortcut link, and whether the shortcut has been used).
        if (shown) next = "done";
        else if (client && loaded) {
          const { facts } = await checkSetup(client);
          await AsyncStorage.setItem(FIRST_RUN.shown, new Date().toISOString());
          next = "done";
          const needed = setupSteps({ ...facts, now: Date.now() }).some((s) => s.state === "todo");
          if (needed && now.current.path === "/" && !now.current.busy) router.push("/backtap");
        }
      } catch {
        // Storage or the server didn't answer: try again next time.
      } finally {
        step.current = next;
      }
    })();
  }, [ready, client, loaded, path, busy]);
  return null;
}

/** Keeps the screen on while a scoop runs (or is being sent) and troonooz is open. */
function KeepAwakeWhileAuditing() {
  const path = usePathname();
  const { jobs } = useActiveChecks();
  useKeepAwake(jobs.some((j) => j.status === "running") || path === "/scan" || path === "/share");
  return null;
}

/** Puts the scoop-status banner under the title bar of every screen (but not for the scoop already on screen). */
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
