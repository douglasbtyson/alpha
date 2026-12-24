import { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { GOLD, glowText, sciFi } from "./look";
import { from01, glide } from "./motion";
import type { Moving } from "./Oo";

/** How squeezed a portal is, seen from the side (its disc is turned toward the middle of the screen), and how far it leans. */
const SQUEEZE = 0.74;
const TILT = 13;

/**
 * A portal: a thick glowing ring turned toward you, light swirling down into it, with its word
 * across it. `awake` (0-1) is how much the bubble leans its way: it brightens and opens wider. `gold`:
 * a gold rim round it, for the hottest streak. `pays`: how many times over it pays on the day's planet. `won`:
 * it has just swallowed the right one, and its word makes way for the points.
 * Drawn flat: rings squeezed and tilted, swirls of light turning inside them.
 */
export function Portal({ size, color, word, mark, side, awake, gold, pays = 1, won = false, still }: { size: number; color: string; word: string; mark: string; side: -1 | 1; awake: Moving; gold?: boolean; pays?: number; won?: boolean; still: boolean }) {
  const loaded = useSciFi();
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [spin, still]);
  const hush = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (won) glide(hush, 1, 140).start();
  }, [won, hush]);
  const v = awake as Animated.Value;
  const parts = useMemo(() => {
    const turn = (times: number) => ({ transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${360 * times * -side}deg`] }) }] });
    return {
      whole: { transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14], extrapolate: "clamp" }) }] },
      halo: { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1], extrapolate: "clamp" }) },
      swirls: [turn(1), turn(2), turn(3), turn(5)],
    };
  }, [spin, v, side]);
  const rim = size * 0.058;
  const slices = 6;
  const deep = size * 0.13;
  const light = mix(color, "#ffffff", 0.45);
  const swirl = (share: number, width: number, alpha: number, arc: "a" | "b") => {
    const s = size * share;
    return {
      position: "absolute" as const,
      left: (size - s) / 2,
      top: (size - s) / 2,
      width: s,
      height: s,
      borderRadius: s / 2,
      borderWidth: width,
      borderColor: "transparent",
      borderTopColor: withAlpha(light, alpha),
      ...(arc === "a" ? { borderRightColor: withAlpha(color, alpha * 0.55) } : { borderLeftColor: withAlpha(color, alpha * 0.4) }),
    };
  };
  return (
    <Animated.View pointerEvents="none" style={[{ width: size, height: size }, parts.whole]}>
      <View style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${side * TILT}deg` }, { scaleX: SQUEEZE }] }]}>
        <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, boxShadow: `0px 0px ${Math.round(size * 0.42)}px ${withAlpha(color, 0.8)}` }, parts.halo]} />
        {gold ? <View style={{ position: "absolute", left: -7, top: -6, right: -7, bottom: -6, borderRadius: size, borderWidth: 4, borderColor: "#ffd76a", boxShadow: `0px 0px ${Math.round(size * 0.22)}px ${withAlpha(GOLD, 0.95)}, inset 0px 0px 8px ${withAlpha(GOLD, 0.8)}` }} /> : null}
        {/* The ring's thickness, going back on the side turned away. */}
        {Array.from({ length: slices }, (_, i) => {
          const f = (slices - i) / slices;
          return <View key={i} style={[StyleSheet.absoluteFill, { borderRadius: size / 2, borderWidth: rim, borderColor: mix(color, "#000000", 0.45 + f * 0.3), transform: [{ translateX: side * deep * f }] }]} />;
        })}
        {/* The way down: dark in the middle, light turning round it. */}
        <View style={{ position: "absolute", left: rim, top: rim, right: rim, bottom: rim, borderRadius: size / 2, backgroundColor: "#03050b", backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha("#000000", 0.95)} 0%, ${withAlpha(mix(color, "#000000", 0.72), 0.95)} 48%, ${withAlpha(color, 0.75)} 100%)` }} />
        <Animated.View style={[StyleSheet.absoluteFill, parts.swirls[0]]}>
          <View style={swirl(0.86, size * 0.045, 0.85, "a")} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, parts.swirls[1]]}>
          <View style={swirl(0.68, size * 0.035, 0.75, "b")} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, parts.swirls[2]]}>
          <View style={swirl(0.5, size * 0.028, 0.65, "a")} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, parts.swirls[3]]}>
          <View style={swirl(0.33, size * 0.02, 0.6, "b")} />
        </Animated.View>
        <View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, borderWidth: rim, borderColor: mix(color, "#ffffff", 0.18), borderTopColor: mix(color, "#ffffff", 0.7), borderLeftColor: mix(color, "#ffffff", 0.45), boxShadow: `inset 0px 0px ${Math.round(size * 0.16)}px ${withAlpha(color, 0.9)}` }]} />
      </View>
      <Animated.View style={[styles.word, { opacity: from01(hush, 1, 0) }]}>
        <Text allowFontScaling={false} style={[styles.mark, { color: mix(color, "#ffffff", 0.55), fontSize: size * 0.2 }, glowText("#000000", 6, 1)]}>
          {mark}
        </Text>
        <Text allowFontScaling={false} numberOfLines={1} style={[sciFi(loaded, 1.5), { color: "#ffffff", fontSize: size * 0.19 }, glowText(color, 12, 1)]}>
          {word}
        </Text>
        {pays > 1 ? (
          <Text allowFontScaling={false} style={[sciFi(loaded, 0.5), { color: GOLD, fontSize: size * 0.16, position: "absolute", top: size * 0.68 }, glowText("#000000", 5, 1)]}>
            ×{pays}
          </Text>
        ) : null}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  word: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  mark: { fontWeight: "900" },
});
