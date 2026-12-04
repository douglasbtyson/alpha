import { Stack, router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { MatchView, RunningPanel } from "./Progress";
import { Tree3D, type Branch3D, type Root3D } from "./Tree3D";
import { TreePanel } from "./TreePanel";
import { Body, Button, Card } from "./ui";
import { useActiveChecks } from "../lib/activeChecks";
import type { Client } from "../lib/api";
import { OVERALL, label, scoreText, scoreTone } from "../lib/labels";
import { openLink } from "../lib/links";
import { stepsFrom } from "../lib/progress";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";
import { branchColor, buildTree } from "../lib/tree";
import type { AnalysisRecord, JobEvent, MatchInfo, ReportDraft } from "../lib/types";
import { useCheck } from "../lib/useCheck";

/** Steps of a running check shown as branches on the growing tree. */
const STEPS_SHOWN = 8;

function clip(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
}

/** The 3D stage takes about half the screen; the details scroll underneath it. */
function useStageHeight(): number {
  const { height } = useWindowDimensions();
  return Math.round(Math.max(300, Math.min(470, height * 0.48)));
}

/**
 * One check, in 3D: while it runs, a tree that grows a branch for each step; once it's done, the
 * evidence tree with everything underneath it. Used by the home screen and by each check's page.
 */
export function CheckView({ id, client, titled, note }: { id: string; client: Client | null; titled?: boolean; note?: string }) {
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
      return (
        <>
          {titled ? <Stack.Screen options={{ title: "Live check" }} /> : null}
          <Growing events={state.events} draft={state.draft} startedAt={state.startedAt} reconnecting={state.reconnecting} />
        </>
      );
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
      return <Done record={state.record} client={client} titled={titled} onChanged={reload} />;
  }
}

function Growing({ events, draft, startedAt, reconnecting }: { events: JobEvent[]; draft: ReportDraft | null; startedAt: number; reconnecting: boolean }) {
  const c = useColors();
  const { reduceMotion } = useSettings();
  const height = useStageHeight();
  const all = stepsFrom(events);
  const first = Math.max(0, all.length - STEPS_SHOWN);
  const palette = [c.hue.sky, c.hue.violet, c.hue.rose, c.accent, c.tone.good];
  const branches: Branch3D[] = all.slice(first).map((s, k) => {
    const n = first + k;
    const current = n === all.length - 1;
    return { id: `step-${n}`, title: clip(s.text, 40), icon: s.icon, color: current ? c.tone.caution : palette[n % palette.length]!, leaves: [], glow: current };
  });
  const tone = draft?.trust_score != null ? scoreTone(draft.trust_score, draft.rating ?? undefined) : null;
  const root: Root3D = {
    value: tone && draft?.trust_score != null ? scoreText(draft.trust_score, draft.rating ?? undefined) : "…",
    label: draft?.rating ? `${label(OVERALL, draft.rating)[0]} so far` : "Checking…",
    color: tone ? c.tone[tone] : c.accent,
    soft: tone ? c.toneSoft[tone] : c.accentSoft,
    working: true,
  };
  return (
    <View style={styles.flex}>
      <Tree3D root={root} branches={branches} selected={null} onSelect={() => {}} spin="always" reduceMotion={reduceMotion} height={height} />
      <RunningPanel events={events} draft={draft} startedAt={startedAt} reconnecting={reconnecting} />
    </View>
  );
}

function Done({ record, client, titled, onChanged }: { record: AnalysisRecord; client: Client | null; titled?: boolean; onChanged(): void }) {
  const c = useColors();
  const { reduceMotion } = useSettings();
  const height = useStageHeight();
  const tree = useMemo(() => buildTree(record), [record]);
  const [selected, setSelected] = useState<string | null>(null);
  const branches: Branch3D[] = useMemo(
    () =>
      tree.topics.map((t) => ({
        id: t.id,
        title: t.title,
        badge: t.badge,
        icon: t.icon,
        color: branchColor(t, c),
        leaves: t.leaves.map((l) => ({ color: c.tone[l.tone] })),
      })),
    [tree, c],
  );
  const tone = tree.root.tone;
  const root: Root3D = { value: tree.root.value, label: tree.root.verdict, color: c.tone[tone], soft: c.toneSoft[tone] };
  return (
    <View style={styles.flex}>
      {titled ? <Stack.Screen options={{ title: tree.root.verdict }} /> : null}
      <Tree3D root={root} branches={branches} selected={selected} onSelect={setSelected} spin="intro" reduceMotion={reduceMotion} height={height} />
      <TreePanel
        tree={tree}
        selected={selected}
        onSelect={setSelected}
        reduceMotion={reduceMotion}
        onOpenUrl={openLink}
        onOpenReport={(rid) => router.push({ pathname: "/report/[id]", params: { id: rid } })}
        footer={<Dispute record={record} client={client} onDisputed={onChanged} />}
      />
    </View>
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
        onOpen={() => router.push({ pathname: "/report/[id]", params: { id: match.id } })}
        onFresh={async () => {
          if (!client) return;
          setBusy(true);
          try {
            const job = await client.rerun(id);
            router.push({ pathname: "/report/[id]", params: { id: job.id } });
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
