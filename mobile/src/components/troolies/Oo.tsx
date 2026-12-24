import { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { mix, withAlpha } from "../../lib/glass";
import { OO } from "./look";

export type OoMood = "calm" | "wink" | "oops" | "wow";
/** Something Animated moves: a value, or one worked out from it. */
export type Moving = Animated.Value | Animated.AnimatedInterpolation<number>;

/** Oo's shape, in shares of an eye's height: how far apart the two rings' middles are and how thick they are (the logo's rings, a little wider apart so there's room to look around). */
export const OO_SHAPE = { apart: 0.76, stroke: 0.155, pupil: 0.27, reach: 0.17 };

/** How wide Oo is, for eyes `size` tall. */
export const ooWidth = (size: number) => size * (1 + OO_SHAPE.apart);

/**
 * Oo: the troonooz logo's two rings, alive (docs/troolies.md). A pair of goggles that looks where you're
 * looking (`look`, each -1 to 1), blinks now and then, widens its eyes at a surprise (`wow`), droops
 * when something got past you (`oops`), and winks when you're right: the right eye becomes the logo's
 * check. It's also the double O in the game's name. Drawn flat, in layers, like the logo.
 */
export function Oo({
  size,
  mood = "calm",
  look,
  still,
  color = OO,
  thick = true,
}: {
  size: number;
  mood?: OoMood;
  look?: { x: Moving; y: Moving };
  still: boolean;
  color?: string;
  thick?: boolean;
}) {
  const lid = useRef(new Animated.Value(1)).current;
  const hop = useRef(new Animated.Value(0)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const wide = useRef(new Animated.Value(0)).current;
  const wink = useRef(new Animated.Value(0)).current;
  // Looking around by itself, when nothing else says where to look.
  const roam = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;

  // Blinks, and glances around, at odd moments.
  useEffect(() => {
    if (still) return;
    let timer: ReturnType<typeof setTimeout>;
    let n = 0;
    const spots = [
      [0.7, 0.1],
      [-0.8, 0.2],
      [0, 0],
      [0.2, 0.9],
      [-0.4, -0.7],
      [0.9, -0.3],
      [0, 0.4],
    ];
    const next = () => {
      const shut = Animated.timing(lid, { toValue: 0.06, duration: 80, easing: Easing.in(Easing.quad), useNativeDriver: true });
      const openUp = Animated.timing(lid, { toValue: 1, duration: 150, easing: Easing.out(Easing.quad), useNativeDriver: true });
      n++;
      // Every third time, a double blink.
      Animated.sequence(n % 3 === 0 ? [shut, openUp, Animated.timing(lid, { toValue: 0.06, duration: 80, useNativeDriver: true }), Animated.timing(lid, { toValue: 1, duration: 150, useNativeDriver: true })] : [shut, openUp]).start();
      if (!look) {
        const [x, y] = spots[n % spots.length]!;
        Animated.timing(roam, { toValue: { x: x!, y: y! }, duration: 340, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start();
      }
      timer = setTimeout(next, 1700 + ((n * 977) % 2600));
    };
    timer = setTimeout(next, 900);
    return () => clearTimeout(timer);
  }, [still, lid, roam, look]);

  useEffect(() => {
    const to = (v: Animated.Value, toValue: number, duration: number) => Animated.timing(v, { toValue, duration: still ? 0 : duration, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    to(wink, mood === "wink" ? 1 : 0, 220).start();
    to(wide, mood === "wow" ? 1 : mood === "oops" ? -1 : 0, 260).start();
    if (still) return;
    if (mood === "wink" || mood === "wow") {
      hop.setValue(0);
      Animated.sequence([Animated.timing(hop, { toValue: 1, duration: 170, easing: Easing.out(Easing.quad), useNativeDriver: true }), Animated.spring(hop, { toValue: 0, friction: 4, tension: 130, useNativeDriver: true })]).start();
    }
    if (mood === "oops") {
      shake.setValue(1);
      Animated.spring(shake, { toValue: 0, friction: 3, tension: 260, useNativeDriver: true }).start();
    }
  }, [mood, still, hop, shake, wide, wink]);

  const stroke = size * OO_SHAPE.stroke;
  const apart = size * OO_SHAPE.apart;
  const depth = thick ? Math.max(2, size * 0.1) : 0;
  const layers = thick ? 4 : 0;
  const face = mix(color, "#ffffff", 0.25);
  const under = mix(color, "#000000", 0.62);
  const ring = (left: number, top: number, c: string, key: string) => (
    <View key={key} style={{ position: "absolute", left, top, width: size, height: size, borderRadius: size / 2, borderWidth: stroke, borderColor: c }} />
  );
  const pupil = size * OO_SHAPE.pupil;
  const reach = size * OO_SHAPE.reach;
  const at = look ?? roam;
  const parts = useMemo(() => {
    const span = (v: Moving) => (v as Animated.Value).interpolate({ inputRange: [-1, 1], outputRange: [-reach, reach], extrapolate: "clamp" });
    return {
      whole: {
        transform: [
          { translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-size * 0.16, size * 0.16] }) },
          { translateY: hop.interpolate({ inputRange: [-1, 1], outputRange: [size * 0.3, -size * 0.3] }) },
          { scaleY: lid },
        ],
      },
      gaze: { transform: [{ translateX: span(at.x) }, { translateY: Animated.add(span(at.y), wide.interpolate({ inputRange: [-1, 0, 1], outputRange: [reach * 0.8, 0, 0] })) }, { scale: wide.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.8, 1, 1.4] }) }] },
      open: wink.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0, 0] }),
      check: { opacity: wink.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ scale: wink.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }] },
    };
  }, [at.x, at.y, shake, hop, lid, wide, wink, reach, size]);

  // The logo's check, drawn in the right ring's own space: 15.6 of the logo's units are one ring.
  const k = size / 15.6;
  const line = (a: [number, number], b: [number, number], key: string) => {
    const dx = (b[0] - a[0]) * k;
    const dy = (b[1] - a[1]) * k;
    const len = Math.hypot(dx, dy) + stroke * 0.9;
    return (
      <View
        key={key}
        style={{
          position: "absolute",
          left: size / 2 + ((a[0] + b[0]) / 2) * k - len / 2,
          top: size / 2 + ((a[1] + b[1]) / 2) * k - stroke * 0.45,
          width: len,
          height: stroke * 0.9,
          borderRadius: stroke / 2,
          backgroundColor: face,
          transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
        }}
      />
    );
  };
  const eye = (left: number, isRight: boolean) => (
    <View key={isRight ? "r" : "l"} style={{ position: "absolute", left, top: 0, width: size, height: size }}>
      <Animated.View style={[styles.center, isRight ? { opacity: parts.open } : null]}>
        <Animated.View style={[{ width: pupil, height: pupil, borderRadius: pupil / 2, backgroundColor: "#f0fdfa", boxShadow: `0px 0px ${Math.round(size * 0.22)}px ${withAlpha(color, 0.95)}` }, parts.gaze]} />
      </Animated.View>
      {isRight ? (
        <Animated.View style={[StyleSheet.absoluteFill, parts.check]}>
          {line([-3.1, 0.3], [-0.9, 2.5], "a")}
          {line([-0.9, 2.5], [3.3, -2.2], "b")}
        </Animated.View>
      ) : null}
    </View>
  );
  return (
    <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[{ width: ooWidth(size), height: size }, parts.whole]}>
      {/* Dark glass in the goggles, so they read against the stars. */}
      {[0, apart].map((left) => (
        <View key={left} style={{ position: "absolute", left: left + 1, top: 1, width: size - 2, height: size - 2, borderRadius: size / 2, backgroundColor: withAlpha("#041016", 0.78), boxShadow: `0px 0px ${Math.round(size * 0.5)}px ${withAlpha(color, 0.45)}` }} />
      ))}
      {Array.from({ length: layers }, (_, i) => {
        const f = (layers - i) / layers;
        return [ring(f * depth * 0.55, f * depth, mix(under, color, (1 - f) * 0.3), `l${i}`), ring(apart + f * depth * 0.55, f * depth, mix(under, color, (1 - f) * 0.3), `r${i}`)];
      })}
      {ring(0, 0, face, "lf")}
      {ring(apart, 0, face, "rf")}
      {/* Light along the top left of each ring. */}
      <View style={[styles.shine, { left: size * 0.1, top: size * 0.05, width: size * 0.34, height: size * 0.2, borderRadius: size * 0.17 }]} />
      <View style={[styles.shine, { left: apart + size * 0.1, top: size * 0.05, width: size * 0.34, height: size * 0.2, borderRadius: size * 0.17 }]} />
      {eye(0, false)}
      {eye(apart, true)}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  shine: { position: "absolute", backgroundImage: "linear-gradient(150deg, rgba(255, 255, 255, 0.55) 0%, rgba(255, 255, 255, 0) 80%)", transform: [{ rotate: "-32deg" }] },
});
