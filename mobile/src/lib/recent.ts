/**
 * **Recent Reviews**, the first thing on HQ's own section, over the Trending feed (the owner asked
 * for it in December 2026): your reviews of the last 48 hours, newest first, 10 at most, in a
 * window three rows tall that scrolls by itself (`RecentReviews` in components/HqList.tsx). A review
 * with nothing to verify, whose row is gray, isn't listed here (the owner asked for this on December
 * 18, 2026): it's under Posts. Posts and Products still list every review. No React Native imports, so it is unit-tested.
 */
import { scoopKind } from "./tree";
import type { RecordSummary } from "./types";

export const RECENT = {
  /** How far back "recent" goes (hours). */
  hours: 48,
  /** The most reviews listed. */
  most: 10,
  /** How many rows show in the window at a time: the rest scroll. */
  visible: 3,
  /** With more than that, this much of the next row shows at the window's bottom edge, cut off, so it's plain there's more to scroll to. */
  peek: 0.45,
  /** What it's called, and what it says with none. */
  title: "Recent Reviews",
  none: "No reviews in the last 48 hours.",
} as const;

/** The post and product reviews of the last 48 hours, newest first, 10 at most: none with nothing to verify (the gray rows). */
export function recentReviews(reports: readonly RecordSummary[] | null | undefined, now: number): RecordSummary[] {
  const since = now - RECENT.hours * 3_600_000;
  return (reports ?? [])
    .filter((r) => scoopKind(r) !== "nothing")
    .map((r) => ({ r, at: Date.parse(r.created_at) }))
    .filter(({ at }) => Number.isFinite(at) && at >= since)
    .sort((a, b) => b.at - a.at)
    .slice(0, RECENT.most)
    .map(({ r }) => r);
}

/**
 * How tall the window is (points) for `count` rows, each `rowH` tall with `gap` between them: as
 * tall as its rows up to three; with more, three rows and nearly half of the fourth (`RECENT.peek`),
 * cut off at the window's edge, so it's plain there's more to scroll to (the owner asked on December
 * 19, 2026 to make that clearer: only the fourth row's edge showed before, which nobody could see).
 */
export function recentWindowHeight(count: number, rowH: number, gap: number): number {
  const rows = Math.max(0, Math.min(count, RECENT.visible));
  if (!rows) return 0;
  const whole = rows * rowH + (rows - 1) * gap;
  return Math.round(count > RECENT.visible ? whole + gap + rowH * RECENT.peek : whole + gap);
}

/**
 * Which rows are in the window when it has scrolled `y` points, for the line beside the title
 * ("1–3 of 7"), and whether there are more above and below, for the arrows on the window's edges.
 */
export function recentShown(count: number, y: number, rowH: number, gap: number): { from: number; to: number; above: boolean; below: boolean } {
  const step = Math.max(1, rowH + gap);
  const last = Math.max(0, count - RECENT.visible);
  const first = Math.max(0, Math.min(last, Math.round(Math.max(0, y) / step)));
  return { from: first + 1, to: Math.min(count, first + RECENT.visible), above: first > 0, below: first < last };
}

/** The line beside the title when there are more reviews than the window shows: "1–3 of 7". */
export function recentCount(count: number, shown: { from: number; to: number }): string {
  return `${shown.from}\u2013${shown.to} of ${count}`;
}
