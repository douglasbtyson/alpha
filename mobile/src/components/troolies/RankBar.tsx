import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { withAlpha } from "../../lib/glass";
import { rankOf } from "../../lib/troolies/progress";
import { commas } from "../../lib/troolies/share";
import { N, sciFi } from "./look";
import { glide } from "./motion";

/** Your rank and how far it is to the next one. With `from`, the bar fills from the points you had before. */
export function RankBar({ points, from, width, still, delay = 0 }: { points: number; from?: number; width: number; still: boolean; delay?: number }) {
  const loaded = useSciFi();
  // On the smallest iPhone the longest rank and the one after it only just fit side by side, and on small ones not much larger.
  const tight = width < 300;
  const most = tight ? 1 : width < 345 ? 1.06 : 1.15;
  const r = rankOf(points);
  const was = from === undefined ? r : rankOf(from);
  // A rank just reached fills from its start.
  const start = was.name === r.name ? was.share : 0;
  const v = useRef(new Animated.Value(start)).current;
  useEffect(() => {
    glide(v, r.share, still || from === undefined ? 1 : 1200, Easing.inOut(Easing.cubic), delay).start();
  }, [v, r.share, still, from, delay]);
  return (
    <View accessible accessibilityLabel={`Rank: ${r.name}. ${r.next ? `${commas(r.left)} points to ${r.next}.` : ""}`} style={{ width }}>
      <View style={styles.row}>
        <Text maxFontSizeMultiplier={most} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[sciFi(loaded, tight ? 0.6 : 1), { color: N.hue.sky, fontSize: tight ? 11.5 : 13 }]}>
          {r.name.toUpperCase()}
        </Text>
        <Text maxFontSizeMultiplier={most} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.left, tight ? { fontSize: 12.5 } : null]}>
          {r.next ? `Next: ${r.next}` : "Top rank"}
        </Text>
      </View>
      <View style={styles.track}>
        <Animated.View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width, borderRadius: 4, backgroundImage: `linear-gradient(90deg, ${N.hue.violet} 0%, ${N.hue.blue} 60%, ${N.hue.sky} 100%)`, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-width, 0], extrapolate: "clamp" }) }] }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: 7, gap: 10 },
  left: { color: N.text2, fontSize: 13.5, flexShrink: 1 },
  track: { height: 8, borderRadius: 4, overflow: "hidden", backgroundColor: withAlpha("#ffffff", 0.12), boxShadow: `0px 0px 10px ${withAlpha(N.hue.blue, 0.35)}` },
});
