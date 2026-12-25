import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { withAlpha } from "../../lib/glass";
import { NEAR_AT, WARP, makeShells, nearness } from "../../lib/troolies/space";
import { MOODS, type Mood } from "./look";
import { glide } from "./motion";

export interface SkyHandle {
  /** Flies on to the next stop: the stars streak past for a moment. Less than nothing (-1) backs away: they fall back into the distance. */
  hop(times?: number): void;
}

const STAR_COLORS = ["#ffffff", "#cfe0ff", "#a5f3fc", "#ddd6fe"];

/** How bright the stars are where there's a lot to read straight on the sky: a star between two letters looks like part of a word. */
const BEHIND_WORDS: Partial<Record<Mood, number>> = { landing: 0.36, home: 0.6, looks: 0.5 };

/**
 * Deep space, seen from the front of the ship: the sky of the 3D tree, flown through. Seven layers of
 * stars come out of the distance and pass you, slowly at rest; on the way to the next stop they rush
 * by as streaks of light (`hop`). Two far clouds glow in the colors of where you are (`mood`). It all
 * runs on the phone's animation thread, a layer at a time, so it costs next to nothing. With Reduce
 * Motion the stars hold still and only the clouds change.
 */
export const WarpSky = forwardRef<SkyHandle, { w: number; h: number; far: { x: number; y: number }; mood: Mood; still: boolean }>(function WarpSky({ w, h, far, mood, still }, ref) {
  const cruise = useRef(new Animated.Value(0)).current;
  const boost = useRef(new Animated.Value(0)).current;
  const streak = useRef(new Animated.Value(0)).current;
  const flown = useRef(0);
  const bright = BEHIND_WORDS[mood] ?? 1;
  const glow = useRef(new Animated.Value(bright)).current;
  useEffect(() => glide(glow, bright, 900).start(), [bright, glow]);

  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(Animated.timing(cruise, { toValue: 1, duration: WARP.cruiseMs, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [cruise, still]);

  useImperativeHandle(
    ref,
    () => ({
      hop(times = 1) {
        if (still) return;
        flown.current += WARP.hop * times;
        const ms = WARP.hopMs * Math.max(1, Math.sqrt(Math.abs(times)));
        Animated.timing(boost, { toValue: flown.current, duration: ms, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start();
        Animated.sequence([
          Animated.timing(streak, { toValue: 1, duration: ms * 0.36, easing: Easing.in(Easing.quad), useNativeDriver: true }),
          Animated.timing(streak, { toValue: 0, duration: ms * 0.56, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        ]).start();
      },
    }),
    [boost, streak, still],
  );

  const reach = Math.hypot(w, h) / 2;
  const shells = useMemo(() => {
    const near = NEAR_AT.map(nearness);
    return makeShells().map((shell) => {
      const p = Animated.modulo(Animated.add(Animated.add(cruise, boost), shell.phase), 1);
      return {
        stars: shell.stars,
        scale: p.interpolate({ inputRange: [...NEAR_AT], outputRange: near }),
        opacity: Animated.multiply(glow, p.interpolate({ inputRange: [0, 0.2, 0.86, 1], outputRange: [0, 1, 1, 0] })),
      };
    });
  }, [cruise, boost, glow]);

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.sky]}>
      <Clouds w={w} h={h} mood={mood} still={still} />
      {shells.map((shell, i) => (
        <Animated.View key={i} style={[styles.shell, { left: far.x, top: far.y, opacity: shell.opacity, transform: [{ scale: shell.scale }] }]}>
          {shell.stars.map((s, n) => {
            const x = Math.cos(s.angle) * s.r * reach;
            const y = Math.sin(s.angle) * s.r * reach;
            // Those that will come closest start out smaller, so none ends up a big disk in front of you.
            const size = s.size * (0.42 + 0.72 * s.r);
            return <View key={n} style={{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: size / 2, backgroundColor: withAlpha(STAR_COLORS[s.tint]!, s.alpha) }} />;
          })}
          {/* The same stars as streaks of light, only while you're flying on. */}
          <Animated.View style={{ position: "absolute", left: 0, top: 0, width: 0, height: 0, opacity: streak }}>
            {shell.stars.map((s, n) => {
              // Every other one: enough for a rush of light, and half the work for the phone.
              if (n % 2) return null;
              const long = Math.max(5, s.r * reach * 0.24);
              // It trails back the way the star came: toward the vanishing point.
              const mid = s.r * reach - long / 2;
              return (
                <View
                  key={n}
                  style={{
                    position: "absolute",
                    left: Math.cos(s.angle) * mid - long / 2,
                    top: Math.sin(s.angle) * mid - 0.5,
                    width: long,
                    height: 0.9,
                    borderRadius: 0.5,
                    backgroundImage: `linear-gradient(90deg, ${withAlpha(STAR_COLORS[s.tint]!, 0)} 0%, ${withAlpha(STAR_COLORS[s.tint]!, 0.95)} 100%)`,
                    transform: [{ rotate: `${s.angle}rad` }],
                  }}
                />
              );
            })}
          </Animated.View>
        </Animated.View>
      ))}
    </View>
  );
});

/** Two far clouds of light, fading from one stop's colors to the next's, and drifting a little. */
function Clouds({ w, h, mood, still }: { w: number; h: number; mood: Mood; still: boolean }) {
  const [pair, setPair] = useState<{ was: Mood | null; now: Mood }>({ was: null, now: mood });
  const t = useRef(new Animated.Value(1)).current;
  const drift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (mood === pair.now) return;
    t.setValue(0);
    setPair({ was: pair.now, now: mood });
    Animated.timing(t, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start();
  }, [mood, pair.now, t]);
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, { toValue: 1, duration: 17_000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(drift, { toValue: 0, duration: 17_000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [drift, still]);
  const size = Math.max(w, h) * 1.05;
  const cloud = (color: string, alpha: number) => `radial-gradient(circle at 50% 50%, ${withAlpha(color, alpha)} 0%, ${withAlpha(color, alpha * 0.42)} 32%, ${withAlpha(color, 0)} 68%)`;
  const layer = (m: Mood, opacity: Animated.Value | Animated.AnimatedInterpolation<number>, key: string) => (
    <Animated.View key={key} style={[StyleSheet.absoluteFill, { opacity }]}>
      <Animated.View
        style={{ position: "absolute", left: w * 0.12 - size / 2, top: h * 0.2 - size / 2, width: size, height: size, backgroundImage: cloud(MOODS[m][0], 0.5), transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [0, w * 0.16] }) }] }}
      />
      <Animated.View
        style={{ position: "absolute", left: w * 0.95 - size / 2, top: h * 0.82 - size / 2, width: size, height: size, backgroundImage: cloud(MOODS[m][1], 0.42), transform: [{ translateY: drift.interpolate({ inputRange: [0, 1], outputRange: [0, -h * 0.07] }) }] }}
      />
    </Animated.View>
  );
  return (
    <>
      {pair.was ? layer(pair.was, t.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), "was") : null}
      {layer(pair.now, t, "now")}
    </>
  );
}

const styles = StyleSheet.create({
  sky: { overflow: "hidden", backgroundColor: "#04060d", backgroundImage: "linear-gradient(180deg, #050812 0%, #070c19 55%, #0a1120 100%)" },
  shell: { position: "absolute", width: 0, height: 0 },
});
