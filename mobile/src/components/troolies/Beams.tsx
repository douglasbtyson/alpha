import { useEffect, useRef } from "react";
import { Animated, Easing, View } from "react-native";
import { mix, withAlpha } from "../../lib/glass";
import { glide } from "./motion";

/**
 * Twin beams of light from Oo's eyes: they shoot out to where Oo is looking, burn there a moment and
 * fade. `from`: the middle of the left eye, the right one `apart` to its right. Plays once.
 */
export function Beams({ from, to, color, still, holdMs = 260 }: { from: { x: number; y: number; apart: number }; to: { x: number; y: number }; color: string; still: boolean; holdMs?: number }) {
  const grow = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    glide(grow, 1, still ? 1 : 220, Easing.in(Easing.quad), still ? 0 : 100).start();
    glide(fade, 0, 300, Easing.out(Easing.quad), 320 + holdMs).start();
  }, [grow, fade, holdMs, still]);
  const beam = (x: number, key: string) => {
    const dx = to.x - x;
    const dy = to.y - from.y;
    const long = Math.hypot(dx, dy);
    return (
      <View key={key} style={{ position: "absolute", left: x, top: from.y, width: 0, height: 0, transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }] }}>
        <Animated.View style={{ position: "absolute", left: 0, top: -7, width: long, height: 14, transform: [{ translateX: grow.interpolate({ inputRange: [0, 1], outputRange: [-long / 2, 0] }) }, { scaleX: grow.interpolate({ inputRange: [0, 1], outputRange: [0.001, 1] }) }] }}>
          <View style={{ position: "absolute", left: 0, right: 0, top: 3.5, height: 7, borderRadius: 3.5, backgroundColor: withAlpha(color, 0.55), boxShadow: `0px 0px 16px ${withAlpha(color, 0.95)}` }} />
          <View style={{ position: "absolute", left: 0, right: 0, top: 5.6, height: 2.8, borderRadius: 1.4, backgroundColor: mix(color, "#ffffff", 0.8) }} />
        </Animated.View>
      </View>
    );
  };
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, opacity: fade }}>
      {beam(from.x, "l")}
      {beam(from.x + from.apart, "r")}
    </Animated.View>
  );
}
