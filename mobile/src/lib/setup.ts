/**
 * Pure helpers for the Double-tap review page (one-tap Back Tap setup, and the checklist that says
 * which steps are done). No React Native imports, so they are unit-tested.
 */

/** How troonooz's notification banners show: Settings → Notifications → troonooz → Banner Style. */
export type BannerStyle = "persistent" | "temporary" | "off" | "unknown";

/**
 * Reads iOS's alert style (expo-notifications' IosAlertStyle: 0 none, 1 banner, 2 alert). Since
 * iOS 14, Settings shows the "alert" style as a Persistent banner and the "banner" style as Temporary.
 */
export function bannerStyleFrom(granted: boolean, alertStyle: number | null | undefined): BannerStyle {
  if (!granted) return "off";
  switch (alertStyle) {
    case 2:
      return "persistent";
    case 1:
      return "temporary";
    case 0:
      return "off";
    default:
      return "unknown";
  }
}

const SHORTCUT_LINK = /https:\/\/(?:www\.)?icloud\.com\/shortcuts\/([A-Za-z0-9]{16,64})(?![A-Za-z0-9])/;

/**
 * The iCloud link to a shared shortcut (Shortcuts → Share → Copy iCloud Link) found in some text,
 * tidied up to https://www.icloud.com/shortcuts/<id>; null if there isn't one.
 */
export function shortcutLink(text: string | null | undefined): string | null {
  const m = SHORTCUT_LINK.exec(text ?? "");
  return m ? `https://www.icloud.com/shortcuts/${m[1]}` : null;
}

/**
 * The shortcut that opens troonooz: Take Screenshot → Copy to Clipboard → Open troonooz://scan, so
 * troonooz opens and sends the screenshot itself, with this iPhone's key. It names no server, so one
 * link works on every iPhone and with or without Tailscale. iOS adds a shortcut only from an iCloud
 * link made on an iPhone (an app can't make one), so this is the link the owner made and
 * shared on December 18, 2026 ("Review with troonooz"). A link the owner saved on their troonooz
 * server is used in its place.
 */
export const OPENS_SHORTCUT: string | null = "https://www.icloud.com/shortcuts/7b5229c07fc84ad48cfad4a211c223b5";

/**
 * The shortcut that sends the screenshot straight to the owner's troonooz server (Take Screenshot →
 * Get Contents of URL …/api/scan), so troonooz doesn't open. Until December 18, 2026 this was taken
 * to be the one that opens troonooz, and was what setup added: the owner found out when troonooz
 * came off the VPN, since this one carries no key and is refused without Tailscale. Its address is
 * written into it, so it's offered only on that server.
 */
export const STAYS_SHORTCUT = { link: "https://www.icloud.com/shortcuts/96c83630b0fa4d279be81a3310277420", server: "desktop-pk918rb.tailc6064a.ts.net" };

/** The link that adds the shortcut that opens troonooz: the one saved on your troonooz server, else the one that comes with troonooz; null when there's neither yet. */
export function shortcutToAdd(saved: string | null | undefined): string | null {
  return shortcutLink(saved) ?? OPENS_SHORTCUT;
}

/** The link that adds the shortcut that sends straight to the server, when this app is connected to the server it was made for. */
export function staysShortcutFor(server: string | null | undefined): string | null {
  const host = (server ?? "").replace(/^https?:\/\//i, "").replace(/[/:].*$/, "").toLowerCase();
  return host === STAYS_SHORTCUT.server ? STAYS_SHORTCUT.link : null;
}

export type StepId = "notifications" | "banners" | "shortcut" | "backtap";

/** done: set up and working. todo: needs doing. unknown: still checking, or iOS doesn't let apps check. */
export type StepState = "done" | "todo" | "unknown";

/**
 * What tapping a step's link does (`runStepLink` in setupActions.ts): "ask" has iOS ask to allow
 * notifications; "notifications" opens troonooz's notification settings in the iPhone's Settings;
 * "retry" asks your troonooz server again; "connect" goes to where the server's address is entered;
 * "shortcut" opens the shared shortcut, so the Shortcuts app offers Add Shortcut (with no link to
 * open yet, it goes to the steps for making it); "settings" opens
 * the iPhone's Settings (iOS has no link to Back Tap itself).
 */
export type StepAction = "ask" | "notifications" | "retry" | "connect" | "shortcut" | "settings";

/** A step's own link: one tap does the step, or as much of it as iOS lets an app do (the owner asked for a link for each step in December 2026). */
export interface StepLink {
  action: StepAction;
  /** The link's words, such as "Turn on notifications". */
  label: string;
  /** What's left to tap once it has opened, when iOS doesn't let troonooz do the rest. */
  then?: string;
}

export interface SetupStep {
  id: StepId;
  title: string;
  state: StepState;
  /** One line on where it stands. */
  detail: string;
  /** The link that does this step. None once it's done, or while troonooz is still checking. */
  link?: StepLink;
}

// The notification links say what to do if iOS opens troonooz's page in Settings instead of its notification settings (see `openNotificationSettings`).
const LINKS = {
  ask: { action: "ask", label: "Turn on notifications" },
  allow: { action: "notifications", label: "Open notification settings", then: "Then turn on Allow Notifications, and come back. If you don't see it, tap Notifications first." },
  retry: { action: "retry", label: "Try again" },
  connect: { action: "connect", label: "Enter your server's address" },
  banners: { action: "notifications", label: "Open notification settings", then: "Then tap Banner Style → Persistent, and come back. If you don't see it, tap Notifications first." },
  bannersOff: {
    action: "notifications",
    label: "Open notification settings",
    then: "Then turn on Banners, tap Banner Style → Persistent, and come back. If you don't see them, tap Notifications first.",
  },
  shortcut: { action: "shortcut", label: "Add the troonooz shortcut", then: "Then tap Add Shortcut. Already added it? Double-tap the back of your iPhone to try it." },
  swap: { action: "shortcut", label: "Add the shortcut that opens troonooz", then: "Then tap Add Shortcut, and set your double-tap to it (step 4)." },
  backtap: {
    action: "settings",
    label: "Open Settings",
    then: "iOS has no link straight to Back Tap. Go back to the main Settings list, then tap Accessibility → Touch → Back Tap → Double Tap, and choose the troonooz shortcut.",
  },
} satisfies Record<string, StepLink>;

/** What the app knows about each step. null: still checking. */
export interface SetupFacts {
  /** Whether iOS lets troonooz show notifications. */
  permission: "granted" | "denied" | "undetermined" | null;
  /** Whether your troonooz server knows how to reach this iPhone. */
  registered: boolean | null;
  banners: BannerStyle | null;
  /** Whether the app is connected to a troonooz server. */
  connected: boolean;
  /**
   * When the shortcut last sent something to review: an ISO time, null if never, undefined if the
   * server didn't say (offline, or a server from before the checklist).
   */
  shortcutUsedAt: string | null | undefined;
  /** How that review was sent: "app" (the shortcut opened troonooz) or "direct" (the shortcut sent it straight to the server). Missing when the server doesn't know. */
  shortcutWay?: "app" | "direct";
  /** Your troonooz has a public address: a shortcut that sends straight to it, with no key, only works with Tailscale on. */
  needsKey?: boolean;
  now: number;
}

/** "just now", "5 min ago", "3 h ago", "2 days ago". */
export function agoText(ms: number): string {
  const min = Math.floor(Math.max(0, ms) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  return `${d} ${d === 1 ? "day" : "days"} ago`;
}

/** The four steps of setting up a double-tap review, each with whether it's done and, when it isn't, the link that does it. */
export function setupSteps(f: SetupFacts): SetupStep[] {
  const used = typeof f.shortcutUsedAt === "string" && !Number.isNaN(Date.parse(f.shortcutUsedAt)) ? Date.parse(f.shortcutUsedAt) : null;
  const ago = used !== null ? agoText(f.now - used) : "";

  const notifications: SetupStep = { id: "notifications", title: "Notifications", state: "unknown", detail: "Checking…" };
  if (f.permission === "granted") {
    if (!f.connected) Object.assign(notifications, { state: "todo", detail: "Allowed. Connect to your troonooz server to finish.", link: LINKS.connect });
    else if (f.registered) Object.assign(notifications, { state: "done", detail: "On: each review shows its progress and verdict." });
    else if (f.registered === false) Object.assign(notifications, { state: "todo", detail: "Allowed, but your troonooz server didn't answer.", link: LINKS.retry });
  } else if (f.permission === "denied") Object.assign(notifications, { state: "todo", detail: "Off for troonooz.", link: LINKS.allow });
  else if (f.permission === "undetermined") Object.assign(notifications, { state: "todo", detail: "Not turned on yet.", link: LINKS.ask });

  const banners: SetupStep = { id: "banners", title: "Banners stay on screen", state: "unknown", detail: "Checking…" };
  // Until notifications are allowed there's no banner style to choose, so this step's link is that step's.
  if (f.permission === "denied" || f.permission === "undetermined") Object.assign(banners, { state: "todo", detail: "Turn on notifications first.", link: notifications.link });
  else if (f.banners === "persistent") Object.assign(banners, { state: "done", detail: "Persistent: each step stays at the top until the next one." });
  else if (f.banners === "temporary") Object.assign(banners, { state: "todo", detail: "Temporary: each step disappears after a few seconds.", link: LINKS.banners });
  else if (f.banners === "off") Object.assign(banners, { state: "todo", detail: "Off: reviews don't show at the top of the screen.", link: LINKS.bannersOff });
  else if (f.banners === "unknown") Object.assign(banners, { state: "unknown", detail: "iOS didn't say. Check Banner Style in troonooz's notification settings.", link: LINKS.banners });

  const shortcut: SetupStep = { id: "shortcut", title: "Shortcut", state: "unknown", detail: "Checking…" };
  if (!f.connected) Object.assign(shortcut, { state: "todo", detail: "Connect to your troonooz server first.", link: LINKS.connect });
  else if (used !== null && f.needsKey && f.shortcutWay !== "app")
    // It worked through Tailscale; without Tailscale the server turns it away, and the double-tap does nothing.
    Object.assign(shortcut, { state: "todo", detail: "Your shortcut sends straight to your server, which only works with Tailscale on. Switch to the one that opens troonooz.", link: LINKS.swap });
  else if (used !== null) Object.assign(shortcut, { state: "done", detail: `Working: it last sent a review ${ago}.` });
  else if (f.shortcutUsedAt === null) Object.assign(shortcut, { state: "todo", detail: "Not used yet: add it, then double-tap to try it.", link: LINKS.shortcut });
  else if (f.shortcutUsedAt === undefined) Object.assign(shortcut, { state: "unknown", detail: "Couldn't check: your troonooz server didn't say (it may need updating).", link: LINKS.shortcut });

  // iOS gives apps no way to read the Back Tap setting, or to open it; a double-tap review arriving is the best sign.
  const backtap: SetupStep =
    used !== null && shortcut.state === "done"
      ? { id: "backtap", title: "Back Tap", state: "done", detail: `Looks set up: your last double-tap review was ${ago}.` }
      : { id: "backtap", title: "Back Tap", state: "unknown", detail: "iOS doesn't let apps check this. Once it's on, double-tap the back of your iPhone to test it.", link: LINKS.backtap };

  return [notifications, banners, shortcut, backtap];
}

/** Settings' card shows two steps, each folded until tapped: the parts troonooz can do itself are inside them. */
export type GroupId = "notifications" | "shortcut";

export interface StepGroup {
  id: GroupId;
  title: string;
  /** done: every part is. todo: a part needs doing. unknown: still checking, or iOS doesn't let apps check. */
  state: StepState;
  steps: SetupStep[];
}

/**
 * The setup's steps as Settings' card shows them (the owner asked on December 18, 2026 for fewer
 * steps, folded, with less to read): Notifications (allowing them and keeping banners on screen),
 * and Shortcut (adding it and choosing what starts it).
 */
export function setupGroups(steps: SetupStep[]): StepGroup[] {
  const group = (id: GroupId, title: string, ids: StepId[]): StepGroup => {
    const mine = steps.filter((s) => ids.includes(s.id));
    const state: StepState = mine.some((s) => s.state === "todo") ? "todo" : mine.length > 0 && mine.every((s) => s.state === "done") ? "done" : "unknown";
    return { id, title, state, steps: mine };
  };
  return [group("notifications", "Notifications", ["notifications", "banners"]), group("shortcut", "Shortcut", ["shortcut", "backtap"])];
}

/** "All set", or how many of the steps are done. */
export function setupSummary(steps: SetupStep[]): { done: number; total: number; text: string } {
  const done = steps.filter((s) => s.state === "done").length;
  const checking = steps.some((s) => s.detail === "Checking…");
  const text = done === steps.length ? "All set" : checking ? "Checking…" : `${done} of ${steps.length} steps set up`;
  return { done, total: steps.length, text };
}

/** Whether a step still needs doing (a "!" in the checklist): what the reminder as troonooz opens looks for. */
export function needsSetup(steps: SetupStep[]): boolean {
  return steps.some((s) => s.state === "todo");
}

/**
 * The reminder that pops up as troonooz opens while double-tap reviews aren't fully set up (the owner
 * asked for it in December 2026). Coming back to troonooz after `awayMs` away counts as opening it
 * again; a quick trip to the iPhone's Settings to change a step doesn't. If your troonooz server
 * hasn't answered `waitMs` after opening, there's no reminder that time.
 */
export const REMIND = { awayMs: 5 * 60_000, waitMs: 60_000 };

/** Screens the reminder never covers: sending a review, Settings, the Double-tap review page itself, and a connect link's screen. */
const NO_REMINDER = new Set(["/scan", "/share", "/settings", "/backtap", "/connect"]);

/** Whether the reminder (or the first-time question about notifications) may show over this screen. */
export function remindOn(path: string): boolean {
  return !NO_REMINDER.has(path);
}

/** Whether coming back to troonooz now, after leaving it at `leftAt` (ms), counts as opening it again. */
export function reopened(leftAt: number | null, now: number): boolean {
  return leftAt !== null && now - leftAt >= REMIND.awayMs;
}

/**
 * What the reminder does as troonooz opens: "wait" until it's connected and has heard from your
 * troonooz server, "skip" this time (a review is running or being sent, you're already in Settings,
 * on the Double-tap review page or connecting with a link, or the server took too long), or "check" the steps now.
 */
export function remindStep(o: { connected: boolean; loaded: boolean; busy: boolean; path: string; waited: number }): "wait" | "skip" | "check" {
  if (o.busy || !remindOn(o.path)) return "skip";
  if (!o.connected || !o.loaded) return o.waited >= REMIND.waitMs ? "skip" : "wait";
  return "check";
}
