import type { ReactNode } from "react";
import { Animated, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { GLASS, mix, withAlpha } from "../../lib/glass";
import { N, MAX_TEXT, sciFi } from "./look";
import type { Moving } from "./Oo";

/** How far a pane turns when it leans all the way to one side (degrees), and how far back it leans. */
const TURN = 15;
const BACK = 12;
const DEG = Math.PI / 180;

/**
 * A glass screen, as on the 3D tree: see-through, with a glowing edge in `color` and a visible
 * thickness. With `lean` (-1 to 1) it turns a little that way, its thickness showing on the side turned
 * away from you: a flat shear and scale, never a native 3D transform. What's in it gives it its size.
 */
export function Pane({
  color,
  lean,
  strong,
  fill,
  solid = 0.74,
  radius = 20,
  depth = 26,
  pad = 18,
  style,
  children,
}: {
  color: string;
  lean?: Moving;
  strong?: boolean;
  /** The glass itself, when it isn't dark blue with a little of `color` in it: gold in it turns muddy. */
  fill?: string;
  /** How solid the glass is (0-1). */
  solid?: number;
  radius?: number;
  depth?: number;
  pad?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const v = lean as Animated.Value | undefined;
  const turned = v
    ? {
        transform: [
          { skewY: v.interpolate({ inputRange: [-1, 1], outputRange: [`${-TURN * Math.sin(BACK * DEG)}deg`, `${TURN * Math.sin(BACK * DEG)}deg`], extrapolate: "clamp" }) },
          { scaleX: v.interpolate({ inputRange: [-1, 0, 1], outputRange: [Math.cos(TURN * DEG), 1, Math.cos(TURN * DEG)], extrapolate: "clamp" }) },
        ],
      }
    : null;
  const edge = withAlpha(mix(color, "#000000", 0.28), 0.6);
  const down = depth * Math.sin(BACK * DEG);
  return (
    <Animated.View style={[style, turned]}>
      {Array.from({ length: GLASS.slices }, (_, i) => {
        const f = (GLASS.slices - i) / GLASS.slices;
        const across = depth * Math.sin(TURN * DEG) * f;
        return (
          <Animated.View
            key={i}
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              { borderRadius: radius, borderWidth: 1, borderColor: edge, backgroundColor: i === 0 ? withAlpha(color, 0.13) : "transparent" },
              { transform: [{ translateY: down * f }, ...(v ? [{ translateX: v.interpolate({ inputRange: [-1, 1], outputRange: [across, -across], extrapolate: "clamp" }) }] : [])] },
            ]}
          />
        );
      })}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: radius,
            borderWidth: 1.5,
            borderColor: withAlpha(color, strong ? 1 : 0.85),
            backgroundColor: withAlpha(fill ?? mix("#0b1220", color, strong ? 0.16 : 0.09), solid),
            backgroundImage: "linear-gradient(168deg, rgba(255, 255, 255, 0.17) 0px, rgba(255, 255, 255, 0.05) 34px, rgba(255, 255, 255, 0) 74px)",
            boxShadow: `0px 0px ${strong ? 26 : 18}px ${withAlpha(color, strong ? 0.55 : 0.36)}, 0px 10px 22px rgba(0, 0, 0, 0.45), inset 0px 1px 0px rgba(255, 255, 255, 0.32)`,
          },
        ]}
      />
      <View style={{ padding: pad }}>{children}</View>
    </Animated.View>
  );
}

/** A glass button with its thickness showing under it: it sinks onto it when pressed. */
export function GlassButton({
  title,
  onPress,
  onHold,
  color = N.accent,
  hint,
  label,
  icon,
  style,
  quiet,
  disabled,
}: {
  title: string;
  onPress(): void;
  /** Told as a finger comes down on it and as it's lifted, for one that does something while it's held. */
  onHold?(down: boolean): void;
  color?: string;
  hint?: string;
  label?: string;
  icon?: string;
  style?: StyleProp<ViewStyle>;
  /** A second choice: just an outline. */
  quiet?: boolean;
  disabled?: boolean;
}) {
  const loaded = useSciFi();
  return (
    <Pressable onPress={onPress} onPressIn={onHold ? () => onHold(true) : undefined} onPressOut={onHold ? () => onHold(false) : undefined} disabled={disabled} accessibilityRole="button" accessibilityLabel={label ?? title} accessibilityHint={hint} accessibilityState={{ disabled: Boolean(disabled) }} style={[styles.button, style, disabled ? { opacity: 0.45 } : null]}>
      {({ pressed }) => (
        <>
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.face, { top: 5, bottom: -5, backgroundColor: mix(color, "#000000", quiet ? 0.8 : 0.62), borderWidth: 1, borderColor: withAlpha(mix(color, "#000000", 0.35), 0.9) }]} />
          <View
            style={[
              styles.face,
              styles.inner,
              {
                borderWidth: 1.5,
                borderColor: withAlpha(color, quiet ? 0.7 : 1),
                backgroundColor: quiet ? mix("#0b1220", color, 0.12) : mix("#0b1220", color, 0.42),
                backgroundImage: "linear-gradient(172deg, rgba(255, 255, 255, 0.28) 0px, rgba(255, 255, 255, 0.05) 26px, rgba(255, 255, 255, 0) 52px)",
                boxShadow: `0px 0px ${quiet ? 9 : 18}px ${withAlpha(color, quiet ? 0.25 : 0.5)}`,
                transform: [{ translateY: pressed ? 4 : 0 }],
              },
            ]}
          >
            <Text maxFontSizeMultiplier={MAX_TEXT} numberOfLines={1} adjustsFontSizeToFit style={[styles.title, sciFi(loaded, 1.6), { color: mix(color, "#ffffff", 0.72) }]}>
              {icon ? `${icon}  ${title}` : title}
            </Text>
          </View>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { height: 50, marginBottom: 5 },
  face: { borderRadius: 16 },
  inner: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 11 },
  title: { fontSize: 15.5 },
});
