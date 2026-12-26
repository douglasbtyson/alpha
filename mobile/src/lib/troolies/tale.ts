/**
 * Tall Tale (docs/troolies.md): by a fire out in space, Oo retells a Big One you've met, a line at a
 * time, and slips in a lie. Or two, or none. You stop it when you hear one: "LIAR!", or you let it go
 * on, and there's no going back to a line once you have. A lie that got by isn't told until the end.
 * They're written in deck.json, each on its Big One, with two lines that can be bent. No React Native
 * imports, so it is unit-tested.
 */
import { bent, mended, partsOf } from "./fib";
import { linesAt, type Layout } from "./layout";
import type { Boss, Tale } from "./types";

/** The most lies there are in one: caught this many, there's nothing left to doubt, and the rest of it is told as it is. */
export const LIES = 2;

/** This many of its true lines called a lie, and Oo has had enough: it won't tell the rest, and the tale is lost, whatever else you caught. */
export const WOLVES = 2;

/** What's kept as it's told (`Run.locked`): a line was let go on, the first one Oo's opening; or it was called a lie. */
export const HEARD = 1;
export const CALLED = 2;

/** Where the lines are that can be bent. */
export const bendable = (s: Pick<Boss, "tale">): number[] => (s.tale?.lines ?? []).flatMap((l, i) => (l.say.includes("|") ? [i] : []));

/** How it's told is a number: 1 with the first of the lines that can be bent bent, 2 with the second, 3 with both, 0 with neither. */
export type Twist = 0 | 1 | 2 | 3;
export const isTwist = (n: number): n is Twist => Number.isInteger(n) && n >= 0 && n <= 3;

/** Two weeks' tales, six of them, by how many lies each has: one has none, so there's something to lose by doubting, three have one and two have two. None begins or ends on the same number twice, so it's never the same three times running, whichever comes after which. */
const FORTNIGHTS = ["121021", "210121", "102121", "121102", "201121", "120112", "021121"];

/**
 * How many lies there are in a tale. Somebody's very first (`told`: how many they've had) has one, so what
 * the game is about happens in it; and their second has none, or nobody believes Oo that it may. From
 * then on it goes by the calendar: `nth`, how many there have been since the first day; `rand`, for every two weeks its own.
 */
export function liesIn(told: number, nth: number, rand: (fortnight: number) => number): number {
  if (told < 2) return 1 - told;
  const two = Math.floor(nth / 6);
  return Number(FORTNIGHTS[Math.floor(rand(two) * FORTNIGHTS.length)]![nth % 6]);
}

/** Which of its two lines that can be bent are, for so many lies: `rand` picks one. A bit more often the first of the two, as the last line of a tale is one that can be bent more often than the others are: picked evenly, doubting the last line would pay. */
export const twistOf = (lies: number, rand: () => number): Twist => (lies === 0 ? 0 : lies === LIES ? 3 : rand() < 0.65 ? 1 : 2);

/** A Big One's story as a Tall Tale, or null when it has none. */
export function asTale(s: Boss, twist: Twist): Tale | null {
  const of = s.first ?? s;
  if (!of.tale) return null;
  const { kind: _kind, intro: _intro, steps: _steps, dare: _dare, won: _won, again: _again, found: _found, first: _first, tale, ...told } = of;
  const lies = bendable(of).filter((_line, i) => twist & (1 << i));
  const lines = tale.lines.map(({ say, so, caught = so }, i) => {
    const parts = partsOf(say);
    return lies.includes(i) ? { parts, says: caught } : { parts: [{ text: mended(parts) }], says: so };
  });
  return { ...told, kind: "tale", opens: tale.opens, lines, bent: lies, twist, punch: tale.punch, story: tale.story, of };
}

/** How it stands, going by what was kept of it. */
export interface Listened {
  /** Oo has begun, and how many lines have had your answer since: the one after them is being told. */
  begun: boolean;
  answered: number;
  /** The lines called a lie: those that were one, and those that weren't. */
  caught: readonly number[];
  wolf: readonly number[];
  /** The lies that were let go by. */
  by: readonly number[];
  /** Whether there's nothing left to answer: it's told to its end, both its lies are out, or Oo stopped telling it. And then whether it's won: no lie got by, and hardly a true line was doubted. */
  over: boolean;
  ok: boolean;
}

export function listened({ lines, bent }: Pick<Tale, "lines" | "bent">, kept: readonly number[]): Listened {
  const calls = kept.slice(1, 1 + lines.length).map((n) => n === CALLED);
  const where = (called: boolean, lie: boolean) => calls.flatMap((c, i) => (c === called && bent.includes(i) === lie ? [i] : []));
  const [caught, wolf, by] = [where(true, true), where(true, false), where(false, true)];
  const over = calls.length === lines.length || caught.length === LIES || wolf.length >= WOLVES;
  return { begun: kept.length > 0, answered: calls.length, caught, wolf, by, over, ok: over && !by.length && wolf.length < WOLVES };
}

/** The line its answer card is about: the true one that was one doubt too many, a lie that got by, or else the last one that didn't; with no lie in it, how it ended. */
export const pointOf = ({ lines }: Pick<Tale, "lines">, { caught, wolf, by }: Pick<Listened, "caught" | "wolf" | "by">): number => (wolf.length >= WOLVES ? wolf[wolf.length - 1]! : (by[0] ?? caught[caught.length - 1] ?? lines.length - 1));

/** How it went, in a few words. */
export function wentHow({ bent }: Pick<Tale, "bent">, { answered, by, wolf, ok }: Pick<Listened, "answered" | "by" | "wolf" | "ok">): string {
  if (wolf.length >= WOLVES) {
    const ahead = bent.filter((i) => i >= answered).length;
    if (!bent.length) return "There was no lie in it.";
    if (bent.length === 1) return ahead ? "The lie was still to come." : by.length ? "And the lie got by." : "You’d caught the lie, too.";
    // (With two of them, and both caught, it would have been over before.)
    if (ahead === 2) return "Two lies were still to come.";
    if (by.length === 2) return "And two lies got by.";
    return `One lie ${ahead && by.length ? "got by" : "caught"}, one ${ahead ? "to come" : "got by"}.`;
  }
  if (!ok) return bent.length === 1 ? "There was a lie in it." : by.length === 2 ? "Two lies. Both got by." : "Two lies. One got by.";
  if (!bent.length) return wolf.length ? "No lie in it. You found one." : "Not one lie in it.";
  return `${bent.length === 1 ? "You caught the lie." : wolf.length ? "Caught both lies." : "Two lies, both caught."}${wolf.length ? " And a truth." : ""}`;
}

/** Where it all goes: its head, the lines under it as they come up, and at the foot of the page the fire, with Oo behind it. The taller the page, the bigger the two. */
export function taleSpots(l: Layout) {
  const more = Math.max(0, Math.min(1, (l.page.h - 812) / 120));
  const side = l.small ? 12 : 16;
  const head = { top: l.route + (l.small ? 9 : 17), h: l.small ? 40 : 50 };
  const fire = { x: l.cx, y: l.next.y - (l.small ? 17 : 26), w: l.small ? 90 : 114 + 34 * more, h: l.small ? 54 : 74 + 26 * more };
  const oo = l.small ? 50 : 66 + 20 * more;
  const ooTop = fire.y - fire.h * 0.98 - oo * 0.62;
  const top = head.top + head.h + (l.small ? 4 : 10);
  return { left: l.left + side, width: l.cw - 2 * side, head, top, room: ooTop - (l.small ? 5 : 12) - top, fire, oo: { size: oo, top: ooTop } };
}

/** A line's glass: the room at its sides and over and under its words, and between two of them, on a small iPhone and on the others (points); and how far apart its rows of words are. */
export const LINE = { small: { side: 12, over: 6, gap: 6 }, large: { side: 15, over: 9, gap: 10 }, lead: 1.27 } as const;

/** The size of a tale's letters, one of `sizes` (the largest first): the largest at which how it opens and all of its lines fit in the room there is, bent and not. */
export function taleSize({ opens, lines }: Pick<Tale, "opens" | "lines">, { width, room }: { width: number; room: number }, small: boolean, sizes: readonly number[]): number {
  const { side, over, gap } = small ? LINE.small : LINE.large;
  const rows = (text: string, size: number) => linesAt(text, width - 2 * side, size);
  const tall = (size: number) => lines.reduce((h, { parts }) => h + gap + 2 * over + Math.max(rows(bent(parts), size), rows(mended(parts), size)) * size * LINE.lead, rows(opens, size) * size * LINE.lead);
  return sizes.find((size) => tall(size) <= room) ?? sizes[sizes.length - 1]!;
}
