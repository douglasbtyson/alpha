/**
 * The trust score's color, by the score people see (the owner asked for these in December 2026):
 * 0–50 red, 51–70 orange, 71–85 yellow, 86–100 green, each shading from a deeper to a brighter
 * shade of its own color across its band, so a 12 is a deeper red than a 45. Kept in step with
 * `scoreColor` in public/js/render.js. Reviews with nothing to verify, or that couldn't be verified,
 * stay gray.
 */
import { shownScore } from "./labels";
import { mix } from "./glass";
import type { Colors } from "./theme";

export interface ScoreBand {
  /** The band's top score, as shown (it starts one above the band before it, the first at 0). */
  to: number;
  /** Its deeper and brighter shade, on light and on dark screens. */
  light: [string, string];
  dark: [string, string];
}

export const SCORE_BANDS: ScoreBand[] = [
  { to: 50, light: ["#991b1b", "#dc2626"], dark: ["#dc2626", "#f87171"] },
  { to: 70, light: ["#c2410c", "#ea580c"], dark: ["#ea580c", "#fb923c"] },
  { to: 85, light: ["#a16207", "#ca8a04"], dark: ["#ca8a04", "#facc15"] },
  { to: 100, light: ["#166534", "#16a34a"], dark: ["#16a34a", "#4ade80"] },
];

/** The band a shown score falls in, and how far through it (0 at its bottom, 1 at its top). */
export function scoreBand(shown: number): { band: ScoreBand; at: number } {
  const s = Math.max(0, Math.min(100, Math.round(shown)));
  let from = 0;
  for (const band of SCORE_BANDS) {
    if (s <= band.to) return { band, at: band.to > from ? (s - from) / (band.to - from) : 0 };
    from = band.to + 1;
  }
  const last = SCORE_BANDS[SCORE_BANDS.length - 1]!;
  return { band: last, at: 1 };
}

/** The color for Claude's score (`verdict.trust_score`), shaded by the score as shown; null when the rating has no score worth coloring. */
export function scoreColor(score: number, rating: string | undefined, dark: boolean): string | null {
  if (rating === "unverifiable" || rating === "nothing_to_check") return null;
  const { band, at } = scoreBand(shownScore(score));
  const [deep, bright] = dark ? band.dark : band.light;
  return mix(deep, bright, at);
}

/** The score's color and a soft wash of it for behind it (a pill, a glass screen), in this theme. */
export function scorePaint(score: number, rating: string | undefined, c: Colors): { color: string; soft: string } {
  const color = scoreColor(score, rating, c.isDark);
  if (!color) return { color: c.tone.neutral, soft: c.toneSoft.neutral };
  return { color, soft: mix(c.surface, color, c.isDark ? 0.2 : 0.12) };
}
