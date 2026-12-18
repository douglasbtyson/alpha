import { noteRestart } from "../lib/restarted";
import * as Updates from "expo-updates";
import { useState } from "react";
import { Platform, StyleSheet, Text } from "react-native";
import { Body, Button, Card } from "./ui";
import { useColors } from "../lib/theme";

type State = { kind: "idle" } | { kind: "busy"; text: string } | { kind: "done"; ok: boolean; text: string };

function when(d: Date): string {
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/**
 * Which version of the app is running (the one that came with the build, or a quick update and when
 * it was sent), and a button that checks Expo's update service now and installs anything new.
 */
export function UpdatesCard({ style }: { style?: object }) {
  const c = useColors();
  const [state, setState] = useState<State>({ kind: "idle" });
  if (Platform.OS === "web" || !Updates.isEnabled) return null;

  const running =
    Updates.isEmbeddedLaunch || !Updates.createdAt ? "the version that came with the app (no quick update installed yet)" : `the quick update sent ${when(Updates.createdAt)}`;

  const check = async () => {
    setState({ kind: "busy", text: "Checking for updates…" });
    try {
      const result = await Updates.checkForUpdateAsync();
      if (!result.isAvailable) {
        setState({ kind: "done", ok: true, text: "Connected to Expo's update service. You have the latest version." });
        return;
      }
      setState({ kind: "busy", text: "Downloading the update…" });
      await Updates.fetchUpdateAsync();
      setState({ kind: "busy", text: "Restarting troonooz…" });
      await noteRestart();
      await Updates.reloadAsync();
    } catch (err) {
      const why = (err as Error)?.message || "no reason given";
      setState({ kind: "done", ok: false, text: `Couldn't check for updates. Make sure this iPhone is online, then try again. (Details: ${why})` });
    }
  };

  return (
    <Card style={style}>
      <Text style={[styles.title, { color: c.text }]}>App updates</Text>
      <Body muted>
        Version {Updates.runtimeVersion ?? "?"}, running {running}.
      </Body>
      <Text style={[styles.small, { color: c.text3 }]}>Update channel: {Updates.channel || "none"}</Text>
      {Updates.isEmergencyLaunch ? (
        <Text style={[styles.status, { color: c.tone.warn }]}>
          The last update couldn't start, so troonooz went back to an earlier version.{Updates.emergencyLaunchReason ? ` (${Updates.emergencyLaunchReason})` : ""}
        </Text>
      ) : null}
      {state.kind !== "idle" ? (
        <Text
          style={[styles.status, { color: state.kind === "busy" ? c.text2 : state.ok ? c.tone.good : c.tone.warn }]}
          accessibilityLiveRegion="polite"
        >
          {state.text}
        </Text>
      ) : null}
      <Button title="Check for updates" kind="secondary" busy={state.kind === "busy"} onPress={check} style={styles.button} />
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 18, fontWeight: "700", marginBottom: 6 },
  small: { fontSize: 13, marginTop: 6 },
  status: { fontSize: 15, marginTop: 10 },
  button: { marginTop: 12 },
});
