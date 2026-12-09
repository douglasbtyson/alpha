import * as Clipboard from "expo-clipboard";
import { File, Paths } from "expo-file-system";
import * as Linking from "expo-linking";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { Sending, type SendState } from "../components/Sending";
import { modeParam } from "../lib/incoming";
import { sendProblem, serverProblem } from "../lib/send";
import { useActiveChecks } from "../lib/activeChecks";
import { askToCrop } from "../lib/cropQueue";
import { useSettings } from "../lib/settings";

/**
 * Opened by the Back Tap shortcut (troonooz://scan): the shortcut has just taken a screenshot and
 * copied it, so this reads it from the clipboard, sends it for a scoop, and shows the report.
 * The app does the upload, so the shortcut needs no server address.
 */
export default function ScanScreen() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const { ready, client, mode: defaultMode, cropFirst } = useSettings();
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
        action: { title: "Open Settings", onPress: () => router.replace("/settings") },
      });
      return;
    }
    started.current = true;
    const mode = modeParam(params.mode, defaultMode);
    (async () => {
      let temp: File | null = null;
      try {
        const unreachable = await serverProblem(client);
        if (unreachable) {
          setState(unreachable);
          return;
        }
        if (!(await Clipboard.hasImageAsync())) {
          setState({
            phase: "problem",
            title: "No screenshot to scoop",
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
        setState({ phase: "working", message: cropFirst ? "Opening your screenshot to crop…" : mode === "thorough" ? "Starting a thorough scoop…" : "Starting a quick scoop…" });
        let uri = image.data;
        if (Platform.OS !== "web") {
          temp = new File(Paths.cache, `backtap-${Date.now()}.jpg`);
          await temp.write(image.data.replace(/^data:image\/\w+;base64,/, ""), { encoding: "base64" });
          uri = temp.uri;
        }
        const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
        const screenshot = { uri, name: `iphone-screenshot-${stamp}.jpg`, type: "image/jpeg" };
        // "Crop photos before troonooz submission" is on: crop it on Home first, which sends it.
        if (cropFirst) {
          const copy = temp;
          temp = null;
          askToCrop({
            images: [screenshot],
            mode,
            source: "shortcut",
            what: "screenshot",
            cleanup: () => {
              try {
                copy?.delete();
              } catch {
                // Already gone; the system clears the cache folder too.
              }
            },
          });
          router.replace("/history");
          return;
        }
        const job = await client.check({ images: [screenshot] }, mode, "shortcut");
        refreshChecks();
        router.replace({ pathname: "/report/[id]", params: { id: job.id } });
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
  }, [ready, client, defaultMode, params.mode, cropFirst]);

  return (
    <>
      <Stack.Screen options={{ title: "Getting the scoop" }} />
      <Sending state={state} />
    </>
  );
}
