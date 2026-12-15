import * as Haptics from "expo-haptics";
import { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { mix, withAlpha } from "../lib/glass";
import { FLOAT, JOSTLE, ORBS, floatPose, floatTrack, jostleDir, orbBox, orbPose, orbTrack } from "../lib/orbs";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";

/** The small spheres on HQ's in-progress line: the same ring, about a third the size. */
export const SMALL = 0.32;
/** The spheres floating at rest in the middle of HQ's top line: 50% larger than the circling ones (the owner asked for this in December 2026). */
export const FLOAT_SCALE = SMALL * 1.5;

/**
 * Three glowing spheres circling a tilted ring, at the bottom of a running review's glass screen, to
 * show the review is still loading (the owner asked for these, prominent, in December 2026). Each is
 * lit from the top left, glows in its own color (violet, blue, sky), and is bigger and brighter as it
 * comes round to the front (lib/orbs.ts). With Reduce Motion they stay still. `small`: about a third
 * the size, with no room around them, on HQ's in-progress line (the line says what they mean, so
 * they aren't read out on their own); `scale` sets the size outright. `floating`: nothing is loading,
 * so they don't circle: they rest where the ring stopped and slowly float there (`FLOAT`); with
 * `turnable`, a tap jostles them, knocking them apart to bounce back (`JOSTLE`), and sends them
 * floating the other way (the owner asked for both in December 2026).
 */
export function Orbs({
  reduceMotion,
  small = false,
  scale,
  floating = false,
  turnable = false,
  color,
}: {
  reduceMotion: boolean;
  small?: boolean;
  scale?: number;
  floating?: boolean;
  turnable?: boolean;
  /** All three in this one color (on a colored button, say), in place of violet, blue and sky. */
  color?: string;
}) {
  const c = useColors();
  const t = useRef(new Animated.Value(0)).current;
  // A tap's jostle: 0 at rest, 1 knocked all the way out, springing back through 0 a few times.
  const kick = useRef(new Animated.Value(0)).current;
  // Floating, they run along their drift forward or backward (taps turn them round), one rise and
  // fall at a time, so the phone only ever works out a few seconds of it.
  const heading = useRef<1 | -1>(1);
  const k = scale ?? (small ? SMALL : 1);
  const tiny = small || scale !== undefined;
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
  const colors = color ? [color, color, color] : [c.hue.violet, c.hue.blue, c.hue.sky];

  /** Floats on from `from` (0–1 of a rise and fall) to the end of it the way they're heading, then round again. */
  const floatOn = (from: number) => {
    const to = heading.current === 1 ? 1 : 0;
    t.setValue(from);
    Animated.timing(t, { toValue: to, duration: Math.max(16, Math.abs(to - from) * FLOAT.ms), easing: Easing.linear, useNativeDriver: true }).start(({ finished }) => {
      // Round again from the other end, which is the same place.
      if (finished) floatOn(to === 1 ? 0 : 1);
    });
  };

  useEffect(() => {
    if (reduceMotion) {
      t.setValue(0.1);
      return;
    }
    if (floating) {
      floatOn(0);
      return () => t.stopAnimation();
    }
    t.setValue(0);
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: ORBS.turnMs, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, t, floating]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Jostles them, knocking them apart to bounce back, and sends them floating the other way, from just where they are. */
  const turn = () => {
    if (reduceMotion) return;
    if (Platform.OS === "ios") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    kick.stopAnimation();
    Animated.sequence([
      Animated.timing(kick, { toValue: 1, duration: JOSTLE.outMs, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(kick, { toValue: 0, friction: JOSTLE.friction, tension: JOSTLE.tension, useNativeDriver: true }),
    ]).start();
    t.stopAnimation((at) => {
      heading.current = heading.current === 1 ? -1 : 1;
      floatOn(at);
    });
  };

  const spheres = (
    <View style={{ width: box.width, height: box.height }} pointerEvents="none">
      {tracks.map((track, i) => {
        const color = colors[i % colors.length]!;
        const pose = reduceMotion ? (floating ? floatPose(i, 0) : orbPose(i, 0.1)) : null;
        const still = pose ? { ...pose, x: pose.x * k, y: pose.y * k } : null;
        const along = (out: number[]) => t.interpolate({ inputRange: track.at, outputRange: out });
        // Floating, a tap knocks each its own way and it springs back (past where it was, the spring overshooting).
        const dir = jostleDir(i);
        const knock = (amount: number) => kick.interpolate({ inputRange: [-1, 1], outputRange: [-amount, amount] });
        const jostled = (base: Animated.AnimatedInterpolation<number>, amount: number) => (floating && turnable ? Animated.add(base, knock(amount)) : base);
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
                boxShadow: `0px 0px ${tiny ? Math.max(5, 15 * k) : 12}px ${withAlpha(color, 0.9)}`,
                opacity: still ? still.opacity : along(track.opacity),
                transform: still
                  ? [{ translateX: still.x }, { translateY: still.y }, { scale: still.scale }]
                  : [
                      { translateX: jostled(along(track.x), JOSTLE.push * k * dir.x) },
                      { translateY: jostled(along(track.y), JOSTLE.push * k * dir.y) },
                      { scale: jostled(along(track.scale), JOSTLE.grow) },
                    ],
              },
            ]}
          />
        );
      })}
    </View>
  );

  return (
    <View
      style={tiny ? null : styles.row}
      accessible={!tiny}
      accessibilityRole={tiny ? undefined : "progressbar"}
      accessibilityLabel={tiny ? undefined : "Still getting the review"}
      importantForAccessibility={tiny ? "no-hide-descendants" : "auto"}
    >
      {turnable && floating ? (
        <Pressable onPress={turn} hitSlop={{ top: 10, bottom: 10, left: 24, right: 24 }}>
          {spheres}
        </Pressable>
      ) : (
        spheres
      )}
    </View>
  );
}

/** How big the loading spheres are where a spinner used to be: in a line of text or a button, and on a page that is loading. */
const LOADING = { small: 0.3, large: 0.62 };

/**
 * troonooz's loading mark (the owner asked in December 2026 for a variation of the three rotating
 * spheres on every loading screen): the three spheres circling their tilted ring, wherever the
 * iPhone's own spinner used to turn. `size`: small beside words or in a button, large on a page
 * that is loading. `color`: all three in one color, as on a colored button. What's loading is said
 * by the words beside it, so VoiceOver doesn't read the spheres out unless given a `label`.
 */
export function LoadingOrbs({ size = "small", color, label, style }: { size?: "small" | "large"; color?: string; label?: string; style?: StyleProp<ViewStyle> }) {
  const { reduceMotion } = useSettings();
  return (
    <View style={[styles.loading, style]} pointerEvents="none" accessible={!!label} accessibilityRole={label ? "progressbar" : undefined} accessibilityLabel={label}>
      <Orbs reduceMotion={reduceMotion} scale={LOADING[size]} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { alignItems: "center", justifyContent: "center" },
  row: { alignItems: "center", paddingTop: 14, paddingBottom: 4 },
  orb: { position: "absolute" },
});
