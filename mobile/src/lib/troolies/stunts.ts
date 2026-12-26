/**
 * What a picture in My Sky does when its name is tapped: the shark swims, the rocket loops the loop, the
 * pig gets a coin. A stunt is a few poses, one after another, as Oo's acts are (antics.ts), a word that
 * pops out of it, and now and then something that comes out of the picture or falls into it. No React
 * Native imports, so it is unit-tested; Stunt.tsx plays them.
 */
import type { Pose } from "./antics";
import type { Point } from "./figures";
import type { Topic } from "./types";

/** Something that comes out of a picture, or falls into it, from one place to another in the picture's own measure (figures.ts). */
export interface Spark {
  /** A light, a bubble or a coin. */
  kind: "glow" | "bubble" | "coin";
  from: Point;
  to?: Point;
  r: number;
  /** How much bigger it gets on the way. */
  grows?: number;
  color: string;
  /** When it starts, and how long it lasts (ms). */
  at: number;
  ms: number;
}

export interface Stunt {
  /** The word that pops out of it: the one, and the next time the other. */
  cries: readonly [string, string];
  /** When it does (ms): at once, or as something lands. */
  cryAt?: number;
  /** Its poses, moved in shares of the picture's height. */
  does: readonly (readonly [ms: number, to: Partial<Pose>])[];
  /** One even move through all of them, not a pose after a pose. */
  even?: boolean;
  /** It takes off: with the sound of that. */
  flies?: boolean;
  sparks?: readonly Spark[];
}

type Step = readonly [number, Partial<Pose>];
/** Goes to a pose and holds it for a while. */
const held = (ms: number, hold: number, to: Partial<Pose>): Step[] => [[ms, to], [hold, to]];

/** Where the rocket is headed (it leans to the right), and once around from there, nose first, back to where it was. */
const HEADED = { x: 0.53, y: -0.848 };
const around = (r: number, steps: number, ms: number): Step[] =>
  Array.from({ length: steps }, (_, i): Step => {
    const a = ((i + 1) / steps) * Math.PI * 2;
    // The middle of its loop is off to its right.
    const c = { x: -HEADED.y * r, y: HEADED.x * r };
    return [ms, { x: c.x * (1 - Math.cos(a)) + c.y * Math.sin(a), y: c.y * (1 - Math.cos(a)) - c.x * Math.sin(a), turn: a / (Math.PI * 2) }];
  });
const shaking = (times: number, ms: number, by: Partial<Pose>, back: Partial<Pose>): Step[] => Array.from({ length: times * 2 }, (_, i): Step => [ms, i % 2 ? back : by]);

const blink = (at: number): Spark[] => [-0.34, 0.34].map((x) => ({ kind: "glow", from: [x, 0.14], r: 0.4, color: "#a5f3fc", at, ms: 420 }));
const bubble = (at: number, r: number, x: number): Spark => ({ kind: "bubble", from: [0, 0.9], to: [x, 1.36], r, grows: 1.5, color: "#bae6fd", at, ms: 950 });

export const STUNTS: Readonly<Record<Topic, Stunt>> = {
  // The robot tilts its head at you, one way and the other, its eyes lighting up.
  ai: { cries: ["BEEP.", "BOOP."], does: [...held(170, 280, { turn: -0.035 }), ...held(230, 280, { turn: 0.035 })], sparks: [...blink(120), ...blink(630)] },
  // The camera leans back, holds still, and flashes.
  photos: { cries: ["SAY CHEESE!", "WHO BLINKED?"], does: [...held(280, 380, { wide: 0.88, tall: 0.88 }), [90, { wide: 1.08, tall: 1.08 }]], sparks: [{ kind: "glow", from: [0, -0.1], r: 0.62, grows: 3.4, color: "#ffffff", at: 640, ms: 620 }] },
  // The rocket shakes, and loops the loop.
  space: { cries: ["LIFTOFF!", "WHEEE!"], even: true, flies: true, does: [...shaking(3, 55, { x: 0.018 }, { x: -0.018 }), ...around(0.3, 16, 72)], sparks: [{ kind: "glow", from: [-0.52, -0.84], r: 0.5, color: "#fb923c", at: 0, ms: 1500 }] },
  // The shark swims on the spot, and lunges.
  nature: { cries: ["DA-DUM.", "CHOMP!"], does: [[240, { x: 0.06, turn: 0.012 }], [280, { x: -0.03, turn: -0.012 }], [280, { x: 0.1, turn: 0.014 }], [130, { x: -0.22, turn: -0.02, wide: 1.14, tall: 1.06 }], [220, { x: -0.18 }]] },
  // The flask wobbles, and bubbles come out.
  science: { cries: ["BLOOP.", "DON’T SNIFF IT."], does: [-1, 1, -1, 1, -1].map((side): Step => [210, { turn: side * 0.02 }]), sparks: [bubble(80, 0.12, -0.62), bubble(330, 0.09, 0.7), bubble(560, 0.13, -0.7)] },
  // The computer shuts itself, and thinks better of it.
  tech: { cries: ["REBOOTING…", "IT DID IT AGAIN."], does: held(260, 640, { wide: 1.05, tall: 0.07 }) },
  // A coin drops into the pig.
  money: { cries: ["CLINK!", "KEEP THE CHANGE."], cryAt: 440, does: [[430, {}], [90, { wide: 1.12, tall: 0.86 }], [110, { y: -0.08, turn: -0.018 }], [110, { turn: 0.018 }]], sparks: [{ kind: "coin", from: [0, 1.75], to: [0, 0.42], r: 0.17, color: "#fbbf24", at: 0, ms: 450 }] },
  // The pizza is tossed, once around.
  food: { cries: ["ORDER UP!", "EXTRA CHEESE!"], cryAt: 800, does: [[130, { wide: 1.12, tall: 0.82 }], [330, { y: -0.42, turn: 0.5 }], [330, { turn: 1 }], [90, { turn: 1, wide: 1.14, tall: 0.8 }]] },
  // The temple gets down, slowly, and up again, more slowly.
  history: { cries: ["MY KNEES!", "OOF."], does: [...held(520, 320, { wide: 1.08, tall: 0.7 }), [560, { tall: 1.05 }]] },
  // The slate claps.
  culture: { cries: ["ACTION!", "CUT!"], does: [...held(200, 260, { y: -0.05, turn: -0.03 }), [70, { wide: 1.08, tall: 0.78 }], [120, {}]] },
};

/** How long a stunt is, without the spring back at its end (ms). */
export const stuntMs = ({ does }: Stunt): number => does.reduce((n, [ms]) => n + ms, 0);
