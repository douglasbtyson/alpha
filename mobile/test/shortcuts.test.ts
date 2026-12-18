import { describe, expect, it } from "vitest";
import { setupGroups, setupSteps, type SetupFacts } from "../src/lib/setup";
import { hasActionButton, hasBackTap, kindToUse, kindsFor, modelOf, triggerSteps, triggerToUse, triggersFor } from "../src/lib/shortcuts";

describe("choosing the shortcut", () => {
  it("offers both, and grays out the one with no key once troonooz has a public address", () => {
    expect(kindsFor({ needsKey: false }).map((k) => [k.id, k.available])).toEqual([["opens", true], ["stays", true]]);
    const kinds = kindsFor({ needsKey: true });
    expect(kinds[1]).toMatchObject({ id: "stays", available: false });
    expect(kinds[1]?.why).toMatch(/Tailscale/);
    expect(kinds[0]?.why).toBeUndefined();
    // A choice that's grayed out, or none, falls back to the one that opens troonooz.
    expect(kindToUse("stays", kinds)).toBe("opens");
    expect(kindToUse("stays", kindsFor({ needsKey: false }))).toBe("stays");
    expect(kindToUse(null, kinds)).toBe("opens");
    expect(kindToUse("nonsense", kinds)).toBe("opens");
  });
});

describe("choosing what starts it", () => {
  it("reads Apple's model identifiers", () => {
    expect(modelOf("iPhone16,1")).toEqual({ family: "iPhone", major: 16, minor: 1 });
    expect(modelOf("arm64")).toBeNull();
    expect(modelOf(null)).toBeNull();
  });

  it("knows which iPhones have an Action Button", () => {
    expect(hasActionButton("iPhone16,1")).toBe(true); // 15 Pro
    expect(hasActionButton("iPhone16,2")).toBe(true); // 15 Pro Max
    expect(hasActionButton("iPhone15,4")).toBe(false); // 15
    expect(hasActionButton("iPhone15,5")).toBe(false); // 15 Plus
    expect(hasActionButton("iPhone15,2")).toBe(false); // 14 Pro
    expect(hasActionButton("iPhone17,3")).toBe(true); // 16
    expect(hasActionButton("iPhone18,1")).toBe(true);
    expect(hasActionButton("iPad14,1")).toBe(false);
    expect(hasActionButton(null)).toBeNull();
  });

  it("lists only what this iPhone has", () => {
    const ids = (modelId: string | null, ios: number | null) => triggersFor({ modelId, ios }).map((t) => t.id);
    expect(ids("iPhone15,4", 18)).toEqual(["double", "triple"]);
    expect(ids("iPhone16,1", 18)).toEqual(["double", "triple", "action"]);
    expect(ids("iPad14,1", 18)).toEqual([]);
    expect(hasBackTap("iPhone9,1")).toBe(false); // iPhone 7
    // Model not known: the Action Button is offered on iOS 17 and later, saying which iPhones have it.
    expect(ids(null, 16)).toEqual(["double", "triple"]);
    expect(ids(null, 26)).toEqual(["double", "triple", "action"]);
    expect(triggersFor({ modelId: null, ios: 26 })[2]?.description).toMatch(/15 Pro and later/);
    expect(triggersFor({ modelId: "iPhone17,1", ios: 26 })[2]?.description).not.toMatch(/15 Pro/);
    // Each with a few words, not a paragraph.
    for (const t of triggersFor({ modelId: null, ios: 26 })) expect(t.description.length).toBeLessThan(45);
  });

  it("uses the one chosen when the iPhone has it, else the first", () => {
    const some = triggersFor({ modelId: "iPhone15,4", ios: 18 });
    expect(triggerToUse("triple", some)?.id).toBe("triple");
    expect(triggerToUse("action", some)?.id).toBe("double");
    expect(triggerToUse(null, [])).toBeNull();
    expect(triggerSteps(some[1]!)).toMatch(/Back Tap → Triple Tap/);
  });
});

describe("a shortcut that needs Tailscale, on a troonooz with a public address", () => {
  const facts: SetupFacts = { permission: "granted", registered: true, banners: "persistent", connected: true, shortcutUsedAt: new Date(1_000_000).toISOString(), now: 2_000_000 };
  const step = (f: Partial<SetupFacts>, id: string) => setupSteps({ ...facts, ...f }).find((s) => s.id === id);

  it("is done as before while troonooz is reached through Tailscale", () => {
    expect(step({}, "shortcut")?.state).toBe("done");
    expect(step({ shortcutWay: "direct" }, "shortcut")?.state).toBe("done");
  });

  it("needs switching when it sent straight to the server, or nobody knows how it sent", () => {
    for (const way of ["direct", undefined] as const) {
      const s = step({ needsKey: true, shortcutWay: way }, "shortcut");
      expect(s?.state).toBe("todo");
      expect(s?.detail).toMatch(/Tailscale/);
      expect(s?.link?.action).toBe("shortcut");
      expect(step({ needsKey: true, shortcutWay: way }, "backtap")?.state).toBe("unknown");
    }
  });

  it("folds the four parts into two steps for Settings", () => {
    const groups = (f: Partial<SetupFacts>) => setupGroups(setupSteps({ ...facts, ...f })).map((g) => [g.id, g.state]);
    expect(groups({})).toEqual([["notifications", "done"], ["shortcut", "done"]]);
    expect(groups({ banners: "temporary" })).toEqual([["notifications", "todo"], ["shortcut", "done"]]);
    expect(groups({ shortcutUsedAt: null })).toEqual([["notifications", "done"], ["shortcut", "todo"]]);
    expect(groups({ shortcutUsedAt: undefined, banners: null })).toEqual([["notifications", "unknown"], ["shortcut", "unknown"]]);
  });

  it("is done once the shortcut that opens troonooz has sent a review", () => {
    expect(step({ needsKey: true, shortcutWay: "app" }, "shortcut")?.state).toBe("done");
    expect(step({ needsKey: true, shortcutWay: "app" }, "backtap")?.state).toBe("done");
  });
});
