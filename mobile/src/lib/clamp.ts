/** Where to cut a part of the briefing that is too long, ending in a light-blue "…" (pure, so it is unit-tested). */

/** A word longer than this is cut where it is, not before it. */
const LONG_WORD = 24;

/**
 * How many characters of `full` to keep so that they and a "…" fit in `lines` lines, given how the
 * whole text broke into lines when laid out (`shown`, each line's text). Null when it all fits.
 * The cut falls between words, with room for the "…", and drops a dangling comma or dash.
 */
export function clampAt(full: string, shown: string[], lines: number): number | null {
  if (shown.length <= lines) return null;
  const fits = Math.min(full.length, shown.slice(0, lines).join("").length);
  // Two characters back makes room for the "…" (a word is cut whole, so usually more).
  let cut = fits - 2;
  if (cut <= 0) return null;
  const space = full.lastIndexOf(" ", cut);
  if (space > 0 && cut - space <= LONG_WORD) cut = space;
  const kept = full.slice(0, cut).replace(/[\s,;:\-–—(]+$/, "");
  return kept.length > 0 ? kept.length : null;
}
