/**
 * The playable page's look ahead (preview.jsx): the game on any day of somebody's fourth week, so nobody
 * has to wait for a Friday to see what happens on one. Your own game is put aside, and comes back as it was.
 */
import { seeded } from "../../mobile/src/lib/stars";
import { planetOf } from "../../mobile/src/lib/troolies/days";
import { BUILT_IN } from "../../mobile/src/lib/troolies/deck";
import { FIRST_DAY, dailyFlight, dayAfter, firstFlight, gently, known, seedOf, withRematch } from "../../mobile/src/lib/troolies/flight";
import { SCORE, afterAnswer, answer, blown, canStar, fibPoints, fishyPoints, startRun, stopDone, talePoints, tipsFor, twistedPoints, withStar } from "../../mobile/src/lib/troolies/game";
import { takeTurnsFrom } from "../../mobile/src/lib/troolies/lines";
import { EMPTY, afterFlight, afterStop, withOpen } from "../../mobile/src/lib/troolies/progress";
import { currentProgress, keepProgress, loadProgress } from "../../mobile/src/lib/troolies/store";

/** The week that can be looked at, from its Sunday. */
export const WEEK = Array.from({ length: 6 }).reduce((days) => [...days, dayAfter(days.at(-1))], ["2027-01-17"]);

/** How often the player who has flown until then is right. */
const RIGHT = 0.76;

/** What somebody made up has kept, having flown every day from the game's first until `day`. */
function flownUntil(day) {
  const rand = seeded(2027);
  let p = EMPTY;
  for (let at = FIRST_DAY; at < day; at = dayAfter(at)) {
    const first = !p.flights;
    const planet = first ? null : planetOf(at).id;
    const stops = first ? gently(firstFlight(BUILT_IN)) : withRematch(known(dailyFlight(BUILT_IN, at, null, p.met), p.flights), BUILT_IN, { met: p.met, day: at, flights: p.flights });
    let run = startRun("daily", at, stops, planet, tipsFor(stops, planet, seeded(seedOf(at)), first), first ? 0 : undefined);
    while (run.at < stops.length) {
      const s = stops[run.at];
      const right = () => rand() < RIGHT;
      if (s.kind === "boss") {
        let hits = 0;
        for (let i = 0; i < 3; i++) {
          const hit = right();
          if (hit) hits++;
          run = answer(run, hit, SCORE.boss).run;
        }
        run = hits > 1 ? blown(run) : stopDone(run, { ok: false, points: run.part?.points ?? 0, hits });
        p = afterStop(withOpen(p, run), s, hits > 1, at);
        continue;
      }
      if (canStar(run) && rand() < 0.4) run = withStar(run, true);
      const ok = right();
      const off = { warp: ok ? (rand() < 0.2 ? 0 : 3) : 20, guess: ok ? 1 : 2, fib: ok ? 1 : 2, bend: ok ? 1 : 2, fishy: ok ? 1 : 3, tale: ok ? 0 : 1, twisted: ok ? 1 + Math.floor(rand() * 2) : 3 }[s.kind];
      const worth = { trio: SCORE.trio, fib: fibPoints(1), bend: fibPoints(1), fishy: fishyPoints(1), tale: talePoints(0), twisted: twistedPoints(off), warp: 250, guess: 250 }[s.kind] ?? SCORE.claim;
      const o = answer(run, ok, ok ? worth : 0);
      run = afterAnswer(o.run, ok, o.points, off);
      p = afterStop(withOpen(p, run), s, ok, at, { off, called: o.called });
    }
    p = afterFlight(p, run, at);
  }
  return p;
}

/** Your own game, while you're looking ahead. */
let own = null;

/** On to `day`, at noon, with a game kept by somebody who has flown until then. What you haven't met yet is still explained the first time. */
export async function peek(day) {
  await loadProgress();
  own ??= currentProgress();
  window.troolies.clock(new Date(`${day}T12:00:00`).getTime());
  window.troolies.peeking = true;
  keepProgress(() => ({ ...flownUntil(day), hints: own.hints }));
}

/** Back to today, and to your own game. */
export function comeBack() {
  if (!own) return;
  window.troolies.clock(null);
  window.troolies.peeking = false;
  const mine = own;
  own = null;
  takeTurnsFrom(mine.said);
  keepProgress(() => mine);
}
