import { memo, useMemo } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { mix, withAlpha } from "../../lib/glass";
import { seeded } from "../../lib/stars";
import { outOfStep } from "../../lib/troolies/space";
import { EMBER, GOLD } from "./look";
import { useTurn } from "./motion";

/** How long the flames flicker, and a spark takes to rise and go out, before they start over (ms). */
const FLICKER_MS = 2300;
const SPARK_MS = 3600;
/** The flickers: when, how tall a flame is then, and how far it sways (degrees). */
const FLICKER = { at: [0, 0.13, 0.27, 0.41, 0.58, 0.71, 0.86, 1], tall: [0.76, 1.12, 0.86, 1.2, 0.78, 1.08, 0.92, 0.76], sway: [-5, 6, 1, -7, 5, -4, 6, -5] } as const;
const UNEVEN = [0.88, 1.08, 0.94, 1.14, 0.84, 1.02] as const;
/** The flames, from the back ones to the front: how many, how tall and how far apart (shares of the fire's height and width), how wide each is, and its colors from its heart out. */
const FLAMES = [
  { n: 6, tall: 1, apart: 0.37, wide: 0.34, tint: ["#ff9340", "#ff6a2a", "#ef2f2c"] },
  { n: 5, tall: 0.72, apart: 0.27, wide: 0.29, tint: ["#ffd070", "#ffab40", "#ff6a2a"] },
  { n: 3, tall: 0.46, apart: 0.13, wide: 0.25, tint: ["#fffbe0", "#ffe89a", "#ffc24a"] },
] as const;
const LOG = { long: 0.96, thick: 0.155, turn: 12 };

const soft = ([core, mid, far]: readonly [string, string, string]) => `radial-gradient(circle at 50% 50%, ${withAlpha(core, 0.95)} 0%, ${withAlpha(mid, 0.8)} 32%, ${withAlpha(far, 0.34)} 55%, ${withAlpha(far, 0)} 70%)`;

/**
 * A fire on two crossed logs, `w` across and about `h` tall, in front of whatever is behind it: soft
 * tongues of light with no edges, like the ones on a hot streak's bubble (Heat.tsx), and sparks that
 * drift up into the sky, `rise` high. `flare`: how it takes what's said, from -1 (it ducks) to 1 (it
 * leaps up). With Reduce Motion it stands still. It's put where the logs cross.
 */
export const Campfire = memo(function Campfire({ x, y, w, h, rise, flare, still, seed }: { x: number; y: number; w: number; h: number; rise: number; flare: Animated.Value; still: boolean; seed: number }) {
  const t = useTurn(still, FLICKER_MS);
  const tongues = useMemo(
    () =>
      FLAMES.flatMap(({ n, tall, apart, wide, tint }, layer) =>
        Array.from({ length: n }, (_, i) => {
          const u = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
          const uneven = UNEVEN[(i * 2 + layer) % UNEVEN.length]!;
          const long = h * tall * (1 - 0.42 * u * u) * uneven;
          const phase = ((i * 5 + layer * 2) % (n + 2)) / (n + 2);
          const move = (values: readonly number[]) => t.interpolate(outOfStep(phase, FLICKER.at, values));
          return {
            x: u * w * apart,
            w: w * wide * (1 - 0.18 * Math.abs(u)),
            long,
            tint: soft(tint),
            // They lean in a little, as a fire's do.
            turn: [{ rotate: `${-u * 9}deg` }, ...(still ? [] : [{ rotate: move(FLICKER.sway).interpolate({ inputRange: [-10, 10], outputRange: ["-10deg", "10deg"] }) }, { scaleY: move(FLICKER.tall) }])],
          };
        }),
      ),
    [w, h, t, still],
  );
  const taken = useMemo(
    () => ({
      flames: { transform: [{ scaleX: flare.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.78, 1, 1.24], extrapolate: "clamp" }) }, { scaleY: flare.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.42, 1, 1.66], extrapolate: "clamp" }) }] },
      glow: { opacity: flare.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.35, 0.72, 1], extrapolate: "clamp" }) },
    }),
    [flare],
  );
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", left: x, top: y, width: 0, height: 0 }}>
      {/* Its light on what's around it. */}
      <Animated.View style={[{ position: "absolute", left: -w * 1.7, top: -h * 0.42 - w * 1.7, width: w * 3.4, height: w * 3.4, backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha("#ff8a3c", 0.4)} 0%, ${withAlpha("#ff7a2f", 0.17)} 32%, ${withAlpha("#ff7a2f", 0)} 68%)` }, taken.glow]} />
      <Log w={w} side={-1} />
      <Animated.View style={[styles.point, taken.flames]}>
        {tongues.map((f, i) => (
          // Twice as tall as its flame, which is its top half: so it grows from its foot, not its middle.
          <Animated.View key={i} style={{ position: "absolute", left: f.x - f.w / 2, top: -f.long, width: f.w, height: f.long * 2, transform: f.turn }}>
            <View style={{ position: "absolute", left: 0, top: (f.long - f.w) / 2, width: f.w, height: f.w, borderRadius: f.w / 2, backgroundImage: f.tint, transform: [{ scaleY: (f.long * 1.34) / f.w }] }} />
          </Animated.View>
        ))}
      </Animated.View>
      <Log w={w} side={1} />
      {still ? null : <Sparks w={w} h={h} rise={rise} seed={seed} />}
    </View>
  );
});

/** One of its two logs, lit from above: its bark, and the end that's sawn off. */
function Log({ w, side }: { w: number; side: -1 | 1 }) {
  const [long, thick] = [w * LOG.long, w * LOG.thick];
  return (
    <View style={{ position: "absolute", left: -long / 2, top: -thick * 0.35, width: long, height: thick, borderRadius: thick / 2, backgroundImage: `linear-gradient(180deg, ${side === 1 ? "#c98149" : "#9a5a2c"} 0%, #6d3c1c 42%, #351a0c 100%)`, transform: [{ rotate: `${side * LOG.turn}deg` }] }}>
      <View style={{ position: "absolute", top: thick * 0.3, height: thick * 0.13, borderRadius: thick, left: long * 0.3, width: long * 0.34, backgroundColor: withAlpha(EMBER, side === 1 ? 0.85 : 0.5) }} />
      <View style={[styles.end, side === 1 ? { left: 0 } : { right: 0 }, { width: thick, height: thick, borderRadius: thick / 2, backgroundColor: mix("#d9a066", "#000000", side === 1 ? 0.08 : 0.32) }]}>
        <View style={{ width: thick * 0.5, height: thick * 0.5, borderRadius: thick / 4, borderWidth: 1, borderColor: "rgba(90, 48, 20, 0.75)" }} />
      </View>
    </View>
  );
}

/** Sparks: up out of the flames, drifting from side to side, higher and higher until they're out. */
function Sparks({ w, h, rise, seed }: { w: number; h: number; rise: number; seed: number }) {
  const t = useTurn(false, SPARK_MS);
  const all = useMemo(() => {
    const rand = seeded(seed);
    const n = 9;
    return Array.from({ length: n }, (_, i) => {
      const from = (rand() - 0.5) * w * 0.42;
      const drift = (rand() - 0.5) * w * 0.9;
      const high = rise * (0.45 + rand() * 0.55);
      const move = (values: number[]) => t.interpolate(outOfStep(i / n + rand() * 0.06, [0, 0.12, 0.4, 0.7, 1], values));
      return {
        d: 2.5 + rand() * 2.6,
        color: i % 3 ? EMBER : GOLD,
        style: { opacity: move([0, 1, 0.9, 0.55, 0]), transform: [{ translateX: move([from, from + drift * 0.1, from + drift * 0.7, from + drift * 0.35, from + drift]) }, { translateY: move([-h * 0.3, -h * 0.6, -h * 0.6 - high * 0.36, -h * 0.6 - high * 0.72, -h * 0.6 - high]) }] },
      };
    });
  }, [w, h, rise, seed, t]);
  return (
    <>
      {all.map(({ d, color, style }, i) => (
        <Animated.View key={i} style={[{ position: "absolute", left: -d / 2, top: -d / 2, width: d, height: d, borderRadius: d / 2, backgroundColor: color, boxShadow: `0px 0px 6px ${withAlpha("#ff8a3c", 0.9)}` }, style]} />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  point: { position: "absolute", left: 0, top: 0, width: 0, height: 0 },
  end: { position: "absolute", top: 0, alignItems: "center", justifyContent: "center" },
});
