import { StyleSheet, Text, View } from "react-native";
import type { BarWord } from "../lib/barWord";
import { mix, withAlpha } from "../lib/glass";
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

/** The 3D logo: the mark's size, how thick it is (how far its underside shows), and the name's size (points). */
export const LOGO_3D = { mark: 34, depth: 4, layers: 4, name: 11.5 };

/**
 * The troonooz logo in 3D, at the top left of the sky at the top of every page (the owner asked for
 * it in December 2026): the mark, two rings, the right one with a check in it, as a thick piece lit
 * from the top left with its darker underside showing below and beside it, like the menu's bars at
 * the other end, and the name under it in raised lettering. Drawn flat, in layers, with no 3D
 * transforms (native ones stop nearby text being drawn on iOS).
 */
export function Logo3D() {
  const c = useColors();
  const size = LOGO_3D.mark;
  const k = size / 32;
  const stroke = 3.4 * k;
  const face = c.isDark ? mix(c.accent, "#ffffff", 0.25) : c.accent;
  const under = mix(c.accent, "#000000", c.isDark ? 0.62 : 0.5);
  const lit = mix(c.accent, "#ffffff", c.isDark ? 0.7 : 0.55);
  /** The mark in one color, moved `dx`, `dy`: a layer of its thickness, or its face. */
  const mark = (color: string, dx: number, dy: number, key: string) => {
    const ring = (cx: number) => (
      <View
        style={{
          position: "absolute",
          left: (cx - 6.5) * k - stroke / 2 + dx,
          top: (16 - 6.5) * k - stroke / 2 + dy,
          width: 13 * k + stroke,
          height: 13 * k + stroke,
          borderRadius: (13 * k + stroke) / 2,
          borderWidth: stroke,
          borderColor: color,
        }}
      />
    );
    const line = (a: [number, number], b: [number, number]) => {
      const x = (b[0] - a[0]) * k;
      const y = (b[1] - a[1]) * k;
      const len = Math.hypot(x, y) + stroke * 0.8;
      return (
        <View
          style={{
            position: "absolute",
            left: ((a[0] + b[0]) / 2) * k - len / 2 + dx,
            top: ((a[1] + b[1]) / 2) * k - (stroke * 0.8) / 2 + dy,
            width: len,
            height: stroke * 0.8,
            borderRadius: stroke / 2,
            backgroundColor: color,
            transform: [{ rotate: `${Math.atan2(y, x)}rad` }],
          }}
        />
      );
    };
    return (
      <View key={key} style={StyleSheet.absoluteFill}>
        {ring(11.5)}
        {ring(20.5)}
        {line([17.6, 16.2], [19.7, 18.3])}
        {line([19.7, 18.3], [23.6, 14])}
      </View>
    );
  };
  const layers = Array.from({ length: LOGO_3D.layers }, (_v, i) => LOGO_3D.layers - i);
  const name = (color: string | null, dx: number, dy: number, key: string) => (
    <Text key={key} style={[styles.name3d, { left: dx, top: dy, color: color ?? c.text }]} maxFontSizeMultiplier={1} numberOfLines={1}>
      troo<Text style={{ color: color ?? face }}>nooz</Text>
    </Text>
  );
  return (
    <View pointerEvents="none" style={styles.logo3d} accessible accessibilityRole="image" accessibilityLabel="troonooz">
      <View style={{ width: size + LOGO_3D.depth, height: size * 0.72 + LOGO_3D.depth }}>
        <View style={{ position: "absolute", left: 0, top: -size * 0.14, width: size, height: size }}>
          {/* Its thickness: the same shape, darker, stepping down and to the right. */}
          {layers.map((i) => mark(mix(under, c.accent, (LOGO_3D.layers - i) * 0.18), (i * LOGO_3D.depth * 0.55) / LOGO_3D.layers, (i * LOGO_3D.depth) / LOGO_3D.layers, `d${i}`))}
          {/* Its face, with a line of light along its top left. */}
          {mark(face, 0, 0, "face")}
          <View style={[StyleSheet.absoluteFill, { opacity: 0.55 }]}>{mark(lit, -0.5, -0.6, "lit")}</View>
          {mark(face, 0.25, 0.35, "top")}
        </View>
      </View>
      <View style={styles.nameBox}>
        {name(withAlpha("#000000", c.isDark ? 0.7 : 0.35), 1.2, 1.6, "n2")}
        {name(mix(c.accent, "#000000", 0.55), 0.6, 0.8, "n1")}
        {name(null, 0, 0, "n0")}
      </View>
    </View>
  );
}

/**
 * The word a review's title bar shows in place of the logo (the owner asked for this in December 2026):
 * **Media** on a post review, light blue like post reviews on HQ, and **Market** on a product review,
 * light purple like product reviews there (lib/barWord.ts). The same size and weight as the logo's name.
 */
export function BarWordTitle({ word, size = 22 }: { word: BarWord; size?: number }) {
  const c = useColors();
  return (
    <Text
      style={[styles.name, { fontSize: size * 0.82, lineHeight: size, color: word === "Market" ? c.hue.violet : c.hue.sky }]}
      maxFontSizeMultiplier={1.2}
      numberOfLines={1}
      accessibilityRole="header"
      accessibilityLabel={word === "Market" ? "Market: a product review" : "Media: a post review"}
    >
      {word}
    </Text>
  );
}

const styles = StyleSheet.create({
  logo3d: { alignItems: "center", gap: 3 },
  nameBox: { width: 62, height: 16 },
  name3d: { position: "absolute", width: 62, textAlign: "center", fontSize: LOGO_3D.name, lineHeight: 15, fontWeight: "900", letterSpacing: 0.2 },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  name: { fontWeight: "800", letterSpacing: -0.4 },
});
