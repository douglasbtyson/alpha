/** Straight quotes made into a typesetter's: "wait" → “wait”, don't → don’t, the '80s → the ’80s, catch 'em → catch ’em. No React Native imports, so it is unit-tested. */
export function curly(text: string): string {
  return text
    .replace(/(^|[\s([{‘-])"/g, "$1“")
    .replace(/"/g, "”")
    .replace(/(^|[\s([{“])'(?=\d\ds\b|em\b|til\b)/g, "$1’")
    .replace(/(^|[\s([{“-])'/g, "$1‘")
    .replace(/'/g, "’");
}

/**
 * The last word of a line of text kept beside the one before it, so it never ends up alone on a line of
 * its own: "Final score: birds 1, / army 0.", not "Final score: birds 1, army / 0." Two long words stay
 * as they are: held together, they'd leave a hole in the line above.
 */
export function unstranded(text: string, longest = 15): string {
  const last = text.lastIndexOf(" ");
  const pair = text.lastIndexOf(" ", last - 1);
  return last > 0 && text.length - pair - 1 <= longest ? `${text.slice(0, last)}\u00a0${text.slice(last + 1)}` : text;
}
