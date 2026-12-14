/**
 * What HQ keeps on the iPhone about its reviews (the owner asked for both in December 2026): the
 * reviews you cancelled, whose "Review cancelled" lines stay at the top of HQ until you remove them
 * with their orange ✕, and which new reviews you haven't opened yet, whose rows glow 50% brighter with a
 * sparkle until you do. The pure parts, so they are unit-tested; lib/marksStore.ts keeps them.
 */
import type { RecordSummary } from "./types";

/** A cancelled review's line at the top of HQ: which review, and its title if it had one. */
export interface CancelledLine {
  id: string;
  title: string | null;
}

/** Where they're kept. */
export const CANCELLED_KEY = "troonooz.hq.cancelled";
export const VIEWED_KEY = "troonooz.hq.viewed";

/** The most cancelled lines kept, and the most opened reviews remembered. */
const MAX_CANCELLED = 10;
const MAX_SEEN = 500;

/** Cancelled lines, read back; anything unreadable is dropped. */
export function readCancelled(raw: string | null): CancelledLine[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    return list
      .filter((x): x is CancelledLine => Boolean(x) && typeof x.id === "string" && (x.title === null || typeof x.title === "string"))
      .map((x) => ({ id: x.id, title: x.title }))
      .slice(0, MAX_CANCELLED);
  } catch {
    return [];
  }
}

/** With one more cancelled line, newest first (a review cancelled twice keeps one line). */
export function withCancelled(list: CancelledLine[], line: CancelledLine): CancelledLine[] {
  return [line, ...list.filter((x) => x.id !== line.id)].slice(0, MAX_CANCELLED);
}

/** Without that review's cancelled line. */
export function withoutCancelled(list: CancelledLine[], id: string): CancelledLine[] {
  return list.filter((x) => x.id !== id);
}

/**
 * Which reviews have been opened: every review made before `since` (when the app first kept this, so
 * the reviews you had already don't all light up), and the newer ones in `seen`.
 */
export interface Viewed {
  since: number;
  seen: string[];
}

/** What was kept, read back; with nothing kept yet, every review until `now` counts as opened. */
export function readViewed(raw: string | null, now: number): Viewed {
  try {
    const v = raw ? (JSON.parse(raw) as Partial<Viewed>) : null;
    if (v && typeof v.since === "number" && Number.isFinite(v.since) && Array.isArray(v.seen)) {
      return { since: v.since, seen: v.seen.filter((x): x is string => typeof x === "string").slice(-MAX_SEEN) };
    }
  } catch {
    // Unreadable: start again from now.
  }
  return { since: now, seen: [] };
}

/** Whether a review on HQ is new and not yet opened. */
export function isUnviewed(v: Viewed, scoop: Pick<RecordSummary, "id" | "created_at">): boolean {
  const made = Date.parse(scoop.created_at);
  return Number.isFinite(made) && made > v.since && !v.seen.includes(scoop.id);
}

/** With this review opened (the same object back when it already was). */
export function withViewed(v: Viewed, id: string): Viewed {
  if (v.seen.includes(id)) return v;
  return { since: v.since, seen: [...v.seen, id].slice(-MAX_SEEN) };
}
