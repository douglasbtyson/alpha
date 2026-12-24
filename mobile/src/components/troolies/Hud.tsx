import { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { goldenAt, multiplier, type Run } from "../../lib/troolies/game";
import type { Layout } from "../../lib/troolies/layout";
import { commas } from "../../lib/troolies/share";
import { Burst } from "./Burst";
import { GoldStar } from "./GoldStar";
import { GOLD, KIND_COLOR, LIE, N, SPHERE_COLORS, ball, sciFi } from "./look";
import { bounce, from01, glide, useRolling, useTurn } from "./motion";
import { Oo, ooWidth } from "./Oo";

/** The size of the three spheres in the top row. */
const ORB = 21;

/** The ✕ at the top left: a small glass button. */
export function Close({ l, label, onPress }: { l: Layout; label: string; onPress(): void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={12}
      style={({ pressed }) => [styles.close, { left: l.left + 14, top: l.hud.y + 4, opacity: pressed ? 0.6 : 1 }]}
    >
      <Text allowFontScaling={false} style={styles.x}>
        ✕
      </Text>
    </Pressable>
  );
}

/**
 * The top of the screen during a flight: the way out on the left, the three spheres in the middle
 * (one goes out for each miss, and lights again after three in a row), the score and the streak on the
 * right, and under them the route, with Oo flying along it from stop to stop.
 */
export function Hud({ l, run, still, onClose }: { l: Layout; run: Run; still: boolean; onClose(): void }) {
  const loaded = useSciFi();
  const score = useRolling(run.score, still);
  const times = multiplier(run.streak + 1);
  const pulse = useRef(new Animated.Value(0)).current;
  const was = useRef(run.score);
  useEffect(() => {
    if (run.score === was.current) return;
    was.current = run.score;
    if (still) return;
    pulse.setValue(1);
    bounce(pulse, 0, 5, 90).start();
  }, [run.score, pulse, still]);
  const lit = run.lit.filter(Boolean).length;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Close l={l} label="Leave this flight" onPress={onClose} />
      <View
        pointerEvents="none"
        accessible
        accessibilityLabel={`${lit} of 3 spheres lit. ${run.score} points.${run.streak > 1 ? ` ${run.streak} in a row.` : ""}`}
        style={{ position: "absolute", left: l.left, width: l.cw, top: l.hud.y, height: l.hud.h }}
      >
        <View style={styles.spheres}>
          {run.lit.map((on, i) => (
            <Orb key={i} color={SPHERE_COLORS[i]!} on={on} still={still} />
          ))}
        </View>
        <View style={styles.score}>
          <Animated.View style={{ alignItems: "flex-end", transform: [{ scale: from01(pulse, 1, 1.22, true) }] }}>
            <Text allowFontScaling={false} numberOfLines={1} style={[sciFi(loaded, 0.5), { color: "#ffffff", fontSize: 18 }]}>
              {commas(score)}
            </Text>
          </Animated.View>
          <Text allowFontScaling={false} style={[sciFi(loaded, 0.5), { color: times > 1 ? GOLD : N.text3, fontSize: 11, marginTop: 1, opacity: times > 1 ? 1 : 0 }]}>
            {`×${times} STREAK`}
          </Text>
        </View>
      </View>
      <Route l={l} run={run} still={still} />
    </View>
  );
}

/** One of the three spheres: lit, or a dark ring where it was. It bursts as it goes out, and swells as it's lit again. */
export function Orb({ color, on, still }: { color: string; on: boolean; still: boolean }) {
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  const jolt = useRef(new Animated.Value(0)).current;
  const first = useRef(true);
  const outs = useRef(0);
  if (!first.current && !on && outs.current % 2 === 0) outs.current++;
  if (!first.current && on && outs.current % 2 === 1) outs.current++;
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (on) {
      bounce(v, 1, 4, 70, still ? 0 : 200).start();
      return;
    }
    if (!still) {
      jolt.setValue(1);
      bounce(jolt, 0, 3, 260).start();
    }
    glide(v, 0, still ? 1 : 380, Easing.in(Easing.quad)).start();
  }, [on, v, jolt, still]);
  return (
    <View style={{ width: ORB, height: ORB }}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: ORB / 2, borderWidth: 1.2, borderColor: withAlpha(color, 0.4), backgroundColor: withAlpha(mix(color, "#000000", 0.8), 0.7) }]} />
      <Animated.View style={{ opacity: v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: "clamp" }), transform: [{ translateX: from01(jolt, 0, 6, true) }, { scale: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.2, 1.3, 1] }) }] }}>
        <View style={ball(color, ORB, 0.7)} />
      </Animated.View>
      {outs.current % 2 === 1 ? <Burst key={outs.current} x={ORB / 2} y={ORB / 2} reach={46} color={color} count={10} rings={1} still={still} seed={outs.current + 4} ms={720} /> : null}
    </View>
  );
}

/** The route under the top row: a dot for each stop, done ones colored by how they went, a gold star for the golden bubble (until it's missed), and Oo at the one you're at. */
function Route({ l, run, still }: { l: Layout; run: Run; still: boolean }) {
  const n = run.stops.length;
  const wide = Math.min(l.cw - 120, 250);
  const step = n > 1 ? wide / (n - 1) : 0;
  const at = Math.min(run.at, n - 1);
  const golden = goldenAt(run);
  const go = useRef(new Animated.Value(at)).current;
  const glow = useTurn(still, 1800);
  useEffect(() => {
    glide(go, at, still ? 1 : 900, Easing.inOut(Easing.cubic)).start();
  }, [at, go, still]);
  const eye = 13;
  const left = l.cx - wide / 2;
  return (
    <View pointerEvents="none" accessible accessibilityLabel={`Stop ${Math.min(run.at + 1, n)} of ${n}`} style={{ position: "absolute", left, top: l.route - 7, width: wide, height: 14 }}>
      <View style={{ position: "absolute", left: 0, right: 0, top: 6.3, height: 1.2, backgroundColor: withAlpha("#ffffff", 0.16) }} />
      <Animated.View style={{ position: "absolute", left: 0, top: 6, width: wide, height: 1.8, borderRadius: 1, backgroundColor: withAlpha(N.accent, 0.8), transform: [{ translateX: go.interpolate({ inputRange: [0, n - 1 || 1], outputRange: [-wide / 2, 0] }) }, { scaleX: go.interpolate({ inputRange: [0, n - 1 || 1], outputRange: [0.0001, 1] }) }] }} />
      {run.stops.map((s, i) => {
        const mark = run.marks[i];
        if (i === golden && mark?.ok !== false) {
          return (
            <View key={s.id} style={{ position: "absolute", left: i * step - 7, top: 0 }}>
              <GoldStar size={14} />
            </View>
          );
        }
        const size = s.kind === "boss" ? 11 : 7;
        const color = mark ? (mark.ok ? N.hue.green : withAlpha(LIE, 0.9)) : KIND_COLOR[s.kind];
        return <View key={s.id} style={{ position: "absolute", left: i * step - size / 2, top: 7 - size / 2, width: size, height: size, borderRadius: size / 2, backgroundColor: mark ? color : mix("#0a101c", color, 0.4), borderWidth: 1, borderColor: color }} />;
      })}
      <Animated.View style={{ position: "absolute", left: -ooWidth(eye) / 2, top: 7 - eye / 2, transform: [{ translateX: go.interpolate({ inputRange: [0, n - 1 || 1], outputRange: [0, wide] }) }] }}>
        <Animated.View style={{ position: "absolute", left: ooWidth(eye) / 2 - 13, top: eye / 2 - 13, width: 26, height: 26, borderRadius: 13, backgroundColor: withAlpha(N.accent, 0.35), opacity: glow.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.15, 0.7, 0.15] }) }} />
        <Oo size={eye} still thick={false} wear={null} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  close: { position: "absolute", width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", borderWidth: 1.2, borderColor: withAlpha("#ffffff", 0.4), backgroundColor: withAlpha("#0b1220", 0.6) },
  x: { color: N.text, fontSize: 15, fontWeight: "800" },
  spheres: { ...StyleSheet.absoluteFill, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 13 },
  score: { position: "absolute", right: 16, top: 0, bottom: 0, justifyContent: "center", alignItems: "flex-end" },
});
