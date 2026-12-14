/**
 * The word a review's title bar shows in place of the troonooz logo (the owner asked for this in
 * December 2026): **Media** on a post review (with its Trending Posts screen open too) and **Market**
 * on a product review (with its Similar Products screen open too). A review with nothing to verify, and
 * every other screen, keeps the logo. Kept by the screen's route key, which `TopBar` reads, and set
 * by `CheckView` (`useBarWord`).
 */
import { useLayoutEffect, useSyncExternalStore } from "react";

export type BarWord = "Media" | "Market";

/** The title bar's word for a review of this kind (`recordKind`, `scoopKind`): none when there's nothing to verify, or no kind yet. */
export function barWordFor(kind: "products" | "posts" | "nothing" | null): BarWord | null {
  return kind === "products" ? "Market" : kind === "posts" ? "Media" : null;
}

const words = new Map<string, BarWord>();
const listeners = new Set<() => void>();

/** Puts the word on the title bar of the screen with this route key (or takes it away, with null, for the logo). */
export function setBarWord(routeKey: string, word: BarWord | null): void {
  if (word) {
    if (words.get(routeKey) === word) return;
    words.set(routeKey, word);
  } else if (!words.delete(routeKey)) return;
  for (const l of listeners) l();
}

export function barWordOf(routeKey: string): BarWord | null {
  return words.get(routeKey) ?? null;
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** The word the screen with this route key has put on its title bar, if any (`TopBar`). */
export function useBarWordOf(routeKey: string | undefined): BarWord | null {
  return useSyncExternalStore(
    subscribe,
    () => (routeKey ? barWordOf(routeKey) : null),
    () => null,
  );
}

/**
 * Shows `word` on this screen's title bar while the screen is open (the logo again once it's null or
 * the screen closes). Set before the screen is drawn, so the logo doesn't flash first.
 */
export function useBarWord(routeKey: string, word: BarWord | null): void {
  useLayoutEffect(() => {
    setBarWord(routeKey, word);
  }, [routeKey, word]);
  useLayoutEffect(() => () => setBarWord(routeKey, null), [routeKey]);
}
