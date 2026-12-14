import { Stack, router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { CheckView } from "../components/CheckView";
import { TopBarButton, goToMyScoops } from "../components/TopBar";
import { Body, Button, Card, LinkLine } from "../components/ui";
import { useActiveChecks } from "../lib/activeChecks";
import { keptSearch, searchResults } from "../lib/scoopFilter";
import { inSection, keptSection, showsFeed } from "../lib/sections";
import { openTailscale } from "../lib/setupActions";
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
        // (My HQ's own section shows the Trending feed, not scoops, unless it's searching.)
        keepHqLook({ reports: list, rows: showsFeed(keptSection(), search) ? [] : listed.filter((r) => inSection(r, keptSection())) });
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
        {/* A link for each step of getting connected (the owner asked for a link for each setup step in December 2026). */}
        <Card>
          <Text style={[styles.title, { color: c.text }]}>Connect to a troonooz server</Text>
          <Body muted>troonooz gets its scoops from a private server that your iPhone reaches through Tailscale. Two steps:</Body>
          <LinkLine
            label="1. Get Tailscale"
            then="Sign in and leave it on. If someone shared their troonooz with you, open their Tailscale invite and accept it, signed in the same way."
            onPress={openTailscale}
            style={styles.gap}
          />
          <Text style={[styles.step, { color: c.text }]}>2. Connect</Text>
          <Body muted style={styles.small}>
            Tap the connect link you were sent: it fills in the server's address for you. Or enter the address yourself (your own server's is on troonooz's Phone page).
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
  step: { fontSize: 15, fontWeight: "700", marginTop: 12 },
  small: { fontSize: 14, lineHeight: 19, marginTop: 2 },
  gap: { marginTop: 14 },
  gapSmall: { marginTop: 8 },
});
