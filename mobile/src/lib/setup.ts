/**
 * Pure helpers for the Double-tap audit page (one-tap Back Tap setup, and the checklist that says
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

export type StepId = "notifications" | "banners" | "shortcut" | "backtap";

/** done: set up and working. todo: needs doing. unknown: still checking, or iOS doesn't let apps check. */
export type StepState = "done" | "todo" | "unknown";

export interface SetupStep {
  id: StepId;
  title: string;
  state: StepState;
  /** One line on where it stands. */
  detail: string;
}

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
   * When the shortcut last sent something to audit: an ISO time, null if never, undefined if the
   * server didn't say (offline, or a server from before the checklist).
   */
  shortcutUsedAt: string | null | undefined;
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

/** The four steps of setting up a double-tap audit, each with whether it's done. */
export function setupSteps(f: SetupFacts): SetupStep[] {
  const used = typeof f.shortcutUsedAt === "string" && !Number.isNaN(Date.parse(f.shortcutUsedAt)) ? Date.parse(f.shortcutUsedAt) : null;
  const ago = used !== null ? agoText(f.now - used) : "";

  const notifications: SetupStep = { id: "notifications", title: "Notifications", state: "unknown", detail: "Checking…" };
  if (f.permission === "granted") {
    if (!f.connected) Object.assign(notifications, { state: "todo", detail: "Allowed. Connect to your troonooz server to finish." });
    else if (f.registered) Object.assign(notifications, { state: "done", detail: "On: each audit shows its progress and verdict." });
    else if (f.registered === false) Object.assign(notifications, { state: "todo", detail: "Allowed, but your troonooz server didn't answer." });
  } else if (f.permission === "denied") Object.assign(notifications, { state: "todo", detail: "Off for troonooz." });
  else if (f.permission === "undetermined") Object.assign(notifications, { state: "todo", detail: "Not turned on yet." });

  const banners: SetupStep = { id: "banners", title: "Banners stay on screen", state: "unknown", detail: "Checking…" };
  if (f.permission === "denied" || f.permission === "undetermined") Object.assign(banners, { state: "todo", detail: "Turn on notifications first." });
  else if (f.banners === "persistent") Object.assign(banners, { state: "done", detail: "Persistent: each step stays at the top until the next one." });
  else if (f.banners === "temporary") Object.assign(banners, { state: "todo", detail: "Temporary: each step disappears after a few seconds." });
  else if (f.banners === "off") Object.assign(banners, { state: "todo", detail: "Off: audits don't show at the top of the screen." });
  else if (f.banners === "unknown") Object.assign(banners, { state: "unknown", detail: "iOS didn't say. Check Banner Style in troonooz's notification settings." });

  const shortcut: SetupStep = { id: "shortcut", title: "Shortcut", state: "unknown", detail: "Checking…" };
  if (!f.connected) Object.assign(shortcut, { state: "todo", detail: "Connect to your troonooz server first." });
  else if (used !== null) Object.assign(shortcut, { state: "done", detail: `Working: it last sent an audit ${ago}.` });
  else if (f.shortcutUsedAt === null) Object.assign(shortcut, { state: "todo", detail: "Not used yet: add it, then double-tap to try it." });
  else if (f.shortcutUsedAt === undefined) Object.assign(shortcut, { state: "unknown", detail: "Couldn't check: your troonooz server didn't say (it may need updating)." });

  // iOS gives apps no way to read the Back Tap setting; a double-tap audit arriving is the best sign.
  const backtap: SetupStep =
    used !== null
      ? { id: "backtap", title: "Back Tap", state: "done", detail: `Looks set up: your last double-tap audit was ${ago}.` }
      : { id: "backtap", title: "Back Tap", state: "unknown", detail: "iOS doesn't let apps check this. Once it's on, double-tap the back of your iPhone to test it." };

  return [notifications, banners, shortcut, backtap];
}

/** "All set", or how many of the steps are done. */
export function setupSummary(steps: SetupStep[]): { done: number; total: number; text: string } {
  const done = steps.filter((s) => s.state === "done").length;
  const checking = steps.some((s) => s.detail === "Checking…");
  const text = done === steps.length ? "All set" : checking ? "Checking…" : `${done} of ${steps.length} steps set up`;
  return { done, total: steps.length, text };
}
