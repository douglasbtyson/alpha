import { describe, expect, it } from "vitest";
import { asBend, bendsOf } from "../src/lib/troolies/bend";
import { BUILT_IN } from "../src/lib/troolies/deck";
import { TILE, bent, fibSize, laidOut, mended } from "../src/lib/troolies/fib";
import { lineWidth } from "../src/lib/troolies/layout";
import { AGAIN, AWAY, COACH, GRILLS, LAPS, LONGEST, MORE, REMARKS, TURNS, asCaught, asTold, dealPass, doubled, even, foundOut, framed, goesOn, grilled, howItWent, isTrue, mayStay, neat, nextHat, other, remark, roomLeft, signed, trimmed, tryIt, twoHats, wentAs, worthOf, type Lie, type PassTurn } from "../src/lib/troolies/pass";
import { EMPTY } from "../src/lib/troolies/progress";
import { answerText, askText } from "../src/lib/troolies/share";
import { crowned, hatsOn, heardAtATable, scores, withHeard } from "../src/lib/troolies/table";
import { seeded } from "../src/lib/stars";

const how = (seed: number, over: Partial<Parameters<typeof dealPass>[1]> = {}) => ({ met: {}, month: 6, rand: seeded(seed), ...over });
const bends = BUILT_IN.claims.flatMap((c) => asBend(c) ?? []);
const wiki = bends.find((b) => b.id === "wiki-shuttle")!.parts;
const bitAt = (parts: typeof wiki, text: string) => parts.findIndex((p) => p.bit && p.text === text);
const [shuttle, hawaii, quick] = [bitAt(wiki, "shuttle bus"), bitAt(wiki, "Hawaii"), bitAt(wiki, "“quick.”")];

describe("dealing", () => {
  const deals = Array.from({ length: 40 }, (_, i) => dealPass(BUILT_IN, how(i + 1)));

  it("gives both of them a lie a lap: Oo's, then either, then only their own, for double; and after the first one, none at all if they like", () => {
    for (const turns of deals) {
      // (Six, and two more for when they're dead even.)
      expect(turns).toHaveLength(TURNS + MORE);
      expect(turns.map(mayStay)).toEqual([false, false, true, true, true, true, true, true]);
      expect(turns.map((t) => t.liar)).toEqual([0, 1, 0, 1, 0, 1, 0, 1]);
      expect(turns.map((t) => t.lies)).toEqual([...LAPS, "own"].flatMap((x) => [x, x]));
      expect(turns.map((t) => worthOf(t, true))).toEqual([1, 1, 1, 1, 2, 2, 2, 2]);
      expect(turns.map((t) => worthOf(t, false))).toEqual([2, 2, 2, 2, 4, 4, 4, 4]);
      expect(turns.map(doubled)).toEqual([false, false, false, false, true, true, true, true]);
    }
  });

  it("lets them write their own from the start in a second game, with none of the first one's lines while there are others", () => {
    for (const [i, first] of deals.entries()) {
      const next = dealPass(BUILT_IN, how(i + 100), new Set(first.map((t) => t.story.id)), first);
      expect(next.map((t) => t.lies)).toEqual([...AGAIN, "own"].flatMap((x) => [x, x]));
      expect(next.every(mayStay)).toBe(true);
      for (const [all, key] of [[COACH, "coach"], [GRILLS, "grill"]] as const) {
        expect(all.length).toBeGreaterThanOrEqual(2 * (TURNS + MORE));
        for (const t of next) expect(first.map((x) => x[key])).not.toContain(t[key]);
      }
    }
  });

  it("never brings a story twice, nor two about the same thing in a row, nor the same question twice", () => {
    for (const turns of deals) {
      for (const of of [(t: PassTurn) => t.story.id, (t: PassTurn) => t.grill, (t: PassTurn) => t.coach, (t: PassTurn) => t.away]) expect(new Set(turns.map(of)).size).toBe(turns.length);
      for (let i = 1; i < turns.length; i += 1) expect(turns[i]!.story.topic).not.toBe(turns[i - 1]!.story.topic);
      for (const t of turns) expect(t.story.parts.filter((p) => p.bit && p.fib && p.oo)).toHaveLength(3);
    }
  });

  it("brings what neither has heard while there is any, and goes on with the lot after that", () => {
    let met = {};
    const had = new Set<string>();
    for (let game = 0; game < Math.floor(bends.length / (TURNS + MORE)); game += 1) {
      const turns = dealPass(BUILT_IN, how(game + 3, { met }), heardAtATable(met));
      for (const t of turns) {
        expect(had.has(t.story.id), `${t.story.id} in game ${game + 1}`).toBe(false);
        had.add(t.story.id);
      }
      met = withHeard({ ...EMPTY, met }, turns.map((t) => t.story.of), "2026-12-31").met;
    }
    const all = Object.fromEntries(BUILT_IN.claims.map((c) => [c.id, { n: 0, ok: 0, last: "2026-12-01" }]));
    expect(dealPass(BUILT_IN, how(4, { met: all }), heardAtATable(all))).toHaveLength(TURNS + MORE);
  });

  it("leaves alone what the phone's owner has met on a flight, and what one has coming up", () => {
    const known = Object.fromEntries(bends.slice(0, 20).map((b) => [b.id, { n: 1, ok: 1, last: "2026-12-20" }]));
    const soon = new Map(bends.slice(20, 30).map((b, i) => [b.id, i % 6]));
    for (let i = 0; i < 20; i += 1) for (const t of dealPass(BUILT_IN, how(i, { met: known, soon }))) expect(known[t.story.id] ?? soon.get(t.story.id)).toBeUndefined();
  });
});

describe("a lie in your own words", () => {
  it("comes in the quotes, with the period and the capital that what's so has there", () => {
    expect(neat(wiki, shuttle!, "  haunted   sofa ")).toBe("haunted sofa");
    expect(neat(wiki, hawaii!, "Ohio. ")).toBe("Ohio");
    expect(neat(wiki, quick!, "sorry")).toBe("“sorry.”");
    expect(neat(wiki, quick!, "\"sorry!\"")).toBe("“sorry.”");
    const m = bends.find((b) => b.id === "red-mms-vanished")!.parts;
    expect(neat(m, bitAt(m, "Red"), "my")).toBe("My");
    const h = bends.find((b) => b.id === "haagen-dazs-denmark")!.parts;
    expect(neat(h, bitAt(h, "nothing at all."), "ice cream")).toBe("ice cream.");
    expect(neat(wiki, shuttle!, "it's Bob's \"car\"")).toBe("it’s Bob’s ”car”");
  });

  it("has the dollar sign and the commas what's so has", () => {
    const c = bends.find((b) => b.id === "cheeto-charizard")!.parts;
    const price = bitAt(c, "$87,840");
    expect(neat(c, price, "12")).toBe("$12");
    expect(neat(c, price, "5000000")).toBe("$5,000,000");
    expect(neat(c, price, "$45000")).toBe("$45,000");
    expect(neat(c, price, "a used car")).toBe("a used car");
    // (A year has none.)
    expect(neat(c, bitAt(c, "2025"), "1999")).toBe("1999");
  });

  it("is nothing at all when there's nothing in it, and may be a picture", () => {
    for (const typed of ["", "   ", "...", "”", " ?! "]) expect(neat(wiki, shuttle!, typed), typed).toBe("");
    expect(neat(wiki, shuttle!, "🍕")).toBe("🍕");
  });

  it("isn't a lie when it says what's so", () => {
    for (const typed of ["shuttle bus", " Shuttle  Bus. ", "the shuttle bus"]) expect(isTrue(wiki, shuttle!, typed), typed).toBe(true);
    for (const typed of ["", "bus", "shuttle", "space shuttle"]) expect(isTrue(wiki, shuttle!, typed), typed).toBe(false);
    expect(isTrue(wiki, quick!, "Quick")).toBe(true);
  });
});

describe("the sentence as it's told", () => {
  it("has the lie in it, and nothing that shows where", () => {
    const told = asTold(wiki, { bit: hawaii!, text: "Ohio" });
    expect(bent(told)).toBe("The “wiki” in Wikipedia comes from a shuttle bus in Ohio. It means “quick.”");
    expect(mended(told)).toBe(mended(wiki));
    expect(told.filter((p) => p.bit)).toHaveLength(3);
    for (const p of told) expect(p.oo ?? p.slip).toBeUndefined();
    expect(told.filter((p) => p.fib !== undefined)).toHaveLength(1);
  });

  it("says “an” where a word asks for it", () => {
    const say = (text: string) => bent(asTold(wiki, { bit: shuttle!, text }));
    for (const word of ["octopus", "igloo", "honest mistake", "8-year-old", "11-foot dog", "uninvited guest", "X-ray", "80s movie"]) expect(say(word)).toContain(`from an ${word} in`);
    for (const word of ["haunted sofa", "unicorn", "used car", "one-man band", "UFO", "1980s movie", "110-foot dog", "Ukrainian egg", "European nap"]) expect(say(word)).toContain(`from a ${word} in`);
    // An “an” that no longer fits goes, too.
    const parts = bendsOf("It’s an [egg|apple|no] in [a|b|c]. An [x|owl|y] knows.");
    expect(bent(asTold(parts, { bit: 1, text: "pear" }))).toBe("It’s a pear in b. An owl knows.");
    expect(bent(asTold(parts, { bit: 5, text: "goat" }))).toBe("It’s an apple in b. A goat knows.");
  });

  it("is the plain truth when it was left all true, on the glass and on its card", () => {
    for (const { parts } of bends) {
      for (const kept of [asTold(parts, null), asCaught(parts, null)]) {
        expect(kept.some((p) => p.fib !== undefined || p.oo || p.slip)).toBe(false);
        expect(bent(kept)).toBe(mended(parts));
        expect(kept.filter((p) => p.bit)).toHaveLength(3);
      }
    }
  });

  it("is struck out on its card where it was bent, and only there", () => {
    const parts = asCaught(wiki, { bit: shuttle!, text: "octopus" });
    expect(parts.filter((p) => p.fib)).toEqual([{ text: "shuttle bus", bit: true, fib: "octopus" }]);
    expect(mended(parts)).toBe(mended(wiki));
  });

  it("fits a small iPhone's glass with the longest lie anybody can write, on one tile", () => {
    const longest = "W".repeat(4) + "m".repeat(LONGEST - 4);
    for (const text of ["a very well-dressed swan!", "Grandma’s other wig shop"]) expect(text.length).toBeLessThanOrEqual(LONGEST + 1);
    expect(longest).toHaveLength(LONGEST);
    for (const b of bends) {
      b.parts.forEach((p, bit) => {
        if (!p.bit) return;
        const rows = laidOut(asTold(b.parts, { bit, text: "Grandma’s other wig shop" }), 270, 16, false);
        expect(rows.flat(2).some((x) => x.split), `${b.id} ${p.text}`).toBe(false);
        expect(rows.length, b.id).toBeLessThanOrEqual(7);
      });
    }
  });
});

describe("how it goes", () => {
  const t = (lies: PassTurn["lies"], liar: 0 | 1 = 0): PassTurn => ({ story: bends[0]!, liar, lies, away: AWAY[0]!, coach: COACH[0]!, grill: GRILLS[0]! });

  it("is two points for whoever fooled the other, one for whoever saw through it, and twice that on the last lap", () => {
    const told = [wentAs(t("oo", 0), false), wentAs(t("oo", 1), true), wentAs(t("own", 0), true), wentAs(t("own", 1), false)];
    const all = scores(2, told);
    // One fooled the other, then caught them, then was caught, then was fooled: 2 + 1, and 2 + 4.
    expect(all.map((s) => s.points)).toEqual([3, 6]);
    expect(all.map((s) => s.fooled)).toEqual([1, 1]);
    expect(crowned(all)).toEqual([1]);
    expect(other(0)).toBe(1);
  });

  it("goes on for one more lap when they're dead even, and only then", () => {
    const turns = dealPass(BUILT_IN, how(9));
    let ties = 0;
    let still = 0;
    for (let mask = 0; mask < 2 ** turns.length; mask += 1) {
      const told = turns.map((x, i) => wentAs(x, Boolean(mask & (1 << i))));
      const six = told.slice(0, TURNS);
      const all = scores(2, six);
      for (let at = 0; at < TURNS - 1; at += 1) expect(goesOn(at, told.slice(0, at + 1))).toBe(true);
      expect(goesOn(TURNS - 1, six)).toBe(crowned(all).length === 2);
      if (!even(six)) continue;
      expect(all[0]!.fooled).toBe(all[1]!.fooled);
      ties += 1;
      expect(goesOn(TURNS, told.slice(0, TURNS + 1))).toBe(true);
      expect(goesOn(TURNS + 1, told)).toBe(false);
      if (even(told)) still += 1;
    }
    // With every way it can go as likely as any other, one game in four needs it, and it settles half of those.
    expect(ties / 2 ** turns.length).toBeLessThan(0.26);
    expect(still / ties).toBeLessThanOrEqual(0.5);
    // Two who catch each other every time are dead even, and that's when it's called for most.
    expect(even(turns.slice(0, TURNS).map((x) => wentAs(x, true)))).toBe(true);
  });

  it("has Oo say its piece: on an odd lie, on what nobody checks, and on your own words", () => {
    const turn = t("either");
    const parts = turn.story.parts;
    const slip = parts.findIndex((p) => p.slip);
    const odd = parts.findIndex((p) => p.bit && !p.slip);
    expect(remark(turn, { bit: odd, text: parts[odd]!.fib!, own: false }, true, 0)).toBe(parts[odd]!.oo);
    expect(remark(turn, { bit: slip, text: parts[slip]!.fib!, own: false }, false, 0)).toMatch(/^Nobody checks .*\.$/);
    expect(remark(turn, { bit: slip, text: parts[slip]!.fib!, own: false }, true, 0)).toMatch(/^Somebody checked .*!$/);
    expect(REMARKS.sold).toContain(remark(turn, { bit: slip, text: "x", own: true }, false, 7));
    // A lie of your own that's caught: Oo knows a better one, for that very bit if it had an odd one there.
    const theirs = (bit: number) => parts[bit]!.fib!.replace(/^“|[.”]+$/g, "");
    expect(remark(turn, { bit: odd, text: "x", own: true }, true, 7)).toBe(`I’d have said “${theirs(odd)}.”`);
    for (const b of bends)
      for (const bit of b.parts.flatMap((p, i) => (p.bit ? [i] : []))) {
        const says = remark({ ...turn, story: b }, { bit, text: "x", own: true }, true, 7);
        expect(says.length, says).toBeLessThanOrEqual(28);
        expect(says, "which bit it's about").toMatch(/^(I’d have said “.+\.”|“.+”\? I’d say “.+\.”|[^“”]+)$/);
        // (Never the one that would have worked: that's the one thing it doesn't give away.)
        expect(says).not.toContain(`“${b.parts.find((p) => p.slip)!.fib!.replace(/^“|[.”]+$/g, "")}.”`);
      }
    for (const s of [...REMARKS.sold, ...REMARKS.caught]) expect(s.length, s).toBeLessThanOrEqual(28);
    const pirate = hatsOn("2027-06-02").find((h) => h.name === "Pirate")!;
    const lie = { bit: slip, text: "x" };
    expect(howItWent(pirate, { ...lie, own: false }, false, 0)).toBe("That’s 2 points for the Pirate. Show them!");
    expect(howItWent(pirate, { ...lie, own: true }, true, 4)).toBe("You saw right through the Pirate.");
  });

  it("finds you out by the bit you bent, or, with none bent, by being believed", () => {
    const lie = { bit: 3, text: "x", own: true };
    expect([foundOut(lie, 3), foundOut(lie, 1), foundOut(lie, null)]).toEqual([true, false, false]);
    expect([foundOut(null, 3), foundOut(null, null)]).toEqual([false, true]);
  });

  it("has Oo say its piece about the plain truth, too", () => {
    const turn = t("either");
    expect(REMARKS.honest).toContain(remark(turn, null, true, 3));
    expect(REMARKS.doubted).toContain(remark(turn, null, false, 8));
    for (const s of [...REMARKS.honest, ...REMARKS.doubted]) expect(s.length, s).toBeLessThanOrEqual(28);
    const pirate = hatsOn("2027-06-02").find((h) => h.name === "Pirate")!;
    expect(howItWent(pirate, null, true, 2)).toBe("The Pirate didn’t lie. You knew.");
    expect(howItWent(pirate, null, false, 3)).toBe("The Pirate never touched it.");
  });

  it("has something to try before you tap that fits on a line, whoever it's about, and something to do about your face", () => {
    const hats = hatsOn("2027-06-02");
    const widest = Math.max(...COACH.map(lineWidth), ...GRILLS.flatMap((g) => hats.map((h) => lineWidth(grilled(g, h)))));
    expect(new Set(COACH).size).toBe(COACH.length);
    // And the other one has something to do in the meantime, on a line of its own.
    expect(new Set(AWAY).size).toBe(AWAY.length);
    expect(AWAY.length).toBeGreaterThanOrEqual(TURNS + MORE);
    for (const a of AWAY) for (const h of hats) expect(lineWidth(a.replace("{}", h.name)) * 15.5, a).toBeLessThanOrEqual(353 * 1.14);
    // (At 14.5 points, on 343: a small iPhone; the narrowest steps its letters down.)
    expect(widest * 14.5).toBeLessThanOrEqual(343 * 1.06);
    expect(new Set(GRILLS).size).toBe(GRILLS.length);
    expect(GRILLS.length).toBeGreaterThanOrEqual(TURNS * 2);
  });

  it("frames one lie in somebody's own words: one that got by, and by whoever hasn't got the crown", () => {
    const turns = dealPass(BUILT_IN, how(11));
    const bit = (i: number) => turns[i]!.story.parts.findIndex((p) => p.bit);
    const lies = (own: readonly number[]): Lie[] => turns.map((_, i) => ({ bit: bit(i), text: `lie ${i}`, own: own.includes(i) }));
    const told = (found: string) => turns.map((x, i) => wentAs(x, found[i] === "F"));
    // The last two are always their own. Seat 0 lies on turns 0, 2 and 4.
    expect(framed(turns, lies([4, 5]), told("FFFFMF"))).toMatchObject({ turn: turns[4], sold: true });
    expect(framed(turns, lies([4, 5]), told("FFFFFM"))).toMatchObject({ turn: turns[5], sold: true });
    // Both got by: it's the other one's who lost. And level, the last one.
    expect(framed(turns, lies([4, 5]), told("FMFMMM"))).toMatchObject({ turn: turns[4], sold: true });
    expect(framed(turns, lies([4, 5]), told("MFMFMM"))).toMatchObject({ turn: turns[5], sold: true });
    expect(framed(turns, lies([4, 5]), told("FFMMMM"))).toMatchObject({ turn: turns[5], sold: true });
    // One from the second lap that got by beats two from the last that didn't.
    expect(framed(turns, lies([2, 4, 5]), told("FFMFFF"))).toMatchObject({ turn: turns[2], sold: true });
    expect(framed(turns, lies([4, 5]), told("MMMMFF"))?.sold).toBe(false);
    // (Oo's own lies don't hang there.)
    expect(framed(turns, lies([]), told("MMMMMM"))).toBeNull();
    // A true story that got burned does, when no lie got by; one that was believed is nobody's shame.
    const kept = (own: readonly number[], none: readonly number[]) => lies(own).map((x, i) => (none.includes(i) ? null : x));
    expect(framed(turns, kept([4], [5]), told("FFFFFM"))).toMatchObject({ turn: turns[5], lie: null, sold: true });
    expect(framed(turns, kept([4], [5]), told("FFFFMM"))).toMatchObject({ turn: turns[4], sold: true });
    expect(framed(turns, kept([4], [5]), told("FFFFFF"))).toMatchObject({ turn: turns[4], sold: false });
    expect(framed(turns, kept([], [2, 3, 4, 5]), told("FFFFFF"))).toBeNull();
    const hats = hatsOn("2027-06-02");
    const two = [hats.find((h) => h.name === "Pirate")!, hats.find((h) => h.name === "Diva")!] as const;
    expect(signed({ turn: turns[5]!, lie: lies([5])[5]!, sold: true }, two)).toBe("The Diva said it. The Pirate bought it.");
    expect(signed({ turn: turns[4]!, lie: lies([4])[4]!, sold: false }, two)).toBe("The Pirate said it. The Diva didn’t buy it.");
    expect(signed({ turn: turns[4]!, lie: null, sold: true }, two)).toBe("The Pirate told the truth. The Diva burned it.");
  });

  it("goes to a friend with the lie in it, and not a word on which bit that is", () => {
    const turn: PassTurn = { story: bends.find((b) => b.id === "wiki-shuttle")!, liar: 0, lies: "own", away: AWAY[0]!, coach: COACH[0]!, grill: GRILLS[0]! };
    const sent = tryIt({ turn, lie: { bit: shuttle, text: neat(wiki, shuttle, "sad octopus"), own: true }, sold: true });
    expect(askText(sent)).toContain("I changed one bit of a true story. Which one?");
    expect(askText(sent)).toContain("sad octopus");
    expect(askText(sent)).not.toContain("shuttle bus");
    expect(answerText(sent)).toMatch(/The lie was “sad octopus.” It’s really “shuttle bus.”/);
    // Left all true, it goes as what it was: something they may not believe either.
    for (const b of bends) {
      const plain = tryIt({ turn: { ...turn, story: b }, lie: null, sold: true });
      expect(askText(plain)).toContain("Troo or lie?");
      expect(askText(plain).replace(/[“”‘’]/g, "")).toContain(mended(b.parts).replace(/[“”‘’]/g, ""));
      expect(answerText(plain)).toContain("It’s TROO.");
    }
  });

  it("takes as much of a lie as a tile has room for on the narrowest iPhone, whatever it's made of", () => {
    for (const typed of ["W".repeat(40), "🦆".repeat(20), "M m W w ".repeat(6), "a very long and silly lie about my grandmother", "MY GRANDMOTHER’S LEFT ELBOW", "鯨".repeat(30), "👩🏽‍🚀".repeat(9), "@@@@@@@@@@@@@@@@@@@@@@@@"]) {
      const kept = trimmed(typed);
      expect(typed.startsWith(kept)).toBe(true);
      expect(kept.length).toBeLessThanOrEqual(LONGEST);
      expect([...kept].length).toBeGreaterThan(8);
      expect(roomLeft(kept)).toBeLessThanOrEqual(1);
      for (const { parts } of bends)
        for (const bit of parts.flatMap((p, i) => (p.bit ? [i] : []))) {
          const told = asTold(parts, { bit, text: neat(parts, bit, kept) });
          // (The narrowest: 320 points, less the glass's own edges.)
          const size = fibSize(told, 270, 230, [16, 15, 14, 13, 12]);
          for (const line of laidOut(told, 270, size, false)) expect(line.reduce((n, c, i) => n + (i ? TILE.space : 0) + c.reduce((m, b) => m + lineWidth(b.text) + (b.bit === undefined ? 0 : 2 * TILE.pad), 0), 0) * size, `${kept} in ${bent(told)}`).toBeLessThanOrEqual(270.5);
        }
    }
    expect(trimmed("a goat named Kevin")).toBe("a goat named Kevin");
    expect(roomLeft("")).toBe(LONGEST);
  });

  it("starts with two hats, the last ones if they're there, and changes one past the other", () => {
    const all = hatsOn("2027-06-02");
    const had = [all[3]!, all[7]!];
    expect(twoHats(all, had, seeded(1))).toEqual(had);
    for (let i = 0; i < 30; i += 1) {
      const two = twoHats(all, i % 2 ? [all[2]!] : [], seeded(i));
      expect(two[0].id).not.toBe(two[1].id);
      let hats = two;
      const seen = new Set<string>();
      for (let n = 0; n < all.length; n += 1) {
        hats = [nextHat(all, hats, 0), hats[1]];
        expect(hats[0].id).not.toBe(hats[1].id);
        seen.add(hats[0].id);
      }
      expect(seen.size).toBe(all.length - 1);
    }
  });
});
