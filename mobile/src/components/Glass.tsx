import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { GLASS, glassLook } from "../lib/glass";
import { useColors } from "../lib/theme";

/** How much of a flat screen's thickness shows along its bottom (it leans back, like the screens on the tree). */
export const SCREEN_EDGE = 4;
const RADIUS = 18;
const BORDER = 1.5;

/**
 * A glass screen for a block of text under the 3D tree: see-through, edged and lit in `color`,
 * with its thickness showing along the bottom. It stays flat (no transforms), so long text scrolls
 * and reads normally. The border is drawn over the content, so the content's padding alone sets
 * where things sit inside.
 */
export function GlassScreen({
  color,
  strength = "normal",
  style,
  contentStyle,
  children,
}: {
  color: string;
  strength?: "normal" | "strong" | "dim";
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const c = useColors();
  const look = glassLook(color, c.glass, strength);
  return (
    <View style={[styles.wrap, style]}>
      {/* Its thickness: the outline stepping back behind it, seen through the glass. */}
      {Array.from({ length: GLASS.slices }, (_, i) => {
        const f = (i + 1) / GLASS.slices;
        return (
          <View
            key={i}
            pointerEvents="none"
            style={[styles.edge, { top: SCREEN_EDGE * f, bottom: -SCREEN_EDGE * f, borderColor: look.edge, backgroundColor: i === GLASS.slices - 1 ? look.back : "transparent" }]}
          />
        );
      })}
      <View style={[styles.screen, { backgroundColor: look.fill, backgroundImage: look.sheen, boxShadow: look.shadow }, contentStyle]}>
        {children}
        <View pointerEvents="none" style={[styles.border, { borderColor: look.border }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: SCREEN_EDGE },
  edge: { position: "absolute", left: 0, right: 0, borderRadius: RADIUS, borderWidth: BORDER },
  screen: { borderRadius: RADIUS },
  border: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: RADIUS, borderWidth: BORDER },
});
