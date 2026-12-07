import { useState, type ReactNode } from "react";
import { StyleSheet, Text, View, type StyleProp, type TextLayoutEvent, type TextStyle, type ViewStyle } from "react-native";
import { clampAt } from "../lib/clamp";
import { useColors } from "../lib/theme";

/** A run of text with its own style (a bold label, then what was found). */
export interface ClampPart {
  text: string;
  style?: StyleProp<TextStyle>;
}

/**
 * Text cut to a few lines that ends in a light-blue "…": tap it to read the rest, and again to fold
 * it (the owner asked for light-blue ellipses in December 2026). The cut is measured from a hidden
 * copy laid out at the same width, so it falls between words with room for the "…". `tail` (a
 * source's small link) shows only when nothing is cut. Where lines can't be measured (the web), the
 * system cuts the text instead.
 */
export function Clamp({
  parts,
  tail,
  lines,
  open,
  onToggle,
  style,
  containerStyle,
}: {
  parts: ClampPart[];
  tail?: ReactNode;
  lines: number;
  open: boolean;
  onToggle(): void;
  style: StyleProp<TextStyle>;
  containerStyle?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  // How many characters of the parts fit before the "…"; null until measured, or when nothing is cut.
  const [fit, setFit] = useState<{ cut: number | null } | null>(null);
  const full = parts.map((p) => p.text).join("");
  const measure = (e: TextLayoutEvent) => {
    const shown = e.nativeEvent.lines.map((l) => l.text);
    const next = clampAt(full, shown, lines);
    setFit((prev) => (prev && prev.cut === next ? prev : { cut: next }));
  };
  const runs = (upTo: number) => {
    let left = upTo;
    return parts.map((p, i) => {
      const t = p.text.slice(0, Math.max(0, left));
      left -= p.text.length;
      return t ? (
        <Text key={i} style={p.style}>
          {t}
        </Text>
      ) : null;
    });
  };
  const cut = !open && fit?.cut != null ? fit.cut : null;
  return (
    <View style={containerStyle}>
      {/* Still at most `lines` lines when cut: if the "…" doesn't fit after all, the system cuts it. */}
      <Text style={style} numberOfLines={open ? undefined : lines} onPress={onToggle} suppressHighlighting>
        {cut !== null ? (
          <>
            {runs(cut)}
            <Text style={[styles.more, { color: c.link }]} accessibilityLabel="more">
              {"…"}
            </Text>
          </>
        ) : (
          <>
            {runs(full.length)}
            {tail}
          </>
        )}
      </Text>
      {/* The same text laid out in full, out of sight, to find where the cut falls. */}
      <View style={styles.measure} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text style={style} onTextLayout={measure}>
          {runs(full.length)}
          {tail}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  more: { fontWeight: "800" },
  measure: { position: "absolute", left: 0, right: 0, top: 0, opacity: 0 },
});
