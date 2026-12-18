import { describe, expect, it } from "vitest";
import {
  OPENS_SHORTCUT,
  STAYS_SHORTCUT,
  staysShortcutFor,
  REMIND,
  agoText,
  bannerStyleFrom,
  needsSetup,
  remindOn,
  remindStep,
  reopened,
  setupSteps,
  setupSummary,
  shortcutLink,
  shortcutToAdd,
  type SetupFacts,
} from "../src/lib/setup";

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

  it("adds the shortcut that comes with troonooz unless the server has one saved", () => {
    // The built-in link is a real shared-shortcut link, so the Shortcuts app can open it.
    // The shortcut that opens troonooz: the link saved on the server, else the one that comes with troonooz (none yet).
    expect(shortcutToAdd(null)).toBe(OPENS_SHORTCUT);
    expect(shortcutToAdd("not a link")).toBe(OPENS_SHORTCUT);
    expect(shortcutToAdd(`https://www.icloud.com/shortcuts/${ID}`)).toBe(`https://www.icloud.com/shortcuts/${ID}`);
    // The one that sends straight to the server names that server, so it's offered only there.
    expect(shortcutLink(STAYS_SHORTCUT.link)).toBe(STAYS_SHORTCUT.link);
    expect(staysShortcutFor(`https://${STAYS_SHORTCUT.server}`)).toBe(STAYS_SHORTCUT.link);
    expect(staysShortcutFor("https://other.example.ts.net")).toBeNull();
    expect(staysShortcutFor(null)).toBeNull();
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
    expect(steps[2]!.detail).toBe("Working: it last sent a review 5 min ago.");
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

  describe("a link for each step", () => {
    const fresh: SetupFacts = { permission: "undetermined", registered: null, banners: "off", connected: true, shortcutUsedAt: null, now: NOW };
    const links = (f: Partial<SetupFacts>, from: SetupFacts = fresh) => Object.fromEntries(setupSteps({ ...from, ...f }).map((s) => [s.id, s.link?.action ?? null]));

    it("gives every step that isn't done a link that does it, on a new iPhone", () => {
      const steps = setupSteps(fresh);
      expect(steps.map((s) => s.link?.action)).toEqual(["ask", "ask", "shortcut", "settings"]);
      expect(steps.map((s) => s.link?.label)).toEqual(["Turn on notifications", "Turn on notifications", "Add the troonooz shortcut", "Open Settings"]);
      // What iOS leaves to you is spelled out: where Back Tap is, since nothing can link to it.
      expect(steps[3]!.link?.then).toContain("Accessibility → Touch → Back Tap → Double Tap");
    });

    it("gives finished steps no link", () => {
      expect(setupSteps(all).every((s) => s.link === undefined)).toBe(true);
    });

    it("asks once, then sends you to troonooz's notification settings", () => {
      expect(links({ permission: "undetermined" }).notifications).toBe("ask");
      expect(links({ permission: "denied" })).toMatchObject({ notifications: "notifications", banners: "notifications" });
      expect(setupSteps({ ...fresh, permission: "denied" })[0]!.link?.then).toContain("Allow Notifications");
      expect(links({ registered: false }, all).notifications).toBe("retry");
    });

    it("opens notification settings for the banner style, and says what to tap there", () => {
      expect(links({ banners: "temporary" }, all).banners).toBe("notifications");
      expect(setupSteps({ ...all, banners: "temporary" })[1]!.link?.then).toBe("Then tap Banner Style → Persistent, and come back. If you don't see it, tap Notifications first.");
      expect(setupSteps({ ...all, banners: "off" })[1]!.link?.then).toContain("turn on Banners");
      expect(links({ banners: "unknown" }, all).banners).toBe("notifications");
    });

    it("adds the shortcut whether it's unused or the server couldn't say", () => {
      expect(links({ shortcutUsedAt: null }, all)).toMatchObject({ shortcut: "shortcut", backtap: "settings" });
      expect(links({ shortcutUsedAt: undefined }, all).shortcut).toBe("shortcut");
    });

    it("sends you to the server's address first when the app isn't connected", () => {
      expect(links({ connected: false, shortcutUsedAt: undefined }, all)).toMatchObject({ notifications: "connect", shortcut: "connect" });
    });

    it("has no link while it's still checking", () => {
      const steps = setupSteps({ ...all, permission: null, registered: null, banners: null, shortcutUsedAt: "not a date" });
      expect(steps.slice(0, 3).every((s) => s.link === undefined)).toBe(true);
    });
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

  it("waits for the server, and skips while a review runs, over Settings, the setup page and a connect link's screen, or when the server is too slow", () => {
    const at = { connected: true, loaded: true, busy: false, path: "/", waited: 0 };
    expect(remindStep(at)).toBe("check");
    expect(remindStep({ ...at, path: "/history" })).toBe("check");
    expect(remindStep({ ...at, path: "/report/abc123" })).toBe("check");
    expect(remindStep({ ...at, loaded: false })).toBe("wait");
    expect(remindStep({ ...at, connected: false })).toBe("wait");
    expect(remindStep({ ...at, loaded: false, waited: REMIND.waitMs })).toBe("skip");
    expect(remindStep({ ...at, busy: true })).toBe("skip");
    for (const path of ["/scan", "/share", "/settings", "/backtap", "/connect"]) {
      expect(remindOn(path)).toBe(false);
      expect(remindStep({ ...at, path })).toBe("skip");
    }
  });
});
