import { Animated, StyleSheet, Text } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix } from "../../lib/glass";
import { lineSize } from "../../lib/troolies/layout";
import { N, sciFi, useGrown, zeros } from "./look";
import { from01, useArrive } from "./motion";

/** Over a stop's glass: what there is to do, or what just happened, and a line under it. Drawn anew each time it changes (give it a key), so it pops up. */
export function Head({ text, under, color, still, small, style }: { text: string; under: string; color: string; still: boolean; small: boolean; style: { left: number; width: number; top: number; height: number } }) {
  const loaded = useSciFi();
  const v = useArrive(still, 0, 420, true);
  const grown = useGrown(1.1);
  return (
    <Animated.View pointerEvents="none" accessibilityLiveRegion="polite" style={[styles.head, style, { opacity: from01(v, 0, 1), transform: [{ scale: from01(v, 0.86, 1, true) }] }]}>
      <Text allowFontScaling={false} accessibilityRole="header" accessibilityLabel={text} numberOfLines={1} style={[sciFi(loaded, 1.6), { color: mix(color, "#ffffff", 0.3), fontSize: small ? 16.5 : 21 }]}>
        {zeros(text, loaded)}
      </Text>
      <Text maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit style={[styles.under, { fontSize: lineSize(under, style.width / grown, small ? 14.5 : 16, 11) }]}>
        {under}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  head: { position: "absolute", alignItems: "center", justifyContent: "center", gap: 3 },
  under: { color: N.text, fontWeight: "600", textAlign: "center" },
});
