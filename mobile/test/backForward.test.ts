import { describe, expect, it } from "vitest";
import { NO_VISITS, arrive, backTo, closeCount, forwardTo, pathOf, placeParams, type Place, type Visits } from "../src/lib/backForward";

const home: Place = { name: "index", params: {} };
const a: Place = { name: "report/[id]", params: { id: "aaa" } };
const b: Place = { name: "report/[id]", params: { id: "bbb", via: "recent" } };
const all: Place = { name: "history", params: {} };
const visit = (...places: Place[]): Visits => places.reduce((v, p) => arrive(v, p, null), NO_VISITS);

describe("the back and forward arrows", () => {
  it("shows no arrows on the first screen", () => {
    const v = visit(home);
    expect(backTo(v)).toBeNull();
    expect(forwardTo(v)).toBeNull();
  });

  it("goes back to the screen before, and only then forward", () => {
    let v = visit(home, all, a);
    expect(backTo(v)).toEqual(all);
    expect(forwardTo(v)).toBeNull();
    v = arrive(v, all, "back");
    expect(backTo(v)).toEqual(home);
    expect(forwardTo(v)).toEqual(a);
    v = arrive(v, a, "forward");
    expect(backTo(v)).toEqual(all);
    expect(forwardTo(v)).toBeNull();
  });

  it("forgets the way forward after going back another way, or somewhere new", () => {
    expect(forwardTo(arrive(visit(home, a), home, null))).toBeNull();
    let v = arrive(visit(home, all, a), all, "back");
    v = arrive(v, b, null);
    expect(backTo(v)).toEqual(all);
    expect(forwardTo(v)).toBeNull();
  });

  it("tells audits apart by which audit, not how you got there", () => {
    const v = visit(home, a, b);
    expect(backTo(v)).toEqual(a);
    expect(visit(home, a, { ...a, params: { id: "aaa", via: "similar" } }).places).toHaveLength(2);
  });

  it("leaves out Settings, the Auditing screens and a connect link's screen", () => {
    const v = visit(home, { name: "settings", params: {} }, { name: "scan", params: {} }, { name: "connect", params: { server: "pc.tail1.ts.net" } }, a);
    expect(v.places.map((p) => p.name)).toEqual(["index", "report/[id]"]);
  });

  it("goes back to a screen still open underneath by closing the ones above it", () => {
    const stack = [home, all, a, b];
    expect(closeCount(stack, 3, a)).toBe(1);
    expect(closeCount(stack, 3, home)).toBe(3);
    expect(closeCount([home, b], 1, a)).toBe(0);
  });

  it("knows each screen's address and keeps only plain params", () => {
    expect(pathOf("index")).toBe("/");
    expect(pathOf("report/[id]")).toBe("/report/[id]");
    expect(placeParams({ id: "x", n: 2, list: ["a"] })).toEqual({ id: "x" });
    expect(placeParams(undefined)).toEqual({});
  });
});
