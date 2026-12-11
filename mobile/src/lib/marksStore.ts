/**
 * Keeps My HQ's marks on the iPhone (lib/marks.ts): the scoops you cancelled, whose lines stay at the
 * top of My HQ until you remove them, and the new scoops you haven't opened yet, which glow with a
 * sparkle until you do. Read once, kept in step on every screen, and written back as they change.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import { CANCELLED_KEY, VIEWED_KEY, isUnviewed, readCancelled, readViewed, withCancelled, withViewed, withoutCancelled, type CancelledLine, type Viewed } from "./marks";
import type { RecordSummary } from "./types";

let cancelled: CancelledLine[] = [];
/** Null until read: nothing lights up before then. */
let viewed: Viewed | null = null;
const listeners = new Set<() => void>();
let loading: Promise<void> | null = null;

const tell = () => {
  for (const l of listeners) l();
};

/** Reads what's kept, once; with nothing kept yet, every scoop until now counts as opened. */
function ready(): Promise<void> {
  loading ??= (async () => {
    const [c, v] = await Promise.all([AsyncStorage.getItem(CANCELLED_KEY).catch(() => null), AsyncStorage.getItem(VIEWED_KEY).catch(() => null)]);
    cancelled = readCancelled(c);
    viewed = readViewed(v, Date.now());
    if (!v) void AsyncStorage.setItem(VIEWED_KEY, JSON.stringify(viewed)).catch(() => {});
    tell();
  })();
  return loading;
}

const subscribe = (listener: () => void) => {
  void ready();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** The cancelled scoops' lines, newest first. */
export function useCancelledLines(): CancelledLine[] {
  return useSyncExternalStore(subscribe, () => cancelled);
}

/** Leaves a "Scoop cancelled" line at the top of My HQ for this scoop. */
export function keepCancelled(line: CancelledLine): void {
  void ready().then(() => {
    cancelled = withCancelled(cancelled, line);
    tell();
    void AsyncStorage.setItem(CANCELLED_KEY, JSON.stringify(cancelled)).catch(() => {});
  });
}

/** Removes a scoop's "Scoop cancelled" line (its orange ✕, tapped again). */
export function dropCancelled(id: string): void {
  void ready().then(() => {
    cancelled = withoutCancelled(cancelled, id);
    tell();
    void AsyncStorage.setItem(CANCELLED_KEY, JSON.stringify(cancelled)).catch(() => {});
  });
}

/** Whether a scoop on My HQ is new and not yet opened (its row glows, with a sparkle). */
export function useUnviewed(scoop: Pick<RecordSummary, "id" | "created_at">): boolean {
  const v = useSyncExternalStore(subscribe, () => viewed);
  return v ? isUnviewed(v, scoop) : false;
}

/** A scoop has been opened: its row stops glowing. */
export function markViewed(id: string): void {
  void ready().then(() => {
    if (!viewed) return;
    const next = withViewed(viewed, id);
    if (next === viewed) return;
    viewed = next;
    tell();
    void AsyncStorage.setItem(VIEWED_KEY, JSON.stringify(viewed)).catch(() => {});
  });
}
