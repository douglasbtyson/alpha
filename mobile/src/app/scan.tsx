import * as Clipboard from "expo-clipboard";
import { File, Paths } from "expo-file-system";
import * as Linking from "expo-linking";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { Sending, type SendState } from "../components/Sending";
import { showMyHq } from "../components/TopBar";
import { modeParam } from "../lib/incoming";
import { takeRestart } from "../lib/restarted";
import { sendProblem, serverProblem } from "../lib/send";
import { useActiveChecks } from "../lib/activeChecks";
import { useSettings } from "../lib/settings";

/**
 * Opened by the Back Tap shortcut (troonooz://scan): the shortcut has just taken a screenshot and
 * copied it, so this reads it from the clipboard, sends it for a review, and shows the report.
 * The app does the upload, so the shortcut needs no server address.
 */
export default function ScanScreen() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const { ready, client, mode: defaultMode } = useSettings();
  const { refresh: refreshChecks } = useActiveChecks();
  const [state, setState] = useState<SendState>({ phase: "working", message: "Reading your screenshot…" });
  const started = useRef(false);

  useEffect(() => {
    if (!ready || started.current) return;
    if (!client) {
      setState({
        phase: "problem",
        title: "Connect to your troonooz server first",
        message: "Enter your server's address in Settings, then double-tap again.",
        action: { title: "Open Settings", onPress: () => router.replace("/settings") /* opens the Settings screen over the page underneath */ },
      });
      return;
    }
    started.current = true;
    const mode = modeParam(params.mode, defaultMode);
    (async () => {
      let temp: File | null = null;
      try {
        // Restarted for an update, iOS hands the app the shortcut's link again: that's no new double-tap.
        if (await takeRestart()) {
          router.replace("/");
          return;
        }
        const unreachable = await serverProblem(client);
        if (unreachable) {
          setState(unreachable);
          return;
        }
        if (!(await Clipboard.hasImageAsync())) {
          setState({
            phase: "problem",
            title: "No screenshot to review",
            message: "troonooz opens a screenshot your shortcut copies. Check that the shortcut has Take Screenshot, then Copy to Clipboard, then Open URLs. The setup page has the exact steps.",
            action: { title: "Show setup steps", onPress: () => router.replace("/backtap") },
          });
          return;
        }
        // JPEG keeps the upload small; text stays sharp at this quality.
        const image = await Clipboard.getImageAsync({ format: "jpeg", jpegQuality: 0.85 }).catch(() => null);
        if (!image) {
          setState({
            phase: "problem",
            title: "troonooz wasn't allowed to paste",
            message: "When iOS asks whether troonooz can paste from Shortcuts, tap Allow Paste. To stop it asking each time, set Paste from Other Apps to Allow in troonooz's settings.",
            action: { title: "Open troonooz settings", onPress: () => void Linking.openSettings() },
          });
          return;
        }
        // Don't leave the screenshot sitting in the clipboard.
        void Clipboard.setStringAsync("").catch(() => {});
        setState({ phase: "working", message: mode === "thorough" ? "Starting a thorough review…" : "Starting a quick review…" });
        let uri = image.data;
        if (Platform.OS !== "web") {
          temp = new File(Paths.cache, `backtap-${Date.now()}.jpg`);
          await temp.write(image.data.replace(/^data:image\/\w+;base64,/, ""), { encoding: "base64" });
          uri = temp.uri;
        }
        const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
        await client.check({ images: [{ uri, name: `iphone-screenshot-${stamp}.jpg`, type: "image/jpeg" }] }, mode, "shortcut");
        refreshChecks();
        // It shows in progress on HQ's top line, which takes this screen's place (the owner asked for this in December 2026).
        showMyHq();
      } catch (err) {
        setState(sendProblem(err, "screenshot"));
      } finally {
        try {
          temp?.delete();
        } catch {
          // Already gone; the system clears the cache folder too.
        }
      }
    })();
  }, [ready, client, defaultMode, params.mode]);

  return (
    <>
      <Stack.Screen options={{ title: "Starting the review" }} />
      <Sending state={state} />
    </>
  );
}
