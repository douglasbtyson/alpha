import { useMemo, type ReactNode } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { mix, withAlpha } from "../../lib/glass";
import { GoldStar } from "./GoldStar";
import { useFloat, useTurn } from "./motion";

/** The ring round the planet: how wide against it, how flat it's seen, and how far it leans (degrees). */
const RING = { wide: 1.62, flat: 0.27, lean: -15 };
const STEPS = 48;

/**
 * A planet with a ring, turning slowly: today's flight, on the title screen. Its little moons ride the
 * ring, one for each stop, passing behind it and in front again; the one your gold star was right on
 * (`star`) is that star. Placed with our own math and drawn flat, like everything on the 3D tree.
 */
export function Planet({ size, color, ring, moons = [], star = null, still, children }: { size: number; color: string; ring: string; moons?: string[]; star?: number | null; still: boolean; children?: ReactNode }) {
  const turn = useTurn(still, 46_000);
  const spin = useTurn(still, 30_000);
  const bob = useFloat(still, 4200);
  const R = (size * RING.wide) / 2;
  const orbits = useMemo(() => {
    const inputRange = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS);
    return moons.map((_, m) => {
      const at = (t: number) => {
        const a = (t + m / moons.length) * Math.PI * 2;
        const x = Math.cos(a) * R;
        const y = Math.sin(a) * R * RING.flat;
        // Behind the planet while it's on the far side and within its disk.
        const hidden = Math.sin(a) < 0 && Math.hypot(x, y) < (size / 2) * 0.98;
        return { x, y, scale: 1 + 0.32 * Math.sin(a), opacity: hidden ? 0 : 0.72 + 0.28 * Math.sin(a) };
      };
      const along = (f: (p: ReturnType<typeof at>) => number) => turn.interpolate({ inputRange, outputRange: inputRange.map((t) => f(at(t))) });
      return { x: along((p) => p.x), y: along((p) => p.y), scale: along((p) => p.scale), opacity: along((p) => p.opacity) };
    });
  }, [moons, R, size, turn]);
  const bands = useMemo(
    () => [
      { y: 0.16, h: 0.05, a: 0.2, x: 0.1, w: 0.5 },
      { y: 0.27, h: 0.08, a: 0.14, x: 0.55, w: 0.7 },
      { y: 0.43, h: 0.045, a: 0.2, x: 0.3, w: 0.36 },
      { y: 0.6, h: 0.09, a: 0.13, x: 0.02, w: 0.62 },
      { y: 0.76, h: 0.05, a: 0.17, x: 0.45, w: 0.42 },
    ],
    [],
  );
  const ringBox = { position: "absolute" as const, left: size / 2 - R, top: size / 2 - R, width: R * 2, height: R * 2 };
  const flat = [{ rotate: `${RING.lean}deg` }, { scaleY: RING.flat }];
  const band = (inset: number, width: number, alpha: number) => <View style={{ position: "absolute", left: inset, top: inset, right: inset, bottom: inset, borderRadius: R, borderWidth: width, borderColor: withAlpha(ring, alpha) }} />;
  const rings = (
    <>
      {band(0, 2.4, 0.95)}
      {band(R * 0.055, R * 0.05, 0.34)}
      {band(R * 0.125, 1.4, 0.7)}
    </>
  );
  return (
    <Animated.View style={{ width: size, height: size, transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [-4, 4] }) }] }}>
      <View pointerEvents="none" style={[ringBox, { transform: flat }]}>{rings}</View>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: size / 2, backgroundColor: color, boxShadow: `0px 0px ${Math.round(size * 0.34)}px ${withAlpha(color, 0.62)}`, overflow: "hidden" }]}>
        <Animated.View style={{ position: "absolute", left: -size, top: 0, width: size * 2, height: size, transform: [{ translateX: spin.interpolate({ inputRange: [0, 1], outputRange: [0, size] }) }] }}>
          {[0, 1].flatMap((copy) =>
            bands.map((b, i) => <View key={`${copy}${i}`} style={{ position: "absolute", left: (copy + b.x) * size, top: b.y * size, width: b.w * size, height: b.h * size, borderRadius: size, backgroundColor: withAlpha("#ffffff", b.a) }} />),
          )}
        </Animated.View>
        <View style={[StyleSheet.absoluteFill, { backgroundImage: `radial-gradient(circle at 32% 26%, ${withAlpha("#ffffff", 0.55)} 0%, ${withAlpha("#ffffff", 0.06)} 30%, ${withAlpha(mix(color, "#000000", 0.82), 0.72)} 78%, ${withAlpha("#02040a", 0.92)} 100%)` }]} />
      </View>
      {/* The near half of the ring, across the planet. */}
      <View pointerEvents="none" style={[ringBox, { transform: flat }]}>
        <View style={{ position: "absolute", left: -4, right: -4, top: R, height: R + 4, overflow: "hidden" }}>
          <View style={{ position: "absolute", left: 4, top: -R, width: R * 2, height: R * 2 }}>{rings}</View>
        </View>
      </View>
      <View pointerEvents="none" style={{ position: "absolute", left: size / 2, top: size / 2, width: 0, height: 0, transform: [{ rotate: `${RING.lean}deg` }] }}>
        {orbits.map((o, i) => {
          const place = { opacity: o.opacity, transform: [{ translateX: o.x }, { translateY: o.y }, { scale: o.scale }] };
          return i === star ? (
            <Animated.View key={i} style={[{ position: "absolute", left: -10, top: -10 }, place]}>
              <GoldStar size={20} />
            </Animated.View>
          ) : (
            <Animated.View key={i} style={[{ position: "absolute", left: -6, top: -6, width: 12, height: 12, borderRadius: 6, backgroundColor: moons[i], backgroundImage: `radial-gradient(circle at 34% 28%, #ffffff 0%, ${moons[i]} 50%, ${mix(moons[i]!, "#000000", 0.5)} 100%)`, boxShadow: `0px 0px 9px ${withAlpha(moons[i]!, 0.95)}` }, place]} />
          );
        })}
      </View>
      <View pointerEvents="none" style={styles.middle}>
        {children}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  middle: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
});
