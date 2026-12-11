import { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { mix, withAlpha } from "../lib/glass";
import { FLOAT, ORBS, floatPose, floatTrack, orbBox, orbPose, orbTrack } from "../lib/orbs";
import { useColors } from "../lib/theme";

/** The small spheres on My HQ's in-progress line: the same ring, about a third the size. */
const SMALL = 0.32;

/**
 * Three glowing spheres circling a tilted ring, at the bottom of a running scoop's glass screen, to
 * show the scoop is still loading (the owner asked for these, prominent, in December 2026). Each is
 * lit from the top left, glows in its own color (violet, blue, sky), and is bigger and brighter as it
 * comes round to the front (lib/orbs.ts). With Reduce Motion they stay still. `small`: about a third
 * the size, with no room around them, on My HQ's in-progress line (the line says what they mean, so
 * they aren't read out on their own). `floating`: nothing is loading, so they don't circle: they
 * rest where the ring stopped and slowly float there (`FLOAT`).
 */
export function Orbs({ reduceMotion, small = false, floating = false }: { reduceMotion: boolean; small?: boolean; floating?: boolean }) {
  const c = useColors();
  const t = useRef(new Animated.Value(0)).current;
  const k = small ? SMALL : 1;
  const box = useMemo(() => {
    const full = orbBox();
    return { width: Math.ceil(full.width * k), height: Math.ceil(full.height * k) };
  }, [k]);
  const tracks = useMemo(
    () =>
      Array.from({ length: ORBS.count }, (_, i) => {
        const track = floating ? floatTrack(i) : orbTrack(i);
        return { ...track, x: track.x.map((v) => v * k), y: track.y.map((v) => v * k) };
      }),
    [k, floating],
  );
  const size = ORBS.size * k;
  const colors = [c.hue.violet, c.hue.blue, c.hue.sky];

  useEffect(() => {
    if (reduceMotion) {
      t.setValue(0.1);
      return;
    }
    t.setValue(0);
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: floating ? FLOAT.ms : ORBS.turnMs, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, t, floating]);

  return (
    <View
      style={small ? null : styles.row}
      accessible={!small}
      accessibilityRole={small ? undefined : "progressbar"}
      accessibilityLabel={small ? undefined : "Still getting the scoop"}
      importantForAccessibility={small ? "no-hide-descendants" : "auto"}
    >
      <View style={{ width: box.width, height: box.height }} pointerEvents="none">
        {tracks.map((track, i) => {
          const color = colors[i % colors.length]!;
          const pose = reduceMotion ? (floating ? floatPose(i, 0) : orbPose(i, 0.1)) : null;
          const still = pose ? { ...pose, x: pose.x * k, y: pose.y * k } : null;
          const along = (out: number[]) => t.interpolate({ inputRange: track.at, outputRange: out });
          return (
            <Animated.View
              key={i}
              style={[
                styles.orb,
                {
                  left: box.width / 2 - size / 2,
                  top: box.height / 2 - size / 2,
                  width: size,
                  height: size,
                  borderRadius: size / 2,
                  backgroundColor: color,
                  // Lit from the top left, darker underneath, so each reads as a sphere.
                  backgroundImage: `radial-gradient(circle at 34% 30%, rgba(255, 255, 255, 0.95) 0%, ${color} 46%, ${mix(color, "#000000", 0.45)} 100%)`,
                  boxShadow: `0px 0px ${small ? 5 : 12}px ${withAlpha(color, 0.9)}`,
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
  orb: { position: "absolute" },
});
