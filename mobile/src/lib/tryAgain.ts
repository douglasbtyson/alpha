/**
 * Try again, on a scoop that didn't finish. It used to only look at the failed scoop again, which
 * helps when the app lost touch with the server but never when the scoop itself failed there, as
 * with a report that came back garbled (the owner noticed it rarely helped, in December 2026). Now a
 * scoop that failed on the server is run again from the screenshot the server kept
 * (`POST /api/jobs/:id/rerun`), and the new try opens. No React Native imports, so it is unit-tested.
 */

/** What Try again does: run the scoop again, or look at it again. */
export function tryAgainAction(state: { scoopFailed?: boolean }): "rerun" | "reload" {
  return state.scoopFailed ? "rerun" : "reload";
}

/** What to say when the scoop couldn't be run again. */
export function rerunProblem(err: unknown): string {
  const status = (err as { status?: unknown } | null)?.status;
  if (status === 404) {
    return "troonooz doesn't have this screenshot anymore (it keeps it for an hour after a scoop fails), so it can't scoop it again from here. Double-tap again, or use Upload Scoop on My HQ.";
  }
  const message = err instanceof Error ? err.message.trim() : "";
  return message || "Couldn't start the scoop again. Try again in a minute.";
}
