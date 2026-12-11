import { StyleSheet, Text, View } from "react-native";
import type { BarWord } from "../lib/barWord";
import { useColors } from "../lib/theme";

/**
 * The troonooz logo for the title bar: the mark (two rings, the right one with a check in it, as on
 * the app icon and the website) and the name, "troo" in the text color and "nooz" in the accent. Drawn
 * with plain views, so no image or extra package is needed.
 */
export function Logo({ size = 22 }: { size?: number }) {
  const c = useColors();
  // The mark is drawn on a 32-point grid (like public/favicon.svg), scaled to `size`.
  const k = size / 32;
  const stroke = 2.6 * k;
  const ring = (cx: number) => (
    <View
      style={{
        position: "absolute",
        left: (cx - 6.5) * k - stroke / 2,
        top: (16 - 6.5) * k - stroke / 2,
        width: 13 * k + stroke,
        height: 13 * k + stroke,
        borderRadius: (13 * k + stroke) / 2,
        borderWidth: stroke,
        borderColor: c.accent,
      }}
    />
  );
  // The check: two strokes with rounded ends, from (17.6, 16.2) down to (19.7, 18.3) and up to (23.6, 14).
  const stroke2 = (a: [number, number], b: [number, number]) => {
    const dx = (b[0] - a[0]) * k;
    const dy = (b[1] - a[1]) * k;
    const len = Math.hypot(dx, dy) + stroke;
    return (
      <View
        style={{
          position: "absolute",
          left: ((a[0] + b[0]) / 2) * k - len / 2,
          top: ((a[1] + b[1]) / 2) * k - stroke / 2,
          width: len,
          height: stroke,
          borderRadius: stroke / 2,
          backgroundColor: c.accent,
          transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
        }}
      />
    );
  };
  return (
    <View style={styles.row} accessible accessibilityRole="header" accessibilityLabel="troonooz">
      <View style={{ width: size, height: size }}>
        {ring(11.5)}
        {ring(20.5)}
        {stroke2([17.6, 16.2], [19.7, 18.3])}
        {stroke2([19.7, 18.3], [23.6, 14])}
      </View>
      <Text style={[styles.name, { fontSize: size * 0.82, lineHeight: size, color: c.text }]} maxFontSizeMultiplier={1.2}>
        troo<Text style={{ color: c.accent }}>nooz</Text>
      </Text>
    </View>
  );
}

/**
 * The word a scoop's title bar shows in place of the logo (the owner asked for this in December 2026):
 * **Media** on a post scoop, light blue like post scoops on My HQ, and **Market** on a product scoop,
 * light purple like product scoops there (lib/barWord.ts). The same size and weight as the logo's name.
 */
export function BarWordTitle({ word, size = 22 }: { word: BarWord; size?: number }) {
  const c = useColors();
  return (
    <Text
      style={[styles.name, { fontSize: size * 0.82, lineHeight: size, color: word === "Market" ? c.hue.violet : c.hue.sky }]}
      maxFontSizeMultiplier={1.2}
      numberOfLines={1}
      accessibilityRole="header"
      accessibilityLabel={word === "Market" ? "Market: a product scoop" : "Media: a post scoop"}
    >
      {word}
    </Text>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  name: { fontWeight: "800", letterSpacing: -0.4 },
});
