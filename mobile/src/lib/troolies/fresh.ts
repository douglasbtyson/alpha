/**
 * This week's stories for Troolies, from your troonooz server (GET /api/troolies;
 * src/analysis/troolies.ts there): read carefully, since they were written on the fly, and put with
 * the built-in ones. The game never waits for them: without them, or without a server, it plays
 * with its own. No React Native imports, so it is unit-tested.
 */
import { storiesOf } from "./deck";
import { dayOf } from "./flight";
import { curly } from "./quotes";
import { TOPIC_IDS, TRICK_IDS } from "./tricks";
import type { Boss, BossStep, Claim, Deck, Story, Topic, Trick, Trio } from "./types";

/** This week's stories: statements, trios, and Big Ones, the newest of each first. */
export type Fresh = Pick<Deck, "claims" | "trios" | "bosses">;
export const NO_FRESH: Fresh = { claims: [], trios: [], bosses: [] };
export const anyFresh = (f: Fresh): boolean => f.claims.length + f.trios.length + f.bosses.length > 0;

/** How long the week's stories are played for (days), and how often the app asks for new ones (ms). */
export const FRESH = { days: 9, askMs: 3 * 3600_000, pollMs: 8000, polls: 40 } as const;

const text = (v: unknown, most: number): string | null => (typeof v === "string" && v.trim() && v.trim().length <= most ? v.trim() : null);
/** A line to read on screen, with a typesetter's quotes. */
const line = (v: unknown, most: number): string | null => {
  const s = text(v, most);
  return s && curly(s);
};
const one = <T extends string>(v: unknown, of: readonly T[]): T | null => (of.includes(v as T) ? (v as T) : null);
const level = (v: unknown): 1 | 2 | 3 => (v === 1 || v === 3 ? v : 2);

/** What every story needs to be told: missing any of it, the story is left out. `most`: how long it may be. */
function told(d: Record<string, unknown>, most = 220) {
  const src = d.source as Record<string, unknown> | undefined;
  const id = text(d.id, 60);
  const topic = one<Topic>(d.topic, TOPIC_IDS);
  const punch = line(d.punch, 60);
  const story = line(d.story, most);
  const name = line(src?.name, 40);
  const url = text(src?.url, 600);
  if (!id || !topic || !punch || !story || !name || !url || !/^https:\/\//.test(url)) return null;
  const props = (Array.isArray(d.props) ? d.props : []).map((p) => text(p, 12)).filter((p): p is string => p !== null);
  return { id, topic, punch, story, emoji: text(d.emoji, 12) ?? "🛰️", ...(props.length >= 2 ? { props: props.slice(0, 3) } : {}), source: { name, url }, fresh: true as const };
}

/** A Big One's question, with three answers that fit their buttons, or two, or null. */
function step(d: Record<string, unknown> | null): BossStep | null {
  const ask = line(d?.ask, 100);
  const because = line(d?.because, 140);
  const [a, b, c, ...more] = (Array.isArray(d?.options) ? d.options : []).map((o) => line(o, 36));
  const right = d?.right;
  if (!ask || !because || !a || !b || c === null || more.length || !(right === 0 || right === 1 || (right === 2 && c))) return null;
  return { ask, options: c ? [a, b, c] : [a, b], right, because };
}

/** The day a story was found, on this iPhone's calendar: as it was kept, or from when the server says it was. */
function foundOn(d: Record<string, unknown>): string | undefined {
  const day = text(d.found, 10);
  const at = Date.parse(String(d.added_at));
  return day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : Number.isNaN(at) ? undefined : dayOf(new Date(at));
}

/** The week's stories as the server sent them, or as they were kept. Anything that isn't a whole story is left out. */
export function parseFresh(data: unknown): Fresh {
  const d = (data && typeof data === "object" ? data : {}) as { claims?: unknown; trios?: unknown; bosses?: unknown };
  const each = <T>(list: unknown, read: (r: Record<string, unknown>) => T | null): T[] => (Array.isArray(list) ? list.map((r) => (r && typeof r === "object" ? read(r as Record<string, unknown>) : null)).filter((s): s is Awaited<T> & T => s !== null) : []);
  return {
    claims: each<Claim>(d.claims, (r) => {
      const base = told(r);
      const say = line(r.say, 110);
      if (!base || !say || typeof r.troo !== "boolean") return null;
      const trick = one<Trick>(r.trick, TRICK_IDS);
      return { ...base, kind: "claim", say, troo: r.troo, level: level(r.level), ...(trick && !r.troo ? { trick } : {}), ...(r.ours === true && !r.troo ? { ours: true } : {}) };
    }),
    trios: each<Trio>(d.trios, (r) => {
      const base = told(r);
      const title = line(r.title, 40);
      const said = (Array.isArray(r.says) ? r.says : []) as (Record<string, unknown> | null)[];
      const says = said.map((s) => ({ text: line(s?.text, 90), lie: s?.lie === true, note: s?.lie === true ? null : line(s?.note, 72) }));
      if (!base || !title || says.length !== 3 || says.some((s) => !s.text) || says.filter((s) => s.lie).length !== 1) return null;
      const setup = line(r.setup, 56);
      return { ...base, kind: "trio", title, ...(setup ? { setup } : {}), says: says.map((s) => ({ text: s.text!, ...(s.lie ? { lie: true } : {}), ...(s.note ? { note: s.note } : {}) })), trick: one<Trick>(r.trick, TRICK_IDS) ?? "madeup", ...(r.ours === true ? { ours: true } : {}), level: level(r.level) };
    }),
    bosses: each<Boss>(d.bosses, (r) => {
      const base = told(r, 280);
      const title = line(r.title, 40);
      const intro = line(r.intro, 145);
      const [one, two, three, ...more] = ((Array.isArray(r.steps) ? r.steps : []) as (Record<string, unknown> | null)[]).map(step);
      if (!base || !title || !intro || !one || !two || !three || more.length) return null;
      const found = foundOn(r);
      return { ...base, kind: "boss", title, intro, steps: [one, two, three], dare: { at: 0, ask: `${intro} ${one.ask}` }, ...(found ? { found } : {}) };
    }),
  };
}

const LITTLE = new Set("about after also another away because been before being could does down during each even ever every from have into just like made make many more most much never only other over really same some still such than that their them then there these they this those through under until very were what when where which while whose will with without would your".split(" "));

/** The words that say what a story is about: none of the little ones, and "crocodiles" the same as "crocodile". */
export function wordsOf(text: string): Set<string> {
  const all = text.toLowerCase().replace(/'s\b/g, "").replace(/[^a-z0-9\s]/g, " ").split(/\s+/);
  return new Set(all.filter((w) => (w.length > 3 || /\d/.test(w)) && !LITTLE.has(w)).map((w) => w.replace(/(?<=[a-z]{3})(es|s)$/, "")));
}

/** What a story's words are, worked out once for each: every one of the server's is held against every one the game comes with. */
const said = new WeakMap<Story, { asks: Set<string>; whole: Set<string> }>();
function sayings(s: Story): { asks: Set<string>; whole: Set<string> } {
  let w = said.get(s);
  if (!w) {
    w = { asks: wordsOf(asked(s)), whole: wordsOf(`${asked(s)} ${s.punch} ${s.story}`) };
    said.set(s, w);
  }
  return w;
}

const asked = (s: Story) => (s.kind === "trio" ? [s.title, ...s.says.map((x) => x.text)].join(" ") : s.kind === "boss" ? `${s.title} ${s.intro}` : s.kind === "tale" ? `${s.title} ${s.opens}` : s.say);

/**
 * Whether two stories are one: most of what the first asks about is in the second. The server's
 * stories are written without knowing what the game comes with, so one that tells a built-in story
 * again is left out.
 */
export function sameStory(a: Story, b: Story): boolean {
  const mine = sayings(a).asks;
  const theirs = sayings(b).whole;
  const shared = [...mine].filter((w) => theirs.has(w)).length;
  return shared >= 3 && shared >= mine.size * 0.6;
}

/** The week's stories without any that the game already tells, or that one of the week's Big Ones does. */
export function untold(deck: Deck, fresh: Fresh): Fresh {
  const told = storiesOf(deck);
  const isNew = (s: Story) => !told.some((t) => t.id === s.id || sameStory(s, t));
  const bosses = fresh.bosses.filter(isNew);
  const alone = (s: Story) => isNew(s) && !bosses.some((b) => sameStory(s, b));
  return { claims: fresh.claims.filter(alone), trios: fresh.trios.filter(alone), bosses };
}

/** Whether two lots of the week's stories are the same ones, so nothing is worked out again for them. */
export function sameFresh(a: Fresh, b: Fresh): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** The built-in stories with the week's, and the ones from earlier weeks you uncovered (`kept`), which stay in your sky; they aren't this week's anymore, and nothing says they are. */
export function withFresh(deck: Deck, fresh: Fresh, kept: readonly Story[] = []): Deck {
  const have = new Set([...deck.claims, ...deck.trios, ...deck.bosses].map((s) => s.id));
  const add = <T extends Story>(list: readonly T[]): T[] => list.filter((s) => !have.has(s.id) && (have.add(s.id), true));
  const claims = add(fresh.claims);
  const trios = add(fresh.trios);
  const bosses = add(fresh.bosses);
  const old = add(kept).map(({ fresh: _was, ...s }) => s as Story);
  return {
    ...deck,
    claims: [...deck.claims, ...claims, ...old.filter((s): s is Claim => s.kind === "claim")],
    trios: [...deck.trios, ...trios, ...old.filter((s): s is Trio => s.kind === "trio")],
    bosses: [...deck.bosses, ...bosses, ...old.filter((s): s is Boss => s.kind === "boss")],
  };
}
