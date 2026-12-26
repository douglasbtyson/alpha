import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { withAlpha } from "../../lib/glass";
import { commas } from "../../lib/troolies/share";
import { feel } from "./feel";
import { GOLD, glowText, sciFi, numerals, NAVY } from "./look";
import { bounce, from01, glide, useArrive, useFloat, useLater, useRolling } from "./motion";

/** When the star's number grows to what it's worth here, once it has come up, and how long that takes (ms). */
export const GROWS = { at: 2100, ms: 700 };

/**
 * The gold star, on the corner of a claim: one a flight, to put on the answer you're surest of. Tap it
 * and it's on the line (tap again to take it back, until you answer). It's worth more on every Troo or
 * Lie it was held past, and its number grows before your eyes. Right, it adds that; wrong (`burnt`), it
 * goes gray and falls off. Once the answer is on its way (`shut`), it stays as it is. Where Oo was asked
 * it can't go on, and fades (`out`).
 */
export function StarBadge({ on, burnt, won, last, pays, was, shut, out, still, onPut }: { on: boolean; burnt: boolean; won: boolean; shut: boolean; out: boolean; /** There's no later answer to put it on: it asks a little louder. */ last: boolean; /** What it adds, and what it added at the claim before. */ pays: number; was: number; still: boolean; onPut(on: boolean): void }) {
  const loaded = useSciFi();
  const later = useLater();
  const [worth, setWorth] = useState(still ? pays : was);
  const [grew, setGrew] = useState(false);
  const shown = useRolling(worth, still, GROWS.ms);
  const come = useArrive(still, 1250, 500, true);
  const beat = useFloat(still, last ? 620 : 1500);
  const pop = useRef(new Animated.Value(0)).current;
  const fall = useRef(new Animated.Value(0)).current;
  const dim = useRef(new Animated.Value(out ? 1 : 0)).current;
  useEffect(() => glide(dim, out ? 1 : 0, still ? 1 : 360).start(), [out, still, dim]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (still) return;
    pop.setValue(on ? 1 : 0.4);
    bounce(pop, 0, 4, 150).start();
  }, [on, still, pop]);
  useEffect(() => {
    if (still || pays === was) return;
    return later(() => {
      setWorth(pays);
      setGrew(true);
      pop.setValue(1);
      bounce(pop, 0, 4, 120).start();
    }, GROWS.at);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (burnt) glide(fall, 1, still ? 200 : 1000, Easing.in(Easing.quad), still ? 0 : 160).start();
    if (won) glide(fall, -1, still ? 200 : 420, Easing.in(Easing.back(1.4))).start();
  }, [burnt, won, still, fall]);
  const face = burnt ? "#6b7280" : GOLD;
  const lit = on || burnt || won;
  return (
    <Animated.View
      style={[
        styles.at,
        {
          opacity: Animated.multiply(Animated.multiply(from01(come, 0, 1), from01(dim, 1, 0.26)), fall.interpolate({ inputRange: [-1, 0, 0.75, 1], outputRange: [0, 1, 1, 0] })),
          transform: [
            { translateY: fall.interpolate({ inputRange: [-1, 0, 0.12, 1], outputRange: [-60, 0, -16, 420] }) },
            { translateX: fall.interpolate({ inputRange: [0, 1], outputRange: [0, 26], extrapolate: "clamp" }) },
            // (It's at the edge of the screen: as it swells, it goes to the left, to stay on it.)
            { translateX: from01(pop, 0, -18, true) },
            { rotate: fall.interpolate({ inputRange: [0, 1], outputRange: [on ? "6deg" : "0deg", "190deg"], extrapolate: "clamp" }) },
            { scale: Animated.multiply(Animated.multiply(from01(come, 0.3, 1, true), from01(pop, 1, 1.4, true)), on ? 1.06 : beat.interpolate({ inputRange: [0, 1], outputRange: last ? [0.98, 1.09] : [0.99, 1.03] })) },
          ],
        },
      ]}
    >
      {grew && !shut && !out ? <Grew by={pays - was} /> : null}
      <Pressable
        onPress={() => {
          if (on) feel.tap();
          else feel.gold();
          onPut(!on);
        }}
        disabled={shut || out}
        hitSlop={{ top: 14, bottom: 10, left: 14, right: 14 }}
        accessibilityRole="switch"
        accessibilityState={{ checked: on }}
        accessibilityLabel="Your gold star"
        accessibilityHint={`For the answer you're surest of. Right, it adds ${commas(pays)} points${last ? "" : ", and more the longer you keep it"}. Wrong, it burns.`}
        style={({ pressed }) => [styles.pill, { borderColor: face, backgroundColor: lit ? face : NAVY, boxShadow: `0px 0px ${lit ? 18 : 10}px ${withAlpha(face, lit ? 0.8 : 0.45)}, 0px 3px 0px ${withAlpha("#000000", 0.45)}`, opacity: pressed ? 0.7 : 1 }]}
      >
        <View style={styles.row}>
          <Text allowFontScaling={false} style={{ color: lit ? "#241a02" : GOLD, fontSize: 18, lineHeight: 23 }}>
            ★
          </Text>
          <Text allowFontScaling={false} style={[sciFi(loaded, 0.3), { color: lit ? "#241a02" : GOLD, fontSize: 13 }]}>
            +{numerals(lit ? pays : shown, loaded)}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

/** What holding on to it was worth, rising off the star as its number grows. */
function Grew({ by }: { by: number }) {
  const loaded = useSciFi();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => glide(t, 1, 1900, Easing.out(Easing.quad)).start(), [t]);
  return (
    <Animated.View pointerEvents="none" style={[styles.grew, { opacity: t.interpolate({ inputRange: [0, 0.1, 0.72, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateY: from01(t, 6, -20) }] }]}>
      {["+" + numerals(by, loaded), "FOR WAITING"].map((line, i) => (
        <Text key={i} allowFontScaling={false} numberOfLines={1} style={[sciFi(loaded, 0.3), { color: GOLD, fontSize: i ? 10.5 : 15 }, glowText("#000000", 6, 0.9, { down: 1, top: 2 })]}>
          {line}
        </Text>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  grew: { position: "absolute", right: 12, bottom: 36, width: 120, alignItems: "flex-end" },
  at: { position: "absolute", right: -7, top: -19, zIndex: 2 },
  pill: { height: 34, borderRadius: 17, borderWidth: 1.6, paddingHorizontal: 11, justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 5 },
});
