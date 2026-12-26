import { describe, expect, it } from "vitest";
import { FISHY_FOR, planetOf, stopsOf } from "../src/lib/troolies/days";
import { BUILT_IN, flipped, idOf, storiesOf, storyOf, tellingOf, toldAs } from "../src/lib/troolies/deck";
import { FISH, POSTS, WRONG, aloud, asPost, bitsOf, emojiIn, fishyOnes, haulOf, isFree, namedAs, postsOf, sharedBy, sharesText } from "../src/lib/troolies/fishy";
import { AHEAD, FIRST_DAY, FISHY_FROM, TWISTED_FROM, answeredOn, comingUp, dailyFlight, dayAfter, daysBetween, firstFlight, fliesOn, freeFlight, gently, inPlayOrder, isRematch, known, routed, steered, withRematch, type Met } from "../src/lib/troolies/flight";
import { SCORE, answer, canAsk, canStar, fishyPoints, lockIn, startRun, stopDone, trickOf } from "../src/lib/troolies/game";
import { layoutFor, lineWidth, linesAt, saidIn } from "../src/lib/troolies/layout";
import { LINES } from "../src/lib/troolies/lines";
import { boxOf, spotOf, unitOf } from "../src/lib/troolies/picture";
import { EMPTY, afterStop, gridOf, readProgress, resumed, withOpen } from "../src/lib/troolies/progress";
import { answerText, askText, dareOf } from "../src/lib/troolies/share";
import type { Drawn, Fishy, Story } from "../src/lib/troolies/types";
import { seeded } from "../src/lib/stars";

const posts = postsOf(BUILT_IN);
const find = (id: string) => storyOf(BUILT_IN, id);
const isPost = (s: Story): s is Fishy => s.kind === "fishy";
const moon = posts.find((s) => s.id === "second-moon")!;
/** Every bit of every post, with the kind of thing it is. */
const kindOf = (b: ReturnType<typeof bitsOf>[number], i: number, p: Fishy["post"]) => (i < 4 ? ["who", "when", "open", "push"][i]! : "is" in b ? (b.as ?? "emoji") : p.link ? "link" : "reply");
const all = posts.flatMap((s) => bitsOf(s.post).map((b, i) => ({ s, b, i, kind: kindOf(b, i, s.post) })));
const tappable = all.filter((x) => !isFree(x.b));

/** Somebody who flies every day's flight, as the game keeps it. */
function flyDaily(days: number) {
  const met: Record<string, Met> = {};
  const out: { day: string; flight: Story[]; before: Record<string, Met> }[] = [];
  for (let i = 0, day = FIRST_DAY; i < days; i++, day = dayAfter(day)) {
    const flight = known(dailyFlight(BUILT_IN, day, null, met), i);
    out.push({ day, flight, before: { ...met } });
    for (const s of flight) met[s.id] = { n: (met[s.id]?.n ?? 0) + 1, ok: 1, last: day, ...(isPost(s) ? { post: day } : met[s.id]?.post ? { post: met[s.id]!.post } : {}) };
  }
  return out;
}
const flown = flyDaily(120);

describe("a made-up post", () => {
  it("spreads a rumor that's in the deck as a lie, told there and here in the same words", () => {
    expect(posts).toHaveLength(Object.keys(POSTS).length);
    expect(posts.length).toBeGreaterThanOrEqual(32);
    for (const s of posts) {
      const claim = BUILT_IN.claims.find((c) => c.id === s.id)!;
      expect(claim.troo, s.id).toBe(false);
      // (Never one the game itself made up: the card says "The rumor isn't.")
      expect(claim.ours, s.id).toBeUndefined();
      // One that's told as a Fix the Fib, or that has its season, isn't also one of these.
      expect(claim.fib, s.id).toBeUndefined();
      expect(claim.months, s.id).toBeUndefined();
      expect(s).toMatchObject({ kind: "fishy", say: claim.say, story: claim.story, punch: claim.punch, source: claim.source, topic: claim.topic, level: claim.level, trick: claim.trick });
      expect(s.of).toBe(claim);
      for (const own of ["troo", "sounds", "fun", "flip", "ours", "fib"]) expect(s, s.id).not.toHaveProperty(own);
      expect(asPost(flipped(claim))!.of).toBe(claim);
      expect(trickOf(s)).toBe(claim.trick);
    }
    expect(asPost(BUILT_IN.claims.find((s) => s.troo)!)).toBeNull();
  });

  it("has three bits that give it away, and more that are fine", () => {
    expect([FISH, WRONG]).toEqual([3, 3]);
    for (const s of posts) {
      expect(fishyOnes(s.post), s.id).toHaveLength(FISH);
      const can = bitsOf(s.post).filter((b) => !isFree(b));
      expect(can.length, s.id).toBeGreaterThanOrEqual(8);
      expect(can.length, s.id).toBeLessThanOrEqual(10);
      // One link or one comment under it, never both.
      expect(Boolean(s.post.link), s.id).toBe(!s.post.reply);
      // What the rumor's about costs nothing to tap, and never gives anything away.
      for (const b of bitsOf(s.post)) if (isFree(b)) expect(b.fishy, `${s.id} ${b.text}`).toBeUndefined();
    }
  });

  it("can't be seen through by always tapping the same kind of thing", () => {
    const share = (kind: string) => {
      const of = tappable.filter((x) => x.kind === kind);
      return { of: of.length, fishy: of.filter((x) => x.b.fishy).length / of.length };
    };
    for (const kind of new Set(tappable.map((x) => x.kind))) {
      const { of, fishy } = share(kind);
      // (But for a link: under a post like these, that's always worth a second look.)
      if (of > 3) expect(fishy, `${kind}: ${of}`).toBeLessThan(0.82);
    }
    expect(share("print").fishy).toBeLessThan(0.6);
    // And no kind is always fine, either.
    for (const kind of ["who", "when", "open", "push", "emoji", "reply"]) expect(share(kind).fishy, kind).toBeGreaterThan(0);
    // Not all three in its picture, and not all three out of it.
    const inPicture = posts.map((s) => fishyOnes(s.post).filter((i) => "is" in bitsOf(s.post)[i]!).length);
    expect(new Set(inPicture)).toEqual(new Set([0, 1, 2, 3].filter((n) => inPicture.includes(n))));
    expect(inPicture.filter((n) => n === 1 || n === 2).length).toBeGreaterThan(posts.length * 0.75);
  });

  it("comes from nobody real: no name, link or number on it could be anybody's", () => {
    for (const { post, id } of posts) {
      // (No app allows a ~ in a name, and no website's ending has a hyphen.)
      if (post.who.at.startsWith("@")) expect(post.who.at, id).toMatch(/^@[a-z0-9]+(~[a-z0-9]+)+$/);
      else expect(post.who.at, id).toMatch(/^(joined \d+ minutes ago|Unknown number)$/);
      if (post.link) expect(post.link.text.split(".").pop(), id).toMatch(/-/);
      if (/\d{3}/.test(post.who.text)) expect(post.who.text, id).toMatch(/^\+00 555 01\d\d$/);
      expect(JSON.stringify(post), id).not.toMatch(/https?:|www\.|\.com\b/);
    }
  });

  it("has a word from Oo on everything, never the same twice, that fits next to it", () => {
    const seen = new Set<string>();
    const small = layoutFor({ w: 320, h: 568, top: 20, bottom: 0 });
    // (As the screen has it: next to Oo, on the narrowest iPhone.)
    const room = small.cw - 26 - 13 - 34 * 1.8 - 26;
    for (const { s, b, i } of tappable) {
      expect(b.oo.length, `${s.id} ${i}`).toBeGreaterThan(3);
      expect(b.oo.length, b.oo).toBeLessThanOrEqual(47);
      expect(seen.has(b.oo), b.oo).toBe(false);
      seen.add(b.oo);
      const said = saidIn(b.oo, room, 38, [15, 14.5, 14, 13.5, 13, 12.5, 12]);
      expect(said.size, b.oo).toBeGreaterThan(12);
      // Two lines at most, however it's broken.
      const lines = said.text.split("\n").reduce((n, line) => n + linesAt(line, room, said.size), 0);
      expect(lines * said.size * 1.24, said.text).toBeLessThanOrEqual(38);
    }
    for (const { s, b } of all) {
      expect(`${b.text}${b.oo}`, s.id).not.toMatch(/['"]|—|viral|scoop/i);
      if ("is" in b) expect(b.is.length, `${s.id} ${b.text}`).toBeGreaterThan(3);
    }
    for (const s of posts) expect(`${s.post.rumor}${s.post.likes}`, s.id).not.toMatch(/['"]|—|viral|scoop/i);
  });

  it("has VoiceOver say what there is to see, and not what's wrong with it", () => {
    const drawn = posts.flatMap((s) => s.post.drawn.filter((d) => !isFree(d)));
    for (const d of drawn) expect(aloud(d), d.is).not.toMatch(/\b(six|same|twice|wrong|fake|fishy|too)\b|ten-story/i);
    // A word spelled out letter by letter may well be spelled right.
    const spelled = drawn.filter((d) => /\b[A-Z](-[A-Z]){2,}\b/.test(aloud(d)));
    expect(spelled.length).toBeGreaterThan(8);
    expect(spelled.filter((d) => d.fishy).length / spelled.length).toBeLessThan(0.7);
    for (const s of posts) expect(aloud(s.post.who), s.id).not.toContain("~");
  });

  it("fits on one line each, but for the rumor", () => {
    for (const { post, id } of posts) {
      expect(post.who.text.length, id).toBeLessThanOrEqual(20);
      expect(post.open.text.length, id).toBeLessThanOrEqual(39);
      expect(post.push.text.length, id).toBeLessThanOrEqual(38);
      expect(post.rumor.length, id).toBeLessThanOrEqual(66);
      const under = post.link ? `🔗 ${post.link.text}` : `${post.reply!.by}  ${post.reply!.text}`;
      // (On the narrowest iPhone, at 11.5 points at the least.)
      expect(lineWidth(under) * 11.5, under).toBeLessThanOrEqual(320 - 24 - 22 - 24 + 12);
      expect(post.likes, id).toMatch(/^(\d+(\.\d)?[KM])?$/);
    }
  });
});

describe("its picture", () => {
  const sizes = [[268, 84], [268, 120], [268, 176], [330, 219], [352, 239], [400, 272]] as const;
  const placed = (s: Fishy, w: number, h: number) =>
    s.post.drawn.map((d) => {
      const box = boxOf(d, unitOf(w, h));
      return { d, ...spotOf(d, box, w, h), ...box };
    });

  it("has everything whole and inside it, whatever its size", () => {
    for (const s of posts)
      for (const [w, h] of sizes)
        for (const x of placed(s, w, h)) {
          const at = `${s.id} ${x.d.text} ${w}×${h}`;
          expect(x.left, at).toBeGreaterThanOrEqual(0);
          expect(x.top, at).toBeGreaterThanOrEqual(0);
          expect(x.left + x.w, at).toBeLessThanOrEqual(w);
          expect(x.top + x.h, at).toBeLessThanOrEqual(h + 0.5);
          if (x.d.as === "print" || x.d.as === "sign") expect(x.letter, at).toBeGreaterThanOrEqual(9.5);
        }
  });

  it("has nothing hiding what's behind it: nearly all of each thing is its own", () => {
    // (On an iPhone a tap reaches a little beyond the thing: `hitSlop` in FishyRound.tsx.)
    const REACH = 7;
    const over = [0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9].flatMap((x) => [0.2, 0.5, 0.8].map((y) => [x, y] as const));
    for (const s of posts)
      for (const [w, h] of sizes.slice(1)) {
        const things = placed(s, w, h);
        things.forEach((a, i) => {
          if (isFree(a.d)) return;
          // (What comes later is drawn on top, and has the tap.)
          const lost = over.filter(([px, py]) => {
            const [x, y] = [a.left + a.w * px, a.top + a.h * py];
            return things.slice(i + 1).some((b) => x > b.left - REACH && x < b.left + b.w + REACH && y > b.top - REACH && y < b.top + b.h + REACH);
          });
          expect(lost.length / over.length, `${s.id} ${w}×${h}: ${a.d.text}`).toBeLessThanOrEqual(0.2);
        });
      }
  });

  it("goes by whole emoji", () => {
    expect(emojiIn("🐇🐇")).toEqual(["🐇", "🐇"]);
    expect(emojiIn("🧔👩‍🦰🧔")).toEqual(["🧔", "👩‍🦰", "🧔"]);
    expect(emojiIn("🐻‍❄️")).toEqual(["🐻‍❄️"]);
    // Three in a row take more room than one.
    const one: Drawn = { text: "🧔", is: "a man", x: 0.5, y: 0.5, size: 0.4, oo: "" };
    expect(boxOf({ ...one, text: "🧔👩‍🦰🧔" }, 200).w).toBeCloseTo(boxOf(one, 200).w * 2.48);
  });
});

describe("tapping it", () => {
  const bits = bitsOf(moon.post);
  const fishy = fishyOnes(moon.post);
  const fine = bits.flatMap((b, i) => (b.fishy || isFree(b) ? [] : [i]));
  const post = posts.find((s) => bitsOf(s.post).some(isFree))!.post;
  const free = bitsOf(post).findIndex(isFree);

  it("is over once all three are caught, or after three that were fine", () => {
    expect(haulOf(moon.post, [])).toEqual({ caught: [], wrong: [], over: null });
    expect(haulOf(moon.post, fishy)).toEqual({ caught: fishy, wrong: [], over: "caught" });
    expect(haulOf(moon.post, [fine[0]!, fishy[0]!, fine[1]!, fishy[2]!, fishy[1]!])).toEqual({ caught: [fishy[0], fishy[2], fishy[1]], wrong: [fine[0], fine[1]], over: "caught" });
    expect(haulOf(moon.post, [fishy[0]!, ...fine.slice(0, 3)])).toMatchObject({ caught: [fishy[0]], over: "away" });
    // Nothing counts after that.
    expect(haulOf(moon.post, [...fine.slice(0, 3), ...fishy])).toMatchObject({ caught: [], over: "away" });
    expect(haulOf(moon.post, [...fishy, fine[0]!])).toMatchObject({ wrong: [], over: "caught" });
  });

  it("counts a tap once, and one on the rumor not at all", () => {
    expect(haulOf(moon.post, [fine[0]!, fine[0]!, fine[0]!, fishy[0]!, fishy[0]!])).toEqual({ caught: [fishy[0]], wrong: [fine[0]], over: null });
    expect(haulOf(post, [free, free, free])).toEqual({ caught: [], wrong: [], over: null });
    expect(haulOf(moon.post, [99, -1])).toEqual({ caught: [], wrong: [], over: null });
  });

  it("pays less for each wrong tap, and spreads further", () => {
    expect([0, 1, 2].map(fishyPoints)).toEqual([200, 150, 100]);
    expect(SCORE.fishy).toBe(200);
    for (const { id } of posts) {
      const n = [0, 1, 2, 3].map((w) => sharedBy(id, w));
      expect(n[0], id).toBeGreaterThanOrEqual(811);
      expect(n[0], id).toBeLessThan(1700);
      for (let i = 1; i < 4; i++) expect(n[i]! / n[i - 1]!, id).toBeGreaterThan(20);
    }
    expect([906, 33522, 1_000_000, 1_276_554, 47_438_426].map(sharesText)).toEqual(["906", "33,522", "1 million", "1.3 million", "47 million"]);
  });

  it("names each bit as it looked", () => {
    expect(fishy.map((i) => namedAs(bits[i]!))).toEqual(["“N4SA Official, @n4sa~official”", "🍪", "“name-your-moon.only-49-dollars”"]);
    const names = posts.flatMap((s) => fishyOnes(s.post).map((i) => namedAs(bitsOf(s.post)[i]!)));
    expect(names).toContain("A hand waving, with six fingers");
    expect(names).toContain("“DO NOT TUOCH”");
    for (const n of names) expect(n.length, n).toBeLessThanOrEqual(68);
  });
});

describe("where a Smells Fishy flies", () => {
  it("is on Tuesdays and Thursdays, in the seat of a Troo or Lie that it keeps with it, from somebody's third flight on", () => {
    expect(FISHY_FROM).toBe(2);
    for (const { day, flight } of flown) {
      const planet = planetOf(day).id;
      expect(flight.filter(isPost), day).toHaveLength(daysBetween(FIRST_DAY, day) >= FISHY_FROM ? stopsOf(planet, "fishy") : 0);
      const dealt = dailyFlight(BUILT_IN, day);
      const post = dealt.find(isPost);
      expect(Boolean(post), day).toBe(FISHY_FOR[planet] !== undefined);
      expect(Boolean(post), day).toBe(planet === "mars" || planet === "jupiter");
      if (!post) continue;
      // Somebody newer has what was there: a Troo or Lie, and never one for the time of year.
      expect(post.instead!.kind, day).toBe("claim");
      expect(post.instead!.months, day).toBeUndefined();
      expect(known(dealt, FISHY_FROM - 1)[dealt.indexOf(post)], day).toBe(post.instead);
      expect(known(dealt, TWISTED_FROM), day).toEqual(dealt);
      expect(known(dealt, FISHY_FROM)[dealt.indexOf(post)], day).toBe(post);
      expect(gently(dealt).some(isPost), day).toBe(false);
      // It's never what a flight opens with, and there are still two Troo or Lies for the star and for Oo.
      expect(dealt.indexOf(post), day).toBeGreaterThan(0);
      expect(dealt.filter((s) => s.kind === "claim").length, day).toBeGreaterThanOrEqual(2);
    }
    expect(firstFlight(BUILT_IN).some(isPost)).toBe(false);
  });

  it("leaves a troo and a lie among the others, or two alike, going by the post: the last Troo or Lie is never sure to be what the one before it wasn't", () => {
    const claims = (...troos: boolean[]) => troos.map((troo, i) => ({ ...BUILT_IN.claims.find((c) => c.troo === troo && !c.months)!, id: `c${i}` }));
    const left = (post: Fishy, ...troos: boolean[]) => {
      const none = { trio: BUILT_IN.trios.slice(0, 1), warp: BUILT_IN.warps.slice(0, 1), guess: BUILT_IN.guesses.slice(0, 1), fib: [], eggs: [], boss: BUILT_IN.bosses.slice(0, 1) };
      return new Set(routed({ ...none, claim: claims(...troos), fishy: [post] }, "jupiter").flatMap((s) => (s.kind === "claim" ? [s.troo] : []))).size;
    };
    const alike = posts.filter((post) => left(post, true, true, false) === 1);
    expect(alike.length / posts.length).toBeGreaterThan(0.3);
    expect(alike.length / posts.length).toBeLessThan(0.7);
    for (const post of posts) {
      for (const three of [[true, false, true], [false, false, true], [false, true, false]] as const) expect(left(post, ...three), `${post.id} ${three}`).toBe(alike.includes(post) ? 1 : 2);
      // (The first can't give up its seat.)
      for (const three of [[false, true, true], [true, false, false]] as const) expect(left(post, ...three), `${post.id} ${three}`).toBe(2);
    }
    // On a year of its days, too.
    const days = Array.from({ length: 365 }).reduce<string[]>((all) => [...all, dayAfter(all[all.length - 1]!)], ["2027-01-08"]);
    const last = days.map((day) => dailyFlight(BUILT_IN, day)).filter((f) => f.some(isPost)).map((f) => f.flatMap((s) => (s.kind === "claim" ? [s.troo] : [])).slice(-2));
    const other = last.filter(([a, b]) => a !== b).length / last.length;
    expect(other).toBeGreaterThan(0.3);
    expect(other).toBeLessThan(0.7);
    // Not in place of the week's news: then the next one gives up its seat.
    const [a, b, c] = claims(true, false, true) as [Story, Story, Story];
    const news = routed({ claim: [a, { ...b, fresh: true }, c], trio: [], warp: [], guess: [], fib: [], eggs: [], boss: BUILT_IN.bosses.slice(0, 1), fishy: [moon] }, "jupiter");
    expect(news.filter((s) => s.kind !== "boss").map((s) => s.id)).toEqual(["c0", "c1", moon.id]);
  });

  it("is new each time for three months, and its story never one you've only just been told", () => {
    const seen = new Set<string>();
    flown.forEach(({ day, flight, before }) => {
      for (const s of flight.filter(isPost)) {
        if (seen.size < posts.length - 1) expect(seen.has(s.id), `${day} ${s.id}`).toBe(false);
        seen.add(s.id);
        const had = before[s.id];
        if (had) expect(daysBetween(had.last, day), `${day} ${s.id}`).toBeGreaterThan(20);
      }
      // Nor is there ever the same story twice on a flight.
      expect(new Set(flight.map((s) => s.id)).size, day).toBe(flight.length);
    });
    // One whose post you've never looked over is as good as new, but not just after its story was told: then one looked over months ago goes first.
    const days = Array.from({ length: 60 }).reduce<string[]>((all) => [...all, dayAfter(all[all.length - 1]!)], ["2027-06-01"]).filter((d) => FISHY_FOR[planetOf(d).id] !== undefined);
    const long = Object.fromEntries(storiesOf(BUILT_IN).map((s) => [s.id, { n: 1, ok: 1, last: "2027-02-20", post: "2027-02-20" } satisfies Met]));
    for (const day of days.slice(1))
      for (const s of posts.slice(0, 8)) {
        const toldYesterday = { ...long, [s.id]: { n: 1, ok: 1, last: days[days.indexOf(day) - 1]! } };
        expect(dailyFlight(BUILT_IN, day, null, toldYesterday).find(isPost)!.id, day).not.toBe(s.id);
      }
    // At first they're stories you haven't met at all.
    const first = flown.flatMap(({ flight, before }) => flight.filter(isPost).map((s) => before[s.id])).slice(0, 10);
    expect(first).toEqual(first.map(() => undefined));
  });

  it("takes its story out of the Troo or Lies to come, and is never promised to anybody", () => {
    const day = flown.map((f) => f.day).find((d) => dailyFlight(BUILT_IN, d).some(isPost) && d > FIRST_DAY)!;
    const post = dailyFlight(BUILT_IN, day).find(isPost)!;
    const soon = comingUp(BUILT_IN, day);
    expect(soon.get(post.id)).toBe(0);
    expect(soon.get(post.instead!.id)).toBe(0);
    for (const s of posts) {
      const on = fliesOn(BUILT_IN, s.id, FIRST_DAY);
      if (on) expect(dailyFlight(BUILT_IN, on).find((x) => x.id === s.id)!.kind, s.id).not.toBe("fishy");
    }
    // Once told as a post, its story isn't dealt as a Troo or Lie for weeks.
    const met = { [post.id]: { n: 1, ok: 1, last: day, post: day } };
    let on = day;
    for (let i = 0; i < 20; i++) expect(dailyFlight(BUILT_IN, (on = dayAfter(on)), null, met).some((s) => s.id === post.id), on).toBe(false);
  });

  it("is on a free flight too, but only a post you haven't had for weeks, and never in place of a story you're after", () => {
    const how = (met: Record<string, Met>, seed: number) => ({ met, month: 3, rand: seeded(seed), today: "2027-03-10" });
    for (let i = 0; i < 40; i++) {
      const flight = freeFlight(BUILT_IN, { planet: "mars", ...how({}, i) });
      expect(flight.filter(isPost), String(i)).toHaveLength(1);
      expect(new Set(flight.map((s) => s.id)).size).toBe(flight.length);
      expect(freeFlight(BUILT_IN, { planet: "moon", ...how({}, i) }).some(isPost)).toBe(false);
    }
    // Every post had last week: none, then.
    const lately = Object.fromEntries(posts.map((s) => [s.id, { n: 1, ok: 1, last: "2027-03-02", post: "2027-03-02" }]));
    expect(freeFlight(BUILT_IN, { planet: "mars", ...how(lately, 1) }).some(isPost)).toBe(false);
    // Its story told last week, though, but never its post: that's fine.
    const told = Object.fromEntries(posts.map((s) => [s.id, { n: 1, ok: 1, last: "2027-03-02" }]));
    expect(freeFlight(BUILT_IN, { planet: "mars", ...how(told, 1) }).some(isPost)).toBe(true);
    // The one you're hunting for is the Troo or Lie it always was.
    const quarry = BUILT_IN.claims.find((s) => s.id === moon.id)!;
    for (let i = 0; i < 20; i++) {
      const hunt = freeFlight(BUILT_IN, { planet: "mars", hidden: quarry, ...how({}, i) });
      expect(hunt.some(isPost)).toBe(false);
      expect(hunt).toContain(quarry);
    }
  });

  it("turns toward a corner of the sky like any other stop, and never twice there", () => {
    const how = { met: {}, month: 3, rand: seeded(5), today: "2027-03-10" };
    const dealt = freeFlight(BUILT_IN, { planet: "jupiter", ...how });
    for (const topic of ["space", "ai", "nature"] as const) {
      const turned = steered(dealt, BUILT_IN, topic, { ...how, rand: seeded(7) }, 40);
      expect(turned).toHaveLength(dealt.length);
      expect(turned.filter(isPost).length, topic).toBeLessThanOrEqual(1);
      expect(new Set(turned.map((s) => s.id)).size, topic).toBe(turned.length);
      if (posts.some((s) => s.topic === topic)) expect(turned.find(isPost)!.topic, topic).toBe(topic);
    }
    // A rematch takes a Troo or Lie's seat, not this one's.
    const met: Record<string, Met> = { "louvre-password": { n: 1, ok: 0, last: "2027-01-01" } };
    const day = "2027-01-10";
    const stops = dailyFlight(BUILT_IN, day);
    const again = withRematch(stops, BUILT_IN, { met, day, flights: 20 });
    expect(again.find(isPost)).toBe(stops.find(isPost));
  });

  it("is played with neither star nor Oo's help, and picked up where you left it", () => {
    const day = "2027-01-10";
    const run = startRun("daily", day, [moon, ...BUILT_IN.claims.slice(0, 2), BUILT_IN.bosses[0]!], "sun", [], undefined, null);
    expect([canStar(run), canAsk(run)]).toEqual([false, false]);
    // Two taps in, the app is closed; opened again, they're as they were.
    const two = lockIn(lockIn(run, fishyOnes(moon.post)[0]! + 1), 2);
    const back = resumed(readProgress(JSON.stringify(withOpen(EMPTY, two))), "daily", day, find)!;
    expect(back.stops[0]).toMatchObject({ kind: "fishy", id: moon.id });
    expect(back.locked).toEqual(two.locked);
    expect(haulOf(moon.post, back.locked.map((n) => n - 1))).toMatchObject({ caught: [0], wrong: [1], over: null });
    const { run: after, points } = answer(two, true, fishyPoints(1));
    expect(points).toBe(150);
    const done = afterStop(withOpen(EMPTY, stopDone(after, { ok: true, points, off: 1 })), moon, true, day);
    expect(done.met[moon.id]).toMatchObject({ n: 1, ok: 1, last: day, post: day });
    // It's kept that its post has been had, also once its story has come by as a Troo or Lie.
    const later = afterStop(done, BUILT_IN.claims.find((s) => s.id === moon.id)!, true, "2027-02-20");
    expect(readProgress(JSON.stringify(later)).met[moon.id]).toMatchObject({ n: 2, last: "2027-02-20", post: day });
    expect(gridOf([{ id: moon.id, kind: "fishy", ok: true, points: 150, off: 1 }, { id: "x", kind: "fishy", ok: false, points: 0 }])).toBe("🐟⚫");
  });

  it("goes by a name of its own, and to a friend as the rumor it is", () => {
    expect(tellingOf(moon)).toBe("second-moon#");
    expect(idOf("second-moon#")).toBe("second-moon");
    expect(toldAs("second-moon#", find)).toMatchObject({ kind: "fishy", id: moon.id });
    expect(askText(moon)).toBe(askText(moon.of));
    expect(answerText(moon)).toBe(answerText(moon.of));
    // A post that got away isn't a story that fooled you.
    // A post that got away never asked whether it was so: its story isn't one that fooled you, and no rematch comes of it.
    const day = "2027-02-02";
    const away = afterStop(EMPTY, moon, false, day);
    expect(away.met[moon.id]).toEqual({ n: 1, ok: 1, last: day, post: day, jokes: { own: day } });
    expect(isRematch(away.met[moon.id], dayAfter(day))).toBe(false);
    // One that did fool you, as a Troo or Lie, isn't won back by finding what gives a post away: it still has its rematch, and says when it got you.
    const got = afterStop(EMPTY, moon.of, false, "2027-01-20");
    for (const ok of [true, false]) {
      const then = afterStop(got, moon, ok, day);
      expect(then.met[moon.id]).toEqual({ n: 1, ok: 0, last: day, got: "2027-01-20", post: day, jokes: { own: "2027-01-20", back: day } });
      expect(isRematch(then.met[moon.id], dayAfter(day))).toBe(true);
      expect(answeredOn(then.met[moon.id]!)).toBe("2027-01-20");
      expect(then.weeks).toEqual(got.weeks);
    }
    const marks = [{ id: moon.id, kind: "fishy", ok: false, points: 0 } as const];
    expect(dareOf({ stops: [moon], marks })).toEqual({ story: moon, got: false });
    // A story met only as a post is one you've met, wherever else it could come up.
    expect(inPlayOrder([moon, ...BUILT_IN.claims.slice(0, 3)], { met: { [moon.id]: { n: 1, ok: 1, last: "2027-01-10" } }, rand: seeded(3) }).at(-1)).toBe(moon);
    expect(AHEAD).toBeGreaterThan(5);
  });

  it("has enough to say for it not to be the same every time", () => {
    for (const list of ["sniff", "star", "hooked", "escaped", "clean"] as const) {
      expect(new Set(LINES[list]).size, list).toBe(LINES[list].length);
      expect(LINES[list].length, list).toBeGreaterThanOrEqual(4);
    }
    for (const stamp of [...LINES.hooked, ...LINES.escaped]) expect(stamp.length, stamp).toBeLessThanOrEqual(13);
    for (const word of LINES.clean) expect(word.length, word).toBeLessThanOrEqual(25);
  });
});
