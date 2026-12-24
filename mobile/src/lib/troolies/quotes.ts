/** Straight quotes made into a typesetter's: "wait" → “wait”, don't → don’t, the '80s → the ’80s, catch 'em → catch ’em. No React Native imports, so it is unit-tested. */
export function curly(text: string): string {
  return text
    .replace(/(^|[\s([{‘-])"/g, "$1“")
    .replace(/"/g, "”")
    .replace(/(^|[\s([{“])'(?=\d\ds\b|em\b|til\b)/g, "$1’")
    .replace(/(^|[\s([{“-])'/g, "$1‘")
    .replace(/'/g, "’");
}
