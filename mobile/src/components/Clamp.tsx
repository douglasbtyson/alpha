import { useState, type ReactNode } from "react";
import { StyleSheet, Text, View, type StyleProp, type TextLayoutEvent, type TextStyle, type ViewStyle } from "react-native";
import { clampAt, stepBack } from "../lib/clamp";
import { useColors } from "../lib/theme";

/** A run of text with its own style (a bold label, then what was found). */
export interface ClampPart {
  text: string;
  style?: StyleProp<TextStyle>;
}

/** Where the text is cut: `cut` characters kept (null: none), and whether a layout has shown it fits. */
interface Fit {
  text: string;
  first: number | null;
  cut: number | null;
  sure: boolean;
}

/**
 * Text cut to a few lines that ends in a light-blue "…": tap it to read the rest, and again to fold
 * it (the owner asked for light-blue ellipses in December 2026). Without `onToggle` it stays cut and
 * a tap goes to what's around it (a Trending Posts headline opens its page), and `plainMore` draws
 * the "…" in the text's own color, since tapping it doesn't open the rest. `tail` (a source's small link) is
 * always shown, after the "…" when the text is cut (the owner asked for this in December 2026), so
 * the text is cut early enough for the "…" and the link to fit in `lines` lines. The cut is measured
 * from a hidden copy laid out at the same width, so it falls between words; a second hidden copy
 * checks the cut text with its "…" and link, and steps back a word until they fit. Where lines can't
 * be measured (the web), the system cuts the text instead.
 */
export function Clamp({
  parts,
  tail,
  lines,
  open,
  onToggle,
  style,
  containerStyle,
  plainMore,
}: {
  parts: ClampPart[];
  tail?: ReactNode;
  lines: number;
  open: boolean;
  onToggle?: () => void;
  style: StyleProp<TextStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  plainMore?: boolean;
}) {
  const c = useColors();
  const [fit, setFit] = useState<Fit | null>(null);
  const full = parts.map((p) => p.text).join("");
  // The whole text laid out: where it would be cut, leaving room for the "…" and the link.
  const measure = (e: TextLayoutEvent) => {
    const shown = e.nativeEvent.lines.map((l) => l.text);
    const reserve = tail ? Math.max(0, shown.join("").length - full.length) : 0;
    const first = clampAt(full, shown, lines, reserve);
    setFit((prev) => (prev && prev.text === full && prev.first === first ? prev : { text: full, first, cut: first, sure: first === null }));
  };
  // The cut text with its "…" and link laid out: one word less until it fits.
  const check = (at: number) => (e: TextLayoutEvent) => {
    const fits = e.nativeEvent.lines.length <= lines;
    setFit((prev) => {
      if (!prev || prev.text !== full || prev.cut !== at || prev.sure) return prev;
      const back = fits ? null : stepBack(full, at);
      return back === null ? { ...prev, sure: true } : { ...prev, cut: back };
    });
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
  const cutText = (at: number) => (
    <>
      {runs(at)}
      <Text style={plainMore ? null : [styles.more, { color: c.link }]} accessibilityLabel="more">
        {"…"}
      </Text>
      {tail}
    </>
  );
  const current = fit && fit.text === full ? fit : null;
  const cut = !open && current?.cut != null ? current.cut : null;
  const hidden = { pointerEvents: "none", accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants" } as const;
  return (
    <View style={containerStyle}>
      {/* Still at most `lines` lines when cut: until the check below settles, the system cuts what doesn't fit. */}
      <Text style={style} numberOfLines={open ? undefined : lines} onPress={onToggle} suppressHighlighting={Boolean(onToggle)}>
        {cut !== null ? (
          cutText(cut)
        ) : (
          <>
            {runs(full.length)}
            {tail}
          </>
        )}
      </Text>
      {/* The same text laid out in full, out of sight, to find where the cut falls. */}
      <View style={styles.measure} {...hidden}>
        <Text style={style} onTextLayout={measure}>
          {runs(full.length)}
          {tail}
        </Text>
      </View>
      {current && current.cut !== null && !current.sure ? (
        <View style={styles.measure} {...hidden}>
          <Text key={current.cut} style={style} onTextLayout={check(current.cut)}>
            {cutText(current.cut)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  more: { fontWeight: "800" },
  measure: { position: "absolute", left: 0, right: 0, top: 0, opacity: 0 },
});
