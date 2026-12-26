import { useMemo, useRef } from "react";
import { Animated, View } from "react-native";
import { withAlpha } from "../../lib/glass";
import { seeded } from "../../lib/stars";
import { outOfStep } from "../../lib/troolies/space";
import { GOLD, N } from "./look";
import { bounce, from01, glide, useTurn } from "./motion";

/** What a hot streak looks like on the bubble, by what it multiplies points by: a tail from ×2, sparks from ×3, fire from ×4, and at ×5 the portals glow gold too. */
export const HEAT = { tail: 2, sparks: 3, fire: 4, gold: 5 } as const;

/** The color of a streak that multiplies points by `heat`: hotter and hotter. The bubble's tail has it, and Rush's cards. */
export const heatColor = (heat: number) => (heat >= HEAT.gold ? "#fff1b8" : heat >= HEAT.fire ? "#ff8a3c" : heat >= HEAT.sparks ? GOLD : N.hue.sky);

/** How long a spark takes to rise and go out, and the flames' few uneven flickers, before they start over (ms). */
const SPARK_MS = 1300;
const FLICKER_MS = 2000;
/** The flickers: when, how tall a flame is then, and how far it sways (degrees). */
const FLICKER = { at: [0, 0.13, 0.27, 0.41, 0.58, 0.71, 0.86, 1], tall: [0.7, 1.18, 0.84, 1.3, 0.74, 1.12, 0.92, 0.7], sway: [-4, 5, 1, -6, 4, -3, 5, -4] } as const;
/** How long the flames are, from one side of the ball to the other: every other one longer would be a paw. */
const UNEVEN = [0.82, 1.06, 0.8, 1.18, 0.9, 1.24, 0.98, 0.76, 1] as const;

/** Sparks, then flames, off a bubble `size` across; drawn behind it. */
export function Flames({ size, heat, still, low = false }: { size: number; heat: number; still: boolean; /** Shorter flames, where there's something right above. */ low?: boolean }) {
  if (still || heat < HEAT.sparks) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: size / 2, top: size / 2, width: 0, height: 0 }}>
      {heat >= HEAT.fire ? <Fire R={size / 2} gold={heat >= HEAT.gold} low={low} /> : null}
      <Sparks R={size / 2} n={heat >= HEAT.fire ? 7 : 10} />
    </View>
  );
}

/** Small bright sparks rising off the ball's top half. */
function Sparks({ R, n }: { R: number; n: number }) {
  const t = useTurn(false, SPARK_MS);
  const all = useMemo(() => {
    const rand = seeded(n * 7 + 3);
    return Array.from({ length: n }, (_, i) => {
      // Round the top half in a jumbled order, so they never rise in a row.
      const a = Math.PI * (1.08 + 0.84 * (((i * 3) % n) / (n - 1)));
      const [x, y] = [Math.cos(a) * R, Math.sin(a) * R];
      const high = R * (0.75 + rand() * 0.7);
      const phase = i / n + rand() * 0.05;
      const move = (values: number[]) => t.interpolate(outOfStep(phase, [0, 0.15, 0.7, 1], values));
      return {
        d: 3.5 + rand() * 3,
        color: i % 2 ? GOLD : "#fff1b8",
        style: { opacity: move([0, 1, 0.9, 0]), transform: [{ translateX: move([x * 0.8, x * 0.95, x * 1.12, x * 1.05]) }, { translateY: move([y * 0.8, y - high * 0.15, y - high * 0.72, y - high]) }, { scale: move([0.4, 1.1, 0.9, 0.4]) }] },
      };
    });
  }, [n, R, t]);
  return (
    <>
      {all.map(({ d, color, style }, i) => (
        <Animated.View key={i} style={[{ position: "absolute", left: -d / 2, top: -d / 2, width: d, height: d, borderRadius: d / 2, backgroundColor: color, boxShadow: `0px 0px 7px ${withAlpha(GOLD, 0.95)}` }, style]} />
      ))}
    </>
  );
}

/**
 * Fire all around the ball's top half: soft tongues of light, each flickering in its own time, longest at
 * the top, with brighter, shorter ones in front. No edges anywhere: flames with an outline look like petals.
 */
function Fire({ R, gold, low }: { R: number; gold: boolean; low: boolean }) {
  const t = useTurn(false, FLICKER_MS);
  const all = useMemo(() => {
    const soft = (core: string, mid: string, far: string) => `radial-gradient(circle at 50% 50%, ${withAlpha(core, 0.95)} 0%, ${withAlpha(mid, 0.8)} 30%, ${withAlpha(far, 0.34)} 54%, ${withAlpha(far, 0)} 70%)`;
    const make = (n: number, reach: number, wide: number, tint: string) =>
      Array.from({ length: n }, (_, i) => {
        // From one side of the ball, over its top, to the other.
        const u = n > 1 ? i / (n - 1) : 0.5;
        const a = Math.PI * (1 + u) + (u - 0.5) * 0.25;
        const top = Math.sin(Math.PI * u);
        const long = R * reach * (low ? 0.56 : 0.6 + 0.44 * top) * UNEVEN[(i * (n === UNEVEN.length ? 1 : 2)) % UNEVEN.length]!;
        // They lean out a little, but mostly they rise: the ones at its sides are slim, and lick up along it.
        const lean = (u - 0.5) * 34;
        const phase = ((i * 5) % n) / n;
        const move = (values: readonly number[]) => t.interpolate(outOfStep(phase, FLICKER.at, values));
        return { x: Math.cos(a) * R * 0.84, y: Math.sin(a) * R * 0.84, w: R * wide * (0.56 + 0.4 * top), long, lean, tint, tall: move(FLICKER.tall), sway: move(FLICKER.sway) };
      });
    return [
      ...make(9, gold ? 1.46 : 1.3, 1.16, gold ? soft("#ffbe55", "#ff9a30", "#ff5f28") : soft("#ff9340", "#ff6a2a", "#ef2f2c")),
      ...make(7, gold ? 0.94 : 0.84, 0.86, gold ? soft("#fff6d0", "#ffdc80", "#ffb238") : soft("#ffe6a0", "#ffc14f", "#ff7f34")),
    ];
  }, [R, gold, low, t]);
  return (
    <>
      <View style={{ position: "absolute", left: -R * 1.5, top: -R * 1.75, width: R * 3, height: R * 3, borderRadius: R * 1.5, backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha(gold ? GOLD : "#ff7a2f", 0.5)} 0%, ${withAlpha(gold ? GOLD : "#ff7a2f", 0)} 68%)` }} />
      {all.map(({ x, y, w, long, lean, tint, tall, sway }, i) => (
        // Twice as tall as its flame, which is its top half: so it grows from its foot, not its middle.
        <Animated.View key={i} style={{ position: "absolute", left: x - w / 2, top: y - long, width: w, height: long * 2, transform: [{ rotate: `${lean}deg` }, { rotate: sway.interpolate({ inputRange: [-10, 10], outputRange: ["-10deg", "10deg"] }) }, { scaleY: tall }] }}>
          <View style={{ position: "absolute", left: 0, top: (long - w) / 2, width: w, height: w, borderRadius: w / 2, backgroundImage: tint, transform: [{ scaleY: (long * 1.3) / w }] }} />
        </Animated.View>
      ))}
    </>
  );
}

/** How many balls of light the tail is made of, and how far behind the finger each one is (moves). */
const TAIL = 4;
const LAG = 2;

/** The tail behind the bubble as it's dragged and thrown: moved from here, by whoever moves the bubble. */
export function useTail(on: boolean) {
  const all = useRef(Array.from({ length: TAIL }, () => ({ x: new Animated.Value(0), y: new Animated.Value(0) }))).current;
  const seen = useRef(new Animated.Value(0)).current;
  const path = useRef<[number, number][]>([]);
  return useMemo(
    () => ({
      all,
      seen,
      /** Picked up: it's all at the bubble. */
      grab() {
        if (!on) return;
        path.current = [];
        for (const g of all) {
          g.x.setValue(0);
          g.y.setValue(0);
        }
        glide(seen, 1, 160).start();
      },
      move(x: number, y: number) {
        if (!on) return;
        path.current.push([x, y]);
        if (path.current.length > TAIL * LAG + 1) path.current.shift();
        all.forEach((g, i) => {
          const p = path.current[Math.max(0, path.current.length - 1 - (i + 1) * LAG)];
          if (!p) return;
          g.x.setValue(p[0]);
          g.y.setValue(p[1]);
        });
      },
      /** Thrown at (`x`, `y`), in `ms`. */
      send(x: number, y: number, ms: number) {
        if (!on) return;
        seen.setValue(1);
        all.forEach((g, i) => Animated.parallel([glide(g.x, x, ms, undefined, (i + 1) * 34), glide(g.y, y, ms, undefined, (i + 1) * 34)]).start());
        glide(seen, 0, 260, undefined, ms).start();
      },
      home() {
        if (!on) return;
        for (const g of all) Animated.parallel([bounce(g.x, 0, 8, 90), bounce(g.y, 0, 8, 90)]).start();
        glide(seen, 0, 260).start();
      },
    }),
    [all, on, seen],
  );
}

/** The tail itself, behind a bubble `size` across at (`x`, `y`). */
export function Tail({ tail, x, y, size, heat }: { tail: ReturnType<typeof useTail>; x: number; y: number; size: number; heat: number }) {
  if (heat < HEAT.tail) return null;
  const color = heatColor(heat);
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", left: x, top: y, width: 0, height: 0, opacity: from01(tail.seen, 0, 1) }}>
      {tail.all.map((g, i) => {
        const d = size * (0.8 - i * 0.15);
        return <Animated.View key={i} style={{ position: "absolute", left: -d / 2, top: -d / 2, width: d, height: d, borderRadius: d / 2, backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha(color, 0.6 - i * 0.09)} 0%, ${withAlpha(color, 0.3 - i * 0.05)} 45%, ${withAlpha(color, 0)} 72%)`, transform: [{ translateX: g.x }, { translateY: g.y }] }} />;
      }).reverse()}
    </Animated.View>
  );
}
