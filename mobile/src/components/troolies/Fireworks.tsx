import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { mix, withAlpha } from "../../lib/glass";
import { SHOW, rocketAt, type Rocket } from "../../lib/troolies/special";
import { GOLD, N } from "./look";
import { from01, glide, useLater } from "./motion";

/** What they burst in: neither a troo's green nor a lie's rose. (An odd number, so each has its turn.) */
const COLORS = [GOLD, N.hue.sky, N.hue.violet, N.accent, N.hue.orange];

/**
 * Fireworks in the game's sky, behind whatever is on the screen (special.ts): one streaks up from below
 * and bursts, and a moment later another, for about half a minute. Not with Reduce Motion. `going`: the
 * screen they're over is on its way out, and they fade with it.
 */
export function Fireworks({ w, h, going }: { w: number; h: number; going: boolean }) {
  const later = useLater();
  const seen = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    glide(seen, going ? 0 : 1, 260).start();
  }, [seen, going]);
  const [up, setUp] = useState<number[]>([]);
  useEffect(() => {
    const next = (n: number) => {
      // (By the time there's a fourth, the first of them has faded.)
      setUp((list) => [...list, n].slice(-3));
      if (n + 1 < SHOW.many) later(() => next(n + 1), rocketAt(n, w, h, COLORS.length).wait);
    };
    later(() => next(0), SHOW.first);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { opacity: seen }]}>
      {up.map((n) => (
        <One key={n} n={n} h={h} rocket={rocketAt(n, w, h, COLORS.length)} />
      ))}
    </Animated.View>
  );
}

/** How long and thick the streak of one going up is (points). */
const STREAK = { long: 36, thick: 3 };

/** The sparks of one: rings of them (how many, how far out in shares of its reach, and how long each is in points), and how long they last (ms). */
const BLOOM = { rings: [{ many: 18, out: 1, long: 26 }, { many: 11, out: 0.58, long: 17 }], ms: 1700, dot: 4 };

/**
 * One bursting: rings of sparks fly out, hang there, and sink as they go out. The sparks of a ring
 * stand still in it and the ring grows, so that there's hardly anything for the iPhone to move.
 */
function Bloom({ x, y, reach, color, turn }: { x: number; y: number; reach: number; color: string; turn: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = glide(t, 1, BLOOM.ms, Easing.linear);
    a.start();
    return () => a.stop();
  }, [t]);
  const hot = mix(color, "#ffffff", 0.75);
  const flash = reach * 1.5;
  // (As large as it all gets, so nothing is ever drawn outside its own view.)
  const mid = reach * 1.12;
  return (
    <View style={{ position: "absolute", left: x - mid, top: y - mid, width: 2 * mid, height: 2 * mid }}>
      <Animated.View
        style={{
          position: "absolute",
          left: mid - flash / 2,
          top: mid - flash / 2,
          width: flash,
          height: flash,
          borderRadius: flash / 2,
          backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha(hot, 0.9)} 0%, ${withAlpha(color, 0.38)} 30%, ${withAlpha(color, 0)} 70%)`,
          opacity: t.interpolate({ inputRange: [0, 0.04, 0.3, 1], outputRange: [0, 1, 0.3, 0] }),
          transform: [{ scale: t.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.3, 1, 1.15] }) }],
        }}
      />
      {BLOOM.rings.map(({ many, out, long }, i) => (
        <Animated.View
          key={i}
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 2 * mid,
            height: 2 * mid,
            opacity: t.interpolate({ inputRange: [0, 0.05, 0.45, 0.72, 1], outputRange: [0, 1, 0.95, 0.5, 0] }),
            transform: [
              { translateY: t.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, reach * 0.02, reach * 0.24] }) },
              // (Fast at first, then hardly at all: the air stops them.)
              { scale: t.interpolate({ inputRange: [0, 0.08, 0.2, 0.4, 1], outputRange: [0.06, 0.5, 0.8, 0.95, 1.04] }) },
            ],
          }}
        >
          {Array.from({ length: many }, (_, k) => {
            const angle = (k / many) * 360 + turn + i * 13;
            return (
              <View key={k} style={{ position: "absolute", left: mid - long, top: mid - BLOOM.dot / 2, width: long, height: BLOOM.dot, transform: [{ translateX: long / 2 }, { rotate: `${angle}deg` }, { translateX: reach * out - long / 2 }] }}>
                <View style={{ position: "absolute", left: 0, right: BLOOM.dot / 2, top: BLOOM.dot / 2 - 0.9, height: 1.8, borderRadius: 0.9, backgroundImage: `linear-gradient(90deg, ${withAlpha(color, 0)} 0%, ${color} 100%)` }} />
                <View style={{ position: "absolute", right: 0, top: 0, width: BLOOM.dot, height: BLOOM.dot, borderRadius: BLOOM.dot / 2, backgroundColor: hot, boxShadow: `0px 0px 7px 1px ${withAlpha(color, 0.9)}` }} />
              </View>
            );
          })}
        </Animated.View>
      ))}
    </View>
  );
}

function One({ n, h, rocket: { from, x, y, reach, color: which } }: { n: number; h: number; rocket: Rocket }) {
  const color = COLORS[which]!;
  const [burst, setBurst] = useState(false);
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const climb = glide(t, 1, SHOW.climbMs, Easing.out(Easing.quad));
    climb.start(({ finished }) => finished && setBurst(true));
    return () => climb.stop();
  }, [t]);
  if (burst) return <Bloom x={x} y={y} reach={reach} color={color} turn={n * 37} />;
  return (
    <Animated.View
      style={{
        position: "absolute",
        left: x - STREAK.thick / 2,
        top: y,
        width: STREAK.thick,
        height: STREAK.long,
        borderRadius: STREAK.thick / 2,
        backgroundImage: `linear-gradient(180deg, ${mix(color, "#ffffff", 0.7)} 0%, ${withAlpha(color, 0)} 100%)`,
        opacity: t.interpolate({ inputRange: [0, 0.12, 0.8, 1], outputRange: [0, 0.95, 0.75, 0] }),
        transform: [{ translateX: from01(t, from - x, 0) }, { translateY: from01(t, h - y, 0) }, { rotate: `${Math.atan2(x - from, h - y)}rad` }],
      }}
    />
  );
}
