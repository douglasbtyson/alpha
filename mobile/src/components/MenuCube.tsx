import { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, Pressable, StyleSheet } from "react-native";
import { CUBE, ballPose, drawOrder, swayYaw } from "../lib/cube";
import { mix, withAlpha } from "../lib/glass";
import { sampled } from "../lib/travel";
import { useColors } from "../lib/theme";

/** A touch area the size of a fingertip around the cube. */
const HIT = { top: 10, bottom: 10, left: 12, right: 12 };

/**
 * The menu button, at the top right of every page: a cube of 27 small gray spheres, 3 × 3 × 3, seen
 * from a little above and to one side and swaying slowly (the owner asked for this in December 2026,
 * in place of three bars in a title bar). It opens Settings. The spheres are placed with our own 3D
 * math (lib/cube.ts), lit from the top left like the section spheres, the nearer ones bigger and
 * brighter; they move on the phone's animation thread, and stay still with Reduce Motion.
 */
export function MenuCube({ onPress, accessibilityLabel, reduceMotion }: { onPress(): void; accessibilityLabel: string; reduceMotion: boolean }) {
  const c = useColors();
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    turn.setValue(0);
    if (reduceMotion) return;
    const loop = Animated.loop(Animated.timing(turn, { toValue: 1, duration: CUBE.swayMs, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, turn]);

  const gray = c.isDark ? "#aab2c2" : "#7d8698";
  const balls = useMemo(() => {
    const half = CUBE.ball / 2;
    return drawOrder().map((b) => {
      const at = (f: (p: ReturnType<typeof ballPose>) => number) => turn.interpolate(sampled((p) => f(ballPose(b, swayYaw(p), CUBE.pitch)), 24));
      const rest = ballPose(b, CUBE.yaw, CUBE.pitch);
      return {
        key: `${b.x}${b.y}${b.z}`,
        alpha: rest.alpha,
        transform: [{ translateX: at((p) => CUBE.box / 2 + p.x - half) }, { translateY: at((p) => CUBE.box / 2 + p.y - half) }, { scale: at((p) => p.scale) }],
      };
    });
  }, [turn]);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={HIT}
      style={({ pressed }) => [styles.box, { opacity: pressed ? 0.55 : 1, transform: [{ scale: pressed ? 0.92 : 1 }] }]}
    >
      {balls.map((b) => (
        <Animated.View
          key={b.key}
          pointerEvents="none"
          style={[
            styles.ball,
            {
              opacity: b.alpha,
              backgroundColor: gray,
              backgroundImage: `radial-gradient(circle at 34% 30%, rgba(255, 255, 255, 0.95) 0%, ${gray} 48%, ${mix(gray, "#000000", 0.5)} 100%)`,
              boxShadow: `0px 0px 3px ${withAlpha(gray, c.isDark ? 0.5 : 0.25)}`,
              transform: b.transform,
            },
          ]}
        />
      ))}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { width: CUBE.box, height: CUBE.box },
  ball: { position: "absolute", left: 0, top: 0, width: CUBE.ball, height: CUBE.ball, borderRadius: CUBE.ball / 2 },
});
