import { describe, expect, it } from "vitest";
import { ANTICS, REST, lengthOf, type Pose } from "../src/lib/troolies/antics";
import { LOOKS } from "../src/lib/troolies/looks";

const ALL = LOOKS.map((k) => ({ id: k.id, name: k.name, line: k.line, ...ANTICS[k.id] }));

describe("what Oo does with what it has on", () => {
  it("is another thing for each look, with two lines to say", () => {
    expect(Object.keys(ANTICS).sort()).toEqual(LOOKS.map((k) => k.id).sort());
    expect(new Set(ALL.map((a) => JSON.stringify(a.does))).size).toBe(ALL.length);
    const said = ALL.flatMap((a) => a.says);
    expect(new Set(said).size).toBe(said.length);
    // (One line in its bubble, on the smallest phone too; and never the line the look comes with, which is right under it.)
    for (const a of ALL) for (const s of a.says) {
      expect(s.length, s).toBeLessThanOrEqual(25);
      expect(s, s).not.toMatch(/['"]|—/);
      expect(s).not.toBe(a.line);
    }
  });

  it("is over in a moment", () => {
    for (const a of ALL) {
      expect(lengthOf(a), a.id).toBeGreaterThanOrEqual(250);
      expect(lengthOf(a), a.id).toBeLessThanOrEqual(1500);
      for (const [ms] of a.does) expect(ms, a.id).toBeGreaterThanOrEqual(70);
    }
  });

  it("stays where Oo is: no pose takes it off its place, or makes it nothing", () => {
    for (const a of ALL)
      for (const [, to] of a.does) {
        const p: Pose = { ...REST, ...to };
        expect(Math.abs(p.x), a.id).toBeLessThanOrEqual(0.6);
        expect(p.y, a.id).toBeGreaterThanOrEqual(-0.8);
        expect(p.y, a.id).toBeLessThanOrEqual(0.25);
        expect(Math.min(p.wide, p.tall), a.id).toBeGreaterThanOrEqual(0.04);
        expect(Math.max(p.wide, p.tall), a.id).toBeLessThanOrEqual(1.5);
      }
  });

  it("ends the right way up: it springs back from a tilt, and a whole turn is back where it was", () => {
    for (const a of ALL) {
      const last = { ...REST, ...a.does[a.does.length - 1]![1] };
      expect(Math.abs(last.turn - Math.round(last.turn)), a.id).toBeLessThanOrEqual(0.08);
    }
    expect(ANTICS.cap.does[ANTICS.cap.does.length - 1]![1].turn).toBe(1);
  });
});
