/** Where to cut a part of the briefing that is too long, ending in a light-blue "…" (pure, so it is unit-tested). */

/** A word longer than this is cut where it is, not before it. */
const LONG_WORD = 24;

/** The cut text without a dangling comma, dash, or space at its end: how many characters are kept (null: none). */
function tidy(full: string, cut: number): number | null {
  const kept = full.slice(0, cut).replace(/[\s,;:\-–—(]+$/, "");
  return kept.length > 0 ? kept.length : null;
}

/**
 * How many characters of `full` to keep so that they, a "…", and `reserve` more characters (the
 * source's link after it) fit in `lines` lines, given how the whole text broke into lines when laid
 * out (`shown`, each line's text, the link included). Null when it all fits. The cut falls between
 * words and drops a dangling comma or dash. It's a first guess: the caller lays out the cut text
 * and steps back a word at a time (`stepBack`) until it truly fits.
 */
export function clampAt(full: string, shown: string[], lines: number, reserve = 0): number | null {
  if (shown.length <= lines) return null;
  const fits = Math.min(full.length, shown.slice(0, lines).join("").length);
  // Two characters back makes room for the "…" (a word is cut whole, so usually more), and the link's.
  let cut = fits - 2 - Math.max(0, reserve);
  if (cut <= 0) return null;
  const space = full.lastIndexOf(" ", cut);
  if (space > 0 && cut - space <= LONG_WORD) cut = space;
  return tidy(full, cut);
}

/** One word less than `cut` (null when there's no word left to drop). */
export function stepBack(full: string, cut: number): number | null {
  const space = full.lastIndexOf(" ", Math.max(0, cut - 1));
  if (space <= 0) return null;
  return tidy(full, space);
}
