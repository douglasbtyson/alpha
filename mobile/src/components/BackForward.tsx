import { useRootNavigationState } from "expo-router";
import { placeParams, setOpenStack, type Place } from "../lib/backForward";

/** The app's screens (as in _layout.tsx), to find its stack in the navigation state. */
const SCREENS = new Set(["index", "report/[id]", "history", "settings", "backtap", "connect", "scan", "share", "troolies"]);

interface NavState {
  index?: number;
  routes?: { name: string; params?: unknown; state?: NavState }[];
}

/** The app's stack of open screens, bottom first, and which one is on top. */
function stackOf(root: unknown): { places: Place[]; top: number } | null {
  let s = root as NavState | undefined;
  for (let depth = 0; s?.routes?.length && depth < 4; depth++) {
    const top = s.index ?? s.routes.length - 1;
    const focused = s.routes[top];
    if (!focused) return null;
    if (SCREENS.has(focused.name)) return { places: s.routes.map((r) => ({ name: r.name, params: placeParams(r.params) })), top };
    s = focused.state;
  }
  return null;
}

/**
 * Notes which screens are open, bottom first, for the rest of the app (going to HQ returns to it
 * when it's open just underneath: `openStack` in lib/backForward.ts). Draws nothing: until
 * mid-December 2026 this drew the yellow back and forward arrows in the bottom corners of every
 * screen, which the owner asked to remove. The spheres at the top, a swipe across a review, and the
 * iPhone's own swipe back on ordinary pages go back.
 */
export function OpenScreens() {
  setOpenStack(stackOf(useRootNavigationState()));
  return null;
}
