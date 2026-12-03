/**
 * Pure helpers for the Set up page (one-tap Back Tap setup). No React Native imports, so they are
 * unit-tested.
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
