/**
 * What Troolies keeps on the iPhone: the stories you've uncovered (each a star in My Sky), your
 * daily streak, points and rank, best scores, which tricks catch you, how your week goes, and Oo's looks
 * (docs/troolies.md). No React Native imports, so it is unit-tested; store.ts reads and writes it.
 */
import { DAY_PLANETS } from "./days";
import { JOKES, jokeOf, tellingOf, toldAs } from "./deck";
import { answeredOn, daysBetween, isRematch, jokesOf, punched, type Met } from "./flight";
import { parseFresh } from "./fresh";
import { SCORE, finalScore, perfect, spheresLit, trickOf, type Mark, type Mode, type Part, type Run, type RushRun } from "./game";
import { turnsFrom, type Turns } from "./lines";
import { isLook, withLooks, type LookId } from "./looks";
import { TRICK_IDS } from "./tricks";
import type { Claim, Story, Trick } from "./types";
import { NO_WEEKS, evened, weeksFrom, withFlight, type Weeks } from "./week";

/** A day's flight, once flown. */
export interface DayResult {
  score: number;
  lit: number;
  /** How each stop went, one mark for each: what the day's planet shows on its ring. */
  grid: string;
  /** What's shared: the pictures of the stories you got right. (Flights from before this have none.) */
  row?: string;
}

/** A flight left partway, to pick up where it was: a review finishing, or a phone call, never costs you one. */
export type OpenFlight = Omit<Run, "stops"> & { ids: string[] };

export interface Progress {
  v: 1;
  /** Every story met: how many times, how many right, and the last day. */
  met: Record<string, Met>;
  days: Record<string, DayResult>;
  /** Days in a row with the day's flight flown, the last of them, and the most so far. */
  streak: { n: number; last: string | null; best: number };
  /** All the points ever earned: what the rank goes by. */
  points: number;
  best: { flight: number; rush: number; rushRight: number };
  /** Flights landed, how many of them were perfect, and how many Time Warps hit the exact year. */
  flights: number;
  perfects: number;
  exacts: number;
  /** How many of Oo's bluffs you've called. */
  called: number;
  /** The last lie Oo bought from you, on a Your Turn to Lie: of which story, and the day you told it. It passes that on (`rumorLine` in taglines.ts). */
  rumor: { id: string; day: string } | null;
  /** For each trick, how many times it was caught and how many times it got through. */
  tricks: Partial<Record<Trick, [caught: number, missed: number]>>;
  /** Which hints have been seen: a kind of stop shows how it's played the first time it's met. */
  hints: Record<string, boolean>;
  /** The flights left partway: today's, and a free one. */
  open: Partial<Record<Mode, OpenFlight>>;
  /** The last day's flight that landed, to look at its landing again. */
  last: OpenFlight | null;
  /** Your server's own stories that you uncovered, or that wait on a flight left partway, in full: they're still here once their week is over. */
  kept: Story[];
  /** Oo's looks you've earned, in the order they came (looks.ts), and the day the newest one did; the one you chose ("none": nothing, by choice; null: Oo dresses itself), and how many there were when you last looked at them. */
  looks: LookId[];
  lastLook: string | null;
  wear: LookId | "none" | null;
  seen: number;
  /** How far each list of lines had come when this was kept (lines.ts). */
  said: Turns;
  /** How this week goes, and last week until you've been told what kind of flier you were (week.ts). */
  weeks: Weeks;
}

/** At most this many of the server's stories are kept: the newest. */
export const MAX_KEPT = 150;

export const EMPTY: Progress = {
  v: 1,
  met: {},
  days: {},
  streak: { n: 0, last: null, best: 0 },
  points: 0,
  best: { flight: 0, rush: 0, rushRight: 0 },
  flights: 0,
  perfects: 0,
  exacts: 0,
  called: 0,
  rumor: null,
  tricks: {},
  hints: {},
  open: {},
  last: null,
  kept: [],
  looks: [],
  lastLook: null,
  wear: null,
  seen: 0,
  said: {},
  weeks: NO_WEEKS,
};

const num = (v: unknown, least = 0) => (typeof v === "number" && Number.isFinite(v) ? Math.max(least, v) : least);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** What was kept, read back carefully: anything that isn't as expected is left out rather than breaking the game. */
export function readProgress(text: string | null | undefined): Progress {
  if (!text) return EMPTY;
  let d: Partial<Progress>;
  try {
    d = JSON.parse(text) as Partial<Progress>;
  } catch {
    return EMPTY;
  }
  if (!d || typeof d !== "object") return EMPTY;
  const met: Progress["met"] = {};
  for (const [id, m] of Object.entries(d.met ?? {})) {
    if (m && typeof m === "object") met[id] = { n: num(m.n), ok: Math.min(num(m.ok), num(m.n)), last: DAY.test(String(m.last)) ? m.last : "2026-12-24", ...(DAY.test(String(m.got)) ? { got: m.got } : {}), ...(DAY.test(String(m.won)) ? { won: m.won } : {}), ...(DAY.test(String(m.post)) ? { post: m.post } : {}), ...(DAY.test(String(m.tale)) ? { tale: m.tale } : {}), ...(DAY.test(String(m.twisted)) ? { twisted: m.twisted } : {}), ...(m.jokes && typeof m.jokes === "object" ? { jokes: Object.fromEntries(JOKES.flatMap((j) => (DAY.test(String(m.jokes![j])) ? [[j, m.jokes![j]!]] : []))) } : {}), ...(DAY.test(String(m.said?.last)) ? { said: { n: num(m.said!.n), last: m.said!.last } } : {}) };
  }
  const days: Progress["days"] = {};
  for (const [day, r] of Object.entries(d.days ?? {})) {
    if (DAY.test(day) && r && typeof r === "object") days[day] = { score: num(r.score), lit: Math.min(3, num(r.lit)), grid: typeof r.grid === "string" ? r.grid : "", ...(typeof r.row === "string" ? { row: r.row } : {}) };
  }
  const tricks: Progress["tricks"] = {};
  for (const t of TRICK_IDS) {
    const c = d.tricks?.[t];
    if (Array.isArray(c)) tricks[t] = [num(c[0]), num(c[1])];
  }
  const last = d.streak?.last;
  const looks = Array.isArray(d.looks) ? [...new Set(d.looks.filter(isLook))] : [];
  const kept: Progress = {
    v: 1,
    met,
    days,
    streak: { n: num(d.streak?.n), last: typeof last === "string" && DAY.test(last) ? last : null, best: num(d.streak?.best) },
    points: num(d.points),
    best: { flight: num(d.best?.flight), rush: num(d.best?.rush), rushRight: num(d.best?.rushRight) },
    flights: num(d.flights),
    perfects: num(d.perfects),
    exacts: num(d.exacts),
    called: num(d.called),
    rumor: typeof d.rumor?.id === "string" && DAY.test(String(d.rumor.day)) ? { id: d.rumor.id, day: d.rumor.day } : null,
    tricks,
    hints: d.hints && typeof d.hints === "object" ? d.hints : {},
    open: { ...openFrom("daily", d.open?.daily), ...openFrom("free", d.open?.free) },
    last: d.last && d.last.at === d.last.ids?.length ? flightFrom("daily", d.last) : null,
    kept: keptFrom(d.kept),
    looks,
    lastLook: DAY.test(String(d.lastLook)) ? d.lastLook! : null,
    wear: d.wear === "none" || (isLook(d.wear) && looks.includes(d.wear)) ? d.wear : null,
    seen: Math.min(looks.length, num(d.seen)),
    said: turnsFrom(d.said),
    weeks: weeksFrom(d.weeks),
  };
  // Kept before there were looks, or before one of them was added: what was already done counts.
  return withLooks(kept, null);
}

/** The server's stories you uncovered, checked like new ones. */
function keptFrom(list: unknown): Story[] {
  if (!Array.isArray(list)) return [];
  const of = (kind: string) => list.filter((s) => s?.kind === kind);
  const got = parseFresh({ claims: of("claim"), trios: of("trio"), bosses: of("boss") });
  const at = new Map(list.map((s, i) => [String(s?.id), i]));
  return [...got.claims, ...got.trios, ...got.bosses].sort((a, b) => (at.get(a.id) ?? 0) - (at.get(b.id) ?? 0)).slice(-MAX_KEPT);
}

/** A flight as it was kept, if what was kept of it makes sense. */
function flightFrom(mode: Mode, o: OpenFlight | null | undefined): OpenFlight | null {
  if (!o || typeof o !== "object" || !DAY.test(String(o.day))) return null;
  const strings = Array.isArray(o.ids) && o.ids.length > 0 && o.ids.every((id) => typeof id === "string");
  const marks = Array.isArray(o.marks) && o.marks.length === o.at && o.marks.every((m) => m && typeof m.id === "string" && typeof m.kind === "string");
  const lit = Array.isArray(o.lit) && o.lit.length === 3;
  if (!strings || !marks || !lit || !Number.isInteger(o.at) || o.at < 0 || o.at > o.ids.length) return null;
  const tips = tipsFrom(o);
  const locked = Array.isArray(o.locked) ? o.locked.filter((n) => Number.isFinite(n) && n > 0).slice(0, 6) : [];
  if (!underWay({ at: o.at, locked, asked: tips.asked })) return null;
  return { mode, day: o.day, ids: o.ids, at: o.at, lit: o.lit.map(Boolean) as Run["lit"], streak: num(o.streak), longest: num(o.longest), charge: num(o.charge), score: num(o.score), marks: o.marks, part: partFrom(o.part), earned: num(o.earned), locked, sure: Number.isInteger(o.sure) ? o.sure : null, ...starsFrom(o), planet: DAY_PLANETS.find((x) => x.id === o.planet)?.id ?? null, ...(o.payback === true ? { payback: true } : {}), ...tips };
}

/** What Oo would whisper on it, and where it was asked. (A flight left before Oo could be asked has none of it.) */
function tipsFrom(o: OpenFlight): Pick<Run, "tips" | "asks" | "asked"> {
  if (!Array.isArray(o.tips) || !Array.isArray(o.asked)) return { tips: [], asks: 0, asked: [] };
  const tips = o.tips.filter((t) => t && Number.isInteger(t.at)).map((t) => ({ at: t.at, bluff: t.bluff === true }));
  // (It may have been asked at the stop it's at, which isn't answered yet.)
  const asked = o.asked.filter((at) => Number.isInteger(at) && at >= 0 && at <= o.at);
  return { tips, asks: Math.min(tips.length, num(o.asks)), asked };
}

/** Its gold stars: the stops they were put on (the one it's at, too), and those still in hand. */
function starsFrom(o: OpenFlight): Pick<Run, "stars" | "starred"> {
  const starred = Array.isArray(o.starred) ? o.starred.filter((at) => Number.isInteger(at) && at >= 0 && at <= o.at) : [];
  return { starred, stars: Math.min(2, num(o.stars)) };
}

/** The Big One left partway, if it was: at least one of its questions answered, and not all. */
function partFrom(p: Part | null | undefined): Part | null {
  const asked = p && typeof p === "object" ? num(p.asked) : 0;
  return p && Number.isInteger(asked) && asked > 0 && asked < SCORE.bossAsks ? { asked, hits: Math.min(asked, num(p.hits)), points: num(p.points) } : null;
}

function openFrom(mode: Mode, o: OpenFlight | undefined): Partial<Record<Mode, OpenFlight>> {
  const f = flightFrom(mode, o);
  return f ? { [mode]: f } : {};
}

/** A flight without its stories, only their ids and which way each was told: what's kept of it. (Not where it was off to: that's said once, as it sets off.) */
function packed(run: Run): OpenFlight {
  const { stops, topic: _topic, ...rest } = run;
  return { ...rest, ids: stops.map(tellingOf) };
}

/** What was kept, with its stories again; null when one of them is no longer here. */
function unpacked(o: OpenFlight, find: (id: string) => Story | null): Run | null {
  const stops = o.ids.map((id) => toldAs(id, find));
  if (stops.some((s) => !s)) return null;
  const { ids: _ids, ...rest } = o;
  return { ...rest, stops: stops as Story[] };
}

function without(open: Progress["open"], mode: Mode): Progress["open"] {
  const { [mode]: _gone, ...rest } = open;
  return rest;
}

/** Whether there's anything to come back to: a stop answered, or, at the first, Oo asked or a dial locked in, which can't be undone by leaving. */
const underWay = (run: Pick<Run, "at" | "asked" | "locked">): boolean => run.at > 0 || run.asked.length > 0 || run.locked.length > 0;

/** The server's own stories among these, put with those kept in full: theirs is only this week, but one you've met stays in your sky, and one still ahead on a flight left partway has to be there to fly on to. */
export function withKept(kept: Story[], stories: readonly Story[]): Story[] {
  const more = stories.filter((s) => s.fresh && !kept.some((k) => k.id === s.id));
  return more.length ? [...kept, ...more].slice(-MAX_KEPT) : kept;
}

/** Keeps where a flight has got to, as each of its questions is answered, until it lands (`afterFlight`). */
export function withOpen(p: Progress, run: Run): Progress {
  return underWay(run) ? { ...p, kept: withKept(p.kept, run.stops), open: { ...p.open, [run.mode]: packed(run) } } : { ...p, open: without(p.open, run.mode) };
}

/** A free flight left partway, given up for another one: what it had earned so far still counts. */
export function givenUp(p: Progress): Progress {
  const o = p.open.free;
  return o ? { ...p, points: p.points + o.score, open: without(p.open, "free") } : p;
}

/** Whether every stop of a kept flight has been answered: there's only its landing left. */
const answered = (o: OpenFlight) => o.at >= o.ids.length;

/** The flight left partway, ready to go on: today's only on its day, and only while every one of its stories is still here. */
export function resumed(p: Progress, mode: Mode, day: string, find: (id: string) => Story | null): Run | null {
  const o = p.open[mode];
  return !o || answered(o) || (mode === "daily" && o.day !== day) ? null : unpacked(o, find);
}

/**
 * Lands the flights whose every stop was answered but that were left before their landing (the ✕ on
 * the last story, or the iPhone closing the app there): the points, the day and the streak still
 * count. And a day's flight left partway whose day has passed is given up: what it had earned still
 * counts, the day doesn't. The same progress when there are none. `today`: the day it is now.
 */
export function landLeft(p: Progress, find: (id: string) => Story | null, today: string): Progress {
  let next = p;
  for (const mode of ["daily", "free"] as const) {
    const o = next.open[mode];
    if (!o) continue;
    if (!answered(o)) {
      if (mode === "daily" && o.day !== today) next = { ...next, points: next.points + o.score, open: without(next.open, mode) };
      continue;
    }
    const run = unpacked(o, find);
    next = run ? afterFlight(next, run, today) : { ...next, open: without(next.open, mode) };
  }
  return next;
}

/** Today's flight once it has landed, to look at its landing again. */
export function landedOn(p: Progress, day: string, find: (id: string) => Story | null): Run | null {
  return p.last?.day === day ? unpacked(p.last, find) : null;
}

/** Days in a row as of `today`: yesterday's still counts until today is over. */
export function streakNow(p: Progress, today: string): number {
  if (!p.streak.last) return 0;
  const gap = daysBetween(p.streak.last, today);
  return gap <= 1 ? p.streak.n : 0;
}

function withMet(p: Progress, id: string, ok: boolean, day: string, asPost = false): Progress["met"] {
  const m = p.met[id];
  const won = ok ? undefined : (m?.won ?? (m?.ok ? answeredOn(m) : undefined));
  const post = asPost ? day : m?.post;
  return { ...p.met, [id]: { n: (m?.n ?? 0) + 1, ok: (m?.ok ?? 0) + (ok ? 1 : 0), last: day, ...(won ? { won } : {}), ...(post ? { post } : {}), ...(m?.tale ? { tale: m.tale } : {}), ...(m?.twisted ? { twisted: m.twisted } : {}), ...(m?.jokes ? { jokes: m.jokes } : {}), ...(m?.said ? { said: m.said } : {}) } };
}

/** The same for a story you were told without being asked whether it's so. One that had fooled you still has, and still has its rematch coming. */
function withTold(p: Progress, id: string, day: string, asPost: boolean): Progress["met"] {
  const m = p.met[id];
  if (!m?.n || m.ok) return withMet(p, id, true, day, asPost);
  return { ...p.met, [id]: { ...m, got: answeredOn(m), last: day, ...(asPost ? { post: day } : {}) } };
}

/** Oo has told its tale of a Big One you'd met, or a Troo or Lie you'd met came back twisted. That's all that's kept of it: how you did there says nothing about the story itself, which comes around as it would have. */
const withBack = (met: Progress["met"], id: string, as: "tale" | "twisted", day: string): Progress["met"] => ({ ...met, [id]: { ...(met[id] ?? { n: 0, ok: 0, last: day }), [as]: day } });

/** Which of its punch lines a story you were just told ended on, and when. */
function withJoke(met: Progress["met"], story: Story, day: string): Progress["met"] {
  const joke = jokeOf(punched(story, met, day));
  return joke ? { ...met, [story.id]: { ...(met[story.id] ?? { n: 0, ok: 0, last: day }), jokes: { ...jokesOf(met[story.id]), [joke]: day } } } : met;
}

/** One of a Pop the Lie's statements was a card in a Rush. The next one has its turn after it; how the stop went isn't touched. */
const withSaid = (met: Progress["met"], story: Claim, day: string): Progress["met"] => {
  const m = met[story.id] ?? { n: 0, ok: 0, last: day };
  const joke = jokeOf(story);
  return { ...met, [story.id]: { ...m, said: { n: (m.said?.n ?? 0) + 1, last: day }, ...(joke ? { jokes: { ...jokesOf(m), [joke]: day } } : {}) } };
};

function withTrick(tricks: Progress["tricks"], story: Story | undefined, ok: boolean): Progress["tricks"] {
  const t = story ? trickOf(story) : null;
  if (!t) return tricks;
  const [caught, missed] = tricks[t] ?? [0, 0];
  return { ...tricks, [t]: ok ? [caught + 1, missed] : [caught, missed + 1] };
}

/** A stop's question has been answered, and its story told: it's a star in My Sky from now on, whether or not the answer was right. A trick caught often enough earns Oo a look. `off`: for Time Warp and Ballpark, how far off (`Mark`); `called`: right against what Oo whispered. (On a Your Turn to Lie you're told what's so, and it's Oo who may be fooled, and on a Smells Fishy nobody asks whether it's so, only what gives it away: the story itself never got you, nor did you get even with one that had. A Twisted is of a story that's new to you, if there is one: that has met you then, like any other.) */
export function afterStop(p: Progress, story: Story, ok: boolean, day: string, { off, called }: { off?: number; called?: boolean } = {}): Progress {
  if (story.kind === "claim" && story.said) return withLooks({ ...p, met: withSaid(p.met, story, day), tricks: withTrick(p.tricks, story, ok) }, day);
  const exacts = p.exacts + (story.kind === "warp" && off === 0 ? 1 : 0);
  const told = story.kind === "bend" || story.kind === "fishy";
  const back = story.kind === "tale" || (story.kind === "twisted" && Boolean(p.met[story.id]));
  // (The joke first: which one it was goes by those you'd heard before.)
  const was = { ...p, met: withJoke(p.met, story, day) };
  const now = back ? was.met : told ? withTold(was, story.id, day, story.kind === "fishy") : withMet(was, story.id, ok, day);
  const met = story.kind === "tale" || story.kind === "twisted" ? withBack(now, story.id, story.kind, day) : now;
  const weeks = ok && !told && !back && isRematch(p.met[story.id], day) ? evened(p.weeks, day) : p.weeks;
  return withLooks({ ...p, met, tricks: withTrick(p.tricks, story, ok), kept: withKept(p.kept, [story]), exacts, called: p.called + (called ? 1 : 0), rumor: ok && story.kind === "bend" ? { id: story.id, day } : p.rumor, weeks }, day);
}

/** The flight has landed, `today`. The day's flight counts for the streak, on its own day, and only its first landing is kept. */
export function afterFlight(p: Progress, run: Run, today: string): Progress {
  const score = finalScore(run);
  const first = run.mode === "daily" && !p.days[run.day];
  // (A free flight may have been left partway days ago.)
  const day = run.mode === "daily" ? run.day : today;
  let streak = p.streak;
  if (first) {
    const gap = streak.last ? daysBetween(streak.last, run.day) : null;
    // (A day back is somebody flying home across the time zones, to a day that hadn't been flown: one more in a row, and it goes on from the later one.)
    const n = gap === 1 || gap === -1 ? streak.n + 1 : gap === 0 ? streak.n : 1;
    streak = { n, last: gap === -1 ? streak.last : run.day, best: Math.max(streak.best, n) };
  }
  return withLooks(
    {
      ...p,
      streak,
      days: first ? { ...p.days, [run.day]: { score, lit: spheresLit(run), grid: gridOf(run.marks), row: rowOf(run) } } : p.days,
      points: p.points + score,
      best: { ...p.best, flight: Math.max(p.best.flight, score) },
      flights: p.flights + 1,
      perfects: p.perfects + (perfect(run) ? 1 : 0),
      last: first ? packed(run) : p.last,
      open: without(p.open, run.mode),
      weeks: withFlight(p.weeks, run, day),
    },
    day,
    true,
  );
}

/** What you were told together with somebody else, or without having been asked, counts as uncovered, neither right nor wrong: those stories are in My Sky from now on, and no flight brings them soon. */
export function withHeard(p: Progress, claims: readonly Claim[], day: string): Progress {
  const met = { ...p.met };
  for (const c of claims) {
    const m = met[c.id];
    // (It's told as it is here, with the punch line it has here, whichever it had the last time.)
    const joke = jokeOf(c);
    met[c.id] = { ...(m?.n ? { ...m, got: answeredOn(m) } : { n: 0, ok: 0 }), last: day, ...(joke ? { jokes: { ...jokesOf(m), [joke]: day } } : {}) };
  }
  return withLooks({ ...p, met, kept: withKept(p.kept, claims) }, day);
}

/** A Rush is over: its stories met, the one the time ran out on heard, its score kept if it's the best, and how it's played not told again. */
export function afterRush(p: Progress, r: RushRun, storyFor: (id: string) => Story | null, day: string): Progress {
  let next: Progress = p;
  for (const a of r.answered) {
    const s = toldAs(a.id, storyFor);
    if (s) next = afterStop(next, s, a.ok, day);
  }
  const late = r.late ? toldAs(r.late, storyFor) : null;
  if (late?.kind === "claim") next = late.said ? { ...next, met: withSaid(next.met, late, day) } : withHeard(next, [late], day);
  const best = { ...next.best, rush: Math.max(next.best.rush, r.score), rushRight: Math.max(next.best.rushRight, r.right) };
  return withLooks({ ...next, points: next.points + r.score, best, hints: { ...next.hints, rush: true } }, day);
}

/** The ranks, by points over time. */
export const RANKS: readonly { at: number; name: string }[] = [
  { at: 0, name: "Rookie" },
  { at: 2_000, name: "Eyebrow Raiser" },
  { at: 10_000, name: "Hard to Fool" },
  { at: 30_000, name: "Fact Finder" },
  { at: 70_000, name: "Myth Hunter" },
  { at: 140_000, name: "Truth Seeker" },
  { at: 250_000, name: "Lie Detector" },
];

/** Your rank, the next one, and how far along you are to it (0-1). */
export function rankOf(points: number): { name: string; next: string | null; share: number; left: number } {
  let i = 0;
  while (i + 1 < RANKS.length && points >= RANKS[i + 1]!.at) i++;
  const here = RANKS[i]!;
  const next = RANKS[i + 1];
  if (!next) return { name: here.name, next: null, share: 1, left: 0 };
  return { name: here.name, next: next.name, share: (points - here.at) / (next.at - here.at), left: next.at - points };
}

/** A flight as the pictures of its stories, for sharing: a black dot where one got past you. Different each day, and it gives nothing away but makes people ask ("what's with the duck?"). */
export const rowOf = (run: Pick<Run, "marks" | "stops">): string => run.marks.map((m, i) => (m.ok ? (run.stops[i]?.emoji ?? "🟢") : "⚫")).join("");

/** How each stop went, a mark for each: green for right, black for missed; the gold star and the other kinds of stop have their own. */
export function gridOf(marks: readonly Mark[]): string {
  return marks
    .map((m) => {
      if (m.kind === "warp") return m.off === 0 ? "🎯" : m.ok ? "🟢" : "⚫";
      if (m.kind === "guess") return m.off === 0 ? "🎯" : m.ok ? "⚾" : "⚫";
      if (m.kind === "trio") return m.ok ? "💥" : "⚫";
      if (m.kind === "fib") return m.ok ? "🔧" : "⚫";
      if (m.kind === "bend") return m.ok ? "🤥" : "⚫";
      if (m.kind === "eggs") return m.ok ? "🐣" : "⚫";
      if (m.kind === "fishy") return m.ok ? "🐟" : "⚫";
      if (m.kind === "tale") return m.ok ? "🔥" : "⚫";
      if (m.kind === "twisted") return m.ok ? "🔐" : "⚫";
      if (m.kind === "boss") return m.hits === 3 ? "🌟" : m.ok ? "🟢" : "⚫";
      return m.ok ? (m.gold ? "🟡" : "🟢") : "⚫";
    })
    .join("");
}
