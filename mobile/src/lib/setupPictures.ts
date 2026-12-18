/**
 * The pictures Settings' Review shortcut card offers under each thing left to do (the owner asked on
 * December 18, 2026 for a picture of what each screen should look like, with the fields to change
 * marked). They are drawn by troonooz (`ScreenPicture.tsx`), not photos of an iPhone: each is one
 * iPhone screen cut down to the rows that matter, and a row with `change` is the one to tap or set,
 * outlined in orange with those words on it. No React Native imports, so they are unit-tested.
 */
import type { KindId, Trigger } from "./shortcuts";

export interface ShotRow {
  /** nav: a row that opens something (with its value); toggle: a switch, shown on; button: a button; action: a shortcut's action; header: a section's name; field: a box to type in; check: a row in a list to choose from; tile: a shortcut's own colored tile, with its name; primary: a wide filled blue button. */
  kind: "nav" | "toggle" | "button" | "action" | "header" | "field" | "check" | "tile" | "primary";
  text: string;
  value?: string;
  /** A second, smaller line under the row's name ("Banners, Sounds"). */
  sub?: string;
  /** The color of the row's small square icon, when it has one. */
  icon?: string;
  /** A switch that is off. */
  off?: boolean;
  /** This row starts a new group: a gap over it. */
  apart?: boolean;
  /** What to do with this row. Rows that have it are outlined. */
  change?: string;
}

export interface Shot {
  /** The app the screen is in. */
  app: "Settings" | "Shortcuts" | "iPhone";
  title: string;
  /** What to do with the title itself (renaming a shortcut). */
  titleChange?: string;
  /** The back button's word, top left. */
  back?: string;
  backChange?: string;
  /** A sheet that slides up over the app: its title is in the middle, with nothing to go back to. */
  sheet?: boolean;
  rows: ShotRow[];
  /** One short line under the picture. */
  caption?: string;
}

/** Settings' icon colors. */
const GRAY = "#8E8E93";
const BLUE = "#0A84FF";
/** Under Double Tap and Triple Tap on the Back Tap page. */
const SHOW_BANNER: ShotRow = { kind: "toggle", text: "Show Banner", apart: true };

/** The address the shortcut that opens troonooz opens. */
const SCAN = "troonooz://scan";

/** What the shortcut is called in the Shortcuts app and in Settings' lists. */
export function shortcutName(kind: KindId): string {
  return kind === "opens" ? "Review with troonooz" : "check with troonooz App";
}

/**
 * Adding a shared shortcut: troonooz's Add button opens the Shortcuts app on a sheet that shows the
 * shortcut, and iOS adds it only when the person taps Add Shortcut there. Drawn from the owner's
 * iPhone (iOS 26, December 18, 2026): the name, the shortcut's tile, About This Shortcut, the button.
 */
export function addPictures(name: string): Shot[] {
  return [
    {
      app: "Shortcuts",
      title: name,
      sheet: true,
      rows: [
        { kind: "tile", text: name },
        { kind: "header", text: "About This Shortcut" },
        { kind: "primary", text: "Add Shortcut", change: "Tap" },
      ],
      caption: "Your iPhone asks before it adds a shortcut.",
    },
  ];
}

/** Making the shortcut that opens troonooz by hand: the three actions, the address and the name. */
export function makePictures(): Shot[] {
  return [
    {
      app: "Shortcuts",
      title: "New Shortcut",
      titleChange: `Tap the name → Rename → ${shortcutName("opens")}`,
      rows: [
        { kind: "action", text: "Take Screenshot" },
        { kind: "action", text: "Copy Screenshot to Clipboard" },
        { kind: "action", text: "Open", value: SCAN, change: "Paste the address here" },
        { kind: "field", text: "Search Actions", change: "Type each action's name to add it" },
        { kind: "button", text: "Done", change: "Tap when all three are there" },
      ],
      caption: "The three actions, in this order.",
    },
  ];
}

/** Getting a shortcut's link, for the owner to save in troonooz. */
export function sharePictures(): Shot[] {
  const name = shortcutName("opens");
  return [
    { app: "Shortcuts", title: "Shortcuts", rows: [{ kind: "action", text: name, change: "Touch and hold" }] },
    {
      app: "Shortcuts",
      title: name,
      rows: [
        { kind: "nav", text: "Rename" },
        { kind: "nav", text: "Share", change: "Tap" },
      ],
    },
    {
      app: "Shortcuts",
      title: "Share",
      rows: [
        { kind: "nav", text: "Copy iCloud Link", change: "Tap" },
        { kind: "nav", text: "Add to Home Screen" },
      ],
      caption: "Then come back to troonooz and tap Save its link.",
    },
  ];
}

/**
 * How Settings is drawn depends on the iPhone's iOS (the owner asked on December 18, 2026 for
 * pictures that match the person's own iPhone, after theirs, on iOS 26, didn't): from iOS 26 the
 * back button is a round button with only an arrow and the title sits in the middle ("glass");
 * before, it's a blue word beside an arrow ("classic"). An unknown version is drawn as the newest.
 */
export type Look = "glass" | "classic";

export function lookFor(ios: number | null | undefined): Look {
  return ios == null || ios >= 26 ? "glass" : "classic";
}

/** Where troonooz's page of Settings goes back to: Apps since iOS 18, the main list before. */
function appBack(ios: number | null | undefined): string {
  return ios == null || ios >= 18 ? "Apps" : "Settings";
}

/** Where troonooz's page is in Settings. */
function appPath(ios: number | null | undefined): string {
  return ios == null || ios >= 18 ? "Settings → Apps → troonooz" : "Settings → troonooz";
}

/**
 * troonooz's own page of Settings, as the owner's iPhone shows it (iOS 26): what troonooz may use,
 * then Paste from Other Apps on its own (it's there only after the first paste). `paste` is what
 * that row says and what to do with it.
 */
function appPage(ios: number | null | undefined, o: { backChange?: string; paste?: { value: string; change?: string } } = {}): Shot {
  const rows: ShotRow[] = [
    { kind: "header", text: "Allow troonooz to Access" },
    { kind: "nav", text: "Notifications", sub: "Banners, Sounds", icon: "#FF453A" },
    { kind: "toggle", text: "Cellular Data", icon: "#30D158" },
  ];
  if (o.paste) rows.push({ kind: "nav", text: "Paste from Other Apps", value: o.paste.value, apart: true, ...(o.paste.change ? { change: o.paste.change } : {}) });
  return { app: "Settings", title: "troonooz", back: appBack(ios), ...(o.backChange ? { backChange: o.backChange } : {}), rows };
}

/** Setting what starts the shortcut, screen by screen, from where troonooz's Open button lands. */
export function triggerPictures(trigger: Pick<Trigger, "id">, name: string, ios?: number | null): Shot[] {
  const BACK_TO_LIST = appPage(ios, { backChange: "Tap back until you see the main list" });
  if (trigger.id === "action") {
    return [
      BACK_TO_LIST,
      {
        app: "Settings",
        title: "Settings",
        rows: [
          { kind: "nav", text: "General", icon: GRAY },
          { kind: "nav", text: "Accessibility", icon: BLUE },
          { kind: "nav", text: "Action Button", icon: BLUE, change: "Tap" },
        ],
      },
      {
        app: "Settings",
        title: "Action Button",
        rows: [
          { kind: "header", text: "Silent Mode · Focus · Camera · … · Shortcut" },
          { kind: "check", text: "Shortcut", change: "Swipe sideways until it says Shortcut" },
          { kind: "button", text: "Choose a Shortcut…", change: "Tap" },
        ],
      },
      {
        app: "Settings",
        title: "Choose a Shortcut",
        rows: [
          { kind: "header", text: "MY SHORTCUTS" },
          { kind: "check", text: name, change: "Choose" },
        ],
      },
    ];
  }
  const which = trigger.id === "triple" ? "Triple Tap" : "Double Tap";
  const other = trigger.id === "triple" ? "Double Tap" : "Triple Tap";
  return [
    BACK_TO_LIST,
    {
      app: "Settings",
      title: "Settings",
      rows: [
        { kind: "nav", text: "General", icon: GRAY },
        { kind: "nav", text: "Accessibility", icon: BLUE, change: "Tap" },
        { kind: "nav", text: "Action Button", icon: BLUE },
      ],
      caption: "Under General, a little way down the list.",
    },
    {
      app: "Settings",
      title: "Accessibility",
      back: "Settings",
      rows: [
        { kind: "header", text: "Physical and Motor" },
        { kind: "nav", text: "Touch", icon: BLUE, change: "Tap" },
      ],
      caption: "Scroll down past Vision.",
    },
    {
      app: "Settings",
      title: "Touch",
      back: "Accessibility",
      rows: [
        { kind: "nav", text: "Call Audio Routing", value: "Automatic" },
        { kind: "nav", text: "Back Tap", value: "Off", change: "Tap", apart: true },
        { kind: "toggle", text: "Prefer Single-Touch Actions", off: true, apart: true },
      ],
      caption: "Back Tap is near the bottom of the page.",
    },
    {
      app: "Settings",
      title: "Back Tap",
      back: "Touch",
      rows:
        trigger.id === "triple"
          ? [
              { kind: "nav", text: other, value: "None" },
              { kind: "nav", text: which, value: "None", change: "Tap" },
              SHOW_BANNER,
            ]
          : [
              { kind: "nav", text: which, value: "None", change: "Tap" },
              { kind: "nav", text: other, value: "None" },
              SHOW_BANNER,
            ],
      caption: `If ${which} already names something else, it's in use: choose ${other} in troonooz instead.`,
    },
    {
      app: "Settings",
      title: which,
      back: "Back Tap",
      rows: [
        { kind: "check", text: "None" },
        { kind: "header", text: "SHORTCUTS" },
        { kind: "check", text: name, change: "Choose" },
      ],
      caption: "Scroll down to Shortcuts, near the bottom.",
    },
  ];
}

/** The first try: what the iPhone asks, and how to stop it asking. */
export function tryPictures(kind: KindId, ios?: number | null): Shot[] {
  if (kind === "stays") {
    return [
      {
        app: "iPhone",
        title: `Allow “${shortcutName("stays")}” to send 1 image?`,
        rows: [
          { kind: "button", text: "Allow Once" },
          { kind: "button", text: "Always Allow", change: "Tap" },
          { kind: "button", text: "Don't Allow" },
        ],
      },
    ];
  }
  return [
    {
      app: "iPhone",
      title: "“troonooz” would like to paste from “Shortcuts”",
      rows: [
        { kind: "button", text: "Don't Allow Paste" },
        { kind: "button", text: "Allow Paste", change: "Tap" },
      ],
    },
    { ...appPage(ios, { paste: { value: "Ask", change: "Tap" } }), caption: `This stops the question. ${appPath(ios)}, after the first paste.` },
    {
      app: "Settings",
      title: "Paste from Other Apps",
      back: "troonooz",
      rows: [
        { kind: "check", text: "Ask" },
        { kind: "check", text: "Deny" },
        { kind: "check", text: "Allow", change: "Choose" },
      ],
    },
  ];
}

/** Notifications: the iPhone's question, the switch, or the banner style, whichever is left. */
export function notificationPictures(left: "ask" | "allow" | "banners"): Shot[] {
  if (left === "ask") {
    return [
      {
        app: "iPhone",
        title: "“troonooz” Would Like to Send You Notifications",
        rows: [
          { kind: "button", text: "Don't Allow" },
          { kind: "button", text: "Allow", change: "Tap" },
        ],
      },
    ];
  }
  return [
    {
      app: "Settings",
      title: "Notifications",
      back: "troonooz",
      rows:
        left === "allow"
          ? [{ kind: "toggle", text: "Allow Notifications", change: "Turn on" }]
          : [
              { kind: "toggle", text: "Allow Notifications" },
              { kind: "header", text: "ALERTS" },
              { kind: "nav", text: "Banner Style", value: "Temporary", change: "Change to Persistent" },
            ],
    },
  ];
}

/** Every change a set of pictures asks for, in order: what VoiceOver reads in place of the drawings. */
export function changesIn(shots: Shot[]): string[] {
  const out: string[] = [];
  for (const s of shots) {
    if (s.backChange) out.push(`${s.title}: ${s.backChange}`);
    if (s.titleChange) out.push(`${s.title}: ${s.titleChange}`);
    for (const r of s.rows) if (r.change) out.push(`${s.title}, ${r.text}: ${r.change}`);
  }
  return out;
}
