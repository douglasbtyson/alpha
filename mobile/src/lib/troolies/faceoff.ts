/**
 * Face-Off: Troolies for two people and one phone (docs/troolies.md). It lies flat between them, with the
 * same claim the right way up for each. Whoever slaps TROO or LIE first has said it for both of them:
 * right, and the light is theirs; wrong, and it's the other one's. Nobody can slap before there has been
 * time to read it, and when neither dares to, Oo tells, and it's nobody's. First to five lights. No React
 * Native imports, so it is unit-tested.
 */
import { flipped } from "./deck";
import { inPlayOrder, inSeason, spoils, type Picking } from "./flight";
import type { Layout } from "./layout";
import { funOf } from "./table";
import type { Claim, Deck } from "./types";

/** Whose side of the phone: 0 is the near one, at its foot, and 1 the one across. */
export type Side = 0 | 1;
export const across = (side: Side): Side => (side ? 0 : 1);

/** How many lights win it, and how many somebody who has just lost starts the next one with. */
export const LIGHTS = 5;
export const HEAD_START = 1;

/** The first hand down: whose, and what it said. */
export interface Slap {
  side: Side;
  troo: boolean;
}

/** One claim, over and done with: what was slapped (null when neither dared), and whose light it was. */
export interface Bout {
  claim: Claim;
  slap: Slap | null;
  light: Side | null;
}

export interface Duel {
  claims: readonly Claim[];
  /** How many lights each side has. */
  lights: readonly [number, number];
  bouts: readonly Bout[];
}

/** A new one. `lost`: who lost the last, and starts a light up for it. */
export const newDuel = (claims: readonly Claim[], lost: Side | null = null): Duel => ({ claims, lights: [lost === 0 ? HEAD_START : 0, lost === 1 ? HEAD_START : 0], bouts: [] });

/** Who has won it, once it's over: with five lights, or the most when there's nothing left to slap at (null when they're level then). Not over yet, it's undefined. */
export function winnerOf({ lights, claims, bouts }: Duel): Side | null | undefined {
  const [near, far] = lights;
  if (near >= LIGHTS || far >= LIGHTS || bouts.length >= claims.length) return near === far ? null : near > far ? 0 : 1;
  return undefined;
}

/** The claim to slap at now, if it isn't over. */
export const claimNow = (duel: Duel): Claim | null => (winnerOf(duel) === undefined ? duel.claims[duel.bouts.length]! : null);

/** Whether the first hand down was right. */
export const gotIt = ({ claim, slap }: Pick<Bout, "claim" | "slap">): boolean => slap?.troo === claim.troo;

/** The claim that's up is told: whoever was right gets the light, and a wrong slap gives it away. Nobody's when nobody dared (`slap` null). */
export function settle(duel: Duel, slap: Slap | null): Duel {
  const claim = claimNow(duel);
  if (!claim) return duel;
  const light = !slap ? null : gotIt({ claim, slap }) ? slap.side : across(slap.side);
  const [near, far] = duel.lights;
  return { ...duel, lights: [near + (light === 0 ? 1 : 0), far + (light === 1 ? 1 : 0)], bouts: [...duel.bouts, { claim, slap, light }] };
}

/** What the next light could do for a side: win it all, lose it all, or either. */
export function stakeOf({ lights }: Pick<Duel, "lights">, side: Side): "win" | "stop" | "last" | null {
  const [mine, theirs] = [lights[side] === LIGHTS - 1, lights[across(side)] === LIGHTS - 1];
  return mine && theirs ? "last" : mine ? "win" : theirs ? "stop" : null;
}

/**
 * How long things take (ms). The pads sleep until there has been time to read (`base` and so much a
 * `letter`, `most` at the most), or the fastest guess would win; they sleep `soon` longer for a hand
 * that couldn't wait. With nobody daring, Oo says something, and later it tells.
 */
export const TIMES = { base: 600, letter: 25, most: 2700, soon: 1100, nudge: 8000, tell: 15000 } as const;
export const readingTime = (say: string): number => Math.min(TIMES.most, TIMES.base + TIMES.letter * say.length);

/**
 * The phone as a court: a half for each of them, its foot at whoever plays there, and the net across the
 * middle, where Oo is. In a half everything goes by its own top, the net, and its own foot.
 */
export function courtOf(l: Pick<Layout, "h" | "top" | "bottom" | "cw" | "small">) {
  const net = l.small ? 50 : 66;
  const foot: readonly [number, number] = [Math.max(l.bottom, 14), Math.max(l.top, 14)];
  const h = Math.floor((l.h - foot[0] - foot[1] - net) / 2);
  const lights = { y: l.small ? 3 : 8, size: l.small ? 20 : 26, gap: l.small ? 12 : 16 };
  const pads = { side: 14, gap: 12, h: Math.round(Math.max(86, Math.min(148, h * 0.38))) };
  const say = { y: lights.y + lights.size + (l.small ? 6 : 12), h: 0 };
  say.h = h - pads.h - (l.small ? 8 : 14) - say.y;
  /** Where each half starts, from the top of the screen: the far one is turned around, so its top is at its own foot. */
  const y: readonly [number, number] = [foot[1] + h + net, foot[1]];
  return { net, foot, h, y, middle: foot[1] + h + net / 2, lights, pads, say, pad: (l.cw - 2 * pads.side - pads.gap) / 2, wide: l.cw - 2 * pads.side };
}

/** The longest claim that's read at a glance from across a table (letters), and the fewest laughs one may be good for. */
const SHORT = 84;
const FUNNY = 3;
/** How many are dealt: nine settle it, and now and then neither of them dares. */
export const DEALT = 2 * LIGHTS - 1 + 5;

/**
 * What two people slap at: short ones that are good for a laugh, the best of them first. Ones the phone's
 * owner hasn't met go first, or it wouldn't be fair, but for those a flight has coming up; one they have
 * met is told the other way around every other time. Never three of a kind in a row, nor two about the
 * same thing. `told`: what a table, or two of you, have already had.
 */
export function dealFaceOff(deck: Deck, how: Picking, told: ReadonlySet<string> = new Set()): Claim[] {
  const good = deck.claims.filter((s) => inSeason(s, how.month) && s.say.length <= SHORT && funOf(s) >= FUNNY);
  const pools = [good.filter((s) => !told.has(s.id) && !spoils(s, how.soon)), good.filter((s) => !told.has(s.id)), good];
  const pool = pools.find((p) => p.length >= DEALT * 2) ?? good;
  const left = inPlayOrder(pool, how)
    .slice(0, DEALT * 2)
    .map((s) => ({ s: how.met[s.id] && how.rand() < 0.5 && (s.flip?.say.length ?? 99) <= SHORT ? flipped(s) : s, dull: how.rand() * 1.6 - funOf(s) }))
    .sort((a, b) => a.dull - b.dull)
    .map(({ s }) => s);
  const dealt: Claim[] = [];
  while (dealt.length < DEALT && left.length) {
    const [last, before] = [dealt[dealt.length - 1], dealt[dealt.length - 2]];
    const fits = (s: Claim) => !(last && before && last.troo === s.troo && before.troo === s.troo);
    const at = Math.max(0, [left.findIndex((s) => fits(s) && s.topic !== last?.topic), left.findIndex(fits)].find((i) => i >= 0) ?? 0);
    dealt.push(...left.splice(at, 1));
  }
  return dealt;
}

/** What each side reads once it's told: `got` and `slow` when the first hand was right, `oops` and `gift` when it was wrong. */
export const SAYS = {
  got: ["GOT IT!", "YOURS!", "TOO GOOD", "BAM!", "NAILED IT"],
  slow: ["TOO SLOW", "SO CLOSE", "WAKE UP!", "BEATEN", "NEXT ONE"],
  oops: ["OOPS", "NOPE", "OH NO", "TOO FAST", "OUCH"],
  gift: ["FREE LIGHT", "THANKS!", "HA!", "HOW KIND", "LUCKY YOU"],
  nobody: ["ANYBODY?", "NO TAKERS", "CHICKENS"],
} as const;

/** What it says on `side` of the `nth` one, from 0. */
export function saysTo(side: Side, { claim, slap }: Bout, nth: number): string {
  const lines = SAYS[!slap ? "nobody" : gotIt({ claim, slap }) ? (slap.side === side ? "got" : "slow") : slap.side === side ? "oops" : "gift"];
  return lines[nth % lines.length]!;
}

/** Under that, why the light is whose it is: what was slapped, or by how much your own hand was `late` (ms; null when it never came down). */
export function whyTo(side: Side, { claim, slap }: Bout, late: number | null): string {
  if (!slap) return "Nobody slapped. Nobody’s light.";
  const said = `said ${slap.troo ? "TROO" : "LIE"}`;
  const right = gotIt({ claim, slap });
  if (slap.side === side) return `You ${said}. ${right ? "Your" : "Their"} light.`;
  return !right ? `They ${said}. Your light.` : late === null ? `They ${said} first.` : lateBy(late);
}

/** What Oo says while neither of them dares. */
export const NUDGES = ["Well?", "Somebody slap something.", "I can wait. I’m a pair of goggles.", "It won’t bite.", "Hands asleep?"] as const;

/** How much later than the first hand the other one came down. */
export const lateBy = (ms: number): string => `${Math.max(0.01, ms / 1000).toFixed(2)} seconds late`;

/** Before a light that could settle it, what each side reads. */
export const STAKES = { win: "ONE MORE LIGHT", stop: "STOP THEM", last: "NEXT ONE WINS" } as const;

/** How it ended, on `side`: in a word, what it says under it, and what's on the pad that goes again. */
export function endFor(side: Side, duel: Duel): { word: string; line: string; again: string } {
  const winner = winnerOf(duel);
  const score = [...duel.lights].sort((a, b) => b - a).join(" to ");
  if (winner === null || winner === undefined) return { word: "A DRAW", line: `${score}. Dare a little more next time.`, again: "SETTLE IT" };
  if (winner === side) return { word: "YOU WIN!", line: `${score}. Oo’s on your side now.`, again: "AGAIN" };
  const lights = duel.lights[side];
  return { word: lights === LIGHTS - 1 ? "SO CLOSE" : lights <= 1 ? "OUCH" : "NEXT TIME", line: "Go again: you start a light up.", again: "REVENGE" };
}
