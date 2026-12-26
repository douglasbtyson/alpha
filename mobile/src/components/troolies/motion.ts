import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Platform } from "react-native";
import { REST, type Antic, type Pose } from "../../lib/troolies/antics";

/** Moves `v` to `to` on the phone's animation thread. */
export function glide(v: Animated.Value, to: number, ms: number, easing: (t: number) => number = Easing.out(Easing.cubic), delay = 0): Animated.CompositeAnimation {
  return Animated.timing(v, { toValue: to, duration: Math.max(1, ms), delay, easing, useNativeDriver: true });
}

/** Springs `v` to `to`, past it and back. */
export function bounce(v: Animated.Value, to: number, friction = 5, tension = 90, delay = 0): Animated.CompositeAnimation {
  return Animated.spring(v, { toValue: to, friction, tension, delay, useNativeDriver: true });
}

/** `one` over and over, from where it began. (The phone's animation thread repeats it by itself. A browser has none, and there it would run once and stop: a sequence is repeated by the library.) */
export function forever(one: Animated.CompositeAnimation): Animated.CompositeAnimation {
  return Animated.loop(Platform.OS === "web" ? Animated.sequence([one]) : one);
}

/** 0 to 1 once, as something first shows (at once with Reduce Motion): `spring` overshoots a little. */
export function useArrive(still: boolean, delay = 0, ms = 520, spring = false): Animated.Value {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = still ? glide(v, 1, 160) : spring ? bounce(v, 1, 6, 70, delay) : glide(v, 1, ms, Easing.out(Easing.cubic), delay);
    a.start();
    return () => a.stop();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return v;
}

/** 0 to 1 and back, over and over, for something floating; still with Reduce Motion. */
export function useFloat(still: boolean, ms = 2600, delay = 0): Animated.Value {
  const v = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    if (still) return;
    const ease = Easing.inOut(Easing.sin);
    const loop = Animated.loop(Animated.sequence([glide(v, 1, ms / 2, ease), glide(v, 0, ms, ease), glide(v, 0.5, ms / 2, ease)]));
    const timer = setTimeout(() => loop.start(), delay);
    return () => {
      clearTimeout(timer);
      loop.stop();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return v;
}

/** Round and round, 0 to 1. */
export function useTurn(still: boolean, ms: number): Animated.Value {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) return;
    const loop = forever(glide(v, 1, ms, Easing.linear));
    loop.start();
    return () => loop.stop();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return v;
}

/** `a` to `b` as `v` goes from 0 to 1, and no further either way unless `past`. */
export function from01(v: Animated.Value | Animated.AnimatedInterpolation<number>, a: number, b: number, past = false) {
  return (v as Animated.Value).interpolate({ inputRange: [0, 1], outputRange: [a, b], extrapolate: past ? "extend" : "clamp" });
}

/**
 * Plays an act (antics.ts) on something `size` points tall, around the middle of its box: five values, each
 * to its next pose and then back to rest, all on the phone's animation thread. `reach`: how much of the way
 * it moves, where there's less room.
 */
export function useAct(size: number, still: boolean, reach = 1) {
  const v = useRef({ x: new Animated.Value(0), y: new Animated.Value(0), turn: new Animated.Value(0), wide: new Animated.Value(1), tall: new Animated.Value(1) }).current;
  const style = useMemo(
    () => ({
      transform: [
        { translateX: from01(v.x, 0, size * reach, true) },
        // (Its feet stay on the ground, however tall it gets.)
        { translateY: Animated.add(from01(v.y, 0, size * reach, true), from01(v.tall, size / 2, 0, true)) },
        { rotate: v.turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) },
        { scaleX: v.wide },
        { scaleY: v.tall },
      ],
    }),
    [v, size, reach],
  );
  const act = ({ does, even }: Pick<Antic, "does" | "even">) => {
    if (still) return;
    const ease = even ? Easing.linear : Easing.inOut(Easing.quad);
    for (const k of Object.keys(REST) as (keyof Pose)[]) {
      v[k].stopAnimation();
      v[k].setValue(REST[k]);
      const last = does[does.length - 1]![1][k] ?? REST[k];
      // (All the way around is back where it was.)
      const home = k === "turn" ? Math.round(last) : REST[k];
      Animated.sequence([...does.map(([ms, to]) => glide(v[k], to[k] ?? REST[k], ms, ease)), ...(last === home ? [] : [bounce(v[k], home, 4, 110)])]).start();
    }
  };
  return { style, act };
}

/** Timers that end with the screen they're for. */
export function useLater(): (fn: () => void, ms: number) => void {
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const all = timers.current;
    return () => {
      for (const t of all) clearTimeout(t);
      all.clear();
    };
  }, []);
  return useRef((fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      timers.current.delete(t);
      fn();
    }, ms);
    timers.current.add(t);
  }).current;
}

/** For what goes on by itself after a while, or at a touch before then: `after` says what's next, and `touched` goes on to it, though not in its first moment (ms), when the touch was still meant for what came before. */
export function useGoOn(soonest = 250) {
  const later = useLater();
  const next = useRef<{ then(): void; at: number } | null>(null);
  const go = () => {
    const now = next.current;
    next.current = null;
    now?.then();
  };
  return {
    after(ms: number, then: () => void) {
      const mine = { then, at: Date.now() };
      next.current = mine;
      later(() => next.current === mine && go(), ms);
    },
    touched: () => (next.current && Date.now() - next.current.at > soonest ? go() : undefined),
  };
}

/** A number counting to its new value whenever it changes. */
export function useRolling(value: number, still: boolean, ms = 620): number {
  const [shown, setShown] = useState(value);
  const at = useRef(value);
  useEffect(() => {
    if (still || at.current === value) {
      at.current = value;
      setShown(value);
      return;
    }
    const start = at.current;
    const t0 = Date.now();
    let frame = 0;
    const step = () => {
      const t = Math.min(1, (Date.now() - t0) / ms);
      const now = Math.round(start + (value - start) * (1 - (1 - t) ** 3));
      if (now !== at.current) {
        at.current = now;
        setShown(now);
      }
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, still, ms]);
  return shown;
}
