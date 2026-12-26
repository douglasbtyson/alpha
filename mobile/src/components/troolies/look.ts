import { useWindowDimensions } from "react-native";
import { mix, withAlpha } from "../../lib/glass";
import { SCI_FI } from "../../lib/fonts";
import { nightColors } from "../../lib/theme";
import { commas } from "../../lib/troolies/share";
import type { StopKind } from "../../lib/troolies/types";

/** Troolies' colors: troonooz's own, always at night (docs/troolies.md). */
export const N = nightColors;

/** True is green and a lie is rose, everywhere in the game; the words, the marks and the sides say so too, for anyone who can't tell them apart. */
export const TROO = N.hue.green;
export const LIE = "#fb7185";
export const GOLD = "#fcd34d";
/**
 * Gold is only ever solid, with dark letters on it, or an edge on this navy: mixed into the dark it
 * turns to khaki, and winning looked dirtier than being asked. The sides of raised gold letters are a
 * warm brown for the same reason.
 */
export const NAVY = "#131f3d";
export const GOLD_SIDE = "#7a3e10";
export const INK = "#241a02";
/** The glass of a pane, a tile or a pill in `color`: dark blue with `share` of the color in it, but for gold. */
export const glassOf = (color: string, share: number) => (color === GOLD ? NAVY : mix("#0b1220", color, share));
/**
 * How you did is gold (you got it) or violet (it got you), never green or rose: a big rose LIE you
 * had caught looked like a wrong answer to the first people who played. Nothing else at a stop is gold
 * until you're right, but for the gold star.
 */
export const WON = GOLD;
export const LOST = "#b794f6";
export const OO = N.accent;
/** Letters on Oo's own color. */
export const OO_INK = "#06201d";

/** The three spheres: blue, green and purple, as at the top of every page of troonooz. */
export const SPHERE_COLORS = [N.hue.blue, N.hue.green, N.hue.violet] as const;

/** The three capsules of Pop the Lie: the loading spheres' blue, sky and violet. Not green, which would look like a hint. */
export const CAPSULE_COLORS = [N.hue.blue, N.hue.sky, N.hue.violet] as const;

/** Oo, and what it wears, while a look isn't earned yet: only their shapes. */
export const LOCKED = { oo: "#51628a", ink: "#2c3b62" };

/** The sky's glow at each kind of stop: two colors for its far clouds. */
export type Mood = "home" | StopKind | "rush" | "table" | "faceoff" | "sky" | "looks" | "landing";
export const MOODS: Record<Mood, [string, string]> = {
  home: ["#1d4ed8", "#0f766e"],
  claim: ["#0e7490", "#1d4ed8"],
  fib: ["#4f46e5", "#0e7490"],
  bend: ["#7c3aed", "#9f1239"],
  trio: ["#7c3aed", "#0e7490"],
  warp: ["#4338ca", "#0f766e"],
  guess: ["#a83e6a", "#1d4ed8"],
  eggs: ["#0e7490", "#7c3aed"],
  fishy: ["#0369a1", "#0f766e"],
  tale: ["#7c2d12", "#3730a3"],
  twisted: ["#475569", "#1e40af"],
  boss: ["#be123c", "#6d28d9"],
  rush: ["#0369a1", "#be185d"],
  table: ["#9d174d", "#4c1d95"],
  faceoff: ["#9a3412", "#0369a1"],
  sky: ["#312e81", "#155e75"],
  looks: ["#86198f", "#0f766e"],
  landing: ["#0f766e", "#6d28d9"],
};

/** A robin's egg. */
export const ROBIN = "#9ff0ee";
/** The two glass eggs of Chicken or Egg: that, and a lilac. Neither is a troo's green or a lie's rose, nor the violet of a miss. */
export const EGG_COLORS = [ROBIN, "#cfc3ff"] as const;

/** Whose side is whose in a Face-Off: blue at the phone's foot, orange across. Neither is a troo's, a lie's, a win's or a miss's. */
export const SIDES = [N.hue.sky, N.hue.orange] as const;
export const SIDE_NAMES = ["Blue", "Orange"] as const;

/** A salmon, for what smells fishy. */
export const SALMON = "#ffb59e";

/** Embers, for what's told by a fire. */
export const EMBER = "#ffb070";

/** A combination lock's steel, for what comes back twisted. */
export const STEEL = "#b9cbe6";

/** The color each kind of stop goes by. */
export const KIND_COLOR: Record<StopKind, string> = { claim: N.hue.sky, fib: "#a9bcff", bend: "#a9bcff", trio: N.hue.violet, warp: N.accent, guess: N.hue.orange, eggs: ROBIN, fishy: SALMON, tale: EMBER, twisted: STEEL, boss: N.hue.rose };

/** A light that has gone out: only its rim, and the dark in it. */
export function burnt(color: string, size: number) {
  return { width: size, height: size, borderRadius: size / 2, borderWidth: Math.max(1.1, size * 0.026), borderColor: withAlpha(color, 0.45), backgroundColor: withAlpha(mix(color, "#000000", 0.82), 0.7) };
}

/** A lit sphere: bright at its top left, darker underneath, glowing in its own color. */
export function ball(color: string, size: number, glow = 0.55) {
  return {
    width: size,
    height: size,
    borderRadius: size / 2,
    backgroundColor: color,
    backgroundImage: `radial-gradient(circle at 34% 28%, rgba(255, 255, 255, 0.95) 0%, ${mix(color, "#ffffff", 0.35)} 16%, ${color} 46%, ${mix(color, "#000000", 0.55)} 100%)`,
    boxShadow: `0px 0px ${Math.max(5, Math.round(size * glow))}px ${withAlpha(color, 0.75)}`,
  };
}

/** The futuristic lettering once it has loaded, the system's own heavy letters until then. */
export function sciFi(loaded: boolean, spacing = 2) {
  return loaded ? { fontFamily: SCI_FI, letterSpacing: spacing } : { fontWeight: "900" as const, letterSpacing: spacing + 0.5 };
}

/**
 * Words with numbers in them, in the game's lettering: its zero has a slash, so a score looks struck
 * out, and its O is just as wide. (Where VoiceOver reads the text itself, give it the number as it is.)
 */
export const zeros = (text: string, loaded = true) => (loaded ? text.replace(/0/g, "O") : text);
export const numerals = (n: number, loaded = true) => zeros(commas(n), loaded);

/**
 * A soft glow (or a shadow, `down` a little) around lettering, with the room it needs: iOS draws text
 * only inside its own box, so a glow would otherwise end in a straight edge. The margins take that
 * room back, so nothing around it moves; `top` is any space to leave above.
 */
export function glowText(color: string, radius = 10, alpha = 0.85, { down = 0, top = 0 } = {}) {
  const room = radius + down;
  return { textShadowColor: withAlpha(color, alpha), textShadowOffset: { width: 0, height: down }, textShadowRadius: radius, padding: room, margin: -room, marginTop: top - room };
}

/** Lettering in the game grows with the iPhone's text size, but only this far, so nothing falls off the glass. */
export const MAX_TEXT = 1.25;

/** How many times as large that has it now, up to `most`: for words that are sized to fit. */
export const useGrown = (most = MAX_TEXT) => Math.min(useWindowDimensions().fontScale, most);

/** A story's emoji, as wide as the story says it is: Jimothy the raccoon really was that round. */
export const girth = (story: { wide?: number }): { transform?: [{ scaleX: number }] } => (story.wide ? { transform: [{ scaleX: story.wide }] } : {});
