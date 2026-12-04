import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Platform, StyleSheet, Text, View } from "react-native";
import { CheckTree, type TreeHead } from "./CheckTree";
import { MatchView } from "./Progress";
import { Body, Button, Card } from "./ui";
import { useActiveChecks } from "../lib/activeChecks";
import type { Client } from "../lib/api";
import { OVERALL, label, scoreText, scoreTone } from "../lib/labels";
import { openLink } from "../lib/links";
import { stepsFrom } from "../lib/progress";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";
import { buildTree, type TreeTopic } from "../lib/tree";
import type { AnalysisRecord, JobEvent, MatchInfo, ReportDraft } from "../lib/types";
import { useCheck } from "../lib/useCheck";

/** Steps of a running check shown as branches on the growing tree. */
const STEPS_SHOWN = 8;

const openReport = (rid: string) => router.push({ pathname: "/report/[id]", params: { id: rid } });

/**
 * One check, as a tree in 3D: while it runs, a branch grows out for each step; once it's done, the
 * evidence tree, each branch opening underneath. Used by the home screen and by each check's page.
 */
export function CheckView({ id, client, note }: { id: string; client: Client | null; note?: string }) {
  const c = useColors();
  const { setViewing } = useActiveChecks();
  const { state, reload } = useCheck(client, id);

  // The status banner doesn't repeat the check that's on screen.
  useFocusEffect(
    useCallback(() => {
      setViewing(id);
      return () => setViewing((v) => (v === id ? null : v));
    }, [id, setViewing]),
  );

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
              {state.code === "not_found" ? "Check not found" : "The check didn't finish"}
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

/** A running check: what's being checked at the top, and a branch growing out for each step as it happens. */
function Growing({ events, draft, startedAt, reconnecting }: { events: JobEvent[]; draft: ReportDraft | null; startedAt: number; reconnecting: boolean }) {
  const c = useColors();
  const { reduceMotion } = useSettings();
  const now = useNow();
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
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
    subject: draft?.subject || "Checking…",
    sub: `Checking · ${elapsed}s${reconnecting ? " · reconnecting…" : ""}. You can leave the app: a notification tells you when it's done.`,
    label: verdict ? `Checking, ${verdict} so far` : "Checking",
    working: true,
  };
  // Until you pick a branch, the verdict so far (or else the step it's on) is open under the tree.
  const auto = topics.find((t) => t.id === "draft")?.id ?? topics.find((t) => t.glow)?.id ?? null;
  return (
    <CheckTree
      head={head}
      topics={topics}
      selected={picked === undefined ? auto : picked}
      onSelect={setPicked}
      reduceMotion={reduceMotion}
      onOpenUrl={openLink}
      onOpenReport={openReport}
    />
  );
}

/** A finished check: what was checked at the top, then the verdict and the rest of the check as branches. */
function Done({ record, client, onChanged }: { record: AnalysisRecord; client: Client | null; onChanged(): void }) {
  const c = useColors();
  const { reduceMotion } = useSettings();
  const tree = useMemo(() => buildTree(record), [record]);
  const { root } = tree;
  const head: TreeHead = {
    value: root.value,
    color: c.tone[root.tone],
    soft: c.toneSoft[root.tone],
    subject: root.subject,
    thumbnail: root.thumbnail,
    label: root.value && root.value !== "–" ? `Trust score ${root.value}, ${root.verdict}` : root.verdict,
  };
  return (
    <CheckTree
      head={head}
      topics={tree.topics}
      reduceMotion={reduceMotion}
      onOpenUrl={openLink}
      onOpenReport={openReport}
      legend
      footer={<Dispute record={record} client={client} onDisputed={onChanged} />}
    />
  );
}

/** "Think this is wrong?": marks the result as disputed so it isn't reused. */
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
    const title = "What looks wrong?";
    const message = "troonooz won't reuse this result for other checks, and will warn when its findings come up again.";
    if (Platform.OS === "ios") Alert.prompt(title, message, [{ text: "Cancel", style: "cancel" }, { text: "Send", onPress: (note?: string) => void send(note ?? "") }], "plain-text");
    else if (Platform.OS === "web") {
      const note = globalThis.prompt?.(`${title}\n${message}`);
      if (note !== null && note !== undefined) void send(note);
    } else void send("");
  };
  return (
    <View style={[styles.dispute, { borderTopColor: c.border }]}>
      <Text style={[styles.disputeTitle, { color: c.text }]}>Think this is wrong?</Text>
      {sent ? <Body muted>Thanks. This result is marked as disputed and won't be reused.</Body> : <Button title="Report a problem" kind="secondary" onPress={ask} />}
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
  dispute: { marginTop: 22, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, gap: 8 },
  disputeTitle: { fontSize: 16, fontWeight: "700" },
});
