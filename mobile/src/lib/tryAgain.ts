/**
 * Try again, on a review that didn't finish. It used to only look at the failed review again, which
 * helps when the app lost touch with the server but never when the review itself failed there, as
 * with a report that came back garbled (the owner noticed it rarely helped, in December 2026). Now a
 * review that failed on the server is run again from the screenshot the server kept
 * (`POST /api/jobs/:id/rerun`), and the new try opens. No React Native imports, so it is unit-tested.
 */

/** What Try again does: run the review again, or look at it again. */
export function tryAgainAction(state: { scoopFailed?: boolean }): "rerun" | "reload" {
  return state.scoopFailed ? "rerun" : "reload";
}

/** What to say when the review couldn't be run again. */
export function rerunProblem(err: unknown): string {
  const status = (err as { status?: unknown } | null)?.status;
  if (status === 404) {
    return "troonooz doesn't have this screenshot anymore (it keeps it for an hour after a review fails), so it can't review it again from here. Double-tap it again, or share it to troonooz.";
  }
  const message = err instanceof Error ? err.message.trim() : "";
  return message || "Couldn't start the review again. Try again in a minute.";
}
