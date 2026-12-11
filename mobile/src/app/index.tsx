import { Stack, router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { CheckView } from "../components/CheckView";
import { TopBarButton, goToMyScoops } from "../components/TopBar";
import { Body, Button, Card } from "../components/ui";
import { useActiveChecks } from "../lib/activeChecks";
import { keptFilter, keptSearch, passes, searchResults } from "../lib/scoopFilter";
import { hqLook, keepHqLook } from "../lib/travel";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";
import type { ActiveJob } from "../lib/types";
import { usePickCheck } from "../lib/usePickCheck";

/** The scoop to show for a job from the server's list: its report once done, else the job itself. */
function checkOf(job: ActiveJob): string {
  return job.status === "done" ? (job.result?.report_id ?? job.id) : job.id;
}

/**
 * troonooz opens straight into a scoop in 3D: the most recent one that has ended. A scoop in progress
 * shows on My HQ's top line instead, with no screen of its own (the owner asked for this in December
 * 2026), and the app goes there when one starts (`AutoOpen` in _layout.tsx). My HQ (the list of
 * scoops) and Settings are in the title bar.
 */
export default function Home() {
  const c = useColors();
  const { ready, server, client } = useSettings();
  const { jobs } = useActiveChecks();
  const { pick, busy } = usePickCheck();
  const [latest, setLatest] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!client) return;
    try {
      // The whole list (a few kilobytes), so My HQ opens with it at once, and can be drawn, whole,
      // during the move to it before it has ever been opened (lib/travel.ts).
      const list = await client.reports(50);
      if (!hqLook().open) {
        const search = keptSearch();
        const listed = search.trim() ? searchResults(list, null, search) : list;
        keepHqLook({ reports: list, rows: listed.filter((r) => passes(r, keptFilter())) });
      }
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

  // When a scoop finishes, it becomes the most recent one.
  const finished = jobs
    .filter((j) => j.status !== "running")
    .map((j) => j.id)
    .join(",");
  useEffect(() => {
    if (finished) void load();
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps

  // The newest scoop that has ended, not one in progress (it shows on My HQ) or one you cancelled.
  const newest = jobs
    .filter((j) => j.status !== "running" && !(j.status === "error" && j.error_code === "cancelled"))
    .sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at))[0];
  const id = newest ? checkOf(newest) : (latest ?? null);

  // A scoop started here shows in progress on My HQ.
  const startCheck = async () => {
    const started = await pick();
    if (started) void goToMyScoops();
  };

  // My HQ on the left (the menu, three bars for Settings, is on the right of every screen). Scoops start from Back Tap, the Share sheet, or My HQ's Upload.
  const header = (
    <Stack.Screen
      options={{
        headerLeft: () => (server ? <TopBarButton label="My HQ" accessibilityLabel="My HQ, your scoops" onPress={goToMyScoops} /> : null),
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
        {/* Try again on a failed scoop: its new try shows in progress on My HQ. */}
        <CheckView key={id} id={id} client={client} onRetry={() => void goToMyScoops()} onInProgress={() => void goToMyScoops()} />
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
        <Text style={[styles.title, { color: c.text }]}>{error ? "Can't reach your troonooz server" : "No scoops yet"}</Text>
        <Body muted>
          {error ?? "Double-tap the back of your iPhone in any app to get the scoop on what's on screen, or pick a screenshot or photo. Each scoop opens here as a 3D tree."}
        </Body>
        {error ? <Button title="Try again" onPress={() => void load()} style={styles.gap} /> : <Button title="Scoop a screenshot or photo" busy={busy} onPress={startCheck} style={styles.gap} />}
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
