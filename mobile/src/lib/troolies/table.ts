/**
 * Lie to the Table: Troolies for a room full of people and one phone (docs/troolies.md). Everybody
 * picks a hat. Whoever has the phone reads three things out loud, one of them a lie, and does what Oo
 * dares them to; the others hold up one, two or three fingers for the one they don't believe. From the
 * second turn on there may be no lie at all, and then it's a fist. Oo burns the lie, whoever fell for it
 * owns up, the true story is told, and the phone goes on. The last lap has no script: everybody lies
 * about themselves, for double. No React Native imports, so it is unit-tested.
 */
import { inPlayOrder, inSeason, shuffled, spoils, type Picking } from "./flight";
import { inItsDays, lookOf, withLooks, type LookId } from "./looks";
import { MAX_KEPT, type Progress } from "./progress";
import type { Claim, Deck } from "./types";

/** Who's who at the table: one of Oo's looks, and what whoever picked it goes by. */
export interface Hat {
  id: LookId;
  name: string;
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
/** (Santa's hat makes an elf of you: nobody gets to call Santa a liar with a nine-year-old at the table.) */
const SEASONAL: readonly Hat[] = [
  { id: "santa", name: "Elf" },
  { id: "party", name: "Party Hat" },
];

/** The hats there are on `day` ("2026-12-24"). */
export function hatsOn(day: string): Hat[] {
  const now = SEASONAL.filter((h) => inItsDays(lookOf(h.id), day));
  return [...now, ...HATS.slice(0, HATS.length - now.length)];
}

/** Someone in the middle of a sentence: "the Pirate". */
export const called = (h: Hat) => `the ${h.name}`;
/** And at the start of one. */
export const Called = (h: Hat) => `The ${h.name}`;

/** How many people it takes, and how many it's still fun with. */
export const PEOPLE = { least: 2, most: 8 };

/** How often everybody reads in one go, before the last lap: it's better to end early and go again. */
export const lapsFor = (people: number) => (people <= 2 ? 2 : 1);

/**
 * What Oo dares whoever has the phone to do as they read. Nobody else knows until the lie has burned;
 * then the table says whether they did it, for a point. Things to do with your face and hands come
 * first, since anyone can: a voice takes more nerve, so that's for swapping to.
 */
export const DARES: readonly string[] = [
  "Nod wisely after each one.",
  "Raise one eyebrow. Keep it there.",
  "Stare at one person the whole time.",
  "Shake your head slowly after each.",
  "Pause for much too long before one.",
  "Look at the ceiling for number\u00a02.",
  "Whisper one. Don’t say why.",
  "Say “I looked it up” after each.",
  "Act like you were there for all three.",
  "Look hurt if they doubt you.",
  "Scratch your nose at number\u00a03.",
  "Sigh deeply before one.",
  "Say “true story” after each one.",
  "Look shocked by every single one.",
  "Wink at somebody after number\u00a01.",
  "Read one of them twice.",
  "Cross your arms for number\u00a01.",
  "Say one of them much too fast.",
  "Laugh at one. Any one.",
  "Lean in close for number\u00a03.",
];
/** The ones that take a voice. */
export const VOICES: readonly string[] = [
  "Read them like a movie trailer.",
  "Read them like the evening news.",
  "Read them like a bedtime story.",
  "Read them like a wedding toast.",
  "Read them like a sports announcer.",
  "Read them like you’re selling a car.",
  "Read them like royal announcements.",
  "Read them like a tired robot.",
  "Read them like a ghost.",
  "Read them like a proud grandparent.",
];

/** What's on one of the three cards. */
export interface Item {
  text: string;
  emoji: string;
  /** How much wider than it is its emoji is drawn, as on a story. */
  wide?: number;
}

/** What there is to tell about yourself on the last lap: things anyone from nine to ninety has an answer to, and could make one up for. */
export const ABOUT_YOU: readonly Item[] = [
  { emoji: "🍽️", text: "The worst thing you ever ate" },
  { emoji: "🏆", text: "Something you won" },
  { emoji: "💥", text: "Something you broke" },
  { emoji: "🐾", text: "A run-in with an animal" },
  { emoji: "🌟", text: "Somebody famous you met" },
  { emoji: "🧭", text: "A time you got lost" },
  { emoji: "😱", text: "Something you’re scared of" },
  { emoji: "🎁", text: "The best present you ever got" },
  { emoji: "🙈", text: "A time you got in trouble" },
  { emoji: "🤸", text: "Something only you can do" },
  { emoji: "🤯", text: "Something you believed too long" },
  { emoji: "🩹", text: "A time you got hurt" },
  { emoji: "🏫", text: "Something you did at school" },
  { emoji: "🌍", text: "The farthest you’ve ever been" },
  { emoji: "😳", text: "Your most embarrassing moment" },
  { emoji: "🎤", text: "A song you know by heart" },
  { emoji: "📛", text: "A nickname you used to have" },
  { emoji: "🧹", text: "The strangest job you had to do" },
  { emoji: "😇", text: "Something you got away with" },
  { emoji: "🍿", text: "A movie you’ve seen too often" },
  { emoji: "👻", text: "The spookiest thing you ever saw" },
  { emoji: "🧪", text: "An idea of yours that went wrong" },
  { emoji: "💤", text: "Something you did in your sleep" },
  { emoji: "📞", text: "The strangest call you ever got" },
  { emoji: "🧦", text: "The oddest thing in your room" },
  { emoji: "🥇", text: "Something you’re the best at" },
  { emoji: "🤫", text: "Something nobody here knows" },
  { emoji: "🧳", text: "Something you left behind" },
  { emoji: "🍀", text: "The luckiest you ever got" },
  { emoji: "🧁", text: "What you’d eat every day" },
];

/** One turn: who has the phone, what's on the three cards, and which of them is the lie. */
export interface Turn {
  liar: number;
  items: readonly Item[];
  /** The lie's place. Null when there's none: all three are troo, and a fist is right. On the last lap it's up to whoever has the phone. */
  lie: number | null;
  /** The stories on the cards. None on the last lap. */
  claims: readonly Claim[];
  /** What Oo dares them to do: the first of these, or one of the others in its place. */
  dares: readonly string[];
  /** The last lap: about yourself, with no script, for double. */
  own?: boolean;
}

/** How likely a statement sounds to people who've never looked it up (0 to 100), and how much a mixed table enjoys it (1 to 5). For this week's stories, which nobody has judged, it goes by how many it fools. */
export const soundsLike = (c: Claim) => c.sounds ?? (c.troo ? [65, 42, 22] : [24, 46, 70])[c.level - 1]!;
export const funOf = (c: Claim) => c.fun ?? 3;

/** From the second turn on, how often there's no lie at all. */
export const HONEST = 0.25;

/** What a set of three is judged by, the less the better: see `weigh`. */
const COST = { place: 420, met: 340, sameTopic: 160, fun: 34, silly: 220, luck: 90, doubt: 14 };

/**
 * Where the lie stands among the three by how likely it sounds: 0 when it's the likeliest, 2 when it's
 * the least likely, and somewhere between when they're close.
 */
export const placeOf = (lie: Claim, truths: readonly Claim[]) => truths.reduce((n, t) => n + Math.max(0, Math.min(1, (soundsLike(t) - soundsLike(lie)) / 14 + 0.5)), 0);

/**
 * The turns of one go around the table: `laps` times each of `people`, in the order they sit. Each is
 * three things about one topic. By how they sound, the lie is the likeliest of the three as often as
 * it's the least likely one or the one between: people who found out that it's always the
 * boring one never missed again. The first turn has the silliest there are, and always a lie; after
 * that, now and then there's none. `told`: what the table has already had.
 */
export function dealTable(deck: Deck, people: number, laps: number, how: Picking, told: ReadonlySet<string> = new Set()): Turn[] {
  const { met, month, rand, soon } = how;
  const all = deck.claims.filter((s) => inSeason(s, month) && !told.has(s.id));
  const free = all.filter((s) => !spoils(s, soon));
  let left = inPlayOrder(free.length >= people * laps * 6 ? free : all, how);
  const luck = new Map(left.map((s) => [s.id, rand() * COST.luck]));
  const places = Array.from({ length: Math.ceil((people * laps) / 3) }, () => shuffled([0, 1, 2], rand)).flat();
  const acts = shuffled(DARES, rand);
  const voices = shuffled(VOICES, rand);
  const turns: Turn[] = [];
  let last: string | null = null;
  for (let i = 0; i < people * laps; i++) {
    const honest = i > 0 && rand() < HONEST;
    const each = (s: Claim) => (met[s.id] ? COST.met : 0) + (s.topic === last ? COST.sameTopic : 0) + luck.get(s.id)! - funOf(s) * COST.fun * (i ? 1 : 2.5);
    const truths = left.filter((s) => s.troo).map((s) => ({ s, cost: each(s) }));
    const lies = left.filter((s) => !s.troo).map((s) => ({ s, cost: each(s) + (soundsLike(s) < 15 ? COST.silly : 0) }));
    let best: { three: Claim[]; cost: number } | null = null;
    const take = (three: Claim[], cost: number) => {
      if (!best || cost < best.cost) best = { three, cost };
    };
    for (const sameTopic of [true, false]) {
      if (best) break;
      for (let a = 0; a < truths.length; a++)
        for (let b = a + 1; b < truths.length; b++) {
          const [x, y] = [truths[a]!, truths[b]!];
          if (sameTopic && x.s.topic !== y.s.topic) continue;
          if (honest) {
            for (let c = b + 1; c < truths.length; c++) {
              const z = truths[c]!;
              if (sameTopic && z.s.topic !== x.s.topic) continue;
              // At least one that's hard to believe, or nobody would put up a finger.
              const odd = Math.min(soundsLike(x.s), soundsLike(y.s), soundsLike(z.s));
              take([x.s, y.s, z.s], x.cost + y.cost + z.cost + Math.max(0, odd - 30) * COST.doubt);
            }
          } else
            for (const z of lies) {
              if (sameTopic && z.s.topic !== x.s.topic) continue;
              take([z.s, x.s, y.s], x.cost + y.cost + z.cost + Math.abs(placeOf(z.s, [x.s, y.s]) - places[i]!) * COST.place);
            }
        }
    }
    const found = best as { three: Claim[] } | null;
    if (!found) break;
    const claims = shuffled(found.three, rand);
    left = left.filter((s) => !claims.includes(s));
    turns.push(turnOf(i % people, claims, [acts[(i * 2) % acts.length]!, voices[i % voices.length]!, acts[(i * 2 + 1) % acts.length]!]));
    last = claims[0]!.topic;
  }
  return turns;
}

function turnOf(liar: number, claims: readonly Claim[], dares: readonly string[]): Turn {
  const lie = claims.findIndex((c) => !c.troo);
  return { liar, claims, lie: lie < 0 ? null : lie, dares, items: claims.map((c) => ({ text: c.say, emoji: c.emoji, ...(c.wide ? { wide: c.wide } : {}) })) };
}

/** The last lap: three things about yourself for everybody, no two alike. */
export function lastLap(people: number, rand: () => number): Turn[] {
  const all = shuffled(ABOUT_YOU, rand);
  return Array.from({ length: people }, (_, i) => ({ liar: i, items: all.slice(i * 3, i * 3 + 3), lie: null, claims: [], dares: [], own: true }));
}

/**
 * Where Oo's beams go before they burn anything: along all three, back over one that's troo, and to the
 * lie. With no lie they look just the same, so nobody knows until the end.
 */
export function sweep(lie: number | null): number[] {
  const end = lie ?? 0;
  return [0, 1, 2, end === 1 ? 0 : 1, end];
}

/** The story that's told once a turn is over: the lie's, or when there was none, that of the one that was hardest to believe. */
export const toldBy = (t: Turn): Claim => (t.lie === null ? [...t.claims].sort((a, b) => soundsLike(a) - soundsLike(b))[0]! : t.claims[t.lie]!);

/** A turn, told: who had the phone, who fell for it, whether they did what Oo dared them to, and whether it counts double. */
export interface Told {
  liar: number;
  fell: readonly number[];
  dared?: boolean;
  twice?: boolean;
}

/** How somebody has done. */
export interface Score {
  points: number;
  /** How many they've fooled, how often they weren't fooled, and how often they were. */
  fooled: number;
  caught: number;
  fell: number;
}

/**
 * How each of `people` has done. Whoever has the phone gets a point for everybody they fool, and one for
 * doing what they were dared to; everybody else gets one for not being fooled. So over a lap there's as
 * much in it for the ones who see through a lie as for the ones who tell it.
 */
export function scores(people: number, told: readonly Told[]): Score[] {
  return Array.from({ length: people }, (_, i) => {
    const s: Score = { points: 0, fooled: 0, caught: 0, fell: 0 };
    for (const t of told) {
      const each = t.twice ? 2 : 1;
      if (t.liar === i) {
        s.fooled += t.fell.length;
        s.points += t.fell.length * each + (t.dared ? 1 : 0);
      } else if (t.fell.includes(i)) s.fell += 1;
      else {
        s.caught += 1;
        s.points += each;
      }
    }
    return s;
  });
}

/** Who gets the crown: the most points, and when they're level, the better liar. More than one only when that's level too. */
export function crowned(all: readonly Score[]): number[] {
  const worth = (s: Score) => s.points * 1000 + s.fooled;
  const top = Math.max(...all.map(worth));
  return all.flatMap((s, i) => (worth(s) === top ? [i] : []));
}

/** Who else gets a mention, when there are enough of you for it to say something: whoever fooled the most, and whoever fell for the most. One each, or none. */
export function mentions(all: readonly Score[]): { liar: number | null; trusting: number | null } {
  const only = (of: (s: Score) => number) => {
    const most = Math.max(...all.map(of));
    const who = all.flatMap((s, i) => (of(s) === most ? [i] : []));
    return all.length > 2 && most > 1 && who.length === 1 ? who[0]! : null;
  };
  return { liar: only((s) => s.fooled), trusting: only((s) => s.fell) };
}

/** What the table was told counts as uncovered, neither right nor wrong: those stories are in My Sky from now on, and no flight brings them soon. */
export function withHeard(p: Progress, claims: readonly Claim[], day: string): Progress {
  const met = { ...p.met };
  for (const c of claims) met[c.id] = { ...(met[c.id] ?? { n: 0, ok: 0 }), last: day };
  const kept = [...p.kept, ...claims.filter((c) => c.fresh && !p.kept.some((s) => s.id === c.id))].slice(-MAX_KEPT);
  return withLooks({ ...p, met, kept }, day);
}
