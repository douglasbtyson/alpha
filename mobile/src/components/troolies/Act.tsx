import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, StyleSheet } from "react-native";
import type { Layout } from "../../lib/troolies/layout";
import { glide } from "./motion";

/** Coming out of the distance, and passing you (ms). */
export const ACT = { inMs: 820, outMs: 430 };

/** For how long after something new has come up a touch does nothing: it was meant for what was there before (ms). */
export const DEAF_MS = 420;

/** Whether what has just come up may be touched yet. */
export function useListening(at = 0): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setOn(true), at + DEAF_MS);
    return () => clearTimeout(t);
  }, [at]);
  return on;
}

/**
 * One place in the sky: what's there comes out of the distance as you fly up to it, and rushes past
 * you as you fly on. Everything in the game arrives and leaves this way, through the same vanishing
 * point the stars come from. With Reduce Motion it fades in and out instead. A touch in its first
 * moment, meant for whatever was there before, does nothing.
 */
export function Act({ l, leaving, still, here, onHere, children }: { l: Layout; leaving: boolean; still: boolean; /** Nothing to arrive: what's in it does that itself. */ here?: boolean; onHere?(): void; children: ReactNode }) {
  const t = useRef(new Animated.Value(here ? 1 : 0)).current;
  const listening = useListening();
  useEffect(() => {
    if (here) return;
    glide(t, 1, still ? 240 : ACT.inMs, Easing.out(Easing.cubic)).start(({ finished }) => {
      if (finished) onHere?.();
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (leaving) glide(t, 2, still ? 200 : ACT.outMs, Easing.in(Easing.quad)).start();
  }, [leaving, still, t]);
  const dx = l.far.x - l.w / 2;
  const dy = l.far.y - l.h / 2;
  return (
    <Animated.View
      pointerEvents={leaving || !(here || listening) ? "none" : "box-none"}
      style={[
        StyleSheet.absoluteFill,
        {
          opacity: t.interpolate({ inputRange: [0, 0.35, 1, 1.7, 2], outputRange: [0, 0.75, 1, 0.12, 0] }),
          transform: still ? [] : [{ translateX: dx }, { translateY: dy }, { scale: t.interpolate({ inputRange: [0, 1, 2], outputRange: [0.08, 1, 2.8] }) }, { translateX: -dx }, { translateY: -dy }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
