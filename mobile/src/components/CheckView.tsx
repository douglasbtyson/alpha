import { Stack, router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { CheckTree, type TreeHead } from "./CheckTree";
import { ImageViewer } from "./ImageViewer";
import { MatchView } from "./Progress";
import { Body, Button, Card } from "./ui";
import { useActiveChecks } from "../lib/activeChecks";
import type { Client } from "../lib/api";
import { OVERALL, label, scoreText, scoreTone } from "../lib/labels";
import { openLink } from "../lib/links";
import { stepsFrom } from "../lib/progress";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";
import { titleOf } from "../lib/title";
import { buildTree, verdictLine, type TreeTopic } from "../lib/tree";
import type { AnalysisRecord, JobEvent, MatchInfo, ReportDraft } from "../lib/types";
import { useCheck } from "../lib/useCheck";

/** Steps of a running scoop shown as branches on the growing tree. */
const STEPS_SHOWN = 8;

const openReport = (rid: string) => router.push({ pathname: "/report/[id]", params: { id: rid } });

/**
 * One scoop, as a tree in 3D: while it runs, a branch grows out for each step; once it's done, its
 * briefing, with the Full Scoop and its alternatives hanging underneath. Used by the home screen and
 * by each scoop's page.
 */
export function CheckView({ id, client, note }: { id: string; client: Client | null; note?: string }) {
  const { setViewing } = useActiveChecks();
  const { state, reload } = useCheck(client, id);

  // The status banner doesn't repeat the scoop that's on screen.
  useFocusEffect(
    useCallback(() => {
      setViewing(id);
      return () => setViewing((v) => (v === id ? null : v));
    }, [id, setViewing]),
  );

  return (
    <>
      {/* A new scoop's screen ignores sideways swipes while it runs: it doesn't swipe back, and the tree doesn't turn. */}
      <Stack.Screen options={{ gestureEnabled: state.phase !== "running" }} />
      <Phase id={id} client={client} note={note} state={state} reload={reload} />
    </>
  );
}

function Phase({ id, client, note, state, reload }: { id: string; client: Client | null; note?: string; state: ReturnType<typeof useCheck>["state"]; reload(): void }) {
  const c = useColors();
  switch (state.phase) {
    case "loading":
      return (
        <View style={[styles.page, styles.center]}>
          <ActivityIndicator color={c.accent} size="large" />
        </View>
      );
    case "running":
      return <Growing events={state.events} draft={state.draft} startedAt={state.startedAt} reconnecting={state.reconnecting} />;
    case "matched":
      return <Matched id={id} match={state.match} client={client} />;
    case "error":
      return (
        <View style={styles.page}>
          <Card>
            <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
              {state.code === "not_found" ? "Scoop not found" : "The scoop didn't finish"}
            </Text>
            <Body muted style={{ marginTop: 6 }}>
              {note ? `${note} ` : ""}
              {state.message}
            </Body>
            <Button title="Try again" style={{ marginTop: 14 }} onPress={reload} />
          </Card>
        </View>
      );
    case "done":
      return <Done record={state.record} client={client} onChanged={reload} />;
  }
}

function useNow(): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** A running scoop: what's being scooped at the top, and a branch growing out for each step as it happens. */
function Growing({ events, draft, startedAt, reconnecting }: { events: JobEvent[]; draft: ReportDraft | null; startedAt: number; reconnecting: boolean }) {
  const c = useColors();
  const { reduceMotion } = useSettings();
  const now = useNow();
  const all = stepsFrom(events);
  const first = Math.max(0, all.length - STEPS_SHOWN);
  const tone = draft?.trust_score != null ? scoreTone(draft.trust_score, draft.rating ?? undefined) : null;
  const verdict = draft?.rating ? label(OVERALL, draft.rating)[0] : "";
  const topics: TreeTopic[] = [];
  if (draft && (draft.headline || draft.synopsis || draft.summary || draft.rating)) {
    // The headline first, then the synopsis (or, from older servers, the summary) as it's written.
    const [lead, next] = [draft.headline, draft.synopsis, draft.summary].filter((s): s is string => Boolean(s));
    topics.push({
      id: "draft",
      title: "Verdict so far",
      badge: verdict ? `${verdict} · still being written` : "Still being written",
      tone: tone ?? "neutral",
      icon: "⚖️",
      detail: lead ?? "",
      lead: true,
      // What follows opens underneath.
      leaves: next ? [{ id: "draft-summary", title: next, tone: "neutral", detail: next }] : [],
    });
  }
  all.slice(first).forEach((s, k) => {
    const n = first + k;
    topics.push({ id: `step-${n}`, title: s.text, tone: "neutral", icon: s.icon, detail: "", leaves: [], glow: n === all.length - 1 });
  });
  const elapsed = Math.max(0, Math.round((now - startedAt) / 1000));
  const head: TreeHead = {
    value: tone && draft?.trust_score != null ? scoreText(draft.trust_score, draft.rating ?? undefined) : "…",
    color: tone ? c.tone[tone] : c.accent,
    soft: tone ? c.toneSoft[tone] : c.accentSoft,
    subject: (draft?.subject && titleOf(draft.subject)) || "Getting the scoop…",
    sub: `Getting the scoop · ${elapsed}s${reconnecting ? " · reconnecting…" : ""}. You can leave the app: a notification tells you when it's done.`,
    label: verdict ? `Getting the scoop, ${verdict} so far` : "Getting the scoop",
    working: true,
  };
  // Nothing opens by itself while it runs, so every step stays in view as it grows; tap a branch to open it.
  return (
    <CheckTree
      head={head}
      topics={topics}
      reduceMotion={reduceMotion}
      onOpenUrl={openLink}
      onOpenReport={openReport}
      steerable={false}
    />
  );
}

/**
 * A finished scoop: one screen with what was scooped at the top, with its one score, its verdict in
 * words, and how sure and when (the dateline), and under that title a briefing that fits on one phone
 * screen (synopsis, key issues, reviews, bottom line, and the sources folded under it). Under that
 * screen hang its two child screens: the Full Scoop (Insight, Authenticity, Signals) and its
 * alternatives (Top Alternatives for something sold or promoted, Alternative Sources for an article,
 * post, or claim). Tap one and, with this scoop staying where it is, its briefing folds away and the
 * child's screen grows out of it with what it holds; tap it again, or the scoop's title, to go back.
 */
function Done({ record, client, onChanged }: { record: AnalysisRecord; client: Client | null; onChanged(): void }) {
  const c = useColors();
  const { reduceMotion } = useSettings();
  const tree = useMemo(() => buildTree(record), [record]);
  const [viewing, setViewing] = useState(false);
  const { root } = tree;

  return (
    <>
      {/* One scene throughout, so opening a child screen stays in the same 3D scene and starry sky. The briefing is on the scoop's own screen (merged). */}
      <CheckTree
        head={{
          value: root.value,
          color: c.tone[root.tone],
          soft: c.toneSoft[root.tone],
          subject: root.subject,
          // The verdict in words, next to the score (the only score the scoop shows), then how sure and when.
          sub: verdictLine(root),
          subColor: c.tone[root.tone],
          dateline: root.dateline,
          thumbnail: root.thumbnail,
          onOpenImage: root.thumbnail ? () => setViewing(true) : undefined,
          label: root.value && root.value !== "–" ? `Trust score ${root.value}, ${root.verdict}` : root.verdict,
        }}
        topics={tree.topics}
        onOpenReport={openReport}
        footer={<Dispute record={record} client={client} onDisputed={onChanged} />}
        reduceMotion={reduceMotion}
        onOpenUrl={openLink}
        merged
        brief={tree.brief}
        kids={tree.kids}
        alternatives={tree.alternatives}
      />
      <ImageViewer
        visible={viewing}
        source={client ? client.image(`/api/reports/${encodeURIComponent(record.id)}/original`) : null}
        fallback={root.thumbnail}
        onClose={() => setViewing(false)}
      />
    </>
  );
}

/**
 * Feedback / Input, kept at the bottom of the screen as half see-through words (no button box): tells
 * troonooz what looks wrong, and marks the result as disputed so it isn't reused.
 */
function Dispute({ record, client, onDisputed }: { record: AnalysisRecord; client: Client | null; onDisputed(): void }) {
  const c = useColors();
  const [sent, setSent] = useState(Boolean(record.disputed));
  const send = async (note: string) => {
    if (!client) return;
    try {
      await client.dispute(record.id, note);
      setSent(true);
      onDisputed();
    } catch (err) {
      Alert.alert("Couldn't send", (err as Error).message);
    }
  };
  const ask = () => {
    const title = "Feedback / Input";
    const message = "What looks wrong, or what did troonooz miss? It won't reuse this result for other scoops, and will warn when its findings come up again.";
    if (Platform.OS === "ios") Alert.prompt(title, message, [{ text: "Cancel", style: "cancel" }, { text: "Send", onPress: (note?: string) => void send(note ?? "") }], "plain-text");
    else if (Platform.OS === "web") {
      const note = globalThis.prompt?.(`${title}\n${message}`);
      if (note !== null && note !== undefined) void send(note);
    } else void send("");
  };
  return (
    <View style={styles.dispute}>
      {sent ? (
        <Text style={[styles.disputeNote, { color: c.text }]}>Thanks for your feedback. This result is marked as disputed and won't be reused.</Text>
      ) : (
        <Pressable onPress={ask} accessibilityRole="button" hitSlop={{ top: 10, bottom: 10, left: 24, right: 24 }}>
          <Text style={[styles.disputeLink, { color: c.accent }]}>Feedback / Input</Text>
        </Pressable>
      )}
    </View>
  );
}

function Matched({ id, match, client }: { id: string; match: MatchInfo; client: Client | null }) {
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <MatchView
        match={match}
        busy={busy}
        onOpen={() => openReport(match.id)}
        onFresh={async () => {
          if (!client) return;
          setBusy(true);
          try {
            const job = await client.rerun(id);
            openReport(job.id);
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
      {error ? <Text style={{ color: c.tone.bad, paddingHorizontal: 16 }}>{error}</Text> : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { flex: 1, padding: 16 },
  center: { alignItems: "center", justifyContent: "center" },
  title: { fontSize: 20, fontWeight: "800" },
  // Half see-through, so it stays out of the way of the tree.
  dispute: { opacity: 0.5, alignItems: "center" },
  disputeLink: { fontSize: 15, fontWeight: "700", paddingVertical: 4 },
  disputeNote: { fontSize: 13, textAlign: "center" },
});
