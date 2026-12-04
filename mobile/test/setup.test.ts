import { describe, expect, it } from "vitest";
import { agoText, bannerStyleFrom, setupSteps, setupSummary, shortcutLink, type SetupFacts } from "../src/lib/setup";

const ID = "0123456789abcdef0123456789abcdef";

describe("one-tap setup", () => {
  it("finds the shortcut's iCloud link in what was copied, and nothing else", () => {
    expect(shortcutLink(`https://www.icloud.com/shortcuts/${ID}`)).toBe(`https://www.icloud.com/shortcuts/${ID}`);
    expect(shortcutLink(`Check with troonooz\nhttps://icloud.com/shortcuts/${ID}/`)).toBe(`https://www.icloud.com/shortcuts/${ID}`);
    expect(shortcutLink("https://example.com/shortcuts/0123456789abcdef")).toBeNull();
    expect(shortcutLink(`http://www.icloud.com/shortcuts/${ID}`)).toBeNull();
    expect(shortcutLink("https://www.icloud.com/shortcuts/short")).toBeNull();
    expect(shortcutLink("")).toBeNull();
    expect(shortcutLink(null)).toBeNull();
  });

  it("reads troonooz's banner style from iOS's alert style", () => {
    expect(bannerStyleFrom(true, 2)).toBe("persistent");
    expect(bannerStyleFrom(true, 1)).toBe("temporary");
    expect(bannerStyleFrom(true, 0)).toBe("off");
    expect(bannerStyleFrom(false, 2)).toBe("off");
    expect(bannerStyleFrom(true, undefined)).toBe("unknown");
  });
});

describe("the double-tap audit checklist", () => {
  const NOW = Date.parse("2026-12-04T12:00:00Z");
  const all: SetupFacts = { permission: "granted", registered: true, banners: "persistent", connected: true, shortcutUsedAt: "2026-12-04T11:55:00Z", now: NOW };
  const state = (f: Partial<SetupFacts>) => Object.fromEntries(setupSteps({ ...all, ...f }).map((s) => [s.id, s.state]));

  it("marks every step done when notifications, banners and the shortcut all work", () => {
    const steps = setupSteps(all);
    expect(steps.map((s) => s.id)).toEqual(["notifications", "banners", "shortcut", "backtap"]);
    expect(steps.every((s) => s.state === "done")).toBe(true);
    expect(steps[2]!.detail).toBe("Working: it last sent an audit 5 min ago.");
    expect(setupSummary(steps).text).toBe("All set");
  });

  it("says what needs doing for notifications", () => {
    expect(state({ permission: "undetermined" }).notifications).toBe("todo");
    expect(state({ permission: "denied" }).notifications).toBe("todo");
    expect(state({ registered: false }).notifications).toBe("todo");
    expect(state({ connected: false }).notifications).toBe("todo");
    expect(state({ registered: null }).notifications).toBe("unknown");
    // Banners can't be checked until notifications are allowed.
    expect(state({ permission: "denied", banners: "off" }).banners).toBe("todo");
    expect(setupSteps({ ...all, permission: "denied", banners: "off" })[1]!.detail).toBe("Turn on notifications first.");
  });

  it("only counts persistent banners as done", () => {
    expect(state({ banners: "temporary" }).banners).toBe("todo");
    expect(state({ banners: "off" }).banners).toBe("todo");
    expect(state({ banners: "unknown" }).banners).toBe("unknown");
    expect(state({ banners: null }).banners).toBe("unknown");
  });

  it("knows the shortcut works only once it has sent an audit", () => {
    expect(state({ shortcutUsedAt: null })).toMatchObject({ shortcut: "todo", backtap: "unknown" });
    expect(state({ shortcutUsedAt: undefined })).toMatchObject({ shortcut: "unknown", backtap: "unknown" });
    expect(state({ shortcutUsedAt: "not a date" }).shortcut).toBe("unknown");
    expect(state({ connected: false, shortcutUsedAt: undefined }).shortcut).toBe("todo");
    const summary = setupSummary(setupSteps({ ...all, shortcutUsedAt: null, banners: "temporary" }));
    expect(summary).toEqual({ done: 1, total: 4, text: "1 of 4 steps set up" });
  });

  it("says it's still checking until it knows", () => {
    const steps = setupSteps({ ...all, permission: null, registered: null, banners: null, shortcutUsedAt: undefined });
    expect(setupSummary(steps).text).toBe("Checking…");
  });

  it("says how long ago in plain words", () => {
    expect(agoText(20_000)).toBe("just now");
    expect(agoText(-5)).toBe("just now");
    expect(agoText(5 * 60_000)).toBe("5 min ago");
    expect(agoText(3 * 3600_000 + 59_000)).toBe("3 h ago");
    expect(agoText(26 * 3600_000)).toBe("1 day ago");
    expect(agoText(50 * 3600_000)).toBe("2 days ago");
  });
});
