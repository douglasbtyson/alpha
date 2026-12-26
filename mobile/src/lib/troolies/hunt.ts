/**
 * The hunt (docs/troolies.md): off after one more lie of a kind, for the look it earns Oo. Three stories
 * stand in a line-up, two of them true, and you pick out the one you're after: one question, and you're
 * one closer, or off after the next. How a line-up is put together, and what comes of it. No React
 * Native imports, so it is unit-tested.
 */
import { inSeason, punched, quarry, shuffled, spoils, type Picking } from "./flight";
import { SCORE } from "./game";
import { withLooks } from "./looks";
import { afterStop, type Progress } from "./progress";
import { soundsLike, withHeard } from "./table";
import { TRICKS } from "./tricks";
import type { Claim, Deck, Trick, Trio } from "./types";

export interface LineUp {
  /** What's asked: a Pop the Lie. */
  trio: Trio;
  /** The lie you're after, and the two true ones that stand in with it, each a story of its own. (A Pop the Lie of the deck's is a line-up already, with none.) */
  after: Claim | Trio;
  beside: readonly Claim[];
}

/** The longest a true one may be to stand in: three have to fit a small iPhone. */
const LONGEST = 84;

/** What a true story stands in by, the less the better: how far it is from sounding as likely as the lie, whether it could pass for one of its kind, and whether you've had it, or are about to. */
const COST = { odd: 45, met: 70, soon: 24, luck: 18 };

const pictured = (s: Claim) => s.topic === "ai" || s.topic === "photos" || /photo|picture|video|film|camera/i.test(s.say);
/** What a true story has to have to pass for a lie of a kind: next to a fake quote there had better be another quote. */
const PASSES: Partial<Record<Trick, (s: Claim) => boolean>> = {
  quote: (s) => s.say.includes("“"),
  numbers: (s) => /\d/.test(s.say),
  ai: pictured,
  swapped: pictured,
  scam: (s) => s.topic === "money" || s.topic === "tech",
};

/** What a story's own words, told and untold, can't have in them beside a lie of a kind: it would be one itself, in a way ("only Lincoln from the neck up" next to a swapped photo), and picking it no mistake. */
const TOO_CLOSE: Partial<Record<Trick, RegExp>> = {
  swapped: /swap|edited|\bAI\b/i,
  ai: /\ban AI|\bAI (images|made|wrote|app|singer)|made with AI/i,
  joke: /\bjok|prank|April Fools/i,
  madeup: /\bmade[- ]up|isn’t (a )?real/i,
};
/** True, and about a fake itself (or, next to old news, simply old). */
export const tooClose = (s: Claim, trick: Trick) =>
  /\bfak|\bAI (images|made)|made with AI|exist/i.test(s.say) || (trick === "old" && s.topic === "history") || !!TOO_CLOSE[trick]?.test([s.say, s.punch, s.story].join(" "));

/**
 * Three stories side by side, one of them a lie of this kind: one you haven't met if there's one left, and
 * never one of the next days' flights. The two true ones sound about as likely as it does, and tell about
 * different things. Null when there's none to find.
 */
export function lineUp(deck: Deck, trick: Trick, how: Picking): LineUp | null {
  const { met, month, rand, soon, today } = how;
  // (With the joke you haven't heard for longest, if you've met it.)
  const told = <T extends Claim | Trio>(s: T): T => (today ? punched(s, met, today) : s);
  const lie = quarry(deck, trick, how);
  if (!lie) return null;
  const after = told(lie);
  if (after.kind === "trio") return { trio: after, after, beside: [] };
  const passes = PASSES[trick] ?? (() => true);
  const cost = (s: Claim) => Math.abs(soundsLike(s) - soundsLike(after)) + (passes(s) ? 0 : COST.odd) + (met[s.id] ? COST.met : soon?.has(s.id) ? COST.soon : 0) + rand() * COST.luck;
  const near = deck.claims
    // (Never the lie's own story told as it really goes.)
    .filter((s) => s.troo && s.id !== after.id && !tooClose(s, trick) && s.say.length <= LONGEST && inSeason(s, month) && !spoils(s, soon))
    .map((s) => ({ s, cost: cost(s) }))
    .sort((a, b) => a.cost - b.cost)
    .map((x) => x.s);
  const [one] = near;
  const two = near.find((s) => s.topic !== one!.topic) ?? near[1];
  if (!one || !two) return null;
  const { say, troo: _troo, kind: _kind, year: _year, flip: _flip, flipped: _flipped, sounds: _sounds, fun: _fun, fresh: _fresh, fib: _fib, trick: _trick, ...rest } = after;
  const beside = [told(one), told(two)];
  return {
    after,
    beside,
    trio: {
      ...rest,
      kind: "trio",
      sign: TRICKS[trick].sign,
      trick,
      title: `Find the ${trick === "old" ? "old news" : TRICKS[trick].one}.`,
      // (What's told behind the true ones is their own punch line.)
      says: shuffled([{ text: say, lie: true }, ...beside.map((s) => ({ text: s.say, note: s.punch }))], rand),
    },
  };
}

/** A line-up answered: the lie is met, and caught or not; the two beside it have been told, so they're in My Sky too. A catch pays what popping a lie does on a flight. */
export function afterHunt(p: Progress, { after, beside }: LineUp, ok: boolean, day: string): Progress {
  const next = withHeard(afterStop(p, after, ok, day), beside, day);
  return ok ? withLooks({ ...next, points: next.points + SCORE.trio }, day) : next;
}
