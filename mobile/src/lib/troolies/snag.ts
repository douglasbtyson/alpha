/**
 * When something in the game fails: the game closes, the app goes on, and the game's card in Settings
 * says so, with a line to pass on to whoever fixes it. On an iPhone an error that nobody catches closes
 * the whole app, and the game had never been on a real one when this was written. (Fence.tsx catches
 * what can't be drawn; `guard`, what goes wrong in a tap, a timer or at the end of an animation.) No
 * React Native imports, so it is unit-tested.
 */
import { closeTroolies, onTroolies, trooliesOpen } from "./panel";

/** The longest snag told: it has to fit under the card. */
const LONGEST = 160;

let snag: string | null = null;
let at = "";
const listeners = new Set<() => void>();
const tell = () => {
  for (const l of [...listeners]) l();
};

/** Where in the game you are, told with a snag: "warp first-omg-year". */
export function nowAt(where: string): void {
  at = where;
}

/** What went wrong when the game last closed by itself; null once it has been opened again. */
export const lastSnag = (): string | null => snag;

export function onSnag(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

onTroolies(() => {
  if (!trooliesOpen()) return;
  at = "opening";
  if (snag === null) return;
  snag = null;
  tell();
});

/** Something failed: out of the game. (One thing going wrong can set off others, on the way out too: the first is the one to tell.) */
export function fell(error: unknown): void {
  const what = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  if (snag === null) {
    const line = [at, what.replace(/\s+/g, " ").trim()].filter(Boolean).join(", ");
    snag = line.length > LONGEST ? `${line.slice(0, LONGEST - 1)}…` : line;
    tell();
  }
  closeTroolies();
}

type Handler = (error: unknown, isFatal?: boolean) => void;

/**
 * Takes the errors nobody caught while the game is on screen: they'd close the app, and here they only
 * close the game. Returns how to give them back. (Where there's no such place for them, as in a web
 * browser, it does nothing.)
 */
export function guard(utils = (globalThis as { ErrorUtils?: { getGlobalHandler(): Handler; setGlobalHandler(handler: Handler): void } }).ErrorUtils): () => void {
  if (!utils) return () => {};
  const usual = utils.getGlobalHandler();
  utils.setGlobalHandler((error, isFatal) => (isFatal === false ? usual(error, isFatal) : fell(error)));
  return () => utils.setGlobalHandler(usual);
}
