import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { GOLD, GOLD_SIDE, sciFi, zeros } from "./look";

/**
 * Raised 3D lettering, like the troonooz logo's: each letter a thick slab lit from the top left, its
 * darker side showing below and to the right, glowing in its own color. Drawn flat in layers, with no
 * 3D transforms (native ones stop nearby text being drawn on iOS). Read out once, not once a layer.
 */
export function BigType({
  text,
  size,
  color,
  depth = size * 0.13,
  spacing = size * 0.05,
  glow = true,
  side,
  style,
  label,
  silent,
}: {
  text: string;
  size: number;
  color: string;
  /** How thick the letters are (points). */
  depth?: number;
  spacing?: number;
  glow?: boolean;
  /** The letters' sides, on something colored, if not a darker shade of their own color. */
  side?: string;
  style?: StyleProp<ViewStyle>;
  /** What VoiceOver reads, if not the text itself. */
  label?: string;
  silent?: boolean;
}) {
  const loaded = useSciFi();
  const layers = Math.max(3, Math.min(8, Math.round(depth / 1.1)));
  const face = mix(color, "#ffffff", 0.28);
  const under = side ?? (color === GOLD ? GOLD_SIDE : mix(color, "#000000", 0.68));
  const letters = zeros(text, loaded);
  // Room around the letters for their glow and thickness (text is cut off at the edge of its own box), taken back by the margin.
  const room = Math.ceil(size * 0.6);
  const line = [styles.line, sciFi(loaded, spacing), { fontSize: size, lineHeight: size * 1.24, padding: room }];
  return (
    <View
      style={[{ margin: -room }, style]}
      pointerEvents="none"
      accessible={!silent}
      accessibilityRole={silent ? undefined : "header"}
      accessibilityLabel={silent ? undefined : (label ?? text)}
      importantForAccessibility={silent ? "no-hide-descendants" : "yes"}
      accessibilityElementsHidden={silent}
    >
      {/* The letters' thickness, the deepest first, with their glow behind it. */}
      {Array.from({ length: layers }, (_, i) => {
        const f = (layers - i) / layers;
        return (
          <Text
            key={i}
            allowFontScaling={false}
            numberOfLines={1}
            style={[
              ...line,
              styles.under,
              {
                left: f * depth * 0.5,
                top: f * depth,
                color: mix(under, color, (1 - f) * (side ? 0.1 : 0.34)),
                ...(i === 0 && glow ? { textShadowColor: withAlpha(color, 0.8), textShadowRadius: size * 0.42, textShadowOffset: { width: -depth * 0.5, height: -depth } } : null),
              },
            ]}
          >
            {letters}
          </Text>
        );
      })}
      {/* A line of light along their top left, then their faces. */}
      <Text allowFontScaling={false} numberOfLines={1} style={[...line, styles.under, { left: -0.8, top: -0.9, color: withAlpha("#ffffff", 0.85) }]}>
        {letters}
      </Text>
      <Text allowFontScaling={false} numberOfLines={1} style={[...line, { color: face }]}>
        {letters}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { includeFontPadding: false },
  under: { position: "absolute" },
});
