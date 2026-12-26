/** Straight quotes made into a typesetter's: "wait" → “wait”, don't → don’t, the '80s → the ’80s, catch 'em → catch ’em. No React Native imports, so it is unit-tested. */
export function curly(text: string): string {
  return text
    .replace(/(^|[\s([{‘-])"/g, "$1“")
    .replace(/"/g, "”")
    .replace(/(^|[\s([{“])'(?=\d\ds\b|em\b|til\b)/g, "$1’")
    .replace(/(^|[\s([{“-])'/g, "$1‘")
    .replace(/'/g, "’");
}

/** 4230 as "4,230": worked out here, since the iPhone's own way is too slow for a score counting up on every frame. */
export function commas(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ",");
}

/** What stands in quotes itself: single ones, where it has any of its own. */
export const within = (text: string): string => text.replace(/“/g, "‘").replace(/”/g, "’");
/** In quotes, with single ones inside where it has quotes of its own. */
export const quoted = (text: string): string => `“${within(text)}”`;

/** "Mr. Peanut", "St. Jude" and "Red Dye No. 2" held together: that period ends no sentence, and no line. */
export const titled = (text: string): string => text.replace(/\b(Mrs?|Ms|Dr|St)\. (?=\S)/g, "$1.\u00a0").replace(/\bNo\. (?=\d)/g, "No.\u00a0");

/**
 * The last word of a line of text kept beside the one before it, so it never ends up alone on a line of
 * its own: "Final score: birds 1, / army 0.", not "Final score: birds 1, army / 0." Two long words stay
 * as they are: held together, they'd leave a hole in the line above. A last sentence as short as that is
 * kept whole ("It’s a lie. / So long, star."), a small number stays with what it counts ("only / 2 years
 * off"), a large one with its "million", and a month with its day. And a line never ends in "Wi-" or "70-": a hyphen with only a few letters on one side of it is
 * kept with both (by an unseen joiner after it).
 */
export function unstranded(said: string, longest = 15): string {
  const text = titled(said);
  const last = text.lastIndexOf(" ");
  const pair = text.lastIndexOf(" ", last - 1);
  const ends = Math.max(...[". ", "? ", "! "].map((end) => text.lastIndexOf(end)));
  const from = ends < 0 ? 0 : ends + 2;
  const held = (
    text.length - from <= longest
      ? text.slice(0, from) + text.slice(from).replace(/ /g, "\u00a0")
      : last > 0 && text.length - pair - 1 <= longest
        ? `${text.slice(0, last)}\u00a0${text.slice(last + 1)}`
        : text
  )
    .replace(/(^|[^\d,.])(\d{1,3}) (?=[a-z]{1,9}\b)/g, "$1$2\u00a0")
    .replace(/(\d) (?=(?:million|billion|trillion|percent)\b)/g, "$1\u00a0")
    .replace(/\b(January|February|March|April|May|June|July|August|September|October|November|December) (?=\d{1,2}\b)/g, "$1\u00a0");
  const few = (part: string | undefined) => (part ?? "").replace(/[^A-Za-z0-9\u00c0-\u024f]/g, "").length <= 3;
  return held.replace(/[^\s-]+(?:-[^\s-]+)+/g, (word) => {
    const parts = word.split("-");
    return parts.reduce((all, part, i) => all + (few(parts[i - 1]) || few(part) ? "-\u2060" : "-") + part);
  });
}
