import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet } from "react-native";
import { withAlpha } from "../../lib/glass";
import type { Layout } from "../../lib/troolies/layout";
import { OO } from "./look";
import { bounce, from01, glide } from "./motion";

/**
 * Lights out: with all three spheres gone, the sky goes dark behind whatever stop you're at, until
 * three right answers in a row light one again. It flickers first, the way lights do. Moon Day starts
 * on its dark side, and each light you get makes it a little brighter. `dark`: how dark, 0 to 1.
 */
export function Night({ dark, still }: { dark: number; still: boolean }) {
  const v = useRef(new Animated.Value(dark)).current;
  const was = useRef(dark);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const darker = dark > was.current;
    was.current = dark;
    if (still) glide(v, dark, 400).start();
    else if (darker) Animated.sequence([glide(v, dark * 0.85, 70), glide(v, dark * 0.2, 90), glide(v, dark * 0.95, 80), glide(v, dark * 0.45, 120), glide(v, dark, 420, Easing.out(Easing.quad))]).start();
    else bounce(v, dark, 9, 40).start();
  }, [dark, still, v]);
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "#010208", opacity: from01(v, 0, 0.78) }]} />;
}

/** Oo's own light in the dark, behind the middle of every stop, until it's answered: as strong as it's dark (`on`, 0 to 1). It has faded out before it reaches its own edges. */
export function Lamp({ l, on, still }: { l: Layout; on: number; still: boolean }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    glide(v, on, still ? 200 : on ? 900 : 300).start();
  }, [on, still, v]);
  const w = l.cw + 80;
  const tall = l.claim.h + 260;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: l.cx - w / 2,
        top: l.claim.y + l.claim.h / 2 - tall / 2,
        width: w,
        height: tall,
        backgroundImage: `radial-gradient(ellipse at 50% 50%, ${withAlpha(OO, 0.42)} 0%, ${withAlpha(OO, 0.2)} 34%, ${withAlpha(OO, 0)} 69%)`,
        opacity: v,
      }}
    />
  );
}
