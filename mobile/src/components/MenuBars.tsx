import { Pressable, StyleSheet, View } from "react-native";
import { mix, withAlpha } from "../lib/glass";
import { useColors } from "../lib/theme";

/** A touch area the size of a fingertip around the bars. */
const HIT = { top: 12, bottom: 12, left: 12, right: 12 };

/** The three bars: how big they are, how thick, and how far they're turned (points and degrees). */
export const BARS = {
  width: 26,
  height: 5,
  gap: 4.5,
  /** How thick each bar is: its underside shows this far below its face. */
  depth: 3,
  /** The bars are turned a little to one side, like the tree's glass screens. */
  skew: -13,
  squeeze: 0.94,
};

/**
 * The menu button, at the top right of every page: three thick gray bars, a 3D version of the usual
 * three-bar menu icon (the owner asked for this in December 2026, in place of a cube of small
 * spheres, which had replaced three flat bars in a title bar). It opens Settings. Each bar is a slab:
 * a face lit from the top left, with its darker underside showing below it, and the three are turned
 * a little to one side with a flat shear and a squeeze, the way the tree's glass screens are (never
 * native 3D transforms, which stop nearby text being drawn on iOS).
 */
export function MenuBars({ onPress, accessibilityLabel }: { onPress(): void; accessibilityLabel: string }) {
  const c = useColors();
  const gray = c.isDark ? "#aeb6c6" : "#7d8698";
  const under = mix(gray, "#000000", c.isDark ? 0.6 : 0.5);
  const step = BARS.height + BARS.depth + BARS.gap;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={HIT}
      style={({ pressed }) => [styles.box, { opacity: pressed ? 0.55 : 1, transform: [{ scale: pressed ? 0.92 : 1 }] }]}
    >
      <View pointerEvents="none" style={[styles.turned, { transform: [{ skewY: `${BARS.skew}deg` }, { scaleX: BARS.squeeze }] }]}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ position: "absolute", left: 0, top: i * step, width: BARS.width, height: BARS.height + BARS.depth }}>
            {/* The bar's underside and far end, seen below and beside its face. */}
            <View style={[styles.slab, { top: BARS.depth, left: BARS.depth * 0.6, backgroundColor: under, boxShadow: `0px 2px 4px ${withAlpha("#000000", c.isDark ? 0.5 : 0.2)}` }]} />
            <View style={[styles.slab, { top: BARS.depth / 2, left: BARS.depth * 0.3, backgroundColor: mix(gray, "#000000", 0.35) }]} />
            {/* Its face, lit from the top left. */}
            <View
              style={[
                styles.slab,
                {
                  top: 0,
                  left: 0,
                  backgroundColor: gray,
                  backgroundImage: `linear-gradient(170deg, ${mix(gray, "#ffffff", 0.75)} 0%, ${gray} 55%, ${mix(gray, "#000000", 0.25)} 100%)`,
                },
              ]}
            />
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const TALL = 3 * (BARS.height + BARS.depth) + 2 * BARS.gap;

const styles = StyleSheet.create({
  box: { width: BARS.width + 6, height: TALL + 8, alignItems: "center", justifyContent: "center" },
  turned: { width: BARS.width + BARS.depth, height: TALL },
  slab: { position: "absolute", width: BARS.width, height: BARS.height, borderRadius: 1.6 },
});
