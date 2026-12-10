import { useEffect, useState } from "react";
import { OVERALL, label, scoreText, scoreTone } from "../lib/labels";
import { stepsFrom } from "../lib/progress";
import { scorePaint } from "../lib/scoreColor";
import type { Colors } from "../lib/theme";
import { titleOf } from "../lib/title";
import { draftBrief, verdictLine, type Brief, type LiveStep, type Tree } from "../lib/tree";
import type { AnalysisRecord } from "../lib/types";
import type { CheckState } from "../lib/useCheck";
import type { TreeHead } from "./CheckTree";

/** A running scoop's latest steps, shown under its briefing as it grows. */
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
 * A running scoop's screen: what's being scooped at the top (its title, then its verdict and score as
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
  return { head, brief: draftBrief(draft, steps, tone ?? "neutral") };
}

/** A finished scoop's header: its one score, its verdict in words, and how sure and when. */
export function finishedHead(record: AnalysisRecord, tree: Tree, c: Colors, onOpenImage?: () => void): TreeHead {
  const { root } = tree;
  // The score's color by the score as shown: red, orange, yellow or green, shaded within each.
  const paint = scorePaint(record.report.verdict.trust_score, record.report.verdict.rating, c);
  return {
    value: root.value,
    color: paint.color,
    soft: paint.soft,
    subject: root.subject,
    // The verdict in words, next to the score (the only score the scoop shows), then how sure and when.
    sub: verdictLine(root),
    subColor: paint.color,
    dateline: root.dateline,
    thumbnail: root.thumbnail,
    onOpenImage,
    label: root.value && root.value !== "–" ? `Trust score ${root.value}, ${root.verdict}` : root.verdict,
  };
}
