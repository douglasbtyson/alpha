/**
 * Lie to the Table: Troolies for a room full of people and one phone (docs/troolies.md). Everybody
 * picks a hat. Whoever has the phone sees three things, one of them a lie, and reads all three out loud
 * with a straight face; the others hold up one, two or three fingers for the one they don't believe.
 * Then Oo burns the lie, whoever fell for it owns up, the true story is told, and the phone goes on.
 * No React Native imports, so it is unit-tested.
 */
import { inPlayOrder, inSeason, shuffled, spoils, type Picking } from "./flight";
import { inItsDays, lookOf, withLooks, type LookId } from "./looks";
import { MAX_KEPT, type Progress } from "./progress";
import { TOPICS } from "./tricks";
import type { Claim, Deck, Trio } from "./types";

/** Who's who at the table: one of Oo's looks, and what whoever picked it goes by. */
export interface Hat {
  id: LookId;
  name: string;
  /** Said without "the" in front: Santa. */
  bare?: boolean;
}

/** What there is to pick from. The season's own take the last ones' places in their days. */
const HATS: readonly Hat[] = [
  { id: "cap", name: "Pilot" },
  { id: "patch", name: "Pirate" },
  { id: "sleuth", name: "Detective" },
  { id: "nose", name: "Clown" },
  { id: "lashes", name: "Diva" },
  { id: "stache", name: "Mustache" },
  { id: "monocle", name: "Professor" },
  { id: "helmet", name: "Astronaut" },
  { id: "flames", name: "Hothead" },
  { id: "tall", name: "Top Hat" },
  { id: "beanie", name: "Propeller" },
  { id: "bait", name: "Angler" },
];
const SEASONAL: readonly Hat[] = [
  { id: "santa", name: "Santa", bare: true },
  { id: "party", name: "Party Hat" },
];

/** The hats there are on `day` ("2026-12-24"). */
export function hatsOn(day: string): Hat[] {
  const now = SEASONAL.filter((h) => inItsDays(lookOf(h.id), day));
  return [...now, ...HATS.slice(0, HATS.length - now.length)];
}

/** Someone in the middle of a sentence: "the Pirate". */
export const called = (h: Hat) => (h.bare ? h.name : `the ${h.name}`);
/** And at the start of one. */
export const Called = (h: Hat) => (h.bare ? h.name : `The ${h.name}`);

/** How many people it takes, and how many it's still fun with. */
export const PEOPLE = { least: 2, most: 8 };

/** How often everybody lies in one go: once around the table, or more when there are only a few of you. */
export const lapsFor = (people: number) => (people <= 2 ? 3 : people === 3 ? 2 : 1);

/** How Oo wants it read: one for each turn, so there's something to play and not just to read. */
export const DIRECTIONS: readonly string[] = [
  "Read them like a movie trailer.",
  "Read them like the evening news.",
  "Read them like a bedtime story.",
  "Read them like a wedding toast.",
  "Read them like a sports announcer.",
  "Read them like you’re selling a car.",
  "Look shocked by every single one.",
  "Whisper one. Don’t say why.",
  "Shake your head slowly after each.",
  "Say “I looked it up” after each.",
  "Act like you were there for all three.",
  "Stare at one person the whole time.",
  "Laugh at one. Any one.",
  "Look a little hurt if they doubt you.",
  "Raise one eyebrow. Keep it there.",
  "Read them like royal announcements.",
  "Nod wisely after each one.",
  "Pause for much too long before one.",
];

/** One turn: who lies, what they read, whose stories those are, and how they're to read them. */
export interface Turn {
  liar: number;
  story: Trio;
  claims: readonly Claim[];
  how: string;
}

/**
 * The turns of one go around the table: `laps` times each of `people`, in the order they sit. Each is
 * three things about one topic, put together from Troo or Lies you haven't met (`how`): two that are
 * troo and a lie that takes some spotting. `told`: what the table has already had.
 */
export function dealTable(deck: Deck, people: number, laps: number, how: Picking, told: ReadonlySet<string> = new Set()): Turn[] {
  const { met, month, rand, soon } = how;
  const all = deck.claims.filter((s) => inSeason(s, month));
  const free = all.filter((s) => !spoils(s, soon) && !told.has(s.id));
  const left = inPlayOrder(free.length >= people * laps * 6 ? free : all.filter((s) => !told.has(s.id)), how);
  const lines = shuffled(DIRECTIONS, rand);
  const turns: Turn[] = [];
  let last: string | null = null;
  const unmet = (s: Claim) => !met[s.id];
  for (let i = 0; i < people * laps; i++) {
    const truths = (lie: Claim) => left.filter((s) => s.troo && s.topic === lie.topic);
    const ways: ((lie: Claim) => boolean)[] = [
      (s) => unmet(s) && s.level > 1 && s.topic !== last && truths(s).filter(unmet).length >= 2,
      (s) => unmet(s) && s.topic !== last && truths(s).filter(unmet).length >= 2,
      (s) => s.topic !== last && truths(s).length >= 2,
      (s) => truths(s).length >= 2,
      () => true,
    ];
    const lies = left.filter((s) => !s.troo);
    const lie = ways.map((way) => lies.find(way)).find(Boolean);
    if (!lie) break;
    // The two that sound least likely: a truth everyone knows would give the lie away.
    const about = truths(lie);
    const pool = about.length >= 2 ? about : left.filter((s) => s.troo);
    const fresh = pool.filter(unmet);
    const from = (fresh.length >= 2 ? fresh : pool).slice(0, 5);
    const two = from.sort((a, b) => b.level - a.level).slice(0, 2);
    if (two.length < 2) break;
    const claims = shuffled([lie, ...two], rand);
    for (const c of claims) left.splice(left.indexOf(c), 1);
    turns.push({ liar: i % people, story: asTrio(lie, claims), claims, how: lines[i % lines.length]! });
    last = lie.topic;
  }
  return turns;
}

/** Three claims told as one story: the lie's, with the two truths' own punch lines beside them. It goes by the lie's id, so its picture is found. */
function asTrio(lie: Claim, claims: readonly Claim[]): Trio {
  return {
    kind: "trio",
    id: lie.id,
    emoji: lie.emoji,
    ...(lie.wide ? { wide: lie.wide } : {}),
    topic: lie.topic,
    trick: lie.trick!,
    level: lie.level,
    title: TOPICS[lie.topic].name,
    says: claims.map((c) => (c === lie ? { text: c.say, lie: true } : { text: c.say, note: c.punch })),
    punch: lie.punch,
    story: lie.story,
    source: lie.source,
  };
}

/** A turn, told: who lied, and who fell for it. */
export interface Told {
  liar: number;
  fell: readonly number[];
}

/** How each of `people` has done: how many they've fooled, and how often they fell for one. */
export function standings(people: number, told: readonly Told[]): { fooled: number; fell: number }[] {
  return Array.from({ length: people }, (_, i) => ({
    fooled: told.filter((t) => t.liar === i).reduce((n, t) => n + t.fell.length, 0),
    fell: told.filter((t) => t.fell.includes(i)).length,
  }));
}

/** Who gets the crown for the best liar (nobody, when nobody was fooled), and who was hardest to fool: more than one of each, when they're level. */
export function crowns(people: number, told: readonly Told[]): { liars: number[]; sharp: number[] } {
  const all = standings(people, told);
  const most = Math.max(0, ...all.map((s) => s.fooled));
  const least = Math.min(...all.map((s) => s.fell));
  const who = (is: (s: { fooled: number; fell: number }) => boolean) => all.flatMap((s, i) => (is(s) ? [i] : []));
  return { liars: most ? who((s) => s.fooled === most) : [], sharp: who((s) => s.fell === least) };
}

/** What the table was told counts as uncovered: those stories are in My Sky from now on, and no flight brings them soon. */
export function withHeard(p: Progress, claims: readonly Claim[], day: string): Progress {
  const met = { ...p.met };
  for (const c of claims) met[c.id] = { ...(met[c.id] ?? { n: 1, ok: 1 }), last: day };
  const kept = [...p.kept, ...claims.filter((c) => c.fresh && !p.kept.some((s) => s.id === c.id))].slice(-MAX_KEPT);
  return withLooks({ ...p, met, kept }, day);
}
