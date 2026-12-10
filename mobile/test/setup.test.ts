import { describe, expect, it } from "vitest";
import { REMIND, agoText, bannerStyleFrom, needsSetup, remindOn, remindStep, reopened, setupSteps, setupSummary, shortcutLink, type SetupFacts } from "../src/lib/setup";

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
    expect(steps[2]!.detail).toBe("Working: it last sent a scoop 5 min ago.");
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

describe("the setup reminder as troonooz opens", () => {
  const base = { permission: "granted", registered: true, banners: "persistent", connected: true, shortcutUsedAt: new Date(0).toISOString(), now: 60_000 } as const;

  it("pops up only while a step still needs doing, not for steps iOS won't let it check", () => {
    expect(needsSetup(setupSteps(base))).toBe(false);
    expect(needsSetup(setupSteps({ ...base, banners: "temporary" }))).toBe(true);
    expect(needsSetup(setupSteps({ ...base, shortcutUsedAt: null }))).toBe(true);
    expect(needsSetup(setupSteps({ ...base, permission: "denied" }))).toBe(true);
    // Banner style iOS didn't report, or a server that didn't say about the shortcut: not sure, so no reminder for those.
    expect(needsSetup(setupSteps({ ...base, banners: "unknown" }))).toBe(false);
    expect(needsSetup(setupSteps({ ...base, shortcutUsedAt: undefined }))).toBe(false);
  });

  it("counts coming back after a while away as opening troonooz again, but not a quick trip to Settings", () => {
    expect(reopened(null, 1_000_000)).toBe(false);
    expect(reopened(1_000_000, 1_000_000 + 30_000)).toBe(false);
    expect(reopened(1_000_000, 1_000_000 + REMIND.awayMs)).toBe(true);
  });

  it("waits for the server, and skips while a scoop runs, over Settings and the setup page, or when the server is too slow", () => {
    const at = { connected: true, loaded: true, busy: false, path: "/", waited: 0 };
    expect(remindStep(at)).toBe("check");
    expect(remindStep({ ...at, path: "/history" })).toBe("check");
    expect(remindStep({ ...at, path: "/report/abc123" })).toBe("check");
    expect(remindStep({ ...at, loaded: false })).toBe("wait");
    expect(remindStep({ ...at, connected: false })).toBe("wait");
    expect(remindStep({ ...at, loaded: false, waited: REMIND.waitMs })).toBe("skip");
    expect(remindStep({ ...at, busy: true })).toBe("skip");
    for (const path of ["/scan", "/share", "/settings", "/backtap"]) {
      expect(remindOn(path)).toBe(false);
      expect(remindStep({ ...at, path })).toBe("skip");
    }
  });
});
