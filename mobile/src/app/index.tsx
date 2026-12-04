import { Stack, router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { CheckView } from "../components/CheckView";
import { TopBarButton, TopBarMenuButton } from "../components/TopBar";
import { Body, Button, Card } from "../components/ui";
import { useActiveChecks } from "../lib/activeChecks";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";
import type { ActiveJob } from "../lib/types";
import { usePickCheck } from "../lib/usePickCheck";

/** The audit to show for a job from the server's list: its report once done, else the job itself. */
function checkOf(job: ActiveJob): string {
  return job.status === "done" ? (job.result?.report_id ?? job.id) : job.id;
}

/**
 * troonooz opens straight into an audit in 3D: the one running now if there is one (however it was
 * started), otherwise the most recent. My Audits and Settings are in the title bar.
 */
export default function Home() {
  const c = useColors();
  const { ready, server, client } = useSettings();
  const { jobs } = useActiveChecks();
  const { pick, busy } = usePickCheck();
  const [latest, setLatest] = useState<string | null | undefined>(undefined);
  const [pinned, setPinned] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!client) return;
    try {
      const list = await client.reports(1);
      setLatest(list[0]?.id ?? null);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
      setLatest((prev) => prev ?? null);
    }
  }, [client]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // When an audit finishes, it becomes the most recent one.
  const finished = jobs
    .filter((j) => j.status !== "running")
    .map((j) => j.id)
    .join(",");
  useEffect(() => {
    if (finished) void load();
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps

  const newest = [...jobs].sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at))[0];
  // An audit just started here shows at once, before the server's list of running audits catches up.
  const id = pinned && !jobs.some((j) => j.id === pinned) ? pinned : newest ? checkOf(newest) : (latest ?? null);

  const startCheck = async () => {
    const started = await pick();
    if (started) setPinned(started);
  };

  // My Audits on the left and the menu (three bars, for Settings) on the right. Audits start from Back Tap, the Share sheet, or My Audits.
  const header = (
    <Stack.Screen
      options={{
        headerLeft: () => (server ? <TopBarButton label="My Audits" accessibilityLabel="My audits" onPress={() => router.push("/history")} /> : null),
        headerRight: () => <TopBarMenuButton accessibilityLabel="Settings" onPress={() => router.push("/settings")} />,
      }}
    />
  );

  if (ready && !server) {
    return (
      <View style={styles.page}>
        {header}
        <Card>
          <Text style={[styles.title, { color: c.text }]}>Connect to your troonooz server</Text>
          <Body muted>
            On your computer, open troonooz and go to the Phone page. Follow its steps, then run the shortcut once: the app connects itself. Or enter your server's address yourself.
          </Body>
          <Button title="Enter server address" onPress={() => router.push("/settings")} style={styles.gap} />
        </Card>
      </View>
    );
  }

  if (id) {
    return (
      <>
        {header}
        <CheckView key={id} id={id} client={client} />
      </>
    );
  }

  if (!ready || latest === undefined) {
    return (
      <View style={[styles.page, styles.center]}>
        {header}
        <ActivityIndicator color={c.accent} size="large" />
      </View>
    );
  }

  return (
    <View style={styles.page}>
      {header}
      <Card>
        <Text style={[styles.title, { color: c.text }]}>{error ? "Can't reach your troonooz server" : "No audits yet"}</Text>
        <Body muted>
          {error ?? "Double-tap the back of your iPhone in any app to audit what's on screen, or pick a screenshot or photo. Each audit opens here as a 3D tree."}
        </Body>
        {error ? <Button title="Try again" onPress={() => void load()} style={styles.gap} /> : <Button title="Audit a screenshot or photo" busy={busy} onPress={startCheck} style={styles.gap} />}
        <Button title="Set up Back Tap" kind="secondary" onPress={() => router.push("/backtap")} style={styles.gapSmall} />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: 16 },
  center: { alignItems: "center", justifyContent: "center" },
  title: { fontSize: 20, fontWeight: "800", marginBottom: 6 },
  gap: { marginTop: 14 },
  gapSmall: { marginTop: 8 },
});
