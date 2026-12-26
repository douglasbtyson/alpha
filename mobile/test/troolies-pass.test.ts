import { describe, expect, it } from "vitest";
import { asBend, bendsOf } from "../src/lib/troolies/bend";
import { BUILT_IN } from "../src/lib/troolies/deck";
import { TILE, bent, fibSize, heldStill, laidOut, mended } from "../src/lib/troolies/fib";
import { lineWidth, wordWidth } from "../src/lib/troolies/layout";
import { AWAY, COACH, GRILLS, GUILTY, HANDED, LINES, LONGEST, MORE, NICE, REMARKS, SURE, TURNS, asCaught, asTold, crownedEarly, dealPass, even, foundOut, framed, goesOn, grilled, howItWent, isTrue, neat, nextHat, other, remark, roomLeft, signed, trimmed, tryIt, twoHats, unsaid, wentAs, worthOf, type Lie, type PassTurn } from "../src/lib/troolies/pass";
import { EMPTY } from "../src/lib/troolies/progress";
import { answerText, askText } from "../src/lib/troolies/share";
import { crowned, hatsOn, heardAtATable, scores, withHeard } from "../src/lib/troolies/table";
import { seeded } from "../src/lib/stars";

const how = (seed: number, over: Partial<Parameters<typeof dealPass>[1]> = {}) => ({ met: {}, month: 6, rand: seeded(seed), ...over });
const bends = BUILT_IN.claims.flatMap((c) => asBend(c) ?? []);
const wiki = bends.find((b) => b.id === "wiki-shuttle")!.parts;
const bitAt = (parts: typeof wiki, text: string) => parts.findIndex((p) => p.bit && p.text === text);
const [shuttle, hawaii, quick] = [bitAt(wiki, "shuttle bus"), bitAt(wiki, "Hawaii"), bitAt(wiki, "“quick.”")];
/** One of each thing the two of them are told to do. */
const said = Object.fromEntries(Object.entries(LINES).map(([key, all]) => [key, all[0]!])) as Record<keyof typeof LINES, string>;

describe("dealing", () => {
  const deals = Array.from({ length: 40 }, (_, i) => dealPass(BUILT_IN, how(i + 1)));

  it("gives both of them a lie a lap, the last ones their own and for double, and one more to whoever the coin lands on", () => {
    for (const turns of deals) {
      expect(turns).toHaveLength(TURNS + MORE);
      expect(turns.slice(0, TURNS).map((t) => t.liar)).toEqual([0, 1, 0, 1, 0, 1]);
      expect(turns.map((t) => t.own)).toEqual([false, false, false, false, true, true, true]);
      expect(turns.map((t) => worthOf(t, true))).toEqual([1, 1, 1, 1, 2, 2, 2]);
      expect(turns.map((t) => worthOf(t, false))).toEqual([2, 2, 2, 2, 4, 4, 4]);
    }
    const tossed = deals.filter((turns) => turns[TURNS]!.liar === 0).length / deals.length;
    expect(tossed).toBeGreaterThan(0.3);
    expect(tossed).toBeLessThan(0.7);
  });

  it("has none of the last game's lines while there are others", () => {
    for (const [i, first] of deals.entries()) {
      const next = dealPass(BUILT_IN, how(i + 100), new Set(first.map((t) => t.story.id)), first);
      for (const [all, key] of [[COACH, "coach"], [GRILLS, "grill"], [SURE, "sure"]] as const) {
        expect(all.length).toBeGreaterThanOrEqual(2 * (TURNS + MORE));
        for (const t of next) expect(first.map((x) => x[key])).not.toContain(t[key]);
      }
    }
  });

  it("has none of them twice in a game, whatever they're for, and not in the same order in the next one", () => {
    for (const key of Object.keys(LINES) as (keyof typeof LINES)[]) {
      expect(LINES[key].length, key).toBeGreaterThanOrEqual(TURNS + MORE);
      for (const turns of deals) expect(new Set(turns.map((t) => t[key])).size, key).toBe(turns.length);
      expect(new Set(deals.map((turns) => turns[0]![key])).size, key).toBeGreaterThan(4);
    }
  });

  it("never brings a story twice, nor two dogs that run two races, nor two of the same subject close together, nor the same question twice", () => {
    for (const turns of deals) {
      expect(new Set(turns.map((t) => t.story.emoji)).size).toBe(turns.length);
      turns.forEach((t, i) => expect(turns.slice(Math.max(0, i - 3), i).map((x) => x.story.topic)).not.toContain(t.story.topic));
      expect(new Set(turns.map((t) => t.story.id)).size).toBe(turns.length);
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
    expect(neat(wiki, shuttle!, "it's Bob's \"car\"")).toBe("it’s Bob’s “car”");
    // However it's typed: with quotes, a period, or both, in any order.
    for (const typed of ["yum", "“yum.”", "\"yum\"", "\"yum.\"", "yum. ", "\"yum\".", "Yum?!"]) expect(neat(wiki, quick!, typed).toLowerCase(), typed).toBe("“yum.”");
    for (const typed of ["“yum.”", "\"yum\"", "\"yum\".", "\"yum!\""]) expect(neat(h, bitAt(h, "nothing at all."), typed), typed).toBe("“yum.”");
  });

  it("doesn't say the word that's there already once more", () => {
    // (“…comes from a shuttle bus”, and “means” in front of the last one.)
    for (const typed of ["a haunted sofa", "an haunted sofa", "the haunted sofa", "A haunted sofa"]) expect(neat(wiki, shuttle!, typed), typed).toBe("haunted sofa");
    for (const typed of ["in Ohio", "In Ohio"]) expect(neat(wiki, hawaii!, typed), typed).toBe("Ohio");
    expect(neat(wiki, hawaii!, "the Moon")).toBe("the Moon");
    // (Only a word that's all there is of it stays: “a”, on a tile of its own.)
    expect(neat(wiki, shuttle!, "a")).toBe("a");
    expect(neat(wiki, shuttle!, "a-frame")).toBe("a-frame");
    // Nor an “a” where it says whose, how many or what kind: “his [hat]”, “a peeled [grape]”, “3,000 [ducks]”.
    const typed = (id: string, truth: string, lie: string) => {
      const { parts } = bends.find((b) => b.id === id)!;
      return neat(parts, bitAt(parts, truth), lie);
    };
    for (const [id, truth] of [["corporal-bear", "serial number"], ["vacuum-army", "robot vacuum"], ["musk-car-asteroid", "car"], ["potato-trick", "potato"], ["missile-mail", "letters"], ["camel-botox-2026", "beauty contest"], ["olympic-wolfdog-2026", "ski race"], ["fake-olympic-torch", "mayor"], ["cat-captions-1870s", "1870s"]] as const) for (const article of ["a", "The"]) expect(typed(id, truth, `${article} duck`), id).toBe("duck");
    // It stays where there's room for it, without the capital it gets when it's dictated.
    for (const [id, truth] of [["salmon-hats", "killer whales"], ["cheeto-charizard", "a Pokémon"], ["kermit-doctorate", "Kermit the Frog"], ["paint-drying-movie", "suitable for everyone"], ["blank-canvases", "$84,000"]] as const) expect(typed(id, truth, "A duck"), id).toBe("a duck");
    expect(typed("white-house-raccoon", "President Coolidge", "a duck")).toBe("A duck");
    expect(typed("blank-canvases", "“Take the Money and Run.”", "The End")).toBe("“The End.”");
    for (const { id, parts } of bends)
      parts.forEach((p, bit) => {
        if (p.bit) for (const article of ["a", "an", "the", "The"]) expect(bent(asTold(parts, { bit, text: neat(parts, bit, `${article} duck`) })), id).not.toMatch(/(^| )(an?|the|his|its|their|own|one|two|\S+’s) (an?|the) duck/i);
      });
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
    for (const typed of ["", "space shuttle", "school bus"]) expect(isTrue(wiki, shuttle!, typed), typed).toBe(false);
    expect(isTrue(wiki, quick!, "Quick")).toBe(true);
    // Nor when it only spells it another way.
    for (const [truth, all] of Object.entries({ "Häagen-Dazs": ["Haagen-Dazs", "haagen dazs", "HÄAGENDAZS"], "McDonald’s": ["McDonalds", "mc donald's", "Mcdonald’s"], "1870s": ["1870's", "1870 s"], wolfdog: ["wolf dog", "wolf-dog", "a Wolf Dog"], ten: ["10"], Twenty: ["20"], "nine days": ["9 days", "nine  Days"], "$87,840": ["87840", "$87840", "87,840"], "a Pokémon": ["Pokemon", "the pokemon"], bloodhound: ["blood hound"] })) {
      const { parts } = bends.find((b) => b.parts.some((p) => p.bit && p.text === truth))!;
      for (const typed of all) expect(isTrue(parts, bitAt(parts, truth), typed), typed).toBe(true);
      for (const typed of ["duck", "11", "19", "1970s", "McDuck"]) expect(isTrue(parts, bitAt(parts, truth), typed), `${typed} for ${truth}`).toBe(false);
    }
  });

  it("isn't one either when it only calls what's so something else", () => {
    for (const typed of ["bus", "a shuttle", "Airport Bus"]) expect(isTrue(wiki, shuttle!, typed), typed).toBe(true);
    for (const typed of ["fast", "“Speedy.”"]) expect(isTrue(wiki, quick!, typed), typed).toBe(true);
    const potato = bends.find((b) => b.id === "potato-trick")!.parts;
    // (They did fine him, before they fired him.)
    for (const typed of ["fined him", "let him go"]) expect(isTrue(potato, bitAt(potato, "fired him"), typed), typed).toBe(true);
    expect(isTrue(potato, bitAt(potato, "fired him"), "hugged him")).toBe(false);
    for (const { id, parts } of bends)
      parts.forEach((p, bit) => {
        for (const so of p.same ?? []) expect(isTrue(parts, bit, so), `${id}: ${so}`).toBe(true);
        // Whatever Oo has for it is a lie.
        for (const lie of [p.fib, p.plain]) if (p.bit && lie) expect(isTrue(parts, bit, lie), `${id}: ${lie}`).toBe(false);
      });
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
    for (const word of ["octopus", "igloo", "honest mistake", "8-year-old", "11-foot dog", "uninvited guest", "X-ray", "80s movie", "unidentified fish", "Xbox", "FBI agent", "fbi agent", "MRI", "SUV", "NBA player", "NFL game", "RV", "herb garden", "herb", "1800s duck", "1870 duck", "18,000-foot duck", "umbrella", "ugly duck", "urge", "usher", "utter mess", "F", "M&M", "R2-D2", "NFT", "Uber", "upset owl"]) expect(say(word)).toContain(`from an ${word} in`);
    for (const word of ["haunted sofa", "unicorn", "used car", "one-man band", "UFO", "1980s movie", "110-foot dog", "Ukrainian egg", "European nap", "ukulele", "urinal", "utensil", "USB stick", "UPS truck", "URL", "Ouija board", "ewe", "U-turn", "US senator", "utopia", "union", "one-eyed cat", "uranium mine", "LEGO castle", "NASA nap", "SMELLY SOCK", "McDonald’s", "Herbie", "T-shirt", "duck"]) expect(say(word)).toContain(`from a ${word} in`);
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

  it("keeps every tile where it is, whatever's on it, or the second tap would miss", () => {
    for (const { id, parts } of bends)
      for (const width of [398, 361, 329, 276]) {
        const long = parts.map((p) => (p.bit ? { text: p.text, bit: true, em: Math.max(...[p.text, p.fib!, p.plain ?? ""].map(lineWidth)) } : p));
        const size = fibSize(long, width, 330, [29, 27, 25, 23, 21, 19, 17, 15]);
        const now = (lie: Pick<Lie, "bit" | "text"> | null) => heldStill(asTold(parts, lie), long, width, size);
        const lineOf = (lie: Pick<Lie, "bit" | "text"> | null) => now(lie).map((row) => row.flat().map((b) => b.bit ?? b.text.replace(/^(a)n$/i, "$1")));
        const still = lineOf(null);
        // (A tile too wide for a line of its own is cut in two, and then it's laid out by what's on it.)
        if (now(null).flat(2).some((b) => b.split) || laidOut(long, width, size, true).flat(2).some((b) => b.split)) continue;
        parts.forEach((p, bit) => {
          if (!p.bit) return;
          for (const text of [p.fib!, ...(p.plain ? [p.plain] : [])]) {
            expect(lineOf({ bit, text }), `${id}: ${text}`).toEqual(still);
            const rows = now({ bit, text });
            // What's on it is there, and only there; and no line runs out of the glass.
            expect(rows.flat(2).filter((b) => b.bit !== undefined).map((b) => b.text)).toEqual(parts.flatMap((x, i) => (x.bit ? [i === bit ? text : x.text] : [])));
            for (const row of rows) expect(row.reduce((n, c, i) => n + (i ? TILE.space : 0) + c.reduce((m, b) => m + lineWidth(b.text) + (b.bit === undefined ? 0 : 2 * TILE.pad), 0), 0) * size, `${id}: ${text}`).toBeLessThanOrEqual(width);
            for (const b of rows.flat(2)) expect(b.em).toBeUndefined();
          }
        });
      }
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
  const t = (own: boolean, liar: 0 | 1 = 0): PassTurn => ({ story: bends[0]!, liar, own, ...said });

  it("is two points for whoever fooled the other, one for whoever saw through it, and twice that on the last lap", () => {
    const told = [wentAs(t(false, 0), false), wentAs(t(false, 1), true), wentAs(t(true, 0), true), wentAs(t(true, 1), false)];
    const all = scores(2, told);
    // One fooled the other, then caught them, then was caught, then was fooled: 2 + 1, and 2 + 4.
    expect(all.map((s) => s.points)).toEqual([3, 6]);
    expect(all.map((s) => s.fooled)).toEqual([1, 1]);
    expect(crowned(all)).toEqual([1]);
    expect(other(0)).toBe(1);
  });

  it("goes on for one more lie when they're dead even, and only then; and that settles it", () => {
    const turns = dealPass(BUILT_IN, how(9));
    let ties = 0;
    for (let mask = 0; mask < 2 ** turns.length; mask += 1) {
      const told = turns.map((x, i) => wentAs(x, Boolean(mask & (1 << i))));
      const six = told.slice(0, TURNS);
      const all = scores(2, six);
      for (let at = 0; at < TURNS - 1; at += 1) expect(goesOn(at, told.slice(0, at + 1))).toBe(true);
      expect(goesOn(TURNS - 1, six)).toBe(all[0]!.points === all[1]!.points);
      if (!even(six)) {
        // (Whoever has the crown has more points, or it looks rigged.)
        expect(crowned(all)).toHaveLength(1);
        continue;
      }
      ties += 1;
      expect(goesOn(TURNS, told)).toBe(false);
      expect(even(told)).toBe(false);
      // It's whoever it goes to: caught, the other one has won, and otherwise they have.
      const { liar } = turns[TURNS]!;
      expect(crowned(scores(2, told))).toEqual([mask & (1 << TURNS) ? other(liar) : liar]);
    }
    // With every way it can go as likely as any other, about one game in five needs it.
    expect(ties / 2 ** turns.length).toBeGreaterThan(0.1);
    expect(ties / 2 ** turns.length).toBeLessThan(0.26);
    // Two who catch each other every time are dead even, and that's when it's called for most.
    expect(even(turns.slice(0, TURNS).map((x) => wentAs(x, true)))).toBe(true);
  });

  it("has Oo say its piece: on an odd lie, on a plain one, on what nobody checks, and on your own words", () => {
    const turn = t(false);
    const parts = turn.story.parts;
    const slip = parts.findIndex((p) => p.slip);
    const odd = parts.findIndex((p) => p.bit && !p.slip);
    expect(remark(turn, { bit: odd, text: parts[odd]!.fib!, own: false }, true, 0)).toBe(parts[odd]!.oo);
    expect(remark(turn, { bit: slip, text: parts[slip]!.fib!, own: false }, false, 0)).toMatch(/^Nobody checks .*\.$/);
    expect(remark(turn, { bit: slip, text: parts[slip]!.fib!, own: false }, true, 0)).toMatch(/^Somebody checked .*!$/);
    expect(REMARKS.plain).toContain(remark(turn, { bit: odd, text: parts[odd]!.plain!, own: false }, false, 5));
    expect(REMARKS.dull).toContain(remark(turn, { bit: odd, text: parts[odd]!.plain!, own: false }, true, 6));
    expect(REMARKS.sold).toContain(remark(turn, { bit: slip, text: "x", own: true }, false, 7));
    expect(REMARKS.caught).toContain(remark(t(true), { bit: slip, text: "x", own: true }, true, 7));
    for (const s of [...REMARKS.sold, ...REMARKS.caught, ...REMARKS.plain, ...REMARKS.dull]) expect(s.length, s).toBeLessThanOrEqual(28);
    const pirate = hatsOn("2027-06-02").find((h) => h.name === "Pirate")!;
    const lie = { bit: slip, text: "x" };
    expect(howItWent(turn, pirate, { ...lie, own: false }, false, 0)).toBe("That’s 2 points for the Pirate. Show them!");
    expect(howItWent(t(true), pirate, { ...lie, own: true }, false, 4)).toBe("That’s 4 points for the Pirate’s very own lie.");
    expect(howItWent(t(true), pirate, { ...lie, own: true }, true, 4)).toBe("You saw right through the Pirate.");
  });

  it("lets out Oo's odd lies that nobody told, with what Oo has to say to them, and never the one that would have worked", () => {
    for (const b of bends) {
      const turn = { ...t(false), story: b };
      const odd = b.parts.flatMap((p, i) => (p.bit && !p.slip ? [i] : []));
      const all = (lie: Lie | null) => unsaid(turn, lie).map((p) => p.fib);
      expect(odd).toHaveLength(2);
      // Left all true, or in their own words, or a plain one: both of them. One of the two told: the other.
      const both = odd.map((i) => b.parts[i]!.fib!);
      expect(all(null)).toEqual(both);
      for (const [n, bit] of odd.entries()) {
        expect(all({ bit, text: "x", own: true })).toEqual(both);
        expect(all({ bit, text: b.parts[bit]!.plain!, own: false })).toEqual(both);
        expect(all({ bit, text: both[n]!, own: false })).toEqual([both[1 - n]]);
      }
      for (const p of unsaid(turn, null)) {
        expect(p.oo, b.id).toBeTruthy();
        expect(p.slip).toBeUndefined();
      }
    }
  });

  it("finds you out by the bit you bent, or, with none bent, by being believed", () => {
    const lie = { bit: 3, text: "x", own: true };
    expect([foundOut(lie, 3), foundOut(lie, 1), foundOut(lie, null)]).toEqual([true, false, false]);
    expect([foundOut(null, 3), foundOut(null, null)]).toEqual([false, true]);
  });

  it("has Oo say its piece about the plain truth, too", () => {
    const turn = t(false);
    expect(REMARKS.honest).toContain(remark(turn, null, true, 3));
    expect(REMARKS.doubted).toContain(remark(turn, null, false, 8));
    for (const s of [...REMARKS.honest, ...REMARKS.doubted]) expect(s.length, s).toBeLessThanOrEqual(28);
    const pirate = hatsOn("2027-06-02").find((h) => h.name === "Pirate")!;
    expect(howItWent(turn, pirate, null, true, 2)).toBe("The Pirate didn’t lie. You knew.");
    expect(howItWent(turn, pirate, null, false, 3)).toBe("That’s 2 points for the Pirate, for doing nothing.");
  });

  it("has something to try before you tap that fits on a line, whoever it's about, and something to do about your face", () => {
    const hats = hatsOn("2027-06-02");
    const widest = Math.max(...[...COACH, ...GUILTY].map(lineWidth), ...[...GRILLS, ...SURE].flatMap((g) => hats.map((h) => lineWidth(grilled(g, h)))));
    for (const all of Object.values(LINES)) expect(new Set(all).size).toBe(all.length);
    // (Said to both of them, on a line of its own; and with a capital only where the sentence starts.)
    for (const h of hats) for (const x of HANDED) expect(lineWidth(grilled(x, h)) * 15.5, x).toBeLessThanOrEqual(353);
    expect(grilled("{} looks very innocent.", hats[0]!)).toBe(`The ${hats[0]!.name} looks very innocent.`);
    expect(grilled("Trust {}. Or don’t.", hats[0]!)).toBe(`Trust the ${hats[0]!.name}. Or don’t.`);
    for (const x of NICE) expect(wordWidth(x) * 20, x).toBeLessThanOrEqual(300);
    // And the other one has something to do in the meantime, on a line of its own.
    for (const a of AWAY) for (const h of hats) expect(lineWidth(a.replace("{}", h.name)) * 15.5, a).toBeLessThanOrEqual(353 * 1.14);
    // (At 14.5 points, on 343: a small iPhone; the narrowest steps its letters down.)
    expect(widest * 14.5).toBeLessThanOrEqual(343 * 1.06);
  });

  it("knows when the crown can't change heads anymore, and then the last lie is told for the frame", () => {
    const turns = dealPass(BUILT_IN, how(5));
    // Every way the first five can go, against every way the last one can.
    for (let mask = 0; mask < 2 ** (TURNS - 1); mask += 1) {
      const told = turns.slice(0, TURNS - 1).map((x, i) => wentAs(x, Boolean(mask & (1 << i))));
      const ends = [true, false].map((x) => {
        const [a, b] = scores(2, [...told, wentAs(turns[TURNS - 1]!, x)]).map((s) => s.points) as [number, number];
        return a === b ? null : a > b ? 0 : 1;
      });
      expect(crownedEarly(turns, told)).toBe(ends[0] === ends[1] ? ends[0] : null);
    }
    const kept = (found: string) => [...found].map((x, i) => wentAs(turns[i]!, x === "F"));
    // Fooled every time, and never once fooling anybody: 8 to nothing before the last turn.
    expect(crownedEarly(turns, kept("MFMFM"))).toBe(0);
    expect(crownedEarly(turns, kept("FFFFF"))).toBeNull();
    // (Not before that turn has come.)
    expect(crownedEarly(turns, kept("MFMF"))).toBeNull();
    const lies: Lie[] = turns.slice(0, TURNS).map((x, i) => ({ bit: x.story.parts.findIndex((p) => p.bit), text: `lie ${i}`, own: i > 3 }));
    // It hangs in front even when it was caught, and the ones that got by are behind it.
    expect(framed(turns, lies, kept("MFMFMF")).map((x) => x.lie?.text)).toEqual(["lie 5", "lie 4"]);
    expect(framed(turns, lies, kept("FFFFMF")).map((x) => x.lie?.text)).toEqual(["lie 4", "lie 5"]);
  });

  it("frames the lies in their own words: first one that got by, and by whoever hasn't got the crown", () => {
    const turns = dealPass(BUILT_IN, how(11));
    const bit = (i: number) => turns[i]!.story.parts.findIndex((p) => p.bit);
    const lies = (own: readonly number[]): Lie[] => turns.map((_, i) => ({ bit: bit(i), text: `lie ${i}`, own: own.includes(i) }));
    const told = (found: string) => [...found].map((x, i) => wentAs(turns[i]!, x === "F"));
    const best = (...of: Parameters<typeof framed>) => framed(...of)[0] ?? null;
    // The last two are always their own. Seat 0 lies on turns 0, 2 and 4.
    expect(best(turns, lies([4, 5]), told("FFFFMF"))).toMatchObject({ turn: turns[4], sold: true });
    expect(best(turns, lies([4, 5]), told("FFFFFM"))).toMatchObject({ turn: turns[5], sold: true });
    // Both got by: it's the other one's who lost. And level, the last one.
    expect(best(turns, lies([4, 5]), told("FMFMMM"))).toMatchObject({ turn: turns[4], sold: true });
    expect(best(turns, lies([4, 5]), told("MFMFMM"))).toMatchObject({ turn: turns[5], sold: true });
    expect(best(turns, lies([4, 5]), told("FFMMMM"))).toMatchObject({ turn: turns[5], sold: true });
    // One from the second lap that got by beats two from the last that didn't.
    expect(best(turns, lies([2, 4, 5]), told("FFMFFF"))).toMatchObject({ turn: turns[2], sold: true });
    expect(best(turns, lies([4, 5]), told("MMMMFF"))?.sold).toBe(false);
    // (Oo's own lies don't hang there.)
    expect(best(turns, lies([]), told("MMMMMM"))).toBeNull();
    // A true story that got burned does, when no lie got by; one that was believed is nobody's shame.
    const kept = (own: readonly number[], none: readonly number[]) => lies(own).map((x, i) => (none.includes(i) ? null : x));
    expect(best(turns, kept([4], [5]), told("FFFFFM"))).toMatchObject({ turn: turns[5], lie: null, sold: true });
    expect(best(turns, kept([4], [5]), told("FFFFMM"))).toMatchObject({ turn: turns[4], sold: true });
    expect(best(turns, kept([4], [5]), told("FFFFFF"))).toMatchObject({ turn: turns[4], sold: false });
    expect(best(turns, kept([], [2, 3, 4, 5]), told("FFFFFF"))).toBeNull();
    const hats = hatsOn("2027-06-02");
    const two = [hats.find((h) => h.name === "Pirate")!, hats.find((h) => h.name === "Diva")!] as const;
    expect(signed({ turn: turns[5]!, lie: lies([5])[5]!, sold: true }, two)).toBe("The Diva said it. The Pirate bought it.");
    expect(signed({ turn: turns[4]!, lie: lies([4])[4]!, sold: false }, two)).toBe("The Pirate said it. The Diva didn’t buy it.");
    expect(signed({ turn: turns[4]!, lie: null, sold: true }, two)).toBe("The Pirate told the truth. The Diva burned it.");
  });

  it("goes to a friend with the lie in it, and not a word on which bit that is", () => {
    const turn: PassTurn = { story: bends.find((b) => b.id === "wiki-shuttle")!, liar: 0, own: true, ...said };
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
      // (With the sentence's own punch line: the claim's may answer something this one never said.)
      expect(answerText(plain)).toContain(`It’s TROO. ${b.punch}`);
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
