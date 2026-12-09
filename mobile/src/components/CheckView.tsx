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
import { scorePaint } from "../lib/scoreColor";
import { prefetchFinds } from "../lib/finds";
import { openLink } from "../lib/links";
import { stepsFrom } from "../lib/progress";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";
import { titleOf } from "../lib/title";
import { buildTree, draftBrief, verdictLine, type LiveStep } from "../lib/tree";
import type { AnalysisRecord, MatchInfo } from "../lib/types";
import { useCheck, type CheckState } from "../lib/useCheck";

/** A running scoop's latest steps, shown under its briefing as it grows. */
const STEPS_SHOWN = 3;

const openReport = (rid: string) => router.push({ pathname: "/report/[id]", params: { id: rid } });

/**
 * One scoop, in 3D: what was scooped at the top, and its briefing on one glass screen under its
 * title. While it runs, that screen keeps growing as the report is written; once it's done, the
 * finished briefing takes its place, on the same screen, with Ask AI and the alternatives hanging
 * underneath. Used by the home screen and by each scoop's page.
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

function Phase({ id, client, note, state, reload }: { id: string; client: Client | null; note?: string; state: CheckState; reload(): void }) {
  const c = useColors();
  switch (state.phase) {
    case "loading":
      return (
        <View style={[styles.page, styles.center]}>
          <ActivityIndicator color={c.accent} size="large" />
        </View>
      );
    // The same screen while it runs and once it's done, so it keeps growing instead of starting over.
    case "running":
    case "done":
      return <Scoop state={state} client={client} onChanged={reload} />;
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
  }
}

/** The time now, ticking every second while `active`. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

/** "12s", "1:05". */
function clock(seconds: number): string {
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

type Running = Extract<CheckState, { phase: "running" }>;
type Finished = Extract<CheckState, { phase: "done" }>;

/**
 * A scoop on one glass screen. While it runs: what's being scooped at the top (its title, then its
 * verdict and score as soon as they're written), and under it the briefing as far as it's written
 * (headline, synopsis, key issues, reviews, bottom line), with the latest steps under that. Once it's
 * done: its one score, its verdict in words, how sure and when, and the finished briefing, with the
 * sources folded under it and its child screens hanging under it: Ask AI (a chat with three
 * suggested questions) and Similar Products or Trending Posts. Tap one and, with this scoop staying
 * where it is, its briefing folds away and the child's screen grows out of it; tap its ✕, or the
 * scoop's own screen, to go back up to the scoop (tapping the child again leaves its screen open).
 */
function Scoop({ state, client, onChanged }: { state: Running | Finished; client: Client | null; onChanged(): void }) {
  const c = useColors();
  const { reduceMotion } = useSettings();
  const [viewing, setViewing] = useState(false);
  const record = state.phase === "done" ? state.record : null;
  const running = state.phase === "running" ? state : null;
  const tree = useMemo(() => (record ? buildTree(record) : null), [record]);
  // Start looking up Similar Products or Trending Posts now, so they're ready when tapped.
  useEffect(() => {
    if (record) prefetchFinds(client, record);
  }, [record, client]);
  const now = useNow(Boolean(running));

  // Both return the same shape, so the screen (and its 3D scene) stays the same one when the scoop finishes.
  if (tree && record) {
    const { root } = tree;
    // The score's color by the score as shown: red, orange, yellow or green, shaded within each.
    const paint = scorePaint(record.report.verdict.trust_score, record.report.verdict.rating, c);
    return (
      <>
        {/* One scene throughout, so opening a child screen stays in the same 3D scene and starry sky. */}
        <CheckTree
          head={{
            value: root.value,
            color: paint.color,
            soft: paint.soft,
            subject: root.subject,
            // The verdict in words, next to the score (the only score the scoop shows), then how sure and when.
            sub: verdictLine(root),
            subColor: paint.color,
            dateline: root.dateline,
            thumbnail: root.thumbnail,
            onOpenImage: root.thumbnail ? () => setViewing(true) : undefined,
            label: root.value && root.value !== "–" ? `Trust score ${root.value}, ${root.verdict}` : root.verdict,
          }}
          brief={tree.brief}
          kids={tree.kids}
          alternatives={tree.alternatives}
          ask={{ reportId: record.id, client, questions: tree.questions }}
          finds={{ reportId: record.id, client }}
          footer={<Dispute record={record} client={client} onDisputed={onChanged} />}
          reduceMotion={reduceMotion}
          onOpenUrl={openLink}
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

  const { events, draft, startedAt, reconnecting } = running!;
  const all = stepsFrom(events);
  const first = Math.max(0, all.length - STEPS_SHOWN);
  const steps: LiveStep[] = all.slice(first).map((st, k) => ({ id: `step-${first + k}`, icon: st.icon, text: st.text, now: first + k === all.length - 1 }));
  const known = draft?.trust_score != null && Boolean(draft.rating);
  // The rubric's band (for how the key issues read) and the score's color by the score as shown.
  const tone = known ? scoreTone(draft!.trust_score!, draft!.rating ?? undefined) : null;
  const paint = known ? scorePaint(draft!.trust_score!, draft!.rating ?? undefined, c) : null;
  const verdict = draft?.rating ? label(OVERALL, draft.rating)[0] : "";
  const elapsed = clock(Math.max(0, Math.round((now - startedAt) / 1000)));
  const confidence = draft?.confidence ? `${draft.confidence[0]!.toUpperCase()}${draft.confidence.slice(1)} confidence` : "";
  const head: TreeHead = {
    value: paint && draft?.trust_score != null ? scoreText(draft.trust_score, draft.rating ?? undefined) : "…",
    color: paint ? paint.color : c.accent,
    soft: paint ? paint.soft : c.accentSoft,
    subject: (draft?.subject && titleOf(draft.subject)) || "Getting the scoop…",
    // The verdict in words as soon as it's written; until then, how long it has taken.
    sub: known ? draft?.tag || verdict : `Getting the scoop · ${elapsed}${reconnecting ? " · reconnecting…" : ""}`,
    subColor: paint ? paint.color : undefined,
    dateline: known
      ? [confidence, `still writing · ${elapsed}`, reconnecting ? "reconnecting…" : ""].filter(Boolean).join(" · ")
      : "You can leave the app: troonooz will notify you.",
    label: verdict ? `Getting the scoop, ${verdict} so far` : "Getting the scoop",
    working: true,
  };
  return (
    <>
      <CheckTree head={head} brief={draftBrief(draft, steps, tone ?? "neutral")} reduceMotion={reduceMotion} onOpenUrl={openLink} steerable={false} />
      {null}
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
