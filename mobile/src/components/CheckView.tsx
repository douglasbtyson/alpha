import { Stack, router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState, type ComponentProps } from "react";
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { CheckTree, type TreeHead, type TreeParent } from "./CheckTree";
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
import { buildTree, type TreeTopic } from "../lib/tree";
import type { AnalysisRecord, JobEvent, MatchInfo, RelatedAudits, ReportDraft } from "../lib/types";
import { UMBRELLA, UMBRELLA_KINDS, umbrellaSub, umbrellaTopics, type UmbrellaKind } from "../lib/umbrella";
import { useCheck } from "../lib/useCheck";

/** Steps of a running audit shown as branches on the growing tree. */
const STEPS_SHOWN = 8;

const openReport = (rid: string) => router.push({ pathname: "/report/[id]", params: { id: rid } });

/**
 * One audit, as a tree in 3D: while it runs, a branch grows out for each step; once it's done, the
 * evidence tree, each branch opening underneath. Used by the home screen and by each audit's page.
 */
/**
 * `via` is the parent tree (recent or similar) this audit was opened from: its arm shows the way you
 * came, violet to blue.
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
  if (draft && (draft.headline || draft.summary || draft.rating)) {
    topics.push({
      id: "draft",
      title: "Verdict so far",
      badge: verdict ? `${verdict} · still being written` : "Still being written",
      tone: tone ?? "neutral",
      icon: "⚖️",
      detail: draft.headline || draft.summary,
      lead: true,
      // The summary opens underneath when it isn't already the preview.
      leaves: draft.headline && draft.summary ? [{ id: "draft-summary", title: draft.summary, tone: "neutral", detail: draft.summary }] : [],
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
 * Where the audit screen is: the audit itself, zooming into one of its parents (Recent Audits or
 * Similar Audits), or showing that parent's tree in its place, in the same 3D scene.
 */
type Place = { at: "audit" } | { at: "zooming" | "parent"; kind: UmbrellaKind };

/**
 * A finished audit: its two parents and what was audited at the top, then the verdict and the rest of
 * the audit as branches. Tap a parent to zoom into its tree (each audit a branch, this one at the
 * front); its branch leads back here.
 */
function Done({ record, client, via, onChanged }: { record: AnalysisRecord; client: Client | null; via?: string; onChanged(): void }) {
  const c = useColors();
  const { reduceMotion } = useSettings();
  const tree = useMemo(() => buildTree(record), [record]);
  const [related, loadRelated] = useRelated(client, record.id);
  const [place, setPlace] = useState<Place>({ at: "audit" });
  const [viewing, setViewing] = useState(false);
  const { root } = tree;

  const zoomInto = async (kind: UmbrellaKind) => {
    try {
      if (!related && !(await loadRelated())) return;
      setPlace({ at: "zooming", kind });
    } catch (err) {
      const old = /unknown api route/i.test((err as Error).message);
      Alert.alert(`Couldn't load ${UMBRELLA[kind].title}`, old ? "Your troonooz server needs updating for this. On your computer, run update.cmd, then try again." : (err as Error).message);
    }
  };
  const colorOf = (kind: UmbrellaKind) => (kind === "recent" ? c.accent : c.hue.violet);
  const parentOf = (kind: UmbrellaKind) => ({
    id: kind,
    title: UMBRELLA[kind].title,
    color: colorOf(kind),
    hint: kind === "recent" ? "Zooms into the latest audits" : "Zooms into audits like this one",
    onPress: () => void zoomInto(kind),
  });

  const audit: TreeHead = {
    value: root.value,
    color: c.tone[root.tone],
    soft: c.toneSoft[root.tone],
    subject: root.subject,
    thumbnail: root.thumbnail,
    onOpenImage: root.thumbnail ? () => setViewing(true) : undefined,
    label: root.value && root.value !== "–" ? `Trust score ${root.value}, ${root.verdict}` : root.verdict,
  };
  // One tree throughout, so zooming into a parent stays in the same 3D scene and starry sky.
  let props: Pick<ComponentProps<typeof CheckTree>, "head" | "parents" | "topics" | "onOpenReport" | "zoom" | "onZoomed" | "cameFrom" | "extra" | "footer">;
  if (place.at === "parent" && related) {
    // A parent's tree, once zoomed in: that parent in the middle, the other one faded, and every
    // audit in it a branch, with this one at the front. Its branch leads back here.
    const kind = place.kind;
    props = {
      head: { value: "", color: colorOf(kind), soft: c.accentSoft, subject: UMBRELLA[kind].title, sub: umbrellaSub(kind, related), label: UMBRELLA[kind].title },
      parents: UMBRELLA_KINDS.map((k) =>
        k === kind ? { ...parentOf(k), hidden: true } : { ...parentOf(k), dim: true, hint: `Shows ${UMBRELLA[k].title} instead`, onPress: () => setPlace({ at: "parent", kind: k }) },
      ),
      topics: umbrellaTopics(kind, related, record.id),
      onOpenReport: (rid) => (rid === record.id ? setPlace({ at: "audit" }) : router.push({ pathname: "/report/[id]", params: { id: rid, via: kind } })),
      cameFrom: record.id,
      extra:
        kind === "similar" && !related.similar.length ? (
          <Body muted style={styles.empty}>
            No similar audits yet. Audits that share a story, picture, seller, website, or topic with this one show up here.
          </Body>
        ) : undefined,
    };
  } else {
    const zooming = place.at === "zooming" && related ? place.kind : null;
    const into = zooming && related ? umbrellaTopics(zooming, related, record.id) : null;
    props = {
      head: audit,
      parents: UMBRELLA_KINDS.map((k) => ({ ...parentOf(k), trail: via === k })),
      topics: tree.topics,
      onOpenReport: openReport,
      zoom: zooming && into ? { parent: zooming, into: into.find((t) => t.id === record.id) ?? into[0]!, count: into.length, sub: umbrellaSub(zooming, related!) } : null,
      onZoomed: () => zooming && setPlace({ at: "parent", kind: zooming }),
      footer: <Dispute record={record} client={client} onDisputed={onChanged} />,
    };
  }
  return (
    <>
      <CheckTree {...props} reduceMotion={reduceMotion} onOpenUrl={openLink} />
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
