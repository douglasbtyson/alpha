import { describe, expect, it } from "vitest";
import { placeBelow, placeParams, type Place } from "../src/lib/backForward";
import {
  TRAVEL,
  armOpacity,
  armReach,
  arrived,
  attachFor,
  attachPoint,
  cameraAt,
  canLeave,
  collarLit,
  courseOf,
  hqLook,
  isScoopScreen,
  keepHqLook,
  keepScoopLook,
  landingAt,
  layerAt,
  leaverOf,
  litOpacity,
  onSetOff,
  pendingTrip,
  rememberAttach,
  rowEnd,
  rowFor,
  rowPoint,
  rowTop,
  rowsInView,
  sampled,
  scoopLook,
  seenAt,
  setOff,
  skyAt,
  span,
  summaryOf,
  tripFor,
  tripGoesTo,
  zoomAt,
  type Box,
  type HqLook,
  type Trip,
} from "../src/lib/travel";
import { shiftPath, sidePath, type Point } from "../src/lib/tree3d";
import type { RecordSummary } from "../src/lib/types";

const W = 393;
/** Both pages under the same title bar, on a phone 852 points tall. */
const PAGE: Box = { top: 99, h: 753 };

/** A move from a row `rowY` points down the window to a scoop whose title's middle is 54 points below the top of its page. */
const tripFrom = (rowY: number, over: Partial<Trip> = {}): Trip => ({
  to: "scoop",
  id: "abc",
  row: { x: W - TRAVEL.rowInset, y: rowY },
  attach: { x: TRAVEL.edge, y: PAGE.top + 54 },
  hq: PAGE,
  scoop: PAGE,
  hqScroll: 0,
  scoopScroll: 0,
  at: 1000,
  ...over,
});

/** Where a point of a page shows on screen when its screen draws the move (React Native's transform, about the page's middle). */
function drawnAt(p: number, trip: Trip, side: "hq" | "scoop", local: Point): Point {
  const k = courseOf(trip, W);
  const box = side === "hq" ? trip.hq : trip.scoop;
  const t = layerAt(p, k, box, side === "hq" ? { x: 0, y: 0 } : k.off);
  const o = { x: W / 2, y: box.top + box.h / 2 };
  return { x: o.x + t.x + t.scale * (local.x - o.x), y: o.y + t.y + t.scale * (local.y + box.top - o.y) };
}

describe("routing a pipe across, then up or down, then across", () => {
  it("runs straight across when the ends line up", () => {
    expect(sidePath({ x: 0, y: 50 }, { x: 100, y: 50.2 })).toEqual([
      { x: 0, y: 50 },
      { x: 100, y: 50 },
    ]);
  });
  it("turns up or down at the middle (or where asked), with only straight pieces", () => {
    const r = sidePath({ x: 0, y: 300 }, { x: 100, y: 60 }, 40);
    expect(r).toEqual([
      { x: 0, y: 300 },
      { x: 40, y: 300 },
      { x: 40, y: 60 },
      { x: 100, y: 60 },
    ]);
  });
  it("moves a route", () => {
    expect(shiftPath([{ x: 1, y: 2 }], 10, -1)).toEqual([{ x: 11, y: 1 }]);
  });
});

describe("where My HQ and a scoop sit in the world", () => {
  it("puts the scoop's screen one screen and the gap to the right, as far down as its row is below its title, so the arm runs level", () => {
    const trip = tripFrom(640);
    const k = courseOf(trip, W);
    expect(span(W)).toBeCloseTo(W * (1 + TRAVEL.gap));
    expect(k.off.x).toBeCloseTo(span(W));
    expect(k.off.y).toBeCloseTo(640 - (PAGE.top + 54));
    // Level: one height from the row's right end to the scoop screen's left side.
    expect(k.arm).toEqual({ x0: W - TRAVEL.rowInset, x1: span(W) + TRAVEL.edge, y: 640 });
    // A row above the title puts the scoop's screen higher than My HQ.
    expect(courseOf(tripFrom(120), W).off.y).toBeLessThan(0);
  });
});

describe("the view moving from My HQ to a scoop", () => {
  for (const rowY of [140, 400, 640, 800]) {
    const trip = tripFrom(rowY);
    const k = courseOf(trip, W);
    it(`starts on My HQ and ends on the scoop's screen, each just as it is at rest (row at ${rowY})`, () => {
      expect(layerAt(0, k, PAGE, { x: 0, y: 0 })).toEqual({ x: 0, y: 0, scale: 1 });
      const end = layerAt(1, k, PAGE, k.off);
      expect(end.x).toBeCloseTo(0, 6);
      expect(end.y).toBeCloseTo(0, 6);
      expect(end.scale).toBe(1);
    });
    it(`shows both screens whole, side by side, at the middle (row at ${rowY})`, () => {
      const corners = (dx: number, dy: number) => [
        { x: dx, y: PAGE.top + dy },
        { x: dx + W, y: PAGE.top + dy },
        { x: dx, y: PAGE.top + PAGE.h + dy },
        { x: dx + W, y: PAGE.top + PAGE.h + dy },
      ];
      for (const c of [...corners(0, 0), ...corners(k.off.x, k.off.y)]) {
        const s = seenAt(TRAVEL.swap, k, c);
        expect(s.x).toBeGreaterThanOrEqual(-0.01);
        expect(s.x).toBeLessThanOrEqual(W + 0.01);
        expect(s.y).toBeGreaterThanOrEqual(PAGE.top - 0.01);
        expect(s.y).toBeLessThanOrEqual(PAGE.top + PAGE.h + 0.01);
      }
      // As big as they can be and still both fit.
      expect(k.small).toBeCloseTo(Math.min((W - 2 * TRAVEL.room) / (span(W) + W), (PAGE.h - 2 * TRAVEL.room) / (PAGE.h + Math.abs(k.off.y))), 6);
      expect(zoomAt(TRAVEL.swap, k)).toBeCloseTo(1, 6);
    });
    it(`travels on a slant, across and down together, with no screen ever fading (row at ${rowY})`, () => {
      let last = cameraAt(0, k);
      for (let i = 1; i <= 40; i++) {
        const now = cameraAt(i / 40, k);
        // Across all the way, and down (or up) all the way, never back.
        expect(now.pan.x).toBeGreaterThanOrEqual(last.pan.x - 1e-9);
        if (k.off.y >= 0) expect(now.pan.y).toBeGreaterThanOrEqual(Math.min(last.pan.y, k.half.y) - 1e-9);
        last = now;
      }
      expect(cameraAt(TRAVEL.swap, k).pan).toEqual(k.half);
      expect(cameraAt(TRAVEL.swap, k).scale).toBeCloseTo(k.small, 9);
    });
  }

  it("pulls back as it leaves a screen and closes in as it arrives, easing to a stop at the middle", () => {
    const k = courseOf(tripFrom(500), W);
    expect(cameraAt(0.25, k).scale).toBeLessThan(1);
    expect(cameraAt(0.25, k).scale).toBeGreaterThan(k.small);
    expect(cameraAt(0.75, k).scale).toBeGreaterThan(k.small);
    // Nearly still on either side of the middle, so a pause there (while a scoop loads) doesn't jolt.
    const before = cameraAt(TRAVEL.swap - 0.01, k).pan.x;
    const after = cameraAt(TRAVEL.swap + 0.01, k).pan.x;
    expect(Math.abs(after - before)).toBeLessThan(1);
  });

  it("draws the same world on both screens, so nothing jumps where they change over", () => {
    for (const rowY of [180, 620]) {
      const trip = tripFrom(rowY);
      const k = courseOf(trip, W);
      // The arm's two ends and a corner of each page, as each screen draws them.
      const ends: Point[] = [
        { x: k.arm.x0, y: k.arm.y },
        { x: k.arm.x1, y: k.arm.y },
        { x: 0, y: PAGE.top },
        { x: k.off.x + W, y: PAGE.top + PAGE.h + k.off.y },
      ];
      for (const p of [0.2, TRAVEL.swap, 0.8]) {
        for (const w of ends) {
          const want = seenAt(p, k, w);
          const onHq = drawnAt(p, trip, "hq", { x: w.x, y: w.y - PAGE.top });
          const onScoop = drawnAt(p, trip, "scoop", { x: w.x - k.off.x, y: w.y - k.off.y - PAGE.top });
          expect(onHq.x).toBeCloseTo(want.x, 6);
          expect(onHq.y).toBeCloseTo(want.y, 6);
          expect(onScoop.x).toBeCloseTo(want.x, 6);
          expect(onScoop.y).toBeCloseTo(want.y, 6);
        }
      }
    }
  });

  it("keeps the arm level and in view, between the two screens, at the middle", () => {
    const k = courseOf(tripFrom(700), W);
    const a = seenAt(TRAVEL.swap, k, { x: k.arm.x0, y: k.arm.y });
    const b = seenAt(TRAVEL.swap, k, { x: k.arm.x1, y: k.arm.y });
    expect(a.y).toBeCloseTo(b.y, 9);
    expect(b.x - a.x).toBeGreaterThan(30);
    expect(a.x).toBeGreaterThan(0);
    expect(b.x).toBeLessThan(W);
  });

  it("samples a curve for the phone's animation thread, with the changeover among the samples", () => {
    const s = sampled((p) => p * 2, 10);
    expect(s.inputRange[0]).toBe(0);
    expect(s.inputRange[s.inputRange.length - 1]).toBe(1);
    expect(s.inputRange).toContain(0.5);
    expect(s.outputRange[s.outputRange.length - 1]).toBe(2);
  });
});

describe("the arm", () => {
  it("lights from the end the move starts at, ahead of the view, then turns back to metal", () => {
    expect(armReach(0, "scoop")).toBe(0);
    expect(armReach(TRAVEL.swap, "scoop")).toBe(1);
    expect(armReach(0.6, "scoop")).toBe(1);
    expect(armReach(1, "hq")).toBe(0);
    expect(armReach(0.4, "hq")).toBe(1);
    expect(litOpacity(TRAVEL.swap, "scoop")).toBe(1);
    expect(litOpacity(1, "scoop")).toBe(0);
    expect(litOpacity(0, "hq")).toBe(0);
    expect(litOpacity(1, "hq")).toBe(1);
  });
  it("lights the collar it leaves at once, and the far one when the light gets there", () => {
    expect(collarLit(0.04, "scoop", "hq")).toBe(0);
    expect(collarLit(0.12, "scoop", "hq")).toBeGreaterThan(0);
    expect(collarLit(0.2, "scoop", "scoop")).toBe(0);
    expect(collarLit(TRAVEL.swap, "scoop", "scoop")).toBe(1);
    expect(collarLit(0.9, "hq", "scoop")).toBeGreaterThan(0);
  });
  it("comes out of the row as the move leaves My HQ, and goes back into it there", () => {
    expect(armOpacity(0)).toBe(0);
    expect(armOpacity(0.1)).toBe(1);
    expect(armOpacity(1)).toBe(1);
  });
  it("slides onto the row as it really is, coming back to My HQ", () => {
    const trip = tripFrom(400, { to: "hq", land: { x: W - TRAVEL.rowInset, y: 460 } });
    expect(landingAt(TRAVEL.swap, trip)).toBe(0);
    expect(landingAt(1, trip)).toBe(0);
    expect(landingAt(0, trip)).toBe(60);
    expect(landingAt(TRAVEL.swap / 2, trip)).toBeCloseTo(30);
    expect(landingAt(0, tripFrom(400))).toBe(0);
  });
  it("glides My HQ's drifted stars back into place by the changeover, and out again on the way back", () => {
    expect(skyAt(0)).toBe(0);
    expect(skyAt(TRAVEL.swap)).toBe(1);
    expect(skyAt(1)).toBe(1);
    expect(skyAt(TRAVEL.swap / 2)).toBeCloseTo(0.5);
  });
  it("keeps the row's end and the scoop's title on screen", () => {
    expect(rowEnd(5, W, 700)).toEqual({ x: W - TRAVEL.rowInset, y: TRAVEL.margin });
    expect(rowEnd(900, W, 700)).toEqual({ x: W - TRAVEL.rowInset, y: 700 - TRAVEL.margin });
    expect(rowEnd(300, W, 700).y).toBe(300);
    expect(attachPoint(PAGE, 54, 0)).toEqual({ x: TRAVEL.edge, y: PAGE.top + 54 });
    // Scrolled away: the arm meets the screen at the top of the page instead.
    expect(attachPoint(PAGE, 54, 400)).toEqual({ x: TRAVEL.edge, y: PAGE.top + TRAVEL.margin });
  });
});

describe("drawing My HQ on a scoop's screen", () => {
  const row = (id: string): RecordSummary => ({
    id,
    created_at: "2026-12-09T22:34:00Z",
    demo: false,
    subject: `Scoop ${id}`,
    headline: "",
    rating: "mostly_trustworthy",
    trust_score: 70,
    content_type: "news_article",
    platform: "",
    thumbnail: null,
    disputed: false,
  });
  const look: HqLook = { reports: null, rows: ["a", "b", "c", "d", "e"].map(row), scroll: 0, box: PAGE, padTop: 10, headerH: 138, rowH: 38, gap: 9.6, shift: 0, error: null, open: false };

  it("lays the rows out under the header, as the list does", () => {
    expect(rowTop(look, 0)).toBeCloseTo(10 + 138 + 9.6);
    expect(rowTop(look, 2) - rowTop(look, 1)).toBeCloseTo(38 + 9.6);
    expect(rowTop({ ...look, shift: 3 }, 1)).toBeCloseTo(rowTop(look, 1) + 3);
    expect(rowTop({ ...look, shift: 3 }, 1, true)).toBeCloseTo(rowTop(look, 1));
  });
  it("draws only the rows in view, where they are on the page", () => {
    expect(rowsInView(look, 0, 300).map((r) => r.row.id)).toEqual(["a", "b", "c"]);
    const scrolled = rowsInView(look, 200, 300);
    expect(scrolled.map((r) => r.row.id)).toEqual(["b", "c", "d", "e"]);
    expect(scrolled[0]!.top).toBeCloseTo(rowTop(look, 1) - 200);
  });
  it("finds where a scoop's arm leaves its row, in the window", () => {
    const at = rowPoint(look, "c", 0, W, PAGE)!;
    expect(at.x).toBe(W - TRAVEL.rowInset);
    expect(at.y).toBeCloseTo(PAGE.top + rowTop(look, 2) + 19);
    expect(rowPoint(look, "zzz", 0, W, PAGE)).toBeNull();
    expect(rowPoint(look, null, 0, W, PAGE)).toBeNull();
  });
  it("keeps how My HQ looks, and each scoop's row", () => {
    const before = hqLook();
    keepHqLook({ rows: look.rows, scroll: 42 });
    expect(hqLook().scroll).toBe(42);
    expect(summaryOf("d")?.subject).toBe("Scoop d");
    expect(summaryOf("nope")).toBeNull();
    keepHqLook(before);
  });
});

describe("how each scoop's screen looks", () => {
  it("is kept by its id, or as the main screen", () => {
    keepScoopLook("main", { id: "m1", scroll: 120, attach: 64, box: PAGE });
    expect(scoopLook("main")).toEqual({ id: "m1", scroll: 120, attach: 64, box: PAGE });
    expect(attachFor("m1")).toBe(64);
    rememberAttach("r2", 75);
    expect(attachFor("r2")).toBe(75);
    expect(attachFor(null)).toBeNull();
    expect(scoopLook("never")).toBeNull();
  });
});

describe("a move handed from one screen to the next", () => {
  const trip = (over: Partial<Trip> = {}): Trip => ({ ...tripFrom(300), at: 1000, ...over });

  it("is found by the screen it goes to, once, and not by others", () => {
    const t = trip();
    setOff(t);
    expect(tripFor("scoop", "abc", 1100)).toBe(t);
    expect(tripFor("scoop", "other", 1100)).toBeNull();
    expect(tripFor("hq", null, 1100)).toBeNull();
    // Looking doesn't use it up; arriving does.
    expect(tripFor("scoop", "abc", 1100)).toBe(t);
    arrived(t);
    expect(tripFor("scoop", "abc", 1100)).toBeNull();
  });
  it("goes to the main screen when it names no scoop, and to that scoop's own screen when it does", () => {
    expect(tripGoesTo(trip({ id: null }), "x", true, 1100)).toBe(true);
    expect(tripGoesTo(trip({ id: null }), "x", false, 1100)).toBe(false);
    expect(tripGoesTo(trip({ id: "x" }), "x", false, 1100)).toBe(true);
    expect(tripGoesTo(trip({ id: "x" }), "x", true, 1100)).toBe(false);
    expect(tripGoesTo(trip({ id: "x" }), "y", false, 1100)).toBe(false);
    expect(tripGoesTo(trip({ id: "x", to: "hq" }), "x", false, 1100)).toBe(false);
    expect(tripGoesTo(trip({ id: "x" }), "x", false, 1000 + TRAVEL.stale + 1)).toBe(false);
    expect(tripGoesTo(null, "x", false)).toBe(false);
  });
  it("is forgotten once stale", () => {
    const t = trip();
    setOff(t);
    expect(tripFor("scoop", "abc", 1000 + TRAVEL.stale + 1)).toBeNull();
    expect(pendingTrip(1000 + TRAVEL.stale + 1)).toBeNull();
    expect(pendingTrip(1100)).toBe(t);
    arrived(t);
  });
  it("doesn't forget a newer move when an older one arrives", () => {
    const old = trip();
    const next = trip({ id: "def" });
    setOff(old);
    setOff(next);
    arrived(old);
    expect(tripFor("scoop", "def", 1100)).toBe(next);
    arrived(next);
  });
  it("remembers the row a scoop was opened from", () => {
    setOff(trip({ id: "row1", row: { x: 381, y: 222 } }));
    expect(rowFor("row1")).toEqual({ x: 381, y: 222 });
    expect(rowFor(null)).toBeNull();
    expect(rowFor("never")).toBeNull();
    arrived(tripFor("scoop", "row1", 1100));
  });
  it("tells the screen it goes to when it sets off", () => {
    const heard: Trip[] = [];
    const stop = onSetOff((t) => heard.push(t));
    const t = trip({ to: "hq" });
    setOff(t);
    stop();
    setOff(trip());
    expect(heard).toEqual([t]);
    arrived(tripFor("scoop", "abc", 1100));
  });
});

describe("leaving a screen along the arm", () => {
  it("uses the screen on top's way of leaving, until it stops", async () => {
    const t = tripFrom(300, { to: "hq", id: "x" });
    const stopA = canLeave("scoop", "a", async () => t);
    const stopB = canLeave("scoop", "b", async () => null);
    // A screen that's no longer on top can't take away the newer one's.
    stopA();
    expect(await leaverOf("scoop")!({ id: null, fresh: true })).toBeNull();
    stopB();
    expect(leaverOf("scoop")).toBeNull();
    expect(leaverOf("hq")).toBeNull();
  });
  it("knows a scoop's screens", () => {
    expect(isScoopScreen("index")).toBe(true);
    expect(isScoopScreen("report/[id]")).toBe(true);
    expect(isScoopScreen("history")).toBe(false);
  });
});

describe("the arrows' places", () => {
  it("don't keep how a screen was opened", () => {
    expect(placeParams({ id: "abc", via: "arm" })).toEqual({ id: "abc" });
  });
  it("know the screen under the one on top", () => {
    const places: Place[] = [
      { name: "index", params: {} },
      { name: "history", params: {} },
      { name: "report/[id]", params: { id: "a" } },
    ];
    expect(placeBelow({ places, top: 2 })?.name).toBe("history");
    expect(placeBelow({ places, top: 0 })).toBeNull();
    expect(placeBelow(null)).toBeNull();
  });
});
