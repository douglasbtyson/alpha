import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { Animated, Easing, StyleSheet } from "react-native";
import { SWAY, swayFrames } from "../lib/sway";

/**
 * Tips everything inside very slightly in 3D, slowly, back and forth and up and down (see sway.ts).
 * Its children must be the only thing in their spot on screen: on iOS, a view tipped in 3D can hide
 * other views that overlap it.
 */
export function Sway({ children, still }: { children: ReactNode; still: boolean }) {
  const t = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    t.setValue(0);
    if (still) return;
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: SWAY.loopSeconds * 1000, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [still, t]);

  const transform = useMemo(() => {
    const f = swayFrames();
    return [
      { perspective: SWAY.perspective },
      { rotateX: t.interpolate({ inputRange: f.input, outputRange: f.pitch }) },
      { rotateY: t.interpolate({ inputRange: f.input, outputRange: f.yaw }) },
    ];
  }, [t]);

  return <Animated.View style={[styles.fill, still ? null : { transform }]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
