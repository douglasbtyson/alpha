import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { STUNTS, stuntMs, type Spark } from "../../lib/troolies/stunts";
import type { Topic } from "../../lib/troolies/types";
import { CLOUD } from "./Drawing";
import { feel } from "./feel";
import { sciFi } from "./look";
import { from01, glide, useAct, useLater } from "./motion";

/**
 * A corner's picture that comes alive (stunts.ts): what's in it, its lines and its stars, moves as one
 * around the middle of the box it's in, each time `cue` goes up, `after` ms from then. It reaches `unit`
 * points from there, and moves `reach` as far as it might where there's less room for it. With Reduce
 * Motion it stays as it is.
 */
export function Stunt({ topic, unit, cue, after, still, reach = 1, quiet = false, children }: { topic: Topic; unit: number; cue: number; after: number; still: boolean; reach?: number; /** Without its word. */ quiet?: boolean; children: ReactNode }) {
  const loaded = useSciFi();
  const later = useLater();
  const { style, act } = useAct(unit * 2, still, reach);
  const stunt = STUNTS[topic];
  const [on, setOn] = useState(0);
  const last = useRef(cue);
  last.current = cue;
  /** How often this picture has done it: its two words take turns. */
  const times = useRef(0);
  useEffect(() => {
    if (!cue || still) return;
    later(() => {
      if (last.current !== cue) return;
      if (stunt.flies && !quiet) feel.hop();
      act(stunt);
      times.current++;
      setOn(cue);
      later(() => setOn((n) => (n === cue ? 0 : n)), stuntMs(stunt) + 1700);
    }, after);
  }, [cue]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, style]}>
        {children}
        {on ? stunt.sparks?.map((s, i) => <Flying key={`${on} ${i}`} spark={s} unit={unit} />) : null}
      </Animated.View>
      {on && !quiet ? <Cry key={on} text={stunt.cries[(times.current - 1) % 2]!} after={stunt.cryAt ?? 0} up={unit} size={Math.max(12, unit * 0.21)} font={sciFi(loaded, 1.2)} color={mix(CLOUD[topic], "#ffffff", 0.6)} /> : null}
    </>
  );
}

/** What comes out of a picture, or falls into it. The middle of the box it's in is the picture's. */
function Flying({ spark: { kind, from, to = from, r, grows = 1, color, at, ms }, unit }: { spark: Spark; unit: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    glide(t, 1, ms, kind === "coin" ? Easing.in(Easing.quad) : kind === "glow" ? Easing.out(Easing.quad) : Easing.linear, at).start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const half = r * unit;
  const looks =
    kind === "glow"
      ? { backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha(color, 0.95)} 0%, ${withAlpha(color, 0.45)} 34%, ${withAlpha(color, 0)} 70%)` }
      : kind === "coin"
        ? { backgroundColor: color, borderWidth: 2, borderColor: mix(color, "#ffffff", 0.55) }
        : { borderWidth: 1.6, borderColor: color, backgroundColor: withAlpha(color, 0.18) };
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>
      <Animated.View
        style={[
          { width: half * 2, height: half * 2, borderRadius: half, opacity: t.interpolate({ inputRange: [0, 0.12, kind === "coin" ? 0.96 : 0.55, 1], outputRange: [0, 1, 1, 0] }) },
          looks,
          { transform: [{ translateX: from01(t, from[0] * unit, to[0] * unit) }, { translateY: from01(t, -from[1] * unit, -to[1] * unit) }, { scale: from01(t, 1, grows) }] },
        ]}
      />
    </View>
  );
}

/** The word that pops out of it, over it, and drifts up and away. */
function Cry({ text, after, up, size, font, color }: { text: string; after: number; up: number; size: number; font: object; color: string }) {
  const t = useRef(new Animated.Value(0)).current;
  const seen = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    glide(t, 1, 1500, Easing.out(Easing.quad), after).start();
    Animated.sequence([glide(seen, 1, 120, undefined, after), Animated.delay(960), glide(seen, 0, 420)]).start();
  }, [t, seen, after]);
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>
      <Animated.View style={{ width: 260, alignItems: "center", opacity: seen, transform: [{ translateY: from01(t, -up - size * 0.7, -up - size * 1.6) }, { scale: t.interpolate({ inputRange: [0, 0.12, 0.24, 1], outputRange: [0.4, 1.18, 1, 1] }) }] }}>
        <Text allowFontScaling={false} numberOfLines={1} style={[font, { color, fontSize: size, lineHeight: size * 1.35 }]}>
          {text}
        </Text>
      </Animated.View>
    </View>
  );
}
