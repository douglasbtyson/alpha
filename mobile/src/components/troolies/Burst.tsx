import { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, View } from "react-native";
import { mix, withAlpha } from "../../lib/glass";
import { makeShards } from "../../lib/troolies/space";

/**
 * Something bursting at (`x`, `y`): a flash, a ring of light spreading, and shards flying off and
 * fading (docs/troolies.md). Plays once, when it's first drawn, on the phone's animation thread.
 * With Reduce Motion there's only a soft flash.
 */
export function Burst({ x, y, reach, color, count = 16, still, seed = 3, ms = 900, rings = 2 }: { x: number; y: number; reach: number; color: string; count?: number; still: boolean; seed?: number; ms?: number; rings?: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: ms, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [t, ms]);
  const shards = useMemo(() => makeShards(still ? 0 : count, seed), [count, seed, still]);
  const tints = [mix(color, "#ffffff", 0.6), color, mix(color, "#ffffff", 0.25)];
  const flash = reach * 1.3;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: x, top: y, width: 0, height: 0 }}>
      <Animated.View
        style={{
          position: "absolute",
          left: -flash / 2,
          top: -flash / 2,
          width: flash,
          height: flash,
          borderRadius: flash / 2,
          backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha(mix(color, "#ffffff", 0.75), 0.95)} 0%, ${withAlpha(color, 0.5)} 34%, ${withAlpha(color, 0)} 70%)`,
          opacity: t.interpolate({ inputRange: [0, 0.08, 0.6, 1], outputRange: [0, 1, 0.12, 0] }),
          transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1.25] }) }],
        }}
      />
      {still
        ? null
        : Array.from({ length: rings }, (_, i) => {
            const size = reach * (1.7 - i * 0.55);
            return (
              <Animated.View
                key={`ring${i}`}
                style={{
                  position: "absolute",
                  left: -size / 2,
                  top: -size / 2,
                  width: size,
                  height: size,
                  borderRadius: size / 2,
                  borderWidth: 2.5 - i,
                  borderColor: tints[i % 3],
                  opacity: t.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 0.95, 0] }),
                  transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.12, 1] }) }],
                }}
              />
            );
          })}
      {shards.map((s, i) => {
        // (No wider than confetti is, however far it flies: bigger scraps hid the words they were for.)
        const wide = Math.min(9, Math.max(3, s.size * reach));
        const tall = wide * s.long;
        return (
          <Animated.View
            key={i}
            style={{
              position: "absolute",
              left: -wide / 2,
              top: -tall / 2,
              width: wide,
              height: tall,
              borderRadius: 1.5,
              borderTopLeftRadius: wide,
              backgroundColor: tints[s.tint],
              opacity: t.interpolate({ inputRange: [0, 0.05, 0.55, 1], outputRange: [0, 1, 0.85, 0] }),
              transform: [
                { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [s.x * reach * 0.12, s.x * reach] }) },
                // They fall a little as they slow down.
                { translateY: t.interpolate({ inputRange: [0, 0.6, 1], outputRange: [s.y * reach * 0.12, s.y * reach * 0.86, s.y * reach + reach * 0.14] }) },
                { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${Math.round(s.spin)}deg`] }) },
                { scale: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.6, 1, 0.5] }) },
              ],
            }}
          />
        );
      })}
    </View>
  );
}
