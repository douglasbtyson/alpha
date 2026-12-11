import { describe, expect, it } from "vitest";
import { placeBelow, placeParams, type Place } from "../src/lib/backForward";
import {
  TRAVEL,
  armOpacity,
  armReach,
  arrived,
  attachPoint,
  cameraAt,
  canLeave,
  collarLit,
  courseOf,
  hqLook,
  isScoopScreen,
  keepHqLook,
  keepScoopLook,
  layerAt,
  leaverOf,
  litOpacity,
  onSetOff,
  pendingTrip,
  rowEnd,
  rowPoint,
  rowTop,
  rowsInView,
  sampled,
  scoopLook,
  seenAt,
  setOff,
  sideOf,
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
  side: 1,
  row: { x: W - TRAVEL.rowInset, y: rowY },
  attach: { x: TRAVEL.edge, y: PAGE.top + 54 },
  hq: PAGE,
  scoop: PAGE,
  hqScroll: 0,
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
    it(`pulls back half as far as it would take to show both screens whole, at the middle (row at ${rowY})`, () => {
      // How small both screens would have to be to fit whole, side by side, with the arm between.
      const whole = Math.min((W - 2 * TRAVEL.room) / (span(W) + W), (PAGE.h - 2 * TRAVEL.room) / (PAGE.h + Math.abs(k.off.y)));
      expect(k.small).toBeCloseTo(1 - TRAVEL.pullBack * (1 - Math.max(TRAVEL.minScale, whole)), 6);
      expect(TRAVEL.pullBack).toBe(0.5);
      expect(cameraAt(0.5, k).scale).toBeCloseTo(k.small, 9);
      expect(zoomAt(0.5, k)).toBeCloseTo(1, 6);
      // The facing sides of the two screens are both in view, with the arm between them.
      const hqSide = seenAt(0.5, k, { x: W, y: k.arm.y });
      const scoopSide = seenAt(0.5, k, { x: k.off.x, y: k.arm.y });
      for (const s of [hqSide, scoopSide]) {
        expect(s.x).toBeGreaterThan(0);
        expect(s.x).toBeLessThan(W);
        expect(s.y).toBeGreaterThan(PAGE.top);
        expect(s.y).toBeLessThan(PAGE.top + PAGE.h);
      }
      expect(scoopSide.x - hqSide.x).toBeGreaterThan(30);
    });
    it(`travels on a slant, across and down together, never back (row at ${rowY})`, () => {
      let last = cameraAt(0, k);
      for (let i = 1; i <= 40; i++) {
        const now = cameraAt(i / 40, k);
        expect(now.pan.x).toBeGreaterThan(last.pan.x);
        if (k.off.y > 0) expect(now.pan.y).toBeGreaterThan(last.pan.y);
        else expect(now.pan.y).toBeLessThan(last.pan.y);
        last = now;
      }
      expect(cameraAt(0.5, k).pan.x).toBeCloseTo(k.off.x / 2, 9);
      expect(cameraAt(0.5, k).pan.y).toBeCloseTo(k.off.y / 2, 9);
    });
  }

  it("never stops on the way: fastest at the middle, slowing only to arrive", () => {
    const k = courseOf(tripFrom(500), W);
    expect(cameraAt(0.25, k).scale).toBeLessThan(1);
    expect(cameraAt(0.25, k).scale).toBeGreaterThan(k.small);
    expect(cameraAt(0.75, k).scale).toBeGreaterThan(k.small);
    const speed = (p: number) => cameraAt(p + 0.005, k).pan.x - cameraAt(p - 0.005, k).pan.x;
    // At the middle, where the old move paused, it's moving fastest.
    for (const p of [0.1, 0.25, 0.4, 0.6, 0.75, 0.9]) expect(speed(0.5)).toBeGreaterThan(speed(p));
    expect(speed(0.5)).toBeGreaterThan(5);
    for (let i = 1; i < 100; i++) expect(speed(i / 100)).toBeGreaterThan(0);
  });

  it("changes screens where nothing of the move shows: each end is just as the screen is at rest", () => {
    const k = courseOf(tripFrom(500), W);
    // On the scoop: no pull back, no frame, and the arm plain metal, as the scoop's own stub is.
    expect(cameraAt(1, k)).toEqual({ pan: k.off, scale: 1 });
    expect(zoomAt(1, k)).toBe(0);
    expect(litOpacity(1, "scoop")).toBe(0);
    expect(collarLit(1, "scoop", "scoop")).toBe(0);
    // On My HQ: no arm at all, as My HQ has none at rest.
    expect(cameraAt(0, k)).toEqual({ pan: { x: 0, y: 0 }, scale: 1 });
    expect(zoomAt(0, k)).toBe(0);
    expect(armOpacity(0)).toBe(0);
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
      for (const p of [0.2, 0.5, 0.8]) {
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
    const a = seenAt(0.5, k, { x: k.arm.x0, y: k.arm.y });
    const b = seenAt(0.5, k, { x: k.arm.x1, y: k.arm.y });
    expect(a.y).toBeCloseTo(b.y, 9);
    expect(b.x - a.x).toBeGreaterThan(30);
    expect(a.x).toBeGreaterThan(0);
    expect(b.x).toBeLessThan(W);
  });

  it("samples a curve for the phone's animation thread, with the middle among the samples", () => {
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
    expect(armReach(0.5, "scoop")).toBe(1);
    expect(armReach(0.6, "scoop")).toBe(1);
    expect(armReach(1, "hq")).toBe(0);
    expect(armReach(0.4, "hq")).toBe(1);
    expect(litOpacity(0.5, "scoop")).toBe(1);
    expect(litOpacity(1, "scoop")).toBe(0);
    expect(litOpacity(0, "hq")).toBe(0);
    expect(litOpacity(1, "hq")).toBe(1);
  });
  it("lights the collar it leaves at once, and the far one when the light gets there", () => {
    expect(collarLit(0.04, "scoop", "hq")).toBe(0);
    expect(collarLit(0.12, "scoop", "hq")).toBeGreaterThan(0);
    expect(collarLit(0.2, "scoop", "scoop")).toBe(0);
    expect(collarLit(0.5, "scoop", "scoop")).toBe(1);
    expect(collarLit(0.9, "hq", "scoop")).toBeGreaterThan(0);
  });
  it("comes out of the row as the move leaves My HQ, and goes back into it there", () => {
    expect(armOpacity(0)).toBe(0);
    expect(armOpacity(0.1)).toBe(1);
    expect(armOpacity(1)).toBe(1);
  });
  it("glides My HQ's drifted stars into place by the middle of the move, where a scoop's sky has them", () => {
    expect(skyAt(0)).toBe(0);
    expect(skyAt(0.5)).toBe(1);
    expect(skyAt(1)).toBe(1);
    expect(skyAt(0.25)).toBeCloseTo(0.5);
  });
  it("keeps the row's end and the scoop's title on screen", () => {
    expect(rowEnd(5, W, 700)).toEqual({ x: W - TRAVEL.rowInset, y: TRAVEL.margin });
    expect(rowEnd(900, W, 700)).toEqual({ x: W - TRAVEL.rowInset, y: 700 - TRAVEL.margin });
    expect(rowEnd(300, W, 700).y).toBe(300);
    // Always the same place on a scoop's screen (it's at the top of its page while moving), so the
    // arm lines up with it before the screen has been seen.
    expect(attachPoint(PAGE, W)).toEqual({ x: TRAVEL.edge, y: PAGE.top + TRAVEL.attach });
  });
});

describe("post scoops on the left of My HQ, product scoops on the right", () => {
  /** A move to a post scoop: its screen on the left, the arm from its row's left end to its screen's right side. */
  const leftFrom = (rowY: number, over: Partial<Trip> = {}): Trip =>
    tripFrom(rowY, { side: -1, row: { x: TRAVEL.rowInset, y: rowY }, attach: attachPoint(PAGE, W, -1), ...over });

  it("sends products right, and posts and scoops with nothing to verify left", () => {
    expect(sideOf("products")).toBe(1);
    expect(sideOf("posts")).toBe(-1);
    expect(sideOf("nothing")).toBe(-1);
  });
  it("puts a post scoop's screen one screen and the gap to the left, the arm level from the row's left end to the screen's right side", () => {
    const k = courseOf(leftFrom(640), W);
    expect(k.off.x).toBeCloseTo(-span(W));
    expect(k.off.y).toBeCloseTo(640 - (PAGE.top + 54));
    expect(k.arm).toEqual({ x0: TRAVEL.rowInset, x1: -span(W) + W - TRAVEL.edge, y: 640 });
    // The same length of arm as on the right.
    const right = courseOf(tripFrom(640), W).arm;
    expect(Math.abs(k.arm.x1 - k.arm.x0)).toBeCloseTo(Math.abs(right.x1 - right.x0), 9);
    // Pulled back just as far as for a scoop on the right.
    expect(k.small).toBeCloseTo(courseOf(tripFrom(640), W).small, 9);
  });
  it("starts on My HQ and ends on the scoop, traveling left on a slant, with both facing sides in view at the middle", () => {
    for (const rowY of [140, 400, 800]) {
      const trip = leftFrom(rowY);
      const k = courseOf(trip, W);
      expect(layerAt(0, k, PAGE, { x: 0, y: 0 })).toEqual({ x: 0, y: 0, scale: 1 });
      const end = layerAt(1, k, PAGE, k.off);
      expect(end.x).toBeCloseTo(0, 6);
      expect(end.y).toBeCloseTo(0, 6);
      let last = cameraAt(0, k);
      for (let i = 1; i <= 20; i++) {
        const now = cameraAt(i / 20, k);
        expect(now.pan.x).toBeLessThan(last.pan.x);
        last = now;
      }
      const hqSide = seenAt(0.5, k, { x: 0, y: k.arm.y });
      const scoopSide = seenAt(0.5, k, { x: k.off.x + W, y: k.arm.y });
      for (const s of [hqSide, scoopSide]) {
        expect(s.x).toBeGreaterThan(0);
        expect(s.x).toBeLessThan(W);
      }
      expect(hqSide.x - scoopSide.x).toBeGreaterThan(30);
      // Both screens draw the same world, so nothing jumps where they change over.
      for (const w of [{ x: k.arm.x0, y: k.arm.y }, { x: k.arm.x1, y: k.arm.y }]) {
        const want = seenAt(0.4, k, w);
        const onHq = drawnAt(0.4, trip, "hq", { x: w.x, y: w.y - PAGE.top });
        const onScoop = drawnAt(0.4, trip, "scoop", { x: w.x - k.off.x, y: w.y - k.off.y - PAGE.top });
        expect(onHq.x).toBeCloseTo(want.x, 6);
        expect(onScoop.x).toBeCloseTo(want.x, 6);
        expect(onScoop.y).toBeCloseTo(want.y, 6);
      }
    }
  });
  it("leaves a post scoop's row from its left end, and meets its screen's right side", () => {
    expect(rowEnd(300, W, 700, -1)).toEqual({ x: TRAVEL.rowInset, y: 300 });
    expect(rowEnd(300, W, 700, 1)).toEqual({ x: W - TRAVEL.rowInset, y: 300 });
    expect(attachPoint(PAGE, W, -1)).toEqual({ x: W - TRAVEL.edge, y: PAGE.top + TRAVEL.attach });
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
    // A post scoop's arm leaves its row's left end.
    expect(rowPoint(look, "c", 0, W, PAGE, -1)!.x).toBe(TRAVEL.rowInset);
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
    keepScoopLook("main", { id: "m1", box: PAGE });
    expect(scoopLook("main")).toEqual({ id: "m1", box: PAGE });
    expect(scoopLook("never")).toBeNull();
  });
});

describe("a move set off for the screen it goes to", () => {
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
