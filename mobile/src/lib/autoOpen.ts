/**
 * Opening an audit on screen as soon as it starts, however it was started (Back Tap, the Share
 * sheet, the computer). No React Native imports, so it is unit-tested.
 */
import type { ActiveJob } from "./types";

const startedAt = (j: ActiveJob) => Date.parse(j.started_at) || 0;

/**
 * Which audit to open now, from the server's list of running and recently finished audits.
 *
 * `seen` is when the newest audit already dealt with started, or undefined before the first list
 * arrives: audits that were already running then aren't new (the home screen shows the newest one
 * anyway). Returns the newest audit that has started since and is still running, if any, and the
 * `seen` to keep once it has been dealt with.
 */
export function auditToOpen(jobs: ActiveJob[], seen: number | undefined): { open: ActiveJob | null; seen: number } {
  const newest = Math.max(seen ?? 0, ...jobs.map(startedAt));
  if (seen === undefined) return { open: null, seen: newest };
  const fresh = jobs.filter((j) => startedAt(j) > seen).sort((a, b) => startedAt(b) - startedAt(a));
  return { open: fresh.find((j) => j.status === "running") ?? null, seen: newest };
}

/**
 * What to do about a new audit, given the screen you're on (`path`, as Expo Router names it) and the
 * audit already on screen:
 * - "open": go to the audit's screen.
 * - "stay": it's already showing (the home screen always shows the newest audit).
 * - "wait": decide again once you leave this screen. The Back Tap and Share screens open the audit
 *   they start by themselves, and Settings isn't closed under you while you type.
 */
export function jumpFor(path: string, audit: ActiveJob, viewing: string | null): "open" | "stay" | "wait" {
  if (path === "/scan" || path === "/share" || path === "/settings") return "wait";
  if (path === "/" || path === `/report/${audit.id}` || viewing === audit.id) return "stay";
  return "open";
}
