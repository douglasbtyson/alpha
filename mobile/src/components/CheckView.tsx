import { Stack, router, useFocusEffect, useRoute } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { LoadingOrbs } from "./Orbs";
import { CheckTree } from "./CheckTree";
import { ImageViewer } from "./ImageViewer";
import { MatchView } from "./Progress";
import { useMovingHead } from "./ScoopHeadline";
import { ScoopStack } from "./ScoopStack";
import { goToMyScoops, showMyHq } from "./TopBar";
import { finishedHead, portraitOf, runningParts, useNow, type Running } from "./scoopParts";
import { Body, Button, Card } from "./ui";
import { useActiveChecks } from "../lib/activeChecks";
import { barWordFor, useBarWord, type BarWord } from "../lib/barWord";
import { markViewed } from "../lib/marksStore";
import { noticeSeen } from "../lib/newReviews";
import type { Client } from "../lib/api";
import { prefetchFinds } from "../lib/finds";
import { keepHead } from "../lib/scoopCache";
import { openLink } from "../lib/links";
import { useSettings } from "../lib/settings";
import { sameStack, stackFor } from "../lib/stack";
import { useColors } from "../lib/theme";
import { buildTree, recordKind, scoopKind, type Brief } from "../lib/tree";
import { rerunProblem, tryAgainAction } from "../lib/tryAgain";
import type { AnalysisRecord, MatchInfo } from "../lib/types";
import { arrived, sideOf, summaryOf, tripFor, type Side } from "../lib/travel";
import { useCheck, type CheckState } from "../lib/useCheck";

const openReport = (rid: string) => router.push({ pathname: "/report/[id]", params: { id: rid } });
/** After Try again: the new try shows in progress on HQ, which takes the failed review's place. */
const openRetry = () => showMyHq();

/**
 * One review, in 3D: what was reviewed at the top, and its briefing on one glass screen under its
 * title, with Ask AI and the alternatives hanging underneath. Used by the home screen and by each
 * review's page.
 *
 * A review in progress has no screen of its own: it shows on HQ's top line, and moves into HQ's
 * list when it's done (the owner asked for this in December 2026, in place of the Getting the review
 * screen). Opened while it runs (from a notification, say), its page gives way to HQ
 * (`onInProgress`; by default HQ takes its place). `onRetry`: where to go when Try again runs a
 * failed review again (by default HQ takes the failed review's place, and shows the new try in
 * progress).
 */
export function CheckView({
  id,
  client,
  note,
  onRetry = openRetry,
  onInProgress = showMyHq,
}: {
  id: string;
  client: Client | null;
  note?: string;
  onRetry?: (newId: string) => void;
  onInProgress?: () => void;
}) {
  const { setViewing, jobs, setTogether, dismiss } = useActiveChecks();
  const { reduceMotion } = useSettings();
  const { state, reload } = useCheck(client, id);
  // Still running (as the server's list says, before this page has heard): on to HQ.
  const inProgress = state.phase === "running" || (state.phase === "loading" && jobs.some((j) => j.id === id && j.status === "running"));
  const leaveNow = useRef(onInProgress);
  leaveNow.current = onInProgress;
  useFocusEffect(
    useCallback(() => {
      if (inProgress) leaveNow.current();
    }, [inProgress]),
  );
  const [stack, setStack] = useState<readonly string[]>([]);
  const running = state.phase === "running";
  // Its end seen here (finished, reviewed before, or failed), the status banner doesn't announce it
  // again on other screens (the owner saw such banners out of place in December 2026). Marked as soon
  // as this page shows it, before the list of running reviews catches up.
  const ended = state.phase === "done" || state.phase === "matched" || state.phase === "error";
  // Opened, a new review's row on HQ stops glowing (lib/marks.ts).
  const openedId = state.phase === "done" ? state.record.id : null;
  useFocusEffect(
    useCallback(() => {
      if (ended) dismiss(id);
      if (openedId) {
        markViewed(openedId);
        markViewed(id);
        noticeSeen(openedId);
      }
    }, [ended, id, dismiss, openedId]),
  );
  useEffect(() => {
    setStack((prev) => {
      const next = stackFor(id, running, jobs, prev);
      return sameStack(next, prev) ? prev : next;
    });
  }, [id, running, jobs]);
  const jobsNow = useRef(jobs);
  jobsNow.current = jobs;
  // Several reviews together have no arm to HQ: a move from HQ just shows them.
  const together = stack.length > 1;
  useEffect(() => {
    if (together) arrived(tripFor("scoop", id));
  }, [together, id]);

  // The status banner doesn't repeat the reviews that are on screen.
  useFocusEffect(
    useCallback(() => {
      setViewing(id);
      return () => {
        setViewing((v) => (v === id ? null : v));
        // Left with all of them finished: next time, this review shows alone.
        setStack((prev) => (prev.some((x) => jobsNow.current.some((j) => j.id === x && j.status === "running")) ? prev : []));
      };
    }, [id, setViewing]),
  );
  useFocusEffect(
    useCallback(() => {
      setTogether(stack);
      return () => setTogether((t) => (t === stack ? [] : t));
    }, [stack, setTogether]),
  );

  // Its title bar says Media for a post review and Market for a product review, in place of the logo
  // (the owner asked for this in December 2026), from the review once it's here, else from HQ's row.
  const routeKey = useRoute().key;
  const word = useScoopWord(id, state, together);
  useBarWord(routeKey, word);

  // Nothing of it shows while it runs: HQ is on its way.
  if (inProgress) return <View style={styles.flex} />;

  return (
    <>
      {/* The iPhone's own swipe back is off: it slid this screen away over the one underneath, the two
          overlapping on the way (the owner asked in December 2026 that screens never overlap). A swipe
          moves the view through the 3D sky instead (`SWIPE` in lib/travel.ts, CheckTree.tsx). With Reduce
          Motion, which has no such move, the iPhone's swipe stays, except while a new review runs. */}
      <Stack.Screen options={{ gestureEnabled: reduceMotion && !running }} />
      {stack.length > 1 ? (
        <ScoopStack ids={stack} client={client} own={{ id, state }} />
      ) : (
        <Phase id={id} client={client} note={note} state={state} reload={reload} onRetry={onRetry} />
      )}
    </>
  );
}

/**
 * The word for a review's title bar (lib/barWord.ts): Media or Market by the review's kind, from the
 * review once it's here, else from HQ's row while it loads (and, loading again, the word it had).
 * None (the logo) for one with nothing to verify, one reviewed before, one that failed, or several
 * reviews shown together.
 */
function useScoopWord(id: string, state: CheckState, together: boolean): BarWord | null {
  const last = useRef<{ id: string; word: BarWord | null }>({ id, word: null });
  const listed = state.phase === "loading" ? summaryOf(id) : null;
  let word = together ? null : state.phase === "done" ? barWordFor(recordKind(state.record)) : listed ? barWordFor(scoopKind(listed)) : null;
  if (!word && !together && state.phase === "loading" && last.current.id === id) word = last.current.word;
  last.current = { id, word };
  return word;
}

function Phase({
  id,
  client,
  note,
  state,
  reload,
  onRetry,
}: {
  id: string;
  client: Client | null;
  note?: string;
  state: CheckState;
  reload(): void;
  onRetry(newId: string): void;
}) {
  const c = useColors();
  const { reduceMotion } = useSettings();
  // A review that won't show in 3D has no arm to HQ: a move from HQ just shows it.
  const flatPhase = state.phase === "matched" || state.phase === "error";
  useEffect(() => {
    if (flatPhase) arrived(tripFor("scoop", id));
  }, [flatPhase, id]);
  // Opened along the arm from HQ while it loads: its headline (from HQ's row) shows folded, as
  // HQ drew it arriving, on the same screen that unfolds into the briefing once the review is here.
  const alongArm = useRef(false);
  if (state.phase === "loading" && !reduceMotion && tripFor("scoop", id)) alongArm.current = true;
  switch (state.phase) {
    case "loading":
      if (alongArm.current) return <Scoop id={id} state={state} client={client} onChanged={reload} />;
      return (
        <View style={[styles.page, styles.center]}>
          <LoadingOrbs size="large" />
        </View>
      );
    // The same screen while it runs and once it's done, so it keeps growing instead of starting over.
    case "running":
    case "done":
      return <Scoop id={id} state={state} client={client} onChanged={reload} />;
    case "matched":
      return <Matched id={id} match={state.match} client={client} />;
    case "error":
      return <Failed id={id} client={client} note={note} state={state} reload={reload} onRetry={onRetry} />;
  }
}

/**
 * A review that didn't finish, and Try again. When the review itself failed on the server (a report
 * that came back garbled, say), Try again runs it again from the screenshot the server kept and
 * opens the new try; when the app only lost touch with the server, it looks again (`tryAgainAction`).
 */
function Failed({
  id,
  client,
  note,
  state,
  reload,
  onRetry,
}: {
  id: string;
  client: Client | null;
  note?: string;
  state: Extract<CheckState, { phase: "error" }>;
  reload(): void;
  onRetry(newId: string): void;
}) {
  const c = useColors();
  const { refresh } = useActiveChecks();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const tryAgain = async () => {
    if (!client || tryAgainAction(state) === "reload") {
      reload();
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const job = await client.rerun(id);
      // The status banner and the main screen pick up the new try straight away.
      refresh();
      onRetry(job.id);
    } catch (err) {
      setProblem(rerunProblem(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={styles.page}>
      <Card>
        <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
          {state.code === "not_found" ? "Review not found" : "The review didn't finish"}
        </Text>
        <Body muted style={{ marginTop: 6 }}>
          {note ? `${note} ` : ""}
          {state.message}
        </Body>
        <Button title="Try again" busy={busy} style={{ marginTop: 14 }} onPress={() => void tryAgain()} />
        {problem ? (
          <Body muted style={{ marginTop: 10 }}>
            {problem}
          </Body>
        ) : null}
      </Card>
    </View>
  );
}

type Finished = Extract<CheckState, { phase: "done" }>;
type Loading = Extract<CheckState, { phase: "loading" }>;

/** A loading review's briefing: nothing yet (it shows folded, as just its headline). */
const NO_BRIEF: Brief = { headline: "", synopsis: "", issuesTitle: "", issues: [], reviews: null, bottomLine: "", note: "", sources: [] };

/**
 * A review on one glass screen. While it runs: what's being reviewed at the top (its title, then its
 * verdict and score as soon as they're written), and under it the briefing as far as it's written
 * (headline, synopsis, key issues, reviews, bottom line), with the latest steps under that. Once it's
 * done: its one score, its verdict in words, how sure and when, and the finished briefing, with the
 * sources folded under it and its child screens hanging under it: Ask AI (a chat with three
 * suggested questions) and Similar Products or Trending Posts. Tap one and, with this review staying
 * where it is, its briefing folds away and the child's screen grows out of it; tap its ✕, or the
 * review's own screen, to go back up to the review (tapping the child again leaves its screen open).
 * Opened along the arm from HQ before it has loaded, just its headline, from HQ's row, until it's here.
 */
function Scoop({ id, state, client, onChanged }: { id: string; state: Running | Finished | Loading; client: Client | null; onChanged(): void }) {
  const c = useColors();
  const { reduceMotion } = useSettings();
  const { refresh } = useActiveChecks();
  const [viewing, setViewing] = useState(false);
  const record = state.phase === "done" ? state.record : null;
  const running = state.phase === "running" ? state : null;
  const tree = useMemo(() => (record ? buildTree(record) : null), [record]);
  // Start looking up Similar Products or Trending Posts now, so they're ready when tapped.
  useEffect(() => {
    if (record) prefetchFinds(client, record);
  }, [record, client]);
  const now = useNow(Boolean(running));
  // Opened along the arm while it loads: its headline as HQ drew it arriving.
  const movingHead = useMovingHead(id, state.phase === "loading");
  // Which side of HQ it sits on: product reviews to the right, post reviews to the left (the owner
  // asked for this in December 2026), from the review once it's here, else from HQ's row or the move.
  const listed = record ? null : summaryOf(id);
  const hqSide: Side = record ? sideOf(recordKind(record)) : listed ? sideOf(scoopKind(listed)) : (tripFor("scoop", id)?.side ?? 1);

  // Both return the same shape, so the screen (and its 3D scene) stays the same one when the review finishes.
  if (tree && record) {
    const { root } = tree;
    return (
      <>
        {/* One scene throughout, so opening a child screen stays in the same 3D scene and starry sky. */}
        <CheckTree
          head={finishedHead(record, tree, c, root.thumbnail ? () => setViewing(true) : undefined, portraitOf(record, client))}
          brief={tree.brief}
          kids={tree.kids}
          alternatives={tree.alternatives}
          ask={{
            reportId: record.id,
            client,
            questions: tree.questions,
            // Refocus starts a new review of the same screenshot: it shows in progress on HQ.
            refocus: tree.refocus
              ? {
                  foci: tree.refocus.foci,
                  onStarted: () => {
                    refresh();
                    void goToMyScoops();
                  },
                }
              : null,
          }}
          finds={{ reportId: record.id, client }}
          hqId={id}
          hqSide={hqSide}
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

  if (running) {
    const { head, brief } = runningParts(running, now, c);
    // For HQ's drawing of it, while the view moves to it from the in-progress line.
    keepHead(id, head);
    return (
      <>
        <CheckTree head={head} brief={brief} reduceMotion={reduceMotion} onOpenUrl={openLink} steerable={false} hqId={id} hqSide={hqSide} />
        {null}
      </>
    );
  }

  return (
    <>
      <CheckTree
        head={movingHead!}
        brief={NO_BRIEF}
        reduceMotion={reduceMotion}
        onOpenUrl={openLink}
        steerable={false}
        hqId={id}
        hqSide={hqSide}
        ready={false}
      />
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
    const message = "What looks wrong, or what did troonooz miss? It won't reuse this result for other reviews, and will warn when its findings come up again.";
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
  const { refresh } = useActiveChecks();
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
            await client.rerun(id);
            // The fresh review shows in progress on HQ.
            refresh();
            void goToMyScoops();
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
