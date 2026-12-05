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
import type { AnalysisRecord, JobEvent, MatchInfo, RelatedAudits, ReportDraft } from "../lib/types";
import { UMBRELLA, UMBRELLA_KINDS, umbrellaTopics, type UmbrellaKind } from "../lib/umbrella";
import { useCheck } from "../lib/useCheck";

/** Steps of a running audit shown as branches on the growing tree. */
const STEPS_SHOWN = 8;

const openReport = (rid: string) => router.push({ pathname: "/report/[id]", params: { id: rid } });

/**
 * One audit, as a tree in 3D: while it runs, a branch grows out for each step; once it's done, the
 * evidence tree, each branch opening underneath. Used by the home screen and by each audit's page.
 */
/**
 * `via` is the parent (recent or similar) this audit was opened from: its arm shows the way you came,
 * violet (at the parent) to blue (at this audit).
 */
export function CheckView({ id, client, note, via }: { id: string; client: Client | null; note?: string; via?: string }) {
  const { setViewing } = useActiveChecks();
  const { state, reload } = useCheck(client, id);

  // The status banner doesn't repeat the audit that's on screen.
  useFocusEffect(
    useCallback(() => {
      setViewing(id);
      return () => setViewing((v) => (v === id ? null : v));
    }, [id, setViewing]),
  );

  return (
    <>
      {/* A new audit's screen ignores sideways swipes while it runs: it doesn't swipe back, and the tree doesn't turn. */}
      <Stack.Screen options={{ gestureEnabled: state.phase !== "running" }} />
      <Phase id={id} client={client} note={note} via={via} state={state} reload={reload} />
    </>
  );
}

function Phase({ id, client, note, via, state, reload }: { id: string; client: Client | null; note?: string; via?: string; state: ReturnType<typeof useCheck>["state"]; reload(): void }) {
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
              {state.code === "not_found" ? "Audit not found" : "The audit didn't finish"}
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
      return <Done record={state.record} client={client} via={via} onChanged={reload} />;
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

/** A running audit: what's being audited at the top, and a branch growing out for each step as it happens. */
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
    subject: (draft?.subject && titleOf(draft.subject)) || "Auditing…",
    sub: `Auditing · ${elapsed}s${reconnecting ? " · reconnecting…" : ""}. You can leave the app: a notification tells you when it's done.`,
    label: verdict ? `Auditing, ${verdict} so far` : "Auditing",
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

/** The audit's Recent and Similar Audits, loaded when its screen shows (null until then, or if the server is too old to say). */
function useRelated(client: Client | null, id: string): [RelatedAudits | null, () => Promise<RelatedAudits | null>] {
  const [related, setRelated] = useState<RelatedAudits | null>(null);
  const load = useCallback(async () => {
    if (!client) return null;
    const r = await client.related(id);
    setRelated(r);
    return r;
  }, [client, id]);
  useFocusEffect(
    useCallback(() => {
      void load().catch(() => {});
    }, [load]),
  );
  return [related, load];
}

/**
 * A finished audit: its two parents (Recent Audits, Similar Audits) above it, and one screen with
 * what was audited at the top, with its one score and its verdict in words, and under that title a
 * briefing that fits on one phone screen (synopsis, key issues, reviews, bottom line), with the full
 * audit (Insight, Authenticity, Signals) folded under it. Tap a parent and, with this audit staying
 * where it is, its briefing folds away and the parent's other audits fade in below it as a list
 * (newest or most alike first), hanging from the parent; the other parent fades to 30%. Tap one to
 * open it, or tap the parent again, or this audit's title, to go back.
 */
function Done({ record, client, via, onChanged }: { record: AnalysisRecord; client: Client | null; via?: string; onChanged(): void }) {
  const c = useColors();
  const { reduceMotion } = useSettings();
  const tree = useMemo(() => buildTree(record), [record]);
  const [related, loadRelated] = useRelated(client, record.id);
  // The parent whose audits are showing, or null for this audit's own sections.
  const [chosen, setChosen] = useState<UmbrellaKind | null>(null);
  const [viewing, setViewing] = useState(false);
  const { root } = tree;
  const shown = chosen && related ? chosen : null;

  const choose = async (kind: UmbrellaKind) => {
    if (shown === kind) return setChosen(null);
    try {
      if (!related && !(await loadRelated())) return;
      setChosen(kind);
    } catch (err) {
      const old = /unknown api route/i.test((err as Error).message);
      Alert.alert(`Couldn't load ${UMBRELLA[kind].title}`, old ? "Your troonooz server needs updating for this. On your computer, run update.cmd, then try again." : (err as Error).message);
    }
  };
  const parents = UMBRELLA_KINDS.map((k) => ({
    id: k,
    title: UMBRELLA[k].title,
    color: k === "recent" ? c.accent : c.hue.violet,
    hint: shown === k ? "Goes back to this audit's sections" : k === "recent" ? "Shows the latest audits under this one" : "Shows audits like this one under it",
    onPress: () => void choose(k),
    chosen: shown === k,
    dim: shown !== null && shown !== k,
    trail: via === k,
  }));
  const topics = shown && related ? umbrellaTopics(shown, related, record.id) : tree.topics;

  return (
    <>
      {/* One scene throughout, so choosing a parent stays in the same 3D scene and starry sky. Everything is on the audit's own screen (merged). */}
      <CheckTree
        head={{
          value: root.value,
          color: c.tone[root.tone],
          soft: c.toneSoft[root.tone],
          subject: root.subject,
          // The verdict in words, next to the score (the only score the audit shows).
          sub: verdictLine(root),
          subColor: c.tone[root.tone],
          thumbnail: root.thumbnail,
          onOpenImage: root.thumbnail ? () => setViewing(true) : undefined,
          label: root.value && root.value !== "–" ? `Trust score ${root.value}, ${root.verdict}` : root.verdict,
        }}
        parents={parents}
        topics={topics}
        onOpenReport={shown ? (rid) => router.push({ pathname: "/report/[id]", params: { id: rid, via: shown } }) : openReport}
        onHead={shown ? () => setChosen(null) : undefined}
        extra={
          shown && !topics.length ? (
            <Body muted style={styles.empty}>
              {shown === "similar"
                ? "No similar audits yet. Audits that share a story, picture, seller, website, or topic with this one show up here."
                : "No other audits yet. Your other recent audits show up here."}
            </Body>
          ) : undefined
        }
        footer={<Dispute record={record} client={client} onDisputed={onChanged} />}
        reduceMotion={reduceMotion}
        onOpenUrl={openLink}
        merged
        brief={tree.brief}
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
    const message = "What looks wrong, or what did troonooz miss? It won't reuse this result for other audits, and will warn when its findings come up again.";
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
  empty: { textAlign: "center" },
});
