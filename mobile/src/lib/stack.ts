/**
 * Several reviews running at once show together, each on its own 3D glass screen, one under another
 * on the same page (the owner asked for this in December 2026). No React Native imports, so it is
 * unit-tested.
 */
import type { ActiveJob } from "./types";

const startedAt = (j: ActiveJob) => Date.parse(j.started_at) || 0;

/**
 * The reviews a review's page shows together, its own first, then the others, newest first; or []
 * for its own alone.
 *
 * They come together once another review is running while this one is (`ownRunning`), and stay
 * together while you're on the page, as each finishes (`shown`: the ones already together), so
 * nothing jumps away under you; reviews that start meanwhile join them.
 */
export function stackFor(own: string, ownRunning: boolean, jobs: ActiveJob[], shown: readonly string[]): string[] {
  const running = jobs.filter((j) => j.status === "running" && j.id !== own);
  const kept = shown.filter((id) => id !== own);
  if (!kept.length && !(ownRunning && running.length)) return [];
  const others = new Set([...kept, ...running.map((j) => j.id)]);
  const when = new Map(jobs.map((j) => [j.id, startedAt(j)]));
  // Newest first; a review the server no longer lists keeps its place after the ones it does.
  const order = [...others].sort((a, b) => {
    const ta = when.get(a);
    const tb = when.get(b);
    if (ta === undefined || tb === undefined) return ta === undefined ? (tb === undefined ? kept.indexOf(a) - kept.indexOf(b) : 1) : -1;
    return tb - ta;
  });
  return [own, ...order];
}

/** Whether the list changed (so the page only updates when it did). */
export function sameStack(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}
