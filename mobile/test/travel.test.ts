import { describe, expect, it } from "vitest";
import { placeBelow, placeParams, type Place } from "../src/lib/backForward";
import {
  TRAVEL,
  armOpacity,
  armReach,
  armRoute,
  arrived,
  cameraAt,
  canLeave,
  hqOpacity,
  hqRoute,
  hqShift,
  isScoopScreen,
  leaverOf,
  litOpacity,
  onSetOff,
  landing,
  rowEnd,
  rowFor,
  scoopOpacity,
  scoopShift,
  setOff,
  span,
  tripFor,
  type Trip,
} from "../src/lib/travel";
import { shiftPath, sidePath } from "../src/lib/tree3d";

const W = 390;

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
    for (let i = 1; i < r.length; i++) expect(r[i]!.x === r[i - 1]!.x || r[i]!.y === r[i - 1]!.y).toBe(true);
  });
  it("moves a route", () => {
    expect(shiftPath([{ x: 1, y: 2 }], 10, -1)).toEqual([{ x: 11, y: 1 }]);
  });
});

describe("moving between My HQ (on the left) and a scoop", () => {
  it("moves the view right by one screen and the gap, easing at both ends", () => {
    expect(span(W)).toBeCloseTo(W * 1.5);
    expect(cameraAt(0, W)).toBe(0);
    expect(cameraAt(1, W)).toBeCloseTo(span(W));
    expect(cameraAt(0.5, W)).toBeCloseTo(span(W) / 2);
    expect(cameraAt(0.1, W)).toBeLessThan(0.1 * span(W));
    expect(cameraAt(-1, W)).toBe(0);
    expect(cameraAt(2, W)).toBeCloseTo(span(W));
  });
  it("slides My HQ off to the left and the scoop in from the right", () => {
    expect(hqShift(0, W)).toBeCloseTo(0);
    expect(hqShift(1, W)).toBeCloseTo(-span(W));
    expect(scoopShift(1, W)).toBeCloseTo(0);
    expect(scoopShift(0, W)).toBeCloseTo(span(W));
    expect(scoopShift(TRAVEL.swap, W)).toBeGreaterThan(0);
  });
  it("has nothing of either screen showing where the screens change over, only the arm", () => {
    expect(hqOpacity(0)).toBe(1);
    expect(hqOpacity(TRAVEL.swap)).toBe(0);
    expect(scoopOpacity(TRAVEL.swap)).toBe(0);
    expect(scoopOpacity(1)).toBe(1);
    expect(armOpacity(TRAVEL.swap)).toBe(1);
    expect(armOpacity(0)).toBe(0);
    expect(armOpacity(1)).toBe(1);
  });
  it("lights the arm from the end the move starts at, ahead of the view, then lets the light fade", () => {
    expect(armReach(0, "scoop")).toBe(0);
    expect(armReach(0.85, "scoop")).toBe(1);
    expect(armReach(TRAVEL.swap, "scoop")).toBeGreaterThan(TRAVEL.swap);
    expect(armReach(1, "hq")).toBe(0);
    expect(armReach(0.15, "hq")).toBe(1);
    expect(litOpacity(0.5, "scoop")).toBe(1);
    expect(litOpacity(1, "scoop")).toBe(0);
    expect(litOpacity(0, "hq")).toBe(0);
    expect(litOpacity(1, "hq")).toBe(1);
  });
  it("runs the arm out of the row, across into the middle of the gap, up or down, and into the scoop screen's left side", () => {
    const row = { x: W - TRAVEL.rowInset, y: 400 };
    const attach = { x: TRAVEL.edge, y: 54 };
    const route = armRoute(row, attach, W);
    expect(route).toHaveLength(4);
    expect(route[0]).toEqual({ x: row.x - span(W), y: 400 });
    expect(route[1]!.x).toBeCloseTo(-(TRAVEL.gap * W) / 2);
    expect(route[2]).toEqual({ x: route[1]!.x, y: 54 });
    expect(route[3]).toEqual(attach);
    // On My HQ's page, the same arm starts at the row and ends off to the right.
    const there = hqRoute(route, W);
    expect(there[0]).toEqual(row);
    expect(there[3]!.x).toBeCloseTo(span(W) + TRAVEL.edge);
    // In the middle of the gap: off My HQ's right edge and off the scoop's left edge.
    expect(there[1]!.x).toBeGreaterThan(W);
    expect(route[1]!.x).toBeLessThan(0);
  });
  it("keeps the row's end on screen", () => {
    expect(rowEnd(5, W, 700)).toEqual({ x: W - TRAVEL.rowInset, y: TRAVEL.margin });
    expect(rowEnd(900, W, 700)).toEqual({ x: W - TRAVEL.rowInset, y: 700 - TRAVEL.margin });
    expect(rowEnd(300, W, 700).y).toBe(300);
  });
  it("eases the arm coming back onto the row as it really is", () => {
    const aimed = { x: 378, y: 213 };
    const row = { x: 378, y: 265 };
    expect(landing(aimed, row, TRAVEL.swap)).toEqual(aimed);
    expect(landing(aimed, row, 0)).toEqual(row);
    const mid = landing(aimed, row, TRAVEL.swap / 2).y;
    expect(mid).toBeGreaterThan(aimed.y);
    expect(mid).toBeLessThan(row.y);
  });
});

describe("a move handed from one screen to the next", () => {
  const trip = (over: Partial<Trip> = {}): Trip => ({ to: "scoop", id: "abc", row: { x: 378, y: 300 }, attachY: 150, top: 47, at: 1000, ...over });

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
  it("goes to whichever scoop the main screen shows when it names none", () => {
    const t = trip({ id: null });
    setOff(t);
    expect(tripFor("scoop", "anything", 1100)).toBe(t);
    arrived(t);
  });
  it("is forgotten once stale", () => {
    const t = trip();
    setOff(t);
    expect(tripFor("scoop", "abc", 1000 + TRAVEL.stale + 1)).toBeNull();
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
  it("remembers the row a scoop was opened from, for the way back", () => {
    setOff(trip({ id: "row1", row: { x: 378, y: 222 } }));
    expect(rowFor("row1")).toEqual({ x: 378, y: 222 });
    expect(rowFor(null)).toBeNull();
    expect(rowFor("never")).toBeNull();
    arrived(tripFor("scoop", "row1", 1100));
  });
  it("tells My HQ when a move back to it sets off", () => {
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
    const t: Trip = { to: "hq", id: "x", row: { x: 0, y: 0 }, attachY: 0, top: 0, at: 0 };
    const stopA = canLeave("scoop", "a", async () => t);
    const stopB = canLeave("scoop", "b", async () => null);
    // A screen that's no longer on top can't take away the newer one's.
    stopA();
    expect(await leaverOf("scoop")!({ id: null })).toBeNull();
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
