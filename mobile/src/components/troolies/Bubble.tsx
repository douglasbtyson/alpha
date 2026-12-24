import { StyleSheet, Text, View } from "react-native";
import { withAlpha } from "../../lib/glass";

/** A glass bubble with a picture floating in it: clear in the middle, bright at its rim, lit from the top left. */
export function Bubble({ size, emoji, color }: { size: number; emoji: string; color: string }) {
  return (
    <View pointerEvents="none" style={{ width: size, height: size }}>
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: size / 2,
            borderWidth: 1.2,
            borderColor: withAlpha("#ffffff", 0.5),
            backgroundImage: `radial-gradient(circle at 50% 46%, ${withAlpha(color, 0.05)} 0%, ${withAlpha(color, 0.14)} 52%, ${withAlpha(color, 0.5)} 86%, ${withAlpha("#ffffff", 0.6)} 100%)`,
            boxShadow: `0px 0px ${Math.round(size * 0.34)}px ${withAlpha(color, 0.6)}, inset 0px 0px ${Math.round(size * 0.14)}px ${withAlpha("#ffffff", 0.35)}`,
          },
        ]}
      />
      <View style={styles.middle}>
        <Text allowFontScaling={false} style={{ fontSize: size * 0.48, lineHeight: size * 0.62, textAlign: "center" }}>
          {emoji}
        </Text>
      </View>
      {/* The light on it: a bright patch at the top left, a thin one at the bottom right. */}
      <View style={{ position: "absolute", left: size * 0.15, top: size * 0.1, width: size * 0.34, height: size * 0.19, borderRadius: size * 0.17, backgroundImage: "linear-gradient(180deg, rgba(255, 255, 255, 0.9) 0%, rgba(255, 255, 255, 0.1) 100%)", transform: [{ rotate: "-32deg" }] }} />
      <View style={{ position: "absolute", right: size * 0.17, bottom: size * 0.13, width: size * 0.16, height: size * 0.055, borderRadius: size * 0.04, backgroundColor: "rgba(255, 255, 255, 0.5)", transform: [{ rotate: "-38deg" }] }} />
    </View>
  );
}

const styles = StyleSheet.create({
  middle: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
});
