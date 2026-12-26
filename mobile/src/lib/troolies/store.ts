import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import { takeTurnsFrom, turnsSoFar } from "./lines";
import { EMPTY, readProgress, type Progress } from "./progress";

/**
 * Keeps Troolies' progress on the iPhone (progress.ts says what's in it). Read once, the first time
 * it's needed, and written after every change; if the iPhone can't keep it, the game still plays.
 */
const KEY = "troonooz.troolies";

let progress: Progress = EMPTY;
let loaded = false;
let loading: Promise<Progress> | null = null;
const listeners = new Set<() => void>();
const tell = () => {
  for (const l of [...listeners]) l();
};

export function loadProgress(): Promise<Progress> {
  if (loaded) return Promise.resolve(progress);
  loading ??= AsyncStorage.getItem(KEY)
    .catch(() => null)
    .then((text) => {
      progress = readProgress(text);
      takeTurnsFrom(progress.said);
      loaded = true;
      tell();
      return progress;
    });
  return loading;
}

export function currentProgress(): Progress {
  return progress;
}

/** Changes what's kept. (Not before it has been read, or what was there would be lost.) */
export function keepProgress(change: (p: Progress) => Progress): void {
  if (!loaded) {
    void loadProgress().then(() => keepProgress(change));
    return;
  }
  const next = change(progress);
  if (next === progress) return;
  progress = { ...next, said: turnsSoFar() };
  tell();
  AsyncStorage.setItem(KEY, JSON.stringify(progress)).catch(() => {});
}

/**
 * Whose turn it is among Oo's lines and the title's jokes, kept without anything else having changed: as the title
 * screen says one, and as the game or the app goes out of sight. (What was said after the last answer was
 * forgotten when the app closed, and the title told the same joke four mornings running.)
 */
export function keepTurns(): void {
  if (!loaded) return;
  progress = { ...progress, said: turnsSoFar() };
  AsyncStorage.setItem(KEY, JSON.stringify(progress)).catch(() => {});
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  void loadProgress();
  return () => {
    listeners.delete(l);
  };
};

/** What's kept, on screen: redrawn as it changes. */
export function useProgress(): Progress {
  return useSyncExternalStore(subscribe, currentProgress, currentProgress);
}
