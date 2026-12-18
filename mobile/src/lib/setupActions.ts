/**
 * What the setup links do (the owner asked for a link for each step in December 2026). iOS lets an
 * app ask for notifications, open its own pages in the iPhone's Settings, and open a shared
 * shortcut so the Shortcuts app offers Add Shortcut; it doesn't let an app choose its banner style,
 * add a shortcut or turn on Back Tap itself, and there is no link to Back Tap's own screen.
 */
import * as Linking from "expo-linking";
import { router } from "expo-router";
import { TAILSCALE_APP } from "./connect";
import { askForNotifications } from "./notifications";
import { shortcutToAdd, type SetupStep } from "./setup";

/**
 * troonooz's notification settings in the iPhone's Settings app, where Banner Style is. This is
 * what iOS's own `UIApplication.openNotificationSettingsURLString` holds (iOS 16 and later).
 */
const NOTIFICATION_SETTINGS = "app-settings:notifications";

/** Opens troonooz's notification settings; on an iPhone that doesn't know that link, troonooz's page in Settings, one tap before it. */
export function openNotificationSettings(): void {
  void Linking.openURL(NOTIFICATION_SETTINGS).catch(() => Linking.openSettings().catch(() => {}));
}

/** Opens troonooz's page in the iPhone's Settings app (Paste from Other Apps is there; it's also the nearest an app can get to Back Tap). */
export function openAppSettings(): void {
  void Linking.openSettings().catch(() => {});
}

/** Opens a shared shortcut's iCloud link, so the Shortcuts app offers Add Shortcut. */
export function openShortcut(url: string): void {
  void Linking.openURL(url).catch(() => {});
}

/** Opens Tailscale's page in the App Store: Get when it isn't installed yet, Open when it is. */
export function openTailscale(): void {
  void Linking.openURL(TAILSCALE_APP).catch(() => {});
}

/** Opens a web page in Safari, where you may already be signed in (not the in-app browser, which signs in separately). */
export function openInSafari(url: string): void {
  if (!/^https:\/\//i.test(url)) return;
  void Linking.openURL(url).catch(() => {});
}

export interface StepContext {
  /** The shortcut link saved on your troonooz server, if there is one. */
  shortcutUrl: string | null | undefined;
  /** Look at the steps again. */
  refresh(): void;
  /** Go to where the server's address is entered. */
  connect(): void;
}

/** Does what a step's link says (see `StepAction` in setup.ts). A step with no link does nothing. */
export function runStepLink(step: SetupStep, ctx: StepContext): void {
  switch (step.link?.action) {
    case "ask":
      // iOS asks once; the steps are looked at again whatever the answer.
      void askForNotifications()
        .catch(() => null)
        .then(() => ctx.refresh());
      return;
    case "notifications":
      openNotificationSettings();
      return;
    case "retry":
      ctx.refresh();
      return;
    case "connect":
      ctx.connect();
      return;
    case "shortcut":
      {
        // No link to open until the owner has shared the shortcut: the Double-tap review page has the steps for making it.
        const url = shortcutToAdd(ctx.shortcutUrl);
        if (url) openShortcut(url);
        else router.push("/backtap?step=shortcut");
      }
      return;
    case "settings":
      openAppSettings();
      return;
    default:
      return;
  }
}
