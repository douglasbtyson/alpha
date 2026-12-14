import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { AppState, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SetupChecklist } from "./SetupChecklist";
import { useActiveChecks } from "../lib/activeChecks";
import { glassLook } from "../lib/glass";
import { askForNotifications, notificationPermission, notificationsAvailable } from "../lib/notifications";
import { needsSetup, remindOn, remindStep, reopened, setupSteps } from "../lib/setup";
import { runStepLink } from "../lib/setupActions";
import { checkSetup, useSetupStatus, type SetupCheck } from "../lib/setupStatus";
import { useSettings } from "../lib/settings";
import { openSettings } from "../lib/settingsPanel";
import { usePagePath } from "./SettingsPanel";
import { useColors } from "../lib/theme";

/** What's kept on this iPhone: whether troonooz has asked for notifications, and "Don't remind me". */
const KEYS = { asked: "troonooz.setup.askedNotifications", dontRemind: "troonooz.setup.dontRemind" };

/**
 * Each time troonooz opens (or comes back after a while away), checks whether double-tap scoops
 * are set up, and if a step still needs doing, pops up a reminder with the same checklist as
 * Settings' Double-tap scoop card: what's done (✓) and what still needs doing, each with its own
 * link that does the step (the owner asked for the reminder, and then for a link for each step, in
 * December 2026). The very first time, it asks to send notifications first. Never while a scoop is
 * running or being sent, nor over Settings, the Double-tap scoop page or a connect link's screen.
 */
export function SetupReminder() {
  const path = usePagePath();
  const { ready, client } = useSettings();
  const { jobs, loaded } = useActiveChecks();
  const busy = jobs.some((j) => j.status === "running");
  const [shown, setShown] = useState<SetupCheck | null>(null);
  const [tick, setTick] = useState(0);
  // When troonooz was last opened and still owes a look at the steps; null once looked.
  const due = useRef<number | null>(Date.now());
  const working = useRef(false);
  const latest = useRef({ path, busy });
  latest.current = { path, busy };

  // Coming back after a while away counts as opening troonooz again.
  useEffect(() => {
    let leftAt: number | null = null;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") leftAt = Date.now();
      else if (state === "active") {
        if (reopened(leftAt, Date.now())) {
          due.current = Date.now();
          setTick((t) => t + 1);
        }
        leftAt = null;
      }
    });
    return () => sub.remove();
  }, []);

  // The very first time troonooz opens: ask to send notifications, before anything else.
  const asked = useRef<"unknown" | "asking" | "yes">("unknown");
  useEffect(() => {
    if (!notificationsAvailable || !ready || asked.current !== "unknown" || busy || !remindOn(path)) return;
    asked.current = "asking";
    void (async () => {
      try {
        if (!(await AsyncStorage.getItem(KEYS.asked))) {
          await AsyncStorage.setItem(KEYS.asked, new Date().toISOString());
          if ((await notificationPermission()) === "undetermined") await askForNotifications();
        }
      } catch {
        // Storage didn't answer: carry on.
      } finally {
        asked.current = "yes";
        setTick((t) => t + 1);
      }
    })();
  }, [ready, path, busy]);

  // While waiting to hear from the server, look again now and then, so a slow server is given up on.
  useEffect(() => {
    const timer = setInterval(() => {
      if (due.current !== null) setTick((t) => t + 1);
    }, 5_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!notificationsAvailable || !ready || working.current || due.current === null) return;
    const step = remindStep({ connected: client !== null, loaded, busy, path, waited: Date.now() - due.current });
    // Opened by a scoop (or onto Settings): no reminder this time, even once the scoop is done.
    if (step === "skip") {
      due.current = null;
      return;
    }
    // Wait for the server, and for the first-time question about notifications to be answered.
    if (step === "wait" || asked.current !== "yes") return;
    due.current = null;
    working.current = true;
    void (async () => {
      try {
        if (await AsyncStorage.getItem(KEYS.dontRemind)) return;
        const check = await checkSetup(client);
        const steps = setupSteps({ ...check.facts, now: Date.now() });
        // Only when the server answered, so being offline isn't mistaken for a missing step.
        const now = latest.current;
        if (check.serverAnswered && needsSetup(steps) && !now.busy && remindOn(now.path)) setShown(check);
      } catch {
        // Storage or the server didn't answer: no reminder this time.
      } finally {
        working.current = false;
      }
    })();
  }, [ready, client, loaded, path, busy, tick]);

  // A scoop starting takes over the screen.
  useEffect(() => {
    if (busy) setShown(null);
  }, [busy]);

  if (!shown) return null;
  return (
    <SetupPopup
      initial={shown}
      onClose={() => setShown(null)}
      onDontRemind={() => {
        setShown(null);
        void AsyncStorage.setItem(KEYS.dontRemind, new Date().toISOString()).catch(() => {});
      }}
    />
  );
}

/**
 * The reminder itself, on a screen with a glowing glass edge over the starry sky: what double-tap
 * scoops do, how many steps are done, and the checklist, which turns ✓ as steps are done (for
 * example after changing the banner style in the iPhone's Settings and coming back). Tapping a step
 * does it, or as much of it as iOS lets an app do, and the reminder stays open behind.
 */
function SetupPopup({ initial, onClose, onDontRemind }: { initial: SetupCheck; onClose(): void; onDontRemind(): void }) {
  const c = useColors();
  const status = useSetupStatus(initial);
  const allSet = status.summary.done === status.summary.total;
  const look = glassLook(c.accent, c.glass, "strong");
  const go = () => {
    onClose();
    router.push("/backtap");
  };
  const connect = () => {
    onClose();
    openSettings();
  };
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.backdrop, { backgroundColor: c.isDark ? "rgba(2, 4, 12, 0.78)" : "rgba(15, 23, 42, 0.5)" }]}>
        <View
          style={[
            styles.pane,
            {
              backgroundColor: c.surface,
              backgroundImage: look.sheen,
              borderColor: look.border,
              boxShadow: look.shadow,
            },
          ]}
          accessibilityViewIsModal
        >
          <ScrollView contentContainerStyle={styles.inner} bounces={false}>
            <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
              Get the most from troonooz
            </Text>
            <Text style={[styles.text, { color: c.text2 }]}>
              Double-tap the back of your iPhone in any app and troonooz gets the scoop on what's on screen. {allSet ? "Everything is set up." : "A few things still need setting up:"}
            </Text>
            <Text style={[styles.summary, { color: allSet ? c.tone.good : c.tone.warn }]} accessibilityLiveRegion="polite">
              {status.summary.text}
            </Text>
            <SetupChecklist
              steps={status.steps}
              direct
              onGo={(step) => runStepLink(step, { shortcutUrl: status.check?.shortcutUrl, refresh: status.refresh, connect })}
            />
          </ScrollView>
          {/* Under the list and always in view: with a link, and what to tap after, under each step, the list can be taller than the screen. */}
          <View style={[styles.foot, { borderTopColor: c.border }]}>
            <Pressable
              onPress={allSet ? onClose : go}
              accessibilityRole="button"
              style={({ pressed }) => [styles.main, { backgroundColor: c.accent, opacity: pressed ? 0.8 : 1 }]}
            >
              <Text style={[styles.mainText, { color: c.onAccent }]}>{allSet ? "Done" : "Finish setting up"}</Text>
            </Pressable>
            {allSet ? null : (
              <View style={styles.row}>
                <Pressable onPress={onClose} accessibilityRole="button" hitSlop={8} style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}>
                  <Text style={[styles.link, { color: c.accent }]}>Not now</Text>
                </Pressable>
                <Pressable
                  onPress={onDontRemind}
                  accessibilityRole="button"
                  accessibilityHint="Settings' Double-tap scoop card still shows what's left"
                  hitSlop={8}
                  style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
                >
                  <Text style={[styles.quiet, { color: c.text3 }]}>Don't remind me</Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: "center", justifyContent: "center", padding: 18 },
  pane: { width: "100%", maxWidth: 440, maxHeight: "88%", borderRadius: 22, borderWidth: 1.5, overflow: "hidden" },
  inner: { padding: 20, gap: 10 },
  title: { fontSize: 21, fontWeight: "800" },
  text: { fontSize: 15.5, lineHeight: 21 },
  summary: { fontSize: 15, fontWeight: "700" },
  foot: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, gap: 10, borderTopWidth: StyleSheet.hairlineWidth },
  main: { minHeight: 48, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  mainText: { fontSize: 17, fontWeight: "700" },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4, paddingTop: 4 },
  link: { fontSize: 16, fontWeight: "700" },
  quiet: { fontSize: 14, fontWeight: "500" },
});
