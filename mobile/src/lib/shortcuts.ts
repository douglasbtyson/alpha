/**
 * The choices in Settings' Double-tap review card (the owner asked for them on December 18, 2026):
 * which shortcut troonooz adds, and what starts it, each with a description, only the ones this
 * iPhone can use, and the ones that can't be used right now grayed out with the reason.
 * No React Native imports, so they are unit-tested.
 */

/** "opens": the shortcut copies the screenshot and opens troonooz, which sends it. "stays": the shortcut sends it straight to the server. */
export type KindId = "opens" | "stays";

export interface Choice<Id extends string> {
  id: Id;
  title: string;
  description: string;
  /** False: shown grayed out, and can't be chosen. */
  available: boolean;
  /** Why it's grayed out. */
  why?: string;
}

/**
 * The two shortcuts. The one that sends straight to the server carries no key, so once troonooz has
 * a public address (`needsKey`) it only works while Tailscale is on: it's grayed out then.
 */
export function kindsFor(o: { needsKey: boolean }): Choice<KindId>[] {
  return [
    {
      id: "opens",
      title: "Open troonooz",
      description: "Takes a screenshot and opens troonooz, which starts the review. Works anywhere, with or without Tailscale.",
      available: true,
    },
    {
      id: "stays",
      title: "Stay where you are",
      description: "Takes a screenshot and sends it without opening troonooz: you keep scrolling, and a notification brings the verdict.",
      available: !o.needsKey,
      ...(o.needsKey ? { why: "Not available: this shortcut can't carry your key, so it only works with Tailscale on." } : {}),
    },
  ];
}

/** The kind to use: the one chosen, unless it's grayed out or nothing was chosen; then the one that opens troonooz. */
export function kindToUse(chosen: string | null | undefined, kinds: Choice<KindId>[]): KindId {
  return kinds.find((k) => k.id === chosen && k.available)?.id ?? "opens";
}

/** What starts the shortcut. */
export type TriggerId = "double" | "triple" | "action";

export interface Trigger extends Choice<TriggerId> {
  /** Where it's set in the iPhone's Settings, from the main list. */
  path: string;
}

/** An Apple model identifier taken apart: "iPhone16,1" → iPhone, 16, 1. Null when it isn't one. */
export function modelOf(id: string | null | undefined): { family: string; major: number; minor: number } | null {
  const m = /^([A-Za-z]+)(\d+),(\d+)$/.exec((id ?? "").trim());
  return m ? { family: m[1] ?? "", major: Number(m[2]), minor: Number(m[3]) } : null;
}

/**
 * Whether this iPhone has an Action Button: iPhone 15 Pro and 15 Pro Max (iPhone16,1 and 16,2) and
 * every iPhone since the iPhone 16 (iPhone17,1 on). Null when the model isn't known (an app build
 * from before it could ask, or a simulator).
 */
export function hasActionButton(modelId: string | null | undefined): boolean | null {
  const m = modelOf(modelId);
  if (!m) return null;
  if (m.family !== "iPhone") return false;
  return m.major >= 17 || (m.major === 16 && (m.minor === 1 || m.minor === 2));
}

/** Whether this device has Back Tap: every iPhone from the iPhone 8 (iPhone10,1) on; no iPad. Unknown counts as yes. */
export function hasBackTap(modelId: string | null | undefined): boolean {
  const m = modelOf(modelId);
  if (!m) return true;
  return m.family === "iPhone" && m.major >= 10;
}

const BACK_TAP = "Accessibility → Touch → Back Tap";

/**
 * The ways to start the shortcut that this iPhone has: a double or triple tap on its back, and the
 * Action Button on the models that have one (when the model isn't known, it's offered on iOS 17 and
 * later, saying which iPhones have it). iOS doesn't tell apps what a tap or the button is already
 * set to, so none can be grayed out for that: the screen each path leads to shows what's there now.
 */
export function triggersFor(o: { modelId: string | null | undefined; ios: number | null }): Trigger[] {
  const list: Trigger[] = [];
  if (hasBackTap(o.modelId)) {
    list.push(
      { id: "double", title: "Double-tap the back", description: "Two quick taps on the back of your iPhone, in any app.", path: `${BACK_TAP} → Double Tap`, available: true },
      { id: "triple", title: "Triple-tap the back", description: "Three quick taps. Choose this if a double tap already does something else.", path: `${BACK_TAP} → Triple Tap`, available: true },
    );
  }
  const action = hasActionButton(o.modelId);
  if (action === true || (action === null && (o.ios ?? 0) >= 17)) {
    list.push({
      id: "action",
      title: "Action Button",
      description: action === true ? "Press and hold the button above the volume buttons." : "Press and hold the button above the volume buttons (iPhone 15 Pro and later).",
      path: "Action Button → swipe to Shortcut → Choose a Shortcut",
      available: true,
    });
  }
  return list;
}

/** The trigger to use: the one chosen if this iPhone has it, else the first it has. Null on a device with none. */
export function triggerToUse(chosen: string | null | undefined, triggers: Trigger[]): Trigger | null {
  return triggers.find((t) => t.id === chosen && t.available) ?? triggers.find((t) => t.available) ?? null;
}

/** What's left to tap in the iPhone's Settings for a trigger, naming the shortcut to choose. */
export function triggerSteps(t: Trigger): string {
  return `iOS has no link straight there. In Settings, go back to the main list, then tap ${t.path}, and choose the troonooz shortcut. That screen shows what it's set to now.`;
}
