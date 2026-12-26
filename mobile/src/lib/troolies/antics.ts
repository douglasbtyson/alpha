/**
 * What Oo does when you poke it with something on, or have just put it on: each look has a little act
 * of its own, and two lines to say with it (docs/troolies.md). An act is a few poses, one after another,
 * and then Oo springs back. No React Native imports, so it is unit-tested; Poke.tsx plays them.
 */
import type { LookId } from "./looks";

/** How Oo holds itself: moved, in shares of an eye's height (to the right, and down), turned, in whole turns, and how much wider and taller than it is, its feet staying where they are. */
export interface Pose {
  x: number;
  y: number;
  turn: number;
  wide: number;
  tall: number;
}
export const REST: Pose = { x: 0, y: 0, turn: 0, wide: 1, tall: 1 };

export interface Antic {
  /** What it says with it: the one, and the next time the other. */
  says: readonly [string, string];
  mood: "calm" | "wink" | "oops" | "wow" | "dizzy";
  /** How long it takes to each pose (ms); whatever a pose doesn't mention is as at rest. */
  does: readonly (readonly [ms: number, to: Partial<Pose>])[];
  /** One even move through all of them, not a pose after a pose. */
  even?: boolean;
  /** It leaves the ground: with the sound of that. */
  flies?: boolean;
}

/** Holds a pose for a while. */
const held = (ms: number, hold: number, to: Partial<Pose>) => [[ms, to], [hold, to]] as const;
/** Once around, over its own head and back. */
const loop = Array.from({ length: 12 }, (_, i): [number, Partial<Pose>] => {
  const a = ((i + 1) / 12) * Math.PI * 2;
  return [75, { x: 0.34 * Math.sin(a), y: -0.34 * (1 - Math.cos(a)) }];
});

export const ANTICS: Readonly<Record<LookId, Antic>> = {
  paper: { says: ["Extra! Extra! Old news!", "Read all about it. Again."], mood: "wow", does: [[140, { y: -0.3, turn: -0.04 }], [120, {}], [140, { y: -0.3, turn: 0.04 }]] },
  specs: { says: ["Look out! It’s in 3D!", "Duck!"], mood: "wow", does: [[130, { wide: 0.88, tall: 0.88 }], ...held(170, 420, { wide: 1.4, tall: 1.4, y: 0.12 })] },
  third: { says: ["I saw that. Three times.", "Nobody sneaks up on me."], mood: "wow", does: held(130, 620, { y: -0.2, wide: 1.06, tall: 1.1 }) },
  nose: { says: ["Honk.", "Honk, honk."], mood: "wink", does: [[90, { wide: 1.24, tall: 0.7 }], [130, {}], [90, { wide: 1.24, tall: 0.7 }]] },
  patch: { says: ["Arr.", "X marks the lie."], mood: "wink", does: [[260, { x: -0.14, turn: -0.045 }], [440, { x: 0.14, turn: 0.045 }]] },
  beanie: { says: ["Liftoff!", "Please remain seated."], mood: "wow", flies: true, does: [[130, { wide: 1.1, tall: 0.78 }], [400, { y: -0.8, turn: 0.02 }], [340, { x: 0.18, y: -0.62, turn: -0.03 }], [320, { x: -0.12, y: -0.76, turn: 0.02 }], [200, { wide: 1.12, tall: 0.8 }]] },
  stache: { says: ["Quote me on that.", "“Quote me on that.”"], mood: "wink", does: [-1, 1, -1, 1].map((side): [number, Partial<Pose>] => [105, { turn: side * 0.03 }]) },
  lashes: { says: ["Who, me?", "Stop. No, go on."], mood: "wink", does: [...held(300, 340, { y: -0.05, turn: 0.04 }), [340, { turn: -0.03 }]] },
  tall: { says: ["It was THIS tall.", "No, THIS tall."], mood: "wow", does: [[130, { wide: 1.12, tall: 0.8 }], ...held(200, 460, { wide: 0.8, tall: 1.5 })] },
  bait: { says: ["Got a bite!", "Never mind. Old boot."], mood: "wow", does: [[110, { y: 0.14, turn: 0.02 }], [160, {}], [110, { y: 0.22, turn: 0.03 }], [170, { y: -0.7, turn: -0.05 }]] },
  cap: { says: ["Barrel roll!", "This is your captain."], mood: "wow", flies: true, even: true, does: [[260, { y: -0.42, turn: 0.36 }], [160, { y: -0.52, turn: 0.64 }], [260, { turn: 1 }]] },
  monocle: { says: ["I say!", "Good heavens. A finger."], mood: "oops", does: [[120, { x: -0.16, y: -0.2, turn: -0.03 }], ...held(150, 420, { x: -0.22, turn: -0.03 })] },
  flames: { says: ["Vroom.", "Hot. Hot. HOT."], mood: "wow", flies: true, does: [[200, { x: -0.36, wide: 0.94, turn: -0.02 }], [150, { x: 0.6, wide: 1.18, tall: 0.9, turn: 0.03 }], [240, { x: 0.1 }]] },
  crown: { says: ["You may rise.", "We are amused."], mood: "calm", does: held(380, 440, { y: 0.06, turn: 0.045, tall: 0.84 }) },
  moon: { says: ["Wheee!", "Once more around."], mood: "wow", flies: true, even: true, does: loop },
  rings: { says: ["Next stop: Saturn.", "Are we there yet?"], mood: "wow", flies: true, does: [0.04, 1, 0.04, 1].map((wide): [number, Partial<Pose>] => [140, { wide, y: -0.16 }]) },
  helmet: { says: ["Houston? A finger.", "Floating. Don’t wait up."], mood: "calm", does: [[800, { y: -0.5, turn: 0.05 }], [560, { y: -0.56, turn: 0.075 }]] },
  sleuth: { says: ["Aha! A fingerprint.", "I suspect… you."], mood: "wow", does: held(260, 560, { wide: 1.26, tall: 1.26, y: 0.08 }) },
  santa: { says: ["Ho, ho, who?", "That’s going on the list."], mood: "wink", does: [0, 1, 2].flatMap((): [number, Partial<Pose>][] => [[110, { y: -0.14 }], [110, { wide: 1.08, tall: 0.88 }]]) },
  party: { says: ["Is it midnight yet?", "Ten! Nine! Never mind."], mood: "wow", does: [[190, { y: -0.55, turn: -0.04 }], [160, { wide: 1.12, tall: 0.82 }], [190, { y: -0.55, turn: 0.04 }]] },
};

/** How long an act is, without the spring back at its end (ms). */
export const lengthOf = (a: Antic): number => a.does.reduce((n, [ms]) => n + ms, 0);
