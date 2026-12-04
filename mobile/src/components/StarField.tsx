import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { withAlpha } from "../lib/glass";
import { makeStars, SKY } from "../lib/stars";
import { useColors } from "../lib/theme";

/** How long each group of stars takes to fade a little and come back (ms): different, so the sky never pulses as one. */
const TWINKLE_MS = [3400, 4700, 6100];

/**
 * A starry sky behind the 3D tree: it fills the screen and stays put while the page scrolls. Stars
 * twinkle gently in three groups (not with Reduce Motion). In light mode they are faint and slate
 * blue, like a sky at dawn.
 */
export function StarField({ reduceMotion }: { reduceMotion: boolean }) {
  const c = useColors();
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const stars = useMemo(() => (size ? makeStars(size.w, size.h) : []), [size]);
  const twinkle = useRef(Array.from({ length: SKY.groups }, () => new Animated.Value(1))).current;

  useEffect(() => {
    if (reduceMotion) {
      twinkle.forEach((v) => v.setValue(1));
      return;
    }
    const loops = twinkle.map((v, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(v, { toValue: 0.35, duration: TWINKLE_MS[i]! / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(v, { toValue: 1, duration: TWINKLE_MS[i]! / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [reduceMotion, twinkle]);

  const star = c.isDark ? "#ffffff" : "#5b6b9a";
  const tint = c.isDark ? "#cfe0ff" : "#7c8bc0";
  const fade = c.isDark ? 1 : 0.55;
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundImage: c.isDark ? `linear-gradient(180deg, #070b18 0%, ${c.bg} 80%)` : `linear-gradient(180deg, #e8ecf8 0%, ${c.bg} 80%)` }]}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        if (!size || Math.abs(size.w - w) > 1 || Math.abs(size.h - h) > 1) setSize({ w, h });
      }}
    >
      {size
        ? twinkle.map((v, g) => (
            <Animated.View key={g} style={[StyleSheet.absoluteFill, { opacity: v }]}>
              {stars
                .filter((s) => s.group === g)
                .map((s, i) => {
                  const color = i % 4 === 0 ? tint : star;
                  return (
                    <View
                      key={i}
                      style={{
                        position: "absolute",
                        left: s.x * size.w - s.size / 2,
                        top: s.y * size.h - s.size / 2,
                        width: s.size,
                        height: s.size,
                        borderRadius: s.size / 2,
                        backgroundColor: withAlpha(color, s.alpha * fade),
                        boxShadow: s.glow ? `0px 0px ${(s.size * 2.5).toFixed(1)}px ${withAlpha(color, 0.7 * fade)}` : undefined,
                      }}
                    />
                  );
                })}
            </Animated.View>
          ))
        : null}
    </View>
  );
}
