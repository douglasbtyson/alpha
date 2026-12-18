import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { LoadingOrbs } from "../components/Orbs";
import { CheckView } from "../components/CheckView";
import { goToMyScoops } from "../components/TopBar";
import { Body, Button, Card, LinkLine } from "../components/ui";
import { useActiveChecks } from "../lib/activeChecks";
import { keptSearch, searchResults } from "../lib/scoopFilter";
import { inSection, keepSection, keptSection, sectionOf, showsFeed } from "../lib/sections";
import { openTailscale } from "../lib/setupActions";
import { hqLook, keepHqLook } from "../lib/travel";
import { useSettings } from "../lib/settings";
import { openSettings } from "../lib/settingsPanel";
import { useColors } from "../lib/theme";
import type { ActiveJob } from "../lib/types";
import { usePickCheck } from "../lib/usePickCheck";

/**
 * Whether troonooz has opened on HQ yet since it was started: it does once, on the section the
 * newest review is in (below). After that, coming to this screen shows the newest review as before.
 */
let openedOnHq = false;

/** The review to show for a job from the server's list: its report once done, else the job itself. */
function checkOf(job: ActiveJob): string {
  return job.status === "done" ? (job.result?.report_id ?? job.id) : job.id;
}

/**
 * troonooz opens on HQ, on the section the newest review is in (Posts or Products), once this
 * screen has the list of reviews (the owner asked for this in December 2026). Come to again later,
 * it shows a review in 3D, the most recent one that has ended, as it used to on opening. A review in progress
 * shows on HQ's top line instead, with no screen of its own (the owner asked for this in December
 * 2026), and the app goes there when one starts (`AutoOpen` in _layout.tsx). HQ (the list of
 * reviews) and Settings are in the title bar.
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
      // The whole list (a few kilobytes), so HQ opens with it at once, and can be drawn, whole,
      // during the move to it before it has ever been opened (lib/travel.ts).
      const list = await client.reports(50);
      // troonooz opens on the page the last review is on, Posts or Products, where it can be popped
      // out of its row; HQ's stories are preloaded behind it (the owner asked for this in December
      // 2026, in place of opening on the newest review itself).
      const opening = !openedOnHq && list.length > 0 && !hqLook().open;
      if (opening) keepSection(sectionOf(list[0]!));
      if (!hqLook().open) {
        const search = keptSearch();
        const listed = search.trim() ? searchResults(list, null, search) : list;
        // (HQ's own section shows the Trending feed, not reviews.)
        keepHqLook({ reports: list, rows: showsFeed(keptSection()) ? [] : listed.filter((r) => inSection(r, keptSection())) });
      }
      if (opening) {
        openedOnHq = true;
        // (`via`: it opens with no slide of its own.)
        router.replace({ pathname: "/history", params: { via: "open" } });
        return;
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

  // When a review finishes, it becomes the most recent one.
  const finished = jobs
    .filter((j) => j.status !== "running")
    .map((j) => j.id)
    .join(",");
  useEffect(() => {
    if (finished) void load();
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps

  // The newest review that has ended, not one in progress (it shows on HQ) or one you cancelled.
  const newest = jobs
    .filter((j) => j.status !== "running" && !(j.status === "error" && (j.error_code === "cancelled" || j.error_code === "irrelevant")))
    .sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at))[0];
  const id = newest ? checkOf(newest) : (latest ?? null);

  // A review started here shows in progress on HQ.
  const startCheck = async () => {
    const started = await pick();
    if (started) void goToMyScoops();
  };

  if (ready && !server) {
    return (
      <View style={styles.page}>
        {/* A link for each step of getting connected (the owner asked for a link for each setup step in December 2026). */}
        <Card>
          <Text style={[styles.title, { color: c.text }]}>Connect to a troonooz server</Text>
          <Body muted>troonooz gets its reviews from a private server, run by you or by whoever invited you.</Body>
          <Text style={[styles.step, { color: c.text }]}>Tap your connect link</Text>
          <Body muted style={styles.small}>
            Go back to the invite you were sent and tap its connect link: one tap connects troonooz, with nothing to type.
          </Body>
          <LinkLine
            label="Only if your invite mentions Tailscale: get Tailscale"
            then="Sign in and leave it on, and accept the Tailscale invite you were sent, signed in the same way. Then tap the connect link."
            onPress={openTailscale}
            style={styles.gap}
          />
          <Body muted style={styles.small}>
            Running your own server? Enter its address yourself (it's on troonooz's Phone page).
          </Body>
          <Button title="Enter server address" onPress={openSettings} style={styles.gap} />
        </Card>
      </View>
    );
  }

  if (id) {
    return (
      <>
        {/* Try again on a failed review: its new try shows in progress on HQ. */}
        <CheckView key={id} id={id} client={client} onRetry={() => void goToMyScoops()} onInProgress={() => void goToMyScoops()} />
      </>
    );
  }

  if (!ready || latest === undefined) {
    return (
      <View style={[styles.page, styles.center]}>
        <LoadingOrbs size="large" />
      </View>
    );
  }

  return (
    <View style={styles.page}>
      <Card>
        <Text style={[styles.title, { color: c.text }]}>{error ? "Can't reach your troonooz server" : "No reviews yet"}</Text>
        <Body muted>
          {error ?? "Double-tap the back of your iPhone in any app to review what's on screen, or pick a screenshot or photo. Each review opens here as a 3D tree."}
        </Body>
        {error ? <Button title="Try again" onPress={() => void load()} style={styles.gap} /> : <Button title="Review a screenshot or photo" busy={busy} onPress={startCheck} style={styles.gap} />}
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
