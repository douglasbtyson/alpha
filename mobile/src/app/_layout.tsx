import { DarkTheme, DefaultTheme, Stack, ThemeProvider, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, type ReactElement } from "react";
import { View, useColorScheme } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { OpenScreens } from "../components/BackForward";
import { CheckBanner } from "../components/CheckBanner";
import { WithSettings, usePagePath } from "../components/SettingsPanel";
import { SetupReminder } from "../components/SetupReminder";
import { Sounds } from "../components/Sounds";
import { NewReviewNotice } from "../components/NewReviewNotice";
import { WithTroolies } from "../components/troolies/WithTroolies";
import { TopBar, goToMyScoops } from "../components/TopBar";
import { ActiveChecksProvider, useActiveChecks } from "../lib/activeChecks";
import { auditToOpen, jumpFor } from "../lib/autoOpen";
import { useKeepAwake } from "../lib/keepAwake";
import { finishedBetween, followFrom } from "../lib/landing";
import { IRRELEVANT_NOTE, irrelevantSince, say } from "../lib/newReviews";
import { announceFinished } from "../lib/announce";
import { keptTitle } from "../lib/scoopCache";
import { useNotifications } from "../lib/notifications";
import { KeyKeeper } from "../components/KeyKeeper";
import { SettingsProvider, useSettings } from "../lib/settings";
import { ShareProvider } from "../lib/share";
import { useColors } from "../lib/theme";
import { trooliesOpen } from "../lib/troolies/panel";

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
            {/* This iPhone's own key, so troonooz works without Tailscale (the owner asked in December 2026 to take it off the VPN). */}
            <KeyKeeper />
            <Notifications />
            <AutoOpen />
            <FollowFinished />
            <SetupReminder />
            <KeepAwakeWhileAuditing />
            {/* The hum in the background, the pulse while a review runs, and the boop when one is done (the owner asked for these in December 2026). */}
            <Sounds />
            <ThemeProvider value={theme}>
              <StatusBar style="auto" />
              {/* Troolies, the game at the bottom of Settings: opening it flies you through everything on screen, into its sky (the owner asked for it in December 2026). */}
              <WithTroolies>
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
                {/* Reviews and HQ don't use the iPhone's own swipe back, which slides one screen over another: a swipe moves the
                    view through the 3D sky instead (the owner asked in December 2026 that screens never overlap; lib/travel.ts). */}
                <Stack.Screen name="index" options={{ title: "troonooz", gestureEnabled: false }} />
                {/* Opened along the arm from HQ (`via`), a review's screen has no slide of its own: the move along the arm is its animation (lib/travel.ts). */}
                <Stack.Screen name="report/[id]" options={({ route }) => ({ title: "Review", gestureEnabled: false, animation: alongArm(route.params) ? "none" : "default" })} />
                {/* HQ lives on the left of the reviews, so it slides in from the left, unless the view moves to it along a review's arm. */}
                <Stack.Screen name="history" options={({ route }) => ({ title: "HQ", gestureEnabled: false, animation: alongArm(route.params) ? "none" : "slide_from_left" })} />
                {/* Settings is no longer a page: a link that still comes here opens the Settings screen over the page underneath (app/settings.tsx). */}
                <Stack.Screen name="settings" options={{ title: "Settings", headerShown: false, animation: "none" }} />
                {/* Nor is Troolies: a link to it opens the game over the page underneath (app/troolies.tsx). */}
                <Stack.Screen name="troolies" options={{ title: "Troolies", headerShown: false, animation: "none" }} />
                <Stack.Screen name="backtap" options={{ title: "Review shortcut" }} />
                {/* Opened by a connect link (troonooz://connect?server=…), which the owner sends from Settings' People card. */}
                <Stack.Screen name="connect" options={{ title: "Connect" }} />
                <Stack.Screen name="scan" options={{ title: "Starting the review" }} />
                <Stack.Screen name="share" options={{ title: "Starting the review" }} />
              </Stack>
              {/* Which screens are open, for going back to HQ. (The yellow arrows that were drawn here are gone: the owner asked to remove them in December 2026.) */}
              <OpenScreens />
              {/* "New post review" or "New product review" and its title, when one finishes while you're reading another (the owner asked for this in December 2026). */}
              <NewReviewNotice />
              </WithSettings>
              </WithTroolies>
            </ThemeProvider>
          </ActiveChecksProvider>
        </SettingsProvider>
      </ShareProvider>
    </SafeAreaProvider>
  );
}

/** Whether a screen was opened along the arm between HQ and a review (lib/travel.ts). */
function alongArm(params: unknown): boolean {
  return Boolean(params && typeof params === "object" && typeof (params as { via?: unknown }).via === "string");
}

/** Registers for "review finished" notifications and opens the review when one is tapped. */
function Notifications() {
  useNotifications();
  return null;
}

/**
 * Goes to HQ as soon as a review starts, however it was started (Back Tap, the Share sheet, the
 * computer): reviews in progress show on its top line, with no screen of their own (the owner asked for
 * this in December 2026, in place of the Getting the review screen). Also when the app opens on its
 * main screen while one is running. Each review is shown once: leave HQ and it stays on its line.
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
 * When a review is complete (the owner asked for this in December 2026; lib/landing.ts): on HQ, it's
 * animated onto its row in its section, Posts or Products, and then the view moves along the arm to
 * the review itself and opens it; HQ does all of that (app/history.tsx). On a review's page, where
 * you're reading another one, nothing moves under you: a notice at the top of the page says "New
 * post review" or "New product review" and its title, and a tap on it opens it (lib/newReviews.ts).
 * On any other page it's simply in its list.
 */
function FollowFinished() {
  const path = usePagePath();
  const { jobs } = useActiveChecks();
  const { client } = useSettings();
  const before = useRef(jobs);
  const now = useRef({ path, client });
  now.current = { path, client };
  useEffect(() => {
    const was = before.current;
    before.current = jobs;
    // One stopped because there was nothing to verify: only a notice says so, on any page (the owner asked for this in December 2026).
    if (irrelevantSince(was, jobs, Date.now())) say(IRRELEVANT_NOTE);
    const landing = finishedBetween(was, jobs, keptTitle, Date.now());
    // Playing Troolies, a notice says so over the game: a tap on it leaves for the review.
    if (!landing || (followFrom(now.current.path) !== "notice" && !trooliesOpen())) return;
    announceFinished(landing, now.current.client);
  }, [jobs]);
  return null;
}

/** Keeps the screen on while a review runs (or is being sent) and troonooz is open. */
function KeepAwakeWhileAuditing() {
  const path = usePathname();
  const { jobs } = useActiveChecks();
  useKeepAwake(jobs.some((j) => j.status === "running") || path === "/scan" || path === "/share");
  return null;
}

/**
 * Puts the review-status banner under the title bar of the screens that aren't reviews or HQ
 * (Settings' pages): not HQ, whose in-progress line says what's running instead, so its list never
 * jumps as the banner comes and goes, and not a review's screen (the owner asked for both in December 2026).
 */
function WithBanner({ route, children }: { route: { name: string }; children: ReactElement }) {
  const { viewing } = useActiveChecks();
  // Not on a review's screen either (the main screen shows one too): the owner asked for no banners there in December 2026.
  if (route.name === "scan" || route.name === "share" || route.name === "history" || route.name === "index" || route.name === "report/[id]") return children;
  return (
    <View style={{ flex: 1 }}>
      <CheckBanner viewing={viewing} />
      {children}
    </View>
  );
}
