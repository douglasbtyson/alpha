import { useSyncExternalStore } from "react";
import { onTroolies, trooliesOpen } from "./panel";

/** Whether Troolies is open (or being flown into). */
export function useTrooliesOpen(): boolean {
  return useSyncExternalStore(onTroolies, trooliesOpen, trooliesOpen);
}
