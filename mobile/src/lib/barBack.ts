/**
 * A yellow back arrow a screen can put on the left of its title bar for a while, in place of My HQ:
 * a scoop does while its Trending Posts or Similar Products screen is open, so the arrow closes it
 * and goes back up to the scoop (the owner asked for this in December 2026). Kept by the screen's
 * route key, which `TopBar` reads.
 */
import { useSyncExternalStore } from "react";

export interface BarBack {
  /** What VoiceOver reads for it. */
  label: string;
  onPress(): void;
}

const backs = new Map<string, BarBack>();
const listeners = new Set<() => void>();

/** Puts the arrow on the screen with this route key (or takes it away, with null). */
export function setBarBack(routeKey: string, back: BarBack | null): void {
  if (back) backs.set(routeKey, back);
  else if (!backs.delete(routeKey)) return;
  for (const l of listeners) l();
}

export function barBackOf(routeKey: string): BarBack | null {
  return backs.get(routeKey) ?? null;
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** The arrow the screen with this route key has put on its title bar, if any. */
export function useBarBack(routeKey: string | undefined): BarBack | null {
  return useSyncExternalStore(
    subscribe,
    () => (routeKey ? barBackOf(routeKey) : null),
    () => null,
  );
}
