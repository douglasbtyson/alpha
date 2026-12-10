import { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { mix, withAlpha } from "../lib/glass";
import { ORBS, orbBox, orbPose, orbTrack } from "../lib/orbs";
import { useColors } from "../lib/theme";

/**
 * Three glowing spheres circling a tilted ring, at the bottom of a running scoop's glass screen, to
 * show the scoop is still loading (the owner asked for these, prominent, in December 2026). Each is
 * lit from the top left, glows in its own color (violet, blue, sky), and is bigger and brighter as it
 * comes round to the front (lib/orbs.ts). With Reduce Motion they stay still.
 */
export function Orbs({ reduceMotion }: { reduceMotion: boolean }) {
  const c = useColors();
  const t = useRef(new Animated.Value(0)).current;
  const box = useMemo(orbBox, []);
  const tracks = useMemo(() => Array.from({ length: ORBS.count }, (_, i) => orbTrack(i)), []);
  const colors = [c.hue.violet, c.hue.blue, c.hue.sky];

  useEffect(() => {
    if (reduceMotion) {
      t.setValue(0.1);
      return;
    }
    t.setValue(0);
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: ORBS.turnMs, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, t]);

  return (
    <View style={styles.row} accessible accessibilityRole="progressbar" accessibilityLabel="Still getting the scoop">
      <View style={{ width: box.width, height: box.height }} pointerEvents="none">
        {tracks.map((track, i) => {
          const color = colors[i % colors.length]!;
          const still = reduceMotion ? orbPose(i, 0.1) : null;
          const along = (out: number[]) => t.interpolate({ inputRange: track.at, outputRange: out });
          return (
            <Animated.View
              key={i}
              style={[
                styles.orb,
                {
                  left: box.width / 2 - ORBS.size / 2,
                  top: box.height / 2 - ORBS.size / 2,
                  backgroundColor: color,
                  // Lit from the top left, darker underneath, so each reads as a sphere.
                  backgroundImage: `radial-gradient(circle at 34% 30%, rgba(255, 255, 255, 0.95) 0%, ${color} 46%, ${mix(color, "#000000", 0.45)} 100%)`,
                  boxShadow: `0px 0px 12px ${withAlpha(color, 0.9)}`,
                  opacity: still ? still.opacity : along(track.opacity),
                  transform: still
                    ? [{ translateX: still.x }, { translateY: still.y }, { scale: still.scale }]
                    : [{ translateX: along(track.x) }, { translateY: along(track.y) }, { scale: along(track.scale) }],
                },
              ]}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: "center", paddingTop: 14, paddingBottom: 4 },
  orb: { position: "absolute", width: ORBS.size, height: ORBS.size, borderRadius: ORBS.size / 2 },
});
