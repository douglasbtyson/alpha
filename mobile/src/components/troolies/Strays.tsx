import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import type { Layout } from "../../lib/troolies/layout";
import type { Stray } from "../../lib/troolies/strays";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { useOnceLifted } from "./hand";
import { N } from "./look";
import { glide, useLater } from "./motion";

/** How long before the first one comes by, from edge to edge, until the next, and until the next after one was popped (ms). */
const DRIFT = { first: 2200, across: 26_000, gap: 7000, after: 12_500 };
/** How big one is, and its path: how far down (points, from the middle of it) at each quarter of the way. */
const SIZE = 36;
const SWAY = [8, -12, 2, 14, -6] as const;

/** Where it is, so far (0 to 1) along its way. */
const swayAt = (t: number): number => {
  const i = Math.min(SWAY.length - 2, Math.floor(t * (SWAY.length - 1)));
  const part = t * (SWAY.length - 1) - i;
  return SWAY[i]! + (SWAY[i + 1]! - SWAY[i]!) * part;
};

/**
 * Things adrift on the title screen (lib/troolies/strays.ts): one at a time crosses the sky at `y`, slowly, tumbling, and
 * behind the day's planet. Finger down on one and it pops, and `onPop` says what it had to say. (Drawn before
 * the planet, so that hides it, and catches the taps that are meant for it.) There are none with Reduce Motion, and
 * VoiceOver doesn't hear of them: every story is in My Sky's list.
 */
export function Strays({ l, y, next, onPop }: { l: Layout; y: number; next(): Stray; onPop(stray: Stray): void }) {
  const [adrift, setAdrift] = useState<{ n: number; is: Stray } | null>(null);
  const [popped, setPopped] = useState<{ n: number; x: number; y: number } | null>(null);
  const [hit, setHit] = useState(0);
  const onceLifted = useOnceLifted();
  const t = useRef(new Animated.Value(0)).current;
  const later = useLater();
  const n = useRef(0);
  const caught = useRef(0);
  const from = -SIZE * 1.6;
  const to = l.w + SIZE * 0.6;

  const launch = () => {
    n.current++;
    t.setValue(0);
    setPopped(null);
    setAdrift({ n: n.current, is: next() });
    glide(t, 1, DRIFT.across, Easing.linear).start(({ finished }) => {
      if (!finished) return;
      setAdrift(null);
      later(launch, DRIFT.gap);
    });
  };
  useEffect(() => {
    later(launch, DRIFT.first);
    return () => t.stopAnimation();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pop = () => {
    if (!adrift || caught.current === adrift.n) return;
    const { n, is } = adrift;
    caught.current = n;
    // (Out of sight at once, but there until the finger lifts.)
    setHit(n);
    onceLifted(() => setAdrift((now) => (now?.n === n ? null : now)));
    feel.burst();
    // (Where it really is comes a moment later, from the phone's animation thread.)
    t.stopAnimation((at) => setPopped({ n, x: xAt(at) + SIZE / 2, y: y + swayAt(at) }));
    onPop(is);
    later(launch, DRIFT.after);
  };
  // Every other one goes the other way.
  const back = (adrift?.n ?? n.current) % 2 === 0;
  const xAt = (at: number) => (back ? to + (from - to) * at : from + (to - from) * at);

  return (
    <View pointerEvents="box-none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      {adrift ? (
        <Animated.View
          key={`${adrift.n} adrift`}
          style={{
            position: "absolute",
            left: 0,
            top: y - SIZE / 2,
            width: SIZE,
            height: SIZE,
            opacity: hit === adrift.n ? 0 : 1,
            transform: [
              { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [xAt(0), xAt(1)] }) },
              { translateY: t.interpolate({ inputRange: SWAY.map((_s, i) => i / (SWAY.length - 1)), outputRange: [...SWAY] }) },
              // (It comes a little closer as it goes by.)
              { scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.84, 1.14] }) },
              { rotate: t.interpolate({ inputRange: [0, 1], outputRange: back ? ["24deg", "-250deg"] : ["-24deg", "250deg"] }) },
            ],
          }}
        >
          {/* (It goes as the finger comes down: it's moving. In a browser, a tap too quick to be one of those is still a tap.) */}
          <Pressable testID="stray" onPressIn={pop} onPress={pop} hitSlop={13} style={{ width: SIZE, height: SIZE, alignItems: "center", justifyContent: "center" }}>
            {/* (A little light behind it, or a dark one couldn't be seen.) */}
            <View style={styles.light} />
            <Text allowFontScaling={false} style={styles.it}>
              {adrift.is.emoji}
            </Text>
          </Pressable>
        </Animated.View>
      ) : null}
      {popped ? <Burst key={`${popped.n} popped`} x={popped.x} y={popped.y} reach={58} color={N.hue.sky} count={14} still={false} seed={popped.n} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  light: { position: "absolute", left: -SIZE * 0.35, top: -SIZE * 0.35, width: SIZE * 1.7, height: SIZE * 1.7, borderRadius: SIZE, backgroundImage: "radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.2) 0%, rgba(255, 255, 255, 0.07) 45%, rgba(255, 255, 255, 0) 70%)" },
  it: { width: SIZE * 1.3, textAlign: "center", fontSize: SIZE * 0.84, lineHeight: SIZE },
});
