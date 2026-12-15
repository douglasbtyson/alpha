import { useEffect, useState } from "react";
import { runningTitle } from "../lib/banner";
import { withAlpha } from "../lib/glass";
import { POP } from "../lib/pop";
import { OVERALL, auditTime, label, scoreText, scoreTone } from "../lib/labels";
import { stepsFrom } from "../lib/progress";
import { scorePaint } from "../lib/scoreColor";
import type { Colors } from "../lib/theme";
import { UNNAMED_TITLE, auditTitle, titleOf } from "../lib/title";
import { draftBrief, recordKind, scoopKind, verdictLine, type Brief, type LiveStep, type Tree } from "../lib/tree";
import type { ActiveJob, AnalysisRecord, RecordSummary } from "../lib/types";
import type { CheckState } from "../lib/useCheck";
import type { TreeHead } from "./CheckTree";

/** A running review's latest steps, shown under its briefing as it grows. */
const STEPS_SHOWN = 3;

export type Running = Extract<CheckState, { phase: "running" }>;

/** The time now, ticking every second while `active`. */
export function useNow(active: boolean): number {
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

/**
 * A running review's screen: what's being reviewed at the top (its title, then its verdict and score as
 * soon as they're written), and under it the briefing as far as it's written, with the latest steps.
 */
export function runningParts(running: Running, now: number, c: Colors): { head: TreeHead; brief: Brief } {
  const { events, draft, startedAt, reconnecting } = running;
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
    subject: (draft?.subject && titleOf(draft.subject)) || UNNAMED_TITLE,
    // The verdict in words as soon as it's written; until then, how long it has taken.
    sub: known ? draft?.tag || verdict : `Getting the review · ${elapsed}${reconnecting ? " · reconnecting…" : ""}`,
    subColor: paint ? paint.color : undefined,
    dateline: known
      ? [confidence, `still writing · ${elapsed}`, reconnecting ? "reconnecting…" : ""].filter(Boolean).join(" · ")
      : "You can leave the app: troonooz will notify you.",
    label: verdict ? `Getting the review, ${verdict} so far` : "Getting the review",
    working: true,
  };
  return { head, brief: draftBrief(draft, steps, tone ?? "neutral") };
}

/**
 * The color of a review's glass screen: that of its page, blue for a post review and purple for a
 * product review, like its row there (the owner asked for this in December 2026, keeping the score
 * in its own color); one with nothing to verify keeps the score's gray.
 */
export function glassOf(kind: "products" | "posts" | "nothing", c: Colors): string | undefined {
  return kind === "products" ? c.kind.products.border : kind === "posts" ? c.kind.posts.border : undefined;
}

/** What a popup review's glass is filled with: its page's color, nearly solid, as a story's screen is (`glassFill` on the head). */
export function glassFillOf(kind: "products" | "posts" | "nothing", c: Colors): string | undefined {
  return kind === "nothing" ? undefined : withAlpha(c.kind[kind].bg, POP.solid);
}

type Picture = { uri: string; headers?: Record<string, string> };

/** Where a review's portrait is loaded from (the upright picture of its subject), when your troonooz server has portraits. */
export function portraitOf(record: Pick<AnalysisRecord, "portrait_url"> | null | undefined, client: { image(path: string): Picture } | null): Picture | null {
  return record?.portrait_url && client ? client.image(record.portrait_url) : null;
}

/** A finished review's header: its one score, its verdict in words, and how sure and when. */
export function finishedHead(record: AnalysisRecord, tree: Tree, c: Colors, onOpenImage?: () => void, portrait?: Picture | null): TreeHead {
  const { root } = tree;
  // The score's color by the score as shown: red, orange, yellow or green, shaded within each.
  const paint = scorePaint(record.report.verdict.trust_score, record.report.verdict.rating, c);
  return {
    value: root.value,
    color: paint.color,
    soft: paint.soft,
    glass: glassOf(recordKind(record), c),
    glassFill: glassFillOf(recordKind(record), c),
    subject: root.subject,
    // The verdict in words, next to the score (the only score the review shows), then how sure and when.
    sub: verdictLine(root),
    subColor: paint.color,
    dateline: root.dateline,
    thumbnail: root.thumbnail,
    portrait: portrait ?? undefined,
    onOpenImage,
    label: root.value && root.value !== "–" ? `Trust score ${root.value}, ${root.verdict}` : root.verdict,
  };
}

/**
 * A review's headline from what HQ's list knows of it, until the review itself has loaded (it moves
 * in from HQ as just its headline): its picture, title, verdict and score, and when it ran.
 * Without a row (`summary` null), a screen waiting for its title.
 */
export function summaryHead(summary: RecordSummary | null, image: { uri: string; headers?: Record<string, string> } | null, c: Colors): TreeHead {
  if (!summary) return { value: "", color: c.tone.neutral, soft: c.toneSoft.neutral, subject: "Opening the review…", label: "Opening the review" };
  const paint = scorePaint(summary.trust_score, summary.rating, c);
  const value = scoreText(summary.trust_score, summary.rating);
  const verdict = label(OVERALL, summary.rating)[0];
  return {
    value,
    color: paint.color,
    soft: paint.soft,
    glass: glassOf(scoopKind(summary), c),
    glassFill: glassFillOf(scoopKind(summary), c),
    subject: auditTitle(summary),
    sub: verdict,
    subColor: paint.color,
    dateline: auditTime(summary.created_at),
    thumbnailSource: image ?? undefined,
    label: value !== "–" ? `Trust score ${value}, ${verdict}` : verdict,
  };
}

/**
 * A running review's headline from the server's list of running reviews, for HQ's drawing of it
 * while the view moves to it from the in-progress line, when its own screen hasn't drawn it yet: as
 * its screen shows it (its title once the report names it, its verdict and score once they're written).
 */
export function jobHead(job: ActiveJob, now: number, c: Colors): TreeHead {
  const v = job.verdict;
  const paint = v ? scorePaint(v.trust_score, v.rating, c) : null;
  const verdict = v ? label(OVERALL, v.rating)[0] : "";
  const elapsed = clock(Math.max(0, Math.round((now - Date.parse(job.started_at)) / 1000)));
  return {
    value: v ? scoreText(v.trust_score, v.rating) : "…",
    color: paint ? paint.color : c.accent,
    soft: paint ? paint.soft : c.accentSoft,
    subject: runningTitle(job) ?? UNNAMED_TITLE,
    sub: v ? v.tag || verdict : `Getting the review · ${elapsed}`,
    subColor: paint ? paint.color : undefined,
    dateline: v ? `still writing · ${elapsed}` : "You can leave the app: troonooz will notify you.",
    label: verdict ? `Getting the review, ${verdict} so far` : "Getting the review",
    working: true,
  };
}
