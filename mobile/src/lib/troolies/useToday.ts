import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { dayOf } from "./flight";

/** How often a game left open looks whether it's another day (ms). */
const LOOK_MS = 20_000;

/**
 * The day it is. It turns over by itself where a game stays open past midnight, and as soon as the app
 * is back on the screen the next morning, so the flight on offer is always today's.
 */
export function useToday(): string {
  const [, turn] = useState(() => dayOf(new Date()));
  useEffect(() => {
    // (Drawn again only once it's another day.)
    const look = () => turn(dayOf(new Date()));
    const timer = setInterval(look, LOOK_MS);
    const sub = AppState.addEventListener("change", (state) => (state === "active" ? look() : undefined));
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  return dayOf(new Date());
}
