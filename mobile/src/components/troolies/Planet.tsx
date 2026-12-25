import { useMemo, type ReactNode } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { mix, withAlpha } from "../../lib/glass";
import type { PlanetId } from "../../lib/troolies/days";
import { GoldStar } from "./GoldStar";
import { useFloat, useTurn } from "./motion";

/** The ring around the planet: how wide against it, how flat it's seen, and how far it leans (degrees). */
const RING = { wide: 1.62, flat: 0.27, lean: -15 };
const STEPS = 48;

/** A stripe (all the way around: its width is 1), or an oval, such as a crater or a storm, on a planet: its left, top, width and height in shares of the planet, and how light (up to 1) or dark (down to -1) it is, or a color of its own. */
type Mark = [x: number, y: number, w: number, h: number, light: number | string];
export interface Skin {
  color: string;
  ring: string;
  marks: readonly Mark[];
  /** How far it glows, against the others. */
  glow?: number;
  /** The ring's middle band, against the others. */
  band?: number;
}

// (All the way around, with one small storm to show it turning: short ones looked like buttons lying on it.)
const STRIPES: readonly Mark[] = [
  [0, 0.14, 1, 0.06, 0.12],
  [0, 0.27, 1, 0.09, 0.08],
  [0, 0.44, 1, 0.05, 0.11],
  [0, 0.62, 1, 0.1, 0.08],
  [0, 0.79, 1, 0.06, 0.1],
  [0.3, 0.655, 0.15, 0.075, 0.2],
];
const CRATERS: readonly Mark[] = [
  [0.08, 0.2, 0.2, 0.17, -0.32],
  [0.42, 0.1, 0.11, 0.1, -0.26],
  [0.66, 0.3, 0.26, 0.22, -0.3],
  [0.3, 0.52, 0.15, 0.13, -0.26],
  [0.02, 0.66, 0.12, 0.1, -0.3],
  [0.56, 0.72, 0.2, 0.16, -0.32],
  [0.86, 0.62, 0.09, 0.08, -0.26],
];

/** Each day's planet (days.ts), and the plain blue one of a first flight. */
const SKINS: Record<PlanetId | "first" | "big", Skin> = {
  first: { color: "#1c6fd6", ring: "#38bdf8", marks: STRIPES },
  sun: {
    color: "#e8850c",
    ring: "#ffd76a",
    glow: 1.9,
    marks: [
      [0, 0.1, 1, 0.1, 0.17],
      [0, 0.3, 1, 0.13, 0.12],
      [0, 0.55, 1, 0.09, 0.15],
      [0, 0.74, 1, 0.12, 0.11],
      [0.16, 0.2, 0.17, 0.09, "#ffe08a"],
      [0.62, 0.68, 0.2, 0.1, "#ffd76a"],
    ],
  },
  moon: { color: "#7e8aa0", ring: "#dbe5f5", marks: CRATERS },
  mars: {
    color: "#bf4a26",
    ring: "#ffb594",
    marks: [
      [0, -0.05, 1, 0.11, "#ffe9dd"],
      [0.05, 0.3, 0.42, 0.13, -0.28],
      [0.4, 0.42, 0.3, 0.1, -0.24],
      [0.7, 0.24, 0.22, 0.16, 0.14],
      [0.62, 0.64, 0.36, 0.13, -0.28],
      [0.14, 0.74, 0.24, 0.08, 0.12],
    ],
  },
  mercury: { color: "#7a6656", ring: "#ecd3b0", marks: CRATERS.map(([x, y, w, h, light]): Mark => [(x + 0.37) % 1, 0.86 - y, w, h, light]) },
  jupiter: {
    color: "#b1743f",
    ring: "#ffd3a3",
    marks: [
      [0, 0.1, 1, 0.08, 0.24],
      [0, 0.25, 1, 0.1, -0.3],
      [0, 0.4, 1, 0.11, 0.3],
      [0, 0.57, 1, 0.09, -0.34],
      [0, 0.74, 1, 0.08, 0.2],
      [0.2, 0.52, 0.27, 0.16, "#c8401f"],
    ],
  },
  venus: { color: "#c23a72", ring: "#ffb0d0", marks: STRIPES.map(([x, y, w, h, light]): Mark => [x, y - 0.02, w, w < 1 ? h : h * 1.35, light]) },
  saturn: {
    color: "#b98a34",
    ring: "#ffe2a4",
    band: 2.1,
    marks: [
      [0, 0.16, 1, 0.07, 0.2],
      [0, 0.32, 1, 0.09, -0.16],
      [0, 0.52, 1, 0.08, 0.18],
      [0, 0.7, 1, 0.1, -0.16],
    ],
  },
  // The Big One: a crust of what everyone gets wrong, full of craters.
  big: {
    color: "#9b2f80",
    ring: "#ff9ccb",
    band: 1.7,
    marks: [
      [0.1, 0.13, 0.17, 0.17, -0.3],
      [0.46, 0.05, 0.1, 0.1, -0.26],
      [0.72, 0.2, 0.2, 0.2, -0.32],
      [0.3, 0.3, 0.09, 0.09, 0.12],
      [0.02, 0.48, 0.12, 0.12, -0.28],
      [0.52, 0.42, 0.08, 0.08, -0.26],
      [0.84, 0.56, 0.1, 0.1, 0.12],
      [0.2, 0.66, 0.2, 0.2, -0.32],
      [0.6, 0.72, 0.15, 0.15, -0.28],
      [0.44, 0.88, 0.09, 0.09, 0.1],
    ],
  },
};
export const skinOf = (id: PlanetId | "big" | null): Skin => SKINS[id ?? "first"];

/** What lights a ball from the top left, its far side in the dark. */
const shine = (color: string) => `radial-gradient(circle at 32% 26%, ${withAlpha("#ffffff", 0.55)} 0%, ${withAlpha("#ffffff", 0.06)} 30%, ${withAlpha(mix(color, "#000000", 0.82), 0.72)} 78%, ${withAlpha("#02040a", 0.92)} 100%)`;

/** `times`: how many times side by side, for the planet to turn; a stripe all the way around is one long one. */
function Marks({ size, marks, times = 1 }: { size: number; marks: readonly Mark[]; times?: number }) {
  return marks.flatMap(([x, y, w, h, light], i) =>
    Array.from({ length: w >= 1 ? 1 : times }, (_, copy) => (
      <View
        key={`${copy}${i}`}
        style={{
          position: "absolute",
          // (An oval is a circle, stretched: corners alone would make a pill of it.)
          left: (w >= 1 ? 0 : copy + x + (w - h) / 2) * size,
          top: y * size,
          width: (w >= 1 ? times : h) * size,
          height: h * size,
          borderRadius: w >= 1 ? 0 : (h * size) / 2,
          transform: w >= 1 ? undefined : [{ scaleX: w / h }],
          backgroundColor: typeof light === "string" ? light : withAlpha(light > 0 ? "#ffffff" : "#000000", Math.abs(light)),
        }}
      />
    )),
  );
}

/** A day's planet, small and still: what tomorrow brings. `plain`: with no stripes or craters, at a size where they couldn't be made out. */
export function SmallPlanet({ id, size, plain }: { id: PlanetId; size: number; plain?: boolean }) {
  const { color, ring, marks, band = 1 } = skinOf(id);
  const R = size * 0.76;
  const half = (near: boolean) => (
    <View style={{ position: "absolute", left: size / 2 - R - 2, top: size / 2 - R, width: R * 2 + 4, height: R * 2, transform: [{ rotate: `${RING.lean}deg` }, { scaleY: RING.flat }] }}>
      <View style={{ position: "absolute", left: 0, right: 0, top: near ? R : 0, height: R + 2, overflow: "hidden" }}>
        <View style={{ position: "absolute", left: 2, top: near ? -R : 0, width: R * 2, height: R * 2, borderRadius: R, borderWidth: size * 0.07 * Math.min(1.7, band), borderColor: withAlpha(ring, near ? 0.95 : 0.6) }} />
      </View>
    </View>
  );
  return (
    <View style={{ width: size, height: size }}>
      {half(false)}
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, overflow: "hidden", boxShadow: `0px 0px ${Math.round(size * 0.36)}px ${withAlpha(color, 0.65)}` }}>
        {plain ? null : <Marks size={size} marks={marks} />}
        <View style={[StyleSheet.absoluteFill, { backgroundImage: shine(plain ? mix(color, "#ffffff", 0.25) : color) }]} />
      </View>
      {half(true)}
    </View>
  );
}

/** The ring around a planet `size` across, or only its near half, which goes across the planet. */
export function Ring({ size, skin, near }: { size: number; skin: Skin; near?: boolean }) {
  const { ring, band: wide = 1 } = skin;
  const R = (size * RING.wide) / 2;
  const band = (inset: number, width: number, alpha: number) => <View style={{ position: "absolute", left: inset, top: inset, right: inset, bottom: inset, borderRadius: R, borderWidth: width, borderColor: withAlpha(ring, alpha) }} />;
  const bands = (
    <>
      {band(0, 2.4, 0.95)}
      {band(R * 0.055, R * 0.05 * wide, wide > 1 ? 0.6 : 0.34)}
      {band(R * (0.075 + 0.05 * wide), 1.4, 0.7)}
    </>
  );
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: size / 2 - R, top: size / 2 - R, width: R * 2, height: R * 2, transform: [{ rotate: `${RING.lean}deg` }, { scaleY: RING.flat }] }}>
      {near ? (
        <View style={{ position: "absolute", left: -4, right: -4, top: R, height: R + 4, overflow: "hidden" }}>
          <View style={{ position: "absolute", left: 4, top: -R, width: R * 2, height: R * 2 }}>{bands}</View>
        </View>
      ) : (
        bands
      )}
    </View>
  );
}

/** Where a planet that has been cracked before is patched up: from its left and its top, in shares of it, and how each bandage lies (degrees). */
const PATCHES = [[0.13, 0.13, -28], [0.6, 0.6, 14], [0.34, 0.72, -62]] as const;

/** A planet's globe, turning in the light from the top left. `edge`: more of its shadow, for one lit from behind too. `patched`: with bandages on. */
export function Globe({ size, skin, still, edge = "", patched = false }: { size: number; skin: Skin; still: boolean; edge?: string; patched?: boolean }) {
  const { color, marks, glow = 1 } = skin;
  const spin = useTurn(still, 30_000);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: size / 2, backgroundColor: color, boxShadow: `0px 0px ${Math.round(size * 0.34 * glow)}px ${withAlpha(color, 0.62)}${edge}`, overflow: "hidden" }]}>
      <Animated.View style={{ position: "absolute", left: -size, top: 0, width: size * 2, height: size, transform: [{ translateX: spin.interpolate({ inputRange: [0, 1], outputRange: [0, size] }) }] }}>
        <Marks size={size} marks={marks} times={2} />
        {patched
          ? [0, 1].flatMap((copy) =>
              PATCHES.map(([x, y, turn]) => (
                <Text key={`${copy}${x}`} allowFontScaling={false} style={{ position: "absolute", left: (copy + x) * size, top: y * size, fontSize: size * 0.23, lineHeight: size * 0.3, transform: [{ rotate: `${turn}deg` }] }}>
                  🩹
                </Text>
              )),
            )
          : null}
      </Animated.View>
      <View style={[StyleSheet.absoluteFill, { backgroundImage: shine(color) }]} />
    </View>
  );
}

/** A moon that's a story: how big, against the planet, at its nearest, and against that at its farthest. (An emoji is only ever drawn smaller than it is.) */
const FACE = { size: 0.14, far: 0.62 };

/**
 * A planet with a ring, turning slowly: today's flight, on the title screen. Its little moons ride the
 * ring, one for each stop, passing behind it and in front again; once a stop's story has been told, its
 * moon is that story (`faces`: its emoji), and the ones your gold stars were right on (`stars`) are those
 * stars. `skin`: the day's own. Placed with our own math and drawn flat, like everything on the 3D tree.
 */
export function Planet({ size, skin, moons = [], faces = [], stars = [], still, children }: { size: number; skin: Skin; moons?: string[]; faces?: readonly (string | null)[]; stars?: readonly number[]; still: boolean; children?: ReactNode }) {
  const turn = useTurn(still, 46_000);
  const bob = useFloat(still, 4200);
  const R = (size * RING.wide) / 2;
  const faced = Math.round(size * FACE.size);
  const orbits = useMemo(() => {
    const inputRange = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS);
    return moons.map((_, m) => {
      const at = (t: number) => {
        const a = (t + m / moons.length) * Math.PI * 2;
        const x = Math.cos(a) * R;
        const y = Math.sin(a) * R * RING.flat;
        // Behind the planet while it's on the far side and within its disk.
        const hidden = Math.sin(a) < 0 && Math.hypot(x, y) < (size / 2) * 0.98;
        const close = Math.sin(a);
        return { x, y, scale: 1 + 0.32 * close, opacity: hidden ? 0 : 0.72 + 0.28 * close, face: hidden ? 0 : 0.88 + 0.12 * close, faceScale: (1 + FACE.far + (1 - FACE.far) * close) / 2 };
      };
      const along = (f: (p: ReturnType<typeof at>) => number) => turn.interpolate({ inputRange, outputRange: inputRange.map((t) => f(at(t))) });
      return { x: along((p) => p.x), y: along((p) => p.y), scale: along((p) => p.scale), opacity: along((p) => p.opacity), face: along((p) => p.face), faceScale: along((p) => p.faceScale) };
    });
  }, [moons, R, size, turn]);
  return (
    <Animated.View style={{ width: size, height: size, transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [-4, 4] }) }] }}>
      <Ring size={size} skin={skin} />
      <Globe size={size} skin={skin} still={still} />
      <Ring size={size} skin={skin} near />
      <View pointerEvents="none" style={{ position: "absolute", left: size / 2, top: size / 2, width: 0, height: 0, transform: [{ rotate: `${RING.lean}deg` }] }}>
        {orbits.map((o, i) => {
          const face = faces[i];
          const place = { opacity: o.opacity, transform: [{ translateX: o.x }, { translateY: o.y }, { scale: o.scale }] };
          return stars.includes(i) ? (
            <Animated.View key={i} style={[{ position: "absolute", left: -10, top: -10 }, place]}>
              <GoldStar size={20} />
            </Animated.View>
          ) : face ? (
            <Animated.View key={i} style={[styles.face, { left: -faced, top: -faced, width: faced * 2, height: faced * 2, backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha(moons[i]!, 0.85)} 0%, ${withAlpha(moons[i]!, 0.34)} 34%, ${withAlpha(moons[i]!, 0)} 70%)` }, { opacity: o.face, transform: [{ translateX: o.x }, { translateY: o.y }, { scale: o.faceScale }] }]}>
              {/* (Upright, though the ring leans.) */}
              <Text allowFontScaling={false} style={{ fontSize: faced, lineHeight: faced * 1.3, transform: [{ rotate: `${-RING.lean}deg` }] }}>
                {face}
              </Text>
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
  face: { position: "absolute", alignItems: "center", justifyContent: "center" },
  middle: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
});
