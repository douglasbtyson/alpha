/**
 * Which stories a flight stops at (docs/troolies.md). The day's flight is the same for everyone
 * with the same stories, worked out from the date alone, so friends can compare; free flights pick
 * stories you haven't seen first, then ones you missed. No React Native imports, so it is unit-tested.
 */
import { seeded } from "../stars";
import type { Claim, Deck, StopKind, Story, Trio } from "./types";

/** The stops of a flight, in order: something quick first, the big story last. */
export const ROUTE: readonly StopKind[] = ["claim", "claim", "trio", "claim", "warp", "claim", "trio", "boss"];

/** The day of the first flight: Christmas Eve 2026. */
export const FIRST_DAY = "2026-12-24";

/** At most this many of the week's new stories in a day's flight, so there's always something for everyone. */
export const FRESH_CLAIMS = 2;

/** A date as the iPhone's own calendar has it: "2026-12-24". */
export function dayOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Whole days from `a` to `b` ("2026-12-24" both), whatever the clocks did in between. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
}

/** The day after `day`. */
export function dayAfter(day: string): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** A day as it's written on today's planet: "DEC 24". */
export const shortDay = (day: string) => `${MONTHS[Number(day.slice(5, 7)) - 1]} ${Number(day.slice(8, 10))}`;

/** Whose flight it is, `day` seen from `today`: "today's", "tomorrow's", "Saturday's" (within the week). */
export function whoseFlight(day: string, today: string): string {
  const n = daysBetween(today, day);
  return n <= 0 ? "today’s" : n === 1 ? "tomorrow’s" : `${WEEKDAYS[new Date(`${day}T12:00:00Z`).getUTCDay()]}’s`;
}

/** The day's flight number, counting from 1 on the first day. */
export function flightNumber(day: string): number {
  return Math.max(1, daysBetween(FIRST_DAY, day) + 1);
}

/** A shuffled copy, the same every time for the same numbers. */
export function shuffled<T>(list: readonly T[], rand: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** A seed from some text, so each kind of stop has its own order. */
export function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * `count` stories for day number `n` (0 the first day), going through the whole list before any
 * comes round again. The first time through, they come in the order the deck has them: it's put
 * together so the best come early and nothing gives away what's next to it (docs/troolies.md), and
 * stories added at its end leave the days already dealt as they were. After that, each time round is
 * in a new order.
 */
export function dealt<T extends { id: string }>(list: readonly T[], n: number, count: number, salt: string): T[] {
  if (!list.length) return [];
  const out: T[] = [];
  let order: readonly T[] = list;
  let of = 0;
  for (let k = 0; k < count; k++) {
    const at = n * count + k;
    const round = Math.floor(at / list.length);
    // (Worked out once for each time round, not for each story.)
    if (round !== of) order = shuffled([...list].sort((a, b) => (a.id < b.id ? -1 : 1)), seeded(seedOf(`${salt}:${round}`)));
    of = round;
    let pick = order[at % list.length]!;
    // Where one round meets the next, the same story could come twice in a day.
    if (out.includes(pick) && list.length > count) pick = order.find((s) => !out.includes(s))!;
    out.push(pick);
  }
  return out;
}

/** Whether a story belongs in this month. */
export function inSeason(s: { months?: number[] }, month: number): boolean {
  return !s.months || s.months.includes(month);
}

/** Easier ones first. */
const byLevel = (a: Claim, b: Claim) => a.level - b.level;

/** Four claims all with the same answer would give themselves away: one of the last is swapped for one that isn't (`spare`: where it's taken from, worked out only when it's needed). */
function mixed(claims: Claim[], spare: () => readonly Claim[]): Claim[] {
  if (claims.length < 3 || !claims.every((s) => s.troo === claims[0]!.troo)) return claims;
  const other = spare().find((s) => s.troo !== claims[0]!.troo && !claims.includes(s));
  return other ? [...claims.slice(0, -1), other] : claims;
}

/** The stories put into the flight's stops, in order. A kind with too few stories leaves its stop out. */
export function routed(picks: Record<StopKind, Story[]>): Story[] {
  const left: Record<StopKind, Story[]> = { claim: [...picks.claim], trio: [...picks.trio], warp: [...picks.warp], boss: [...picks.boss] };
  return ROUTE.map((kind) => left[kind].shift()).filter((s): s is Story => Boolean(s));
}

const need = (kind: StopKind) => ROUTE.filter((k) => k === kind).length;

/** What's known about a story you've met: how many times, how many times right, and the last day. */
export interface Met {
  n: number;
  ok: number;
  last: string;
}

/** How long until a story you've met may come round in a day's flight as if new: next year's Christmas has this year's stories. */
const AGAIN_DAYS = 200;

/** Whether a story is new to you on `day`. One met earlier the same day still is, so the day's flight stays as it is while you fly it. */
export function isNew(s: { id: string }, met: Record<string, Met | undefined>, day: string): boolean {
  const m = met[s.id];
  return !m || m.last >= day || daysBetween(m.last, day) > AGAIN_DAYS;
}

/** The days a kind of stop may be one for the time of year, so a flight has one or two at most: every other day a claim, every third day each of the rest. */
const SEASON: Record<StopKind, (n: number) => boolean> = {
  claim: (n) => n % 2 === 0,
  trio: (n) => n % 3 === 0,
  warp: (n) => n % 3 === 1,
  boss: (n) => n % 3 === 2,
};

/** Christmas Eve and Christmas Day, when every kind of stop has one for the season. */
const isChristmas = (day: string) => day.endsWith("-12-24") || day.endsWith("-12-25");

/**
 * The day's flight. `fresh` is what your troonooz server found this week (possibly nothing), the
 * newest first: up to two of its claims and one of its trios fly along, never one you've already
 * had (`met`). The same goes for the stories that belong to a time of year.
 */
export function dailyFlight(deck: Deck, day: string, fresh?: Pick<Deck, "claims" | "trios"> | null, met: Record<string, Met | undefined> = {}): Story[] {
  const n = flightNumber(day) - 1;
  const month = Number(day.slice(5, 7));
  const turn = <T extends Story>(list: readonly T[], kind: StopKind): T[] => {
    const picks = dealt(list.filter((s) => !s.months), n, need(kind), kind);
    const turnOf = isChristmas(day) ? n : Math.floor(n / (kind === "claim" ? 2 : 3));
    const [season] = isChristmas(day) || SEASON[kind](n) ? dealt(list.filter((s) => s.months?.includes(month)), turnOf, 1, `season:${kind}`) : [];
    if (season && picks.length && isNew(season, met, day)) picks[picks.length - 1] = season;
    return picks;
  };
  const news = (fresh?.claims ?? []).filter((s) => isNew(s, met, day)).slice(0, FRESH_CLAIMS);
  const claims = mixed([...news, ...turn(deck.claims, "claim").slice(news.length)], () => {
    const always = deck.claims.filter((s) => !s.months);
    return dealt(always, n, always.length, "spare");
  });
  const trios = turn(deck.trios, "trio");
  const newTrio = fresh?.trios.find((s) => isNew(s, met, day));
  if (newTrio && trios.length) trios[0] = newTrio;
  return routed({
    // The week's news opens the flight; the rest get harder.
    claim: [...claims.filter((s) => s.fresh).sort(byLevel), ...claims.filter((s) => !s.fresh).sort(byLevel)],
    trio: trios,
    warp: turn(deck.warps, "warp"),
    boss: turn(deck.bosses, "boss"),
  });
}

/** How many days' flights, today's included, a free flight and a Rush stay clear of, so they never spoil them. */
export const AHEAD = 7;

/** What the week's news may have become by a later day: none of it, or all a flight can take, true or not. */
const NEWS_BY_THEN = [null, true, false].map((troo) => {
  if (troo === null) return null;
  const story = { emoji: "", punch: "", story: "", topic: "culture", level: 1, fresh: true, source: { name: "", url: "" } } as const;
  return {
    claims: Array.from({ length: FRESH_CLAIMS }, (_, i): Claim => ({ ...story, kind: "claim", id: `news-${i}`, say: "", troo })),
    trios: [{ ...story, kind: "trio", id: "news-trio", title: "", says: [], trick: "madeup" } satisfies Trio],
  };
});

/**
 * Which of the next days' flights is sure to have a story, after today's; null when none is. The first
 * claims and the first trio of a day may yet give way to the week's news, so those aren't promised.
 */
export function fliesOn(deck: Deck, id: string, today: string, met: Record<string, Met | undefined> = {}): string | null {
  let day = today;
  for (let i = 1; i < AHEAD; i++) {
    day = dayAfter(day);
    const on = day;
    if (NEWS_BY_THEN.every((news) => dailyFlight(deck, on, news, met).some((s) => s.id === id))) return day;
  }
  return null;
}

/** The day whose flight comes after the one of `flown`: the next, or today's when that one was landed later. */
export const nextFlight = (flown: string, today: string) => (dayAfter(flown) < today ? today : dayAfter(flown));

/** The stories of today's flight and the ones coming up. */
export function comingUp(deck: Deck, day: string, met: Record<string, Met | undefined> = {}, days: number = AHEAD): Set<string> {
  const at = Date.parse(`${day}T12:00:00Z`);
  const each = Array.from({ length: days }, (_, i) => dailyFlight(deck, new Date(at + i * 86_400_000).toISOString().slice(0, 10), null, met));
  return new Set(each.flat().map((s) => s.id));
}

/**
 * `list` in the order to play it: stories you haven't met first, then ones you got wrong last time
 * or more often than not, then the rest, the longest ago first. Shuffled within each group.
 */
export function inPlayOrder<T extends { id: string }>(list: readonly T[], met: Record<string, Met | undefined>, rand: () => number): T[] {
  const group = (s: T) => {
    const m = met[s.id];
    return !m ? 0 : m.ok * 2 <= m.n ? 1 : 2;
  };
  const mixedUp = shuffled(list, rand);
  return mixedUp.sort((a, b) => group(a) - group(b) || (group(a) === 2 ? (met[a.id]!.last < met[b.id]!.last ? -1 : met[a.id]!.last > met[b.id]!.last ? 1 : 0) : 0));
}

/** Whether a story has a rematch coming on `day`: it fooled you on another day, every time so far. */
export const isRematch = (m: Met | undefined, day: string) => Boolean(m && m.ok === 0 && m.last < day);

/**
 * A free flight: the same stops as the day's, with stories you haven't met first. `avoid`: the ones
 * coming up in the days' flights (`comingUp`), so those are never spoiled. With `day`, it opens with a
 * rematch: the claim that fooled you longest ago and hasn't been won back. `find`: a story you're out
 * to find, which is on it whatever else is.
 */
export function freeFlight(deck: Deck, met: Record<string, Met | undefined>, month: number, rand: () => number, avoid: ReadonlySet<string> = new Set(), day?: string, find?: Story): Story[] {
  const aboard = <T extends Story>(list: T[], kind: StopKind): T[] => (find?.kind === kind ? [find as T, ...list.filter((s) => s.id !== find.id)].slice(0, Math.max(1, list.length)) : list);
  const pick = <T extends Story>(list: readonly T[], kind: StopKind): T[] => {
    const ok = list.filter((s) => inSeason(s, month) && !avoid.has(s.id));
    return inPlayOrder(ok.length >= need(kind) ? ok : list, met, rand).slice(0, need(kind));
  };
  const spare = () => inPlayOrder(deck.claims.filter((s) => inSeason(s, month) && !avoid.has(s.id)), met, rand);
  const [again] = find?.kind === "claim" ? [find] : day ? deck.claims.filter((s) => isRematch(met[s.id], day) && inSeason(s, month) && !avoid.has(s.id)).sort((a, b) => (met[a.id]!.last < met[b.id]!.last ? -1 : 1)) : [];
  const picked = pick(deck.claims, "claim");
  const claims = mixed(again ? [again, ...picked.filter((s) => s !== again)].slice(0, picked.length) : picked, spare).sort((a, b) => Number(b === again) - Number(a === again) || byLevel(a, b));
  return routed({ claim: claims, trio: aboard(pick(deck.trios, "trio"), "trio"), warp: aboard(pick(deck.warps, "warp"), "warp"), boss: aboard(pick(deck.bosses, "boss"), "boss") });
}

/** The claims for a Rush: short ones, the ones you haven't met first within each step up in difficulty. */
export function rushClaims(deck: Deck, met: Record<string, Met | undefined>, month: number, rand: () => number, longest = 82): Claim[] {
  const ok = inPlayOrder(deck.claims.filter((s) => s.say.length <= longest && inSeason(s, month)), met, rand);
  // A warm-up of easy ones, then a mix.
  const easy = ok.filter((s) => s.level === 1).slice(0, 3);
  return unstreaked([...easy, ...ok.filter((s) => !easy.includes(s))]);
}

/** Never more than three of the same answer in a row, where the list allows it. */
export function unstreaked(list: readonly Claim[], most = 3): Claim[] {
  const left = [...list];
  const out: Claim[] = [];
  while (left.length) {
    const tail = out.slice(-most);
    const same = tail.length === most && tail.every((s) => s.troo === tail[0]!.troo) ? tail[0]!.troo : null;
    const at = same === null ? 0 : left.findIndex((s) => s.troo !== same);
    out.push(left.splice(at < 0 ? 0 : at, 1)[0]!);
  }
  return out;
}
