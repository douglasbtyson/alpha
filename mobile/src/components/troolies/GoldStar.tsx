import { Animated, StyleSheet, Text, View } from "react-native";
import { GOLD, glowText } from "./look";
import { useFloat } from "./motion";

/** A small gold star with four points, centered in a box `size` across: the one you bet on an answer, where it was right on the route and around the planet, and what twinkles round its bubble. */
export function GoldStar({ size, color = GOLD, glow = 0.9 }: { size: number; color?: string; glow?: number }) {
  return (
    <View style={{ width: size, height: size }}>
      {/* Its letter's own box is larger, so its glow has room. */}
      <View style={[StyleSheet.absoluteFill, { left: -size, right: -size, top: -size, bottom: -size, alignItems: "center", justifyContent: "center" }]}>
        <Text allowFontScaling={false} style={[{ color, fontSize: size, lineHeight: size * 1.3, textAlign: "center" }, glow ? glowText(GOLD, size * 0.5, glow) : null]}>
          ✦
        </Text>
      </View>
    </View>
  );
}

/** Where a golden bubble's little stars are around it (degrees, 0 to the right, down is positive): clear of the words beside it and the line under it. Then how big each is. */
const STARS: readonly [angle: number, size: number][] = [
  [-146, 15],
  [-62, 12],
  [32, 11],
  [150, 9],
];

/** Small stars around a golden bubble, twinkling by turns. */
export function Twinkles({ x, y, r, still }: { x: number; y: number; r: number; still: boolean }) {
  const beat = useFloat(still, 1300);
  return (
    <View style={{ position: "absolute", left: x, top: y, width: 0, height: 0 }}>
      {STARS.map(([angle, size], i) => {
        const a = (angle * Math.PI) / 180;
        return (
          <Animated.View key={angle} style={{ position: "absolute", left: Math.cos(a) * r - size / 2, top: Math.sin(a) * r - size / 2, opacity: beat.interpolate({ inputRange: [0, 1], outputRange: i % 2 ? [1, 0.3] : [0.3, 1] }), transform: [{ scale: beat.interpolate({ inputRange: [0, 1], outputRange: i % 2 ? [1.1, 0.6] : [0.6, 1.1] }) }] }}>
            <GoldStar size={size} color="#fff1c2" />
          </Animated.View>
        );
      })}
    </View>
  );
}
