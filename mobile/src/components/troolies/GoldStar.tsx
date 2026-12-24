import { StyleSheet, Text, View } from "react-native";
import { GOLD, glowText } from "./look";

/** A small gold star with four points, centered in a box `size` across: the one you bet on an answer, where it was right on the route and round the planet, and what twinkles round its bubble. */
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
