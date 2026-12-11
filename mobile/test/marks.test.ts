import { describe, expect, it } from "vitest";
import { isUnviewed, readCancelled, readViewed, withCancelled, withViewed, withoutCancelled } from "../src/lib/marks";

describe("cancelled scoops' lines on My HQ", () => {
  it("are kept newest first, once each, until removed", () => {
    let list = withCancelled([], { id: "a", title: "Shark on Flooded I-95" });
    list = withCancelled(list, { id: "b", title: null });
    expect(list.map((l) => l.id)).toEqual(["b", "a"]);
    // Cancelled again (its line was still there): one line, now newest.
    list = withCancelled(list, { id: "a", title: "Shark on Flooded I-95" });
    expect(list.map((l) => l.id)).toEqual(["a", "b"]);
    expect(withoutCancelled(list, "a")).toEqual([{ id: "b", title: null }]);
  });

  it("read back what was kept, and drop anything unreadable", () => {
    const kept = JSON.stringify([{ id: "a", title: "Shark" }, { id: 3 }, null, { id: "b", title: null, extra: 1 }]);
    expect(readCancelled(kept)).toEqual([
      { id: "a", title: "Shark" },
      { id: "b", title: null },
    ]);
    expect(readCancelled(null)).toEqual([]);
    expect(readCancelled("not json")).toEqual([]);
    expect(readCancelled('{"id":"a"}')).toEqual([]);
  });
});

describe("new scoops not yet opened", () => {
  const now = Date.parse("2026-12-10T23:00:00Z");
  const scoop = (id: string, minutesAgo: number) => ({ id, created_at: new Date(now - minutesAgo * 60_000).toISOString() });

  it("are the ones made since the app first kept this, until they're opened", () => {
    // Nothing kept yet: every scoop until now counts as opened, so the ones you had don't all light up.
    const v = readViewed(null, now - 10 * 60_000);
    expect(isUnviewed(v, scoop("old", 60))).toBe(false);
    expect(isUnviewed(v, scoop("new", 2))).toBe(true);
    const opened = withViewed(v, "new");
    expect(isUnviewed(opened, scoop("new", 2))).toBe(false);
    // Opening it again changes nothing.
    expect(withViewed(opened, "new")).toBe(opened);
    expect(isUnviewed(v, { id: "x", created_at: "not a date" })).toBe(false);
  });

  it("are read back as kept, starting again from now when unreadable", () => {
    const kept = JSON.stringify({ since: now - 60_000, seen: ["a", 7, "b"] });
    expect(readViewed(kept, now)).toEqual({ since: now - 60_000, seen: ["a", "b"] });
    expect(readViewed("nonsense", now)).toEqual({ since: now, seen: [] });
    expect(readViewed(JSON.stringify({ since: "yesterday", seen: [] }), now)).toEqual({ since: now, seen: [] });
  });

  it("remember only the most recent few hundred opened", () => {
    let v = readViewed(null, 0);
    for (let i = 0; i < 600; i++) v = withViewed(v, `s${i}`);
    expect(v.seen.length).toBe(500);
    expect(v.seen.includes("s0")).toBe(false);
    expect(v.seen.includes("s599")).toBe(true);
  });
});
