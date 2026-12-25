import { describe, expect, it } from "vitest";
import { DAY_LANDINGS, landingLine } from "../src/lib/troolies/landings";
import { LIGHTER, inTwo, layoutFor, lineWidth } from "../src/lib/troolies/layout";
import { FEAT_LOOKS, inItsDays } from "../src/lib/troolies/looks";
import { FOOLS, OWNED_UP, SHOW, foolsSay, hasFireworks, isFoolsDay, rocketAt } from "../src/lib/troolies/special";
import { DAY_LINES } from "../src/lib/troolies/taglines";
import { dailyFlight } from "../src/lib/troolies/flight";
import { BUILT_IN } from "../src/lib/troolies/deck";
import { startRun, type Run } from "../src/lib/troolies/game";

describe("the days with something of their own", () => {
  it("has fireworks on three nights of the year, and a joke on one", () => {
    expect(["2026-12-31", "2027-01-01", "2027-07-04", "2031-07-04"].every(hasFireworks)).toBe(true);
    expect(["2026-12-30", "2027-01-02", "2027-04-01", "2026-12-25"].some(hasFireworks)).toBe(false);
    expect(isFoolsDay("2027-04-01")).toBe(true);
    expect(isFoolsDay("2027-04-02")).toBe(false);
  });

  it("sends the rockets up on the screen, spread out, one after another", () => {
    for (const [w, h] of [[320, 568], [393, 852], [430, 932], [1032, 1376]] as const) {
      const all = Array.from({ length: SHOW.many }, (_, n) => rocketAt(n, w, h, 5));
      for (const [i, r] of all.entries()) {
        expect(r.x).toBeGreaterThan(w * 0.1);
        expect(r.x).toBeLessThan(w * 0.9);
        expect(r.from).toBeGreaterThan(0);
        expect(r.from).toBeLessThan(w);
        // In the top part of the sky, and never as large as the screen.
        expect(r.y).toBeGreaterThanOrEqual(h * SHOW.high[0]);
        expect(r.y).toBeLessThanOrEqual(h * SHOW.high[1]);
        expect(r.reach).toBeLessThan(w * 0.31);
        const next = all[i + 1];
        if (next) {
          expect(Math.abs(next.x - r.x)).toBeGreaterThan(w * 0.15);
          expect(next.color).not.toBe(r.color);
        }
        // Three are up at most: the fourth comes once the first has burst and faded.
        if (all[i + 3]) expect(all.slice(i, i + 3).reduce((ms, x) => ms + x.wait, 0)).toBeGreaterThan(SHOW.climbMs + 1500);
      }
      // Every color has its turn.
      expect(new Set(all.map((r) => r.color)).size).toBe(5);
      expect(rocketAt(3, w, h, 5)).toEqual(rocketAt(3, w, h, 5));
    }
  });

  it("owns up to its joke before anybody has turned the phone off", () => {
    expect(FOOLS.readMs + FOOLS.ownMs).toBeLessThan(6000);
    expect(foolsSay(8)).toBe("0 of 8 right. Nobody has ever done that before.");
    // On two lines at most, on the narrowest iPhone and with the largest letters.
    for (const text of [foolsSay(8), OWNED_UP]) {
      const lines = inTwo(text, 272, 17 * LIGHTER).split("\n");
      expect(lines.length === 2 || lineWidth(text) * 17 * LIGHTER < 2 * 262, text).toBe(true);
    }
  });

  const landed = (day: string, right: boolean): Run => {
    const stops = dailyFlight(BUILT_IN, day);
    const run = startRun("daily", day, stops, null, [], 1, -1);
    return { ...run, at: stops.length, marks: stops.map((s, i) => ({ id: s.id, kind: s.kind, ok: right || i !== 2, points: 100, ...(s.kind === "boss" ? { hits: 3 } : {}) })) };
  };

  it("lands with a line of the day's own, unless the flight was perfect", () => {
    expect(landingLine(landed("2026-12-31", false), 5)).toBe(DAY_LANDINGS["12-31"]);
    expect(landingLine(landed("2027-01-01", false), 6)).toBe(DAY_LANDINGS["01-01"]);
    expect(landingLine(landed("2026-12-31", true), 5)).not.toBe(DAY_LANDINGS["12-31"]);
    expect(landingLine(landed("2026-12-30", false), 5)).not.toBe(DAY_LANDINGS["12-31"]);
    // A free flight isn't the day's.
    expect(landingLine({ ...landed("2026-12-31", false), mode: "free" }, 5)).not.toBe(DAY_LANDINGS["12-31"]);
  });

  it("keeps those lines short, plain, and in the game's own voice", () => {
    for (const line of [...Object.values(DAY_LANDINGS), ...Object.values(DAY_LINES), OWNED_UP, foolsSay(8)]) {
      expect(line.length, line).toBeLessThanOrEqual(54);
      expect(line).not.toMatch(/['"]|—|viral|scoop/i);
    }
    for (const day of [...Object.keys(DAY_LANDINGS), ...Object.keys(DAY_LINES)]) expect(Number.isNaN(Date.parse(`2028-${day}T12:00:00Z`)), day).toBe(false);
    // New Year's has its hat on for the fireworks.
    const party = FEAT_LOOKS.find((k) => k.id === "party")!;
    expect(["2026-12-31", "2027-01-01"].every((day) => inItsDays(party, day))).toBe(true);
    expect(layoutFor({ w: 320, h: 568, top: 20, bottom: 0 }).cw - 48).toBe(272);
  });
});
