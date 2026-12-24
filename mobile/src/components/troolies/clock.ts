import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, AppState, Easing } from "react-native";
import { glide } from "./motion";

/** Rush's clock. It stands still while a joke is told, and while the app is off the screen (a call, another app). */
export interface Clock {
  /** How much is left, 1 to 0, for its bar. */
  bar: Animated.Value;
  /** Less than ten seconds left. */
  late: boolean;
  go(): void;
  stop(): void;
  /** Adds time, or takes it away, while it stands still; never more than it began with. */
  add(ms: number): void;
  left(): number;
}

const LATE_MS = 10_000;
/** It ticks at each of the last five seconds. */
const TICKS = 5;

export function useClock(ms: number, onTick: () => void, onEnd: () => void): Clock {
  const bar = useRef(new Animated.Value(1)).current;
  const [late, setLate] = useState(false);
  const say = useRef({ onTick, onEnd });
  say.current = { onTick, onEnd };
  const clock = useMemo(() => {
    // What was left when it last started or stopped, and when it last started (null while it stands still).
    let rest = ms;
    let since: number | null = null;
    let timers: ReturnType<typeof setTimeout>[] = [];
    // Off the screen; and whether it was to be going.
    let away = false;
    let due = false;
    const left = () => Math.max(0, rest - (since === null ? 0 : Date.now() - since));
    const clear = () => {
      for (const t of timers) clearTimeout(t);
      timers = [];
    };
    const stop = () => {
      rest = left();
      since = null;
      clear();
      bar.stopAnimation();
    };
    const go = () => {
      if (away) due = true;
      if (away || since !== null) return;
      since = Date.now();
      bar.setValue(rest / ms);
      glide(bar, 0, rest, Easing.linear).start();
      setLate(rest < LATE_MS);
      const at = (before: number, fn: () => void) => {
        if (rest > before) timers.push(setTimeout(fn, rest - before));
      };
      at(LATE_MS, () => setLate(true));
      for (let s = 1; s <= TICKS; s++) at(s * 1000, () => say.current.onTick());
      timers.push(
        setTimeout(() => {
          stop();
          say.current.onEnd();
        }, rest),
      );
    };
    const add = (by: number) => {
      rest = Math.max(0, Math.min(ms, left() + by));
      setLate(rest < LATE_MS);
      glide(bar, rest / ms, 320).start();
    };
    const leave = () => {
      away = true;
      if (since === null) return;
      due = true;
      stop();
    };
    const back = () => {
      away = false;
      if (!due) return;
      due = false;
      go();
    };
    return { left, stop, go, add, leave, back };
  }, [bar, ms]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => (state === "active" ? clock.back() : clock.leave()));
    return () => {
      sub.remove();
      clock.stop();
    };
  }, [clock]);
  return { bar, late, left: clock.left, stop: clock.stop, go: clock.go, add: clock.add };
}
