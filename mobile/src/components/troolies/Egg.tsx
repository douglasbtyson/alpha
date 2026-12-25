import { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { mix, withAlpha } from "../../lib/glass";
import { BigType } from "./BigType";
import { bounce, from01, glide } from "./motion";

/** An egg's shape: how tall it is and how far down it's widest, for one a point wide. */
export const EGG = { tall: 1.28, wide: 0.75 } as const;
/** When both eggs shake, once one is picked (ms), and how far they lean (degrees): faster and faster, until the first one hatches (`at`). The other one goes on shaking until it does too (`next` later). */
export const SHAKE = { beats: [140, 470, 740, 950, 1110, 1250, 1390, 1530, 1670, 1810, 1950, 2090, 2230], lean: 9, at: 1390, next: 900 } as const;
/** The zigzag its shell cracks along: how many edges, how tall they are, and how far it runs across (shares of its width). */
const CRACK = { edges: 10, tall: 0.066, wide: 0.985 };

/** How far the back of the open shell shows over its front, seen a little from above (a share of its width). */
const MOUTH = 0.105;

export type EggState = "whole" | "shaking" | "hatched";

/**
 * A glass egg with something floating in it, speckled so that it's an egg at a glance. While it waits
 * it gives a little jerk now and then, as if whatever is in there wanted out (`nth`: the two take
 * turns). Shaking, it rocks harder and harder on its foot while cracks run across it. Then the top of the
 * shell flies off, what was in it pops up out of the rest, and the year comes up on the shell. All of it
 * drawn flat: each half is a circle squeezed into shape and cut off at the seam.
 */
export function Egg({ w, emoji, color, year, tint, state, side, nth, still }: { w: number; emoji: string; color: string; /** The year on its shell once it's hatched, and the color of it. */ year: number; tint: string; state: EggState; /** The way its top flies: -1 left, 1 right. */ side: -1 | 1; nth: number; still: boolean }) {
  const h = w * EGG.tall;
  const top = w * EGG.wide;
  const rock = useRef(new Animated.Value(0)).current;
  const crack = useRef(new Animated.Value(state === "hatched" ? 1 : 0)).current;
  const off = useRef(new Animated.Value(state === "hatched" ? 1 : 0)).current;
  const out = useRef(new Animated.Value(state === "hatched" ? 1 : 0)).current;
  useEffect(() => {
    if (still) {
      if (state !== "whole") glide(crack, 1, 200).start();
      if (state === "hatched") Animated.parallel([glide(off, 1, 200), glide(out, 1, 200)]).start();
      return;
    }
    if (state === "whole") {
      const nudge = (to: number, ms: number) => glide(rock, to, ms, Easing.inOut(Easing.quad));
      const jerk = [nudge(0.34, 70), nudge(-0.3, 110), nudge(0.16, 90), nudge(0, 90)];
      const loop = Animated.loop(Animated.sequence([Animated.delay(900 + nth * 1500), ...jerk, Animated.delay(2100 - nth * 1500)]));
      loop.start();
      return () => loop.stop();
    }
    if (state === "shaking") {
      const beats = SHAKE.beats.flatMap((at, i) => {
        const room = (SHAKE.beats[i + 1] ?? at + 140) - at;
        const most = Math.min(1, 0.45 + 0.11 * i);
        const quick = Math.min(80, room / 4);
        // (Which way it goes first says nothing: the two lean the same way.)
        const sway = [glide(rock, most, quick, Easing.out(Easing.quad)), glide(rock, -most, quick * 1.4, Easing.inOut(Easing.quad)), glide(rock, 0, quick, Easing.inOut(Easing.quad))];
        return [...sway, Animated.delay(Math.max(0, room - quick * 3.4))];
      });
      const rocking = Animated.sequence([Animated.delay(SHAKE.beats[0]), ...beats]);
      rocking.start();
      glide(crack, 1, SHAKE.at - 380, Easing.linear, 380).start();
      // (Stopped as a whole once it hatches. Stopping `rock` alone, in a pause between two beats, would leave the rest of them to come.)
      return () => rocking.stop();
    }
    glide(rock, 0, 120).start();
    glide(crack, 1, 90).start();
    glide(off, 1, 780, Easing.out(Easing.cubic)).start();
    bounce(out, 1, 4.4, 110).start();
    return;
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  const lean = rock.interpolate({ inputRange: [-1, 1], outputRange: [`-${SHAKE.lean}deg`, `${SHAKE.lean}deg`] });
  const big = w * 0.5;
  return (
    <Animated.View pointerEvents="none" style={{ width: w, height: h, transform: [{ translateY: h / 2 }, { rotate: lean }, { translateY: -h / 2 }] }}>
      <View style={{ position: "absolute", left: -w * 0.42, top: h * 0.54 - w * 0.92, width: w * 1.84, height: w * 1.84, backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha(color, 0.5)} 0%, ${withAlpha(color, 0.26)} 34%, ${withAlpha(color, 0)} 68%)` }} />
      {/* The back of the shell, once its top is off: what's in it stands in front of that, and behind the teeth. */}
      <Animated.View style={{ position: "absolute", left: 0, top: top - w * MOUTH, width: w, height: w * MOUTH, overflow: "hidden", opacity: from01(off, 0, 1) }}>
        <Squeezed w={w} d={w} tall={w * MOUTH * 2} style={{ backgroundColor: mix("#070b16", color, 0.22), borderWidth: 1.8, borderColor: withAlpha(mix(color, "#ffffff", 0.35), 0.7) }} />
      </Animated.View>
      <Animated.View style={[styles.middle, { left: -w * 0.2, width: w * 1.4, top: h * 0.55 - big, height: big * 2, transform: [{ translateY: from01(out, 0, -h * 0.29, true) }, { scale: from01(out, 1, 1.26, true) }] }]}>
        <Text allowFontScaling={false} style={{ fontSize: big, lineHeight: big * 1.26, textAlign: "center" }}>
          {emoji}
        </Text>
      </Animated.View>
      <Half w={w} color={color} />
      <Teeth w={w} at={top} color={color} off={off} />
      <Crack w={w} at={top} color={color} crack={crack} />
      <Animated.View style={[styles.middle, { left: 0, width: w, top: top + w * 0.03, height: h - top - w * 0.1, opacity: out.interpolate({ inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: "clamp" }), transform: [{ scale: from01(out, 0.5, 1, true) }] }]}>
        <BigType text={String(year)} size={w * 0.235} color={tint} depth={w * 0.026} silent />
      </Animated.View>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            opacity: off.interpolate({ inputRange: [0, 0.45, 1], outputRange: [1, 0.9, 0] }),
            transform: still ? [] : [{ translateX: from01(off, 0, side * w * 0.62) }, { translateY: off.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0, -h * 0.74, -h * 0.66] }) }, { rotate: off.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${side * 74}deg`] }) }],
          },
        ]}
      >
        <Half w={w} color={color} upper />
      </Animated.View>
    </Animated.View>
  );
}

/** A circle `d` across, squeezed to `w` wide and `tall`, in the middle of its box: an ellipse, whatever it's drawn with. */
function Squeezed({ w, d, tall, style }: { w: number; d: number; tall: number; style: object }) {
  return <View style={[{ position: "absolute", left: (w - d) / 2, top: (tall - d) / 2, width: d, height: d, borderRadius: d / 2, transform: [{ scaleX: w / d }, { scaleY: tall / d }] }, style]} />;
}

/** Where its speckles are: across and down (shares of its width), and how big. */
const SPECKS = {
  upper: [
    { x: 0.66, y: 0.24, s: 0.05 },
    { x: 0.79, y: 0.42, s: 0.036 },
    { x: 0.55, y: 0.12, s: 0.03 },
    { x: 0.16, y: 0.6, s: 0.042 },
  ],
  lower: [
    { x: 0.82, y: 0.86, s: 0.045 },
    { x: 0.3, y: 1.12, s: 0.036 },
    { x: 0.62, y: 1.15, s: 0.03 },
  ],
} as const;

/** One half of its shell: the taller top, or the rounder bottom. */
function Half({ w, color, upper }: { w: number; color: string; upper?: boolean }) {
  const top = w * EGG.wide;
  const tall = upper ? top : w * EGG.tall - top;
  const from = upper ? 0 : top;
  // (The larger of its two sizes, so that it's only ever squeezed, never blown up.)
  const d = Math.max(w, tall * 2);
  const glass = useMemo(
    () => ({
      borderWidth: upper ? 1.9 : 1.6,
      borderColor: withAlpha(mix(color, "#ffffff", 0.55), 0.85),
      backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha(color, 0.07)} 0%, ${withAlpha(color, 0.13)} 38%, ${withAlpha(color, 0.36)} 60%, ${withAlpha(mix(color, "#ffffff", 0.4), 0.62)} 70%, ${withAlpha(color, 0.6)} 100%)`,
    }),
    [color, upper],
  );
  return (
    <View style={{ position: "absolute", left: 0, top: from, width: w, height: tall, overflow: "hidden" }}>
      <View style={{ position: "absolute", left: 0, top: upper ? 0 : -tall, width: w, height: tall * 2 }}>
        <Squeezed w={w} d={d} tall={tall * 2} style={glass} />
      </View>
      {SPECKS[upper ? "upper" : "lower"].map((p, i) => (
        <View key={i} style={{ position: "absolute", left: (p.x - p.s / 2) * w, top: p.y * w - from - (p.s * w) / 2, width: p.s * w, height: p.s * w, borderRadius: w, backgroundColor: withAlpha(mix(color, "#ffffff", 0.3), 0.5) }} />
      ))}
      {upper ? <View style={{ position: "absolute", left: w * 0.17, top: w * 0.13, width: w * 0.34, height: w * 0.34, borderRadius: w * 0.17, backgroundImage: "linear-gradient(180deg, rgba(255, 255, 255, 0.82) 0%, rgba(255, 255, 255, 0) 92%)", transform: [{ rotate: "-40deg" }, { scaleY: 0.42 }] }} /> : null}
    </View>
  );
}

/** What's left of the shell stands up in teeth, once its top is off: squares on their corners, squeezed and cut off at the seam. */
function Teeth({ w, at, color, off }: { w: number; at: number; color: string; off: Animated.Value }) {
  const step = (w * CRACK.wide) / CRACK.edges;
  const up = w * CRACK.tall;
  const side = step * Math.SQRT2;
  const from = (w * (1 - CRACK.wide)) / 2;
  return (
    <Animated.View style={{ position: "absolute", left: from, top: at - up, width: w * CRACK.wide, height: up, overflow: "hidden", opacity: from01(off, 0, 1) }}>
      {Array.from({ length: CRACK.edges / 2 }, (_, i) => (
        <View key={i} style={{ position: "absolute", left: (2 * i + 1) * step - side / 2, top: up - side / 2, width: side, height: side, transform: [{ scaleY: up / step }, { rotate: "45deg" }], backgroundColor: mix(color, "#131f3d", 0.47) }} />
      ))}
    </Animated.View>
  );
}

/** The crack across it, running from its middle to both sides: a zigzag, which is the edge of what's left of the shell once the top is off. */
function Crack({ w, at, color, crack }: { w: number; at: number; color: string; crack: Animated.Value }) {
  const step = (w * CRACK.wide) / CRACK.edges;
  const up = w * CRACK.tall;
  const long = Math.hypot(step, up) + 1.5;
  const turn = (Math.atan2(up, step) * 180) / Math.PI;
  const mid = (CRACK.edges - 1) / 2;
  return (
    <View style={{ position: "absolute", left: 0, top: at - up / 2, width: w, height: 0 }}>
      {Array.from({ length: CRACK.edges }, (_, i) => {
        const from = 0.06 + (0.8 * Math.abs(i - mid)) / mid;
        return (
          <Animated.View
            key={i}
            style={{
              position: "absolute",
              left: (w * (1 - CRACK.wide)) / 2 + (i + 0.5) * step - long / 2,
              top: -1.2,
              width: long,
              height: 2.4,
              borderRadius: 1.2,
              backgroundColor: mix(color, "#ffffff", 0.72),
              boxShadow: `0px 0px 7px ${withAlpha(color, 0.95)}`,
              opacity: crack.interpolate({ inputRange: [from, from + 0.1], outputRange: [0, 1], extrapolate: "clamp" }),
              transform: [{ rotate: `${i % 2 ? turn : -turn}deg` }],
            }}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  middle: { position: "absolute", alignItems: "center", justifyContent: "center" },
});
