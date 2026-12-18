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
 * tall as its rows up to three; with more, three rows and half of the gap to the fourth, so the
 * next row's edge hints there's more to scroll to.
 */
export function recentWindowHeight(count: number, rowH: number, gap: number): number {
  const rows = Math.max(0, Math.min(count, RECENT.visible));
  if (!rows) return 0;
  const whole = rows * rowH + (rows - 1) * gap;
  return Math.round(count > RECENT.visible ? whole + gap / 2 : whole + gap);
}
