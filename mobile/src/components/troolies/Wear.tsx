import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { Animated, Easing, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { mix, withAlpha } from "../../lib/glass";
import type { LookId } from "../../lib/troolies/looks";
import { GOLD, N } from "./look";
import { useFloat, useTurn } from "./motion";

/**
 * What Oo wears (looks.ts says what each look takes). Each is a few flat pieces, lit from the top left
 * like everything in troonooz, placed in shares of an eye's height: Oo is 1 tall and 1.76 across, its
 * eyes' middles at 0.5 and 1.26, and 0.88 is halfway between them. A look has up to three layers:
 * behind Oo, on its eyes (these blink with it), and in front.
 */
interface Kit {
  /** An eye's height, in points. */
  s: number;
  /** Not earned yet: only its shape, all in this one color. */
  ink: string | null;
  still: boolean;
  /** Where the eyes are looking, for one more of them. */
  gaze: Animated.WithAnimatedValue<ViewStyle> | null;
  /** The color of Oo itself. */
  oo: string;
}
const KitContext = createContext<Kit>({ s: 40, ink: null, still: true, gaze: null, oo: N.accent });
const useKit = () => useContext(KitContext);

/** The middle, across. */
const MID = 0.88;
const LEFT = 0.5;
const RIGHT = 1.26;

/** How a piece takes the light: as a ball, as something round standing up, from the top down, or not at all. */
type Lit = "ball" | "tube" | "down" | "flat";
function shade(color: string, lit: Lit): string | undefined {
  const hi = mix(color, "#ffffff", 0.55);
  const lo = mix(color, "#000000", 0.45);
  if (lit === "ball") return `radial-gradient(circle at 34% 28%, ${mix(color, "#ffffff", 0.85)} 0%, ${mix(color, "#ffffff", 0.3)} 20%, ${color} 50%, ${lo} 100%)`;
  if (lit === "tube") return `linear-gradient(96deg, ${mix(color, "#000000", 0.1)} 0%, ${hi} 24%, ${color} 52%, ${lo} 100%)`;
  if (lit === "down") return `linear-gradient(172deg, ${hi} 0%, ${color} 42%, ${mix(color, "#000000", 0.32)} 100%)`;
  return undefined;
}

interface BitProps {
  /** Its middle, its size and how round its corners are, in shares of an eye's height. */
  x: number;
  y: number;
  w: number;
  h: number;
  r?: number;
  color?: string;
  lit?: Lit;
  /** Turned, and leaned (degrees). */
  turn?: number;
  skew?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

/** One piece of a look. */
function Bit({ x, y, w, h, r = 0, color, lit = "flat", turn, skew, style, children }: BitProps) {
  const { s, ink } = useKit();
  const at: ViewStyle = { position: "absolute", left: (x - w / 2) * s, top: (y - h / 2) * s, width: w * s, height: h * s, borderRadius: r * s };
  const fill: ViewStyle = !color ? {} : ink ? { backgroundColor: ink } : { backgroundColor: color, backgroundImage: shade(color, lit) };
  const move = turn || skew ? { transform: [...(turn ? [{ rotate: `${turn}deg` }] : []), ...(skew ? [{ skewX: `${skew}deg` }] : [])] } : null;
  return <View style={[at, fill, move, style]}>{children}</View>;
}

/** A piece that moves: the same, with an animated style. */
function Mover({ x, y, w, h, style, children }: Pick<BitProps, "x" | "y" | "w" | "h" | "children"> & { style?: Animated.WithAnimatedValue<StyleProp<ViewStyle>> }) {
  const { s } = useKit();
  return <Animated.View style={[{ position: "absolute", left: (x - w / 2) * s, top: (y - h / 2) * s, width: w * s, height: h * s }, style]}>{children}</Animated.View>;
}

/** Its outline in another color, unless it's only a shape. */
function useEdge() {
  const { s, ink } = useKit();
  return (width: number, color: string): ViewStyle => ({ borderWidth: Math.max(0.75, width * s), borderColor: ink ?? color });
}

/** Something pointed: a square stood on its corner, stretched to `h`, its lower half hidden. */
function Point({ x, base, w, h, color, right, children }: { x: number; base: number; w: number; h: number; color: string; /** The color of its right side, turned from the light. */ right?: string; children?: ReactNode }) {
  const { s, ink } = useKit();
  const side = (w / Math.SQRT2) * s;
  const dark = right ?? mix(color, "#000000", 0.3);
  return (
    <View style={{ position: "absolute", left: (x - w / 2) * s, top: (base - h) * s, width: w * s, height: h * s, overflow: "hidden" }}>
      <View
        style={{
          position: "absolute",
          left: (w * s - side) / 2,
          top: h * s - side / 2,
          width: side,
          height: side,
          overflow: "hidden",
          backgroundColor: ink ?? color,
          backgroundImage: ink ? undefined : `linear-gradient(45deg, ${mix(color, "#ffffff", 0.35)} 0%, ${color} 49%, ${dark} 51%, ${mix(dark, "#000000", 0.2)} 100%)`,
          transform: [{ scaleY: (2 * h) / w }, { rotate: "45deg" }],
        }}
      >
        {ink ? null : children}
      </View>
    </View>
  );
}

/** A line with some body to it, smoothly through the points in `at`, `from` thick at its start and `to` at its end: short rounded lengths, each ending where the next begins. */
function Curve({ at, from, to = from, color, n = 10 }: { at: readonly (readonly [number, number])[]; from: number; to?: number; color: string; n?: number }) {
  const lengths = useMemo(() => {
    const on = Array.from({ length: n + 1 }, (_, i) => {
      const u = (i / n) * (at.length - 1);
      const k = Math.min(at.length - 2, Math.floor(u));
      const f = u - k;
      const [a, b, c, d] = [at[Math.max(0, k - 1)]!, at[k]!, at[k + 1]!, at[Math.min(at.length - 1, k + 2)]!];
      // Through every point (Catmull-Rom).
      const through = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f * f * f);
      return [through(0), through(1)] as const;
    });
    return on.slice(1).map((b, i) => {
      const a = on[i]!;
      const h = from + ((to - from) * (i + 0.5)) / n;
      return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, w: Math.hypot(b[0] - a[0], b[1] - a[1]) + h, h, r: h / 2, turn: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI };
    });
  }, [at, from, to, n]);
  return lengths.map((l, i) => <Bit key={i} {...l} color={color} />);
}

/** A round bright spot: the light on something glossy. */
const Shine = ({ x, y, w, h, turn = -30, alpha = 0.75 }: { x: number; y: number; w: number; h: number; turn?: number; alpha?: number }) => {
  const { ink } = useKit();
  return ink ? null : <Bit x={x} y={y} w={w} h={h} r={h} turn={turn} style={{ backgroundColor: withAlpha("#ffffff", alpha) }} />;
};

// ---------------------------------------------------------------- one for each trick

/** Yesterday's Paper: a hat folded out of the news. */
function Paper() {
  const { s, ink } = useKit();
  const page = "#f1ead8";
  const line = (x: number, y: number, w: number, turn = 0) => <Bit key={`${x}${y}`} x={x} y={y} w={w} h={0.035} r={0.02} turn={turn} style={{ backgroundColor: withAlpha("#3f3a30", 0.55) }} />;
  return (
    <>
      <Point x={MID} base={0.08} w={1.3} h={0.72} color={page} right="#d8ceb4" />
      {ink ? null : (
        <>
          {/* (Taller than its word's line: an iPhone leaves out a line there isn't room for.) */}
          <Bit x={MID} y={-0.17} w={0.7} h={0.3} style={{ alignItems: "center", justifyContent: "center" }}>
            <Text allowFontScaling={false} numberOfLines={1} style={{ width: 0.7 * s, textAlign: "center", fontSize: 0.2 * s, lineHeight: 0.24 * s, fontWeight: "900", color: "#26221a", letterSpacing: 0.01 * s }}>
              NEWS
            </Text>
          </Bit>
          {[line(MID, -0.33, 0.3), line(MID, -0.42, 0.16)]}
        </>
      )}
      {/* The turned-up brim, folded at the front. */}
      <Bit x={0.48} y={0.09} w={0.84} h={0.25} r={0.02} color={mix(page, "#ffffff", 0.35)} lit="down" style={{ transform: [{ skewY: "9deg" }] }} />
      <Bit x={1.28} y={0.09} w={0.84} h={0.25} r={0.02} color="#e2d8bf" lit="down" style={{ transform: [{ skewY: "-9deg" }] }} />
      {ink ? null : [line(0.44, 0.02, 0.56, 9), line(0.44, 0.09, 0.56, 9), line(0.38, 0.15, 0.42, 9), line(1.32, 0.02, 0.56, -9), line(1.32, 0.09, 0.56, -9), line(1.38, 0.15, 0.42, -9)]}
    </>
  );
}

/** 3D Specs: the cardboard kind, one lens red and one blue. */
function Specs() {
  const { s, ink } = useKit();
  const lens = (x: number, color: string) => (
    <Bit x={x} y={0.5} w={0.96} h={0.86} r={0.13} style={{ borderWidth: 0.12 * s, borderColor: ink ?? "#f8fafc", backgroundColor: ink ? withAlpha(ink, 0.6) : withAlpha(color, 0.62), overflow: "hidden" }}>
      {ink ? null : <View style={{ position: "absolute", left: -0.1 * s, top: 0.02 * s, width: 0.5 * s, height: 0.16 * s, backgroundColor: withAlpha("#ffffff", 0.32), transform: [{ rotate: "-38deg" }] }} />}
    </Bit>
  );
  return (
    <>
      {/* Its arms, and the card's thickness under it. */}
      <Bit x={-0.03} y={0.36} w={0.14} h={0.13} r={0.03} color="#94a3b8" />
      <Bit x={1.79} y={0.36} w={0.14} h={0.13} r={0.03} color="#64748b" />
      <Bit x={0.5} y={0.55} w={0.96} h={0.86} r={0.13} style={{ borderWidth: 0.12 * s, borderColor: ink ?? "#7c8aa0" }} />
      <Bit x={1.29} y={0.55} w={0.96} h={0.86} r={0.13} style={{ borderWidth: 0.12 * s, borderColor: ink ?? "#64748b" }} />
      {lens(0.47, "#ef233c")}
      {lens(1.29, "#00b4d8")}
    </>
  );
}

/** One Eye Too Many: a third eye, looking where the others look and blinking when it likes. */
function Third() {
  const { s, ink, still, gaze, oo } = useKit();
  const lid = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (still) return;
    const to = (toValue: number, duration: number) => Animated.timing(lid, { toValue, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([Animated.delay(1300), to(0.06, 90), to(1, 160), Animated.delay(2100), to(0.06, 90), to(1, 130), to(0.06, 90), to(1, 160)]));
    loop.start();
    return () => loop.stop();
  }, [lid, still]);
  const size = 0.76;
  const face = mix(oo, "#ffffff", 0.25);
  return (
    <Mover x={MID} y={-0.25} w={size} h={size} style={{ transform: [{ scaleY: lid }] }}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: s, backgroundColor: ink ?? withAlpha("#041016", 0.85), boxShadow: ink ? undefined : `0px 0px ${Math.round(s * 0.4)}px ${withAlpha(oo, 0.45)}` }]} />
      {ink ? null : (
        <>
          <View style={[StyleSheet.absoluteFill, { top: 0.07 * s, bottom: -0.07 * s, left: 0.035 * s, right: -0.035 * s, borderRadius: s, borderWidth: 0.12 * s, borderColor: mix(oo, "#000000", 0.62) }]} />
          <View style={[StyleSheet.absoluteFill, { borderRadius: s, borderWidth: 0.12 * s, borderColor: face }]} />
          <View style={styles.center}>
            <Animated.View style={[{ width: 0.21 * s, height: 0.21 * s, borderRadius: s, backgroundColor: "#f0fdfa", boxShadow: `0px 0px ${Math.round(s * 0.18)}px ${withAlpha(oo, 0.95)}` }, gaze]} />
          </View>
        </>
      )}
    </Mover>
  );
}

/** The Honker: a clown's nose. It honks now and then. */
function Nose() {
  const { still } = useKit();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(1700),
        Animated.timing(v, { toValue: -1, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.spring(v, { toValue: 0, friction: 3, tension: 190, useNativeDriver: true }),
        Animated.delay(1500),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v, still]);
  return (
    <Mover x={MID} y={0.72} w={0.5} h={0.5} style={{ transform: [{ scaleX: v.interpolate({ inputRange: [-1, 1], outputRange: [1.2, 0.8] }) }, { scaleY: v.interpolate({ inputRange: [-1, 1], outputRange: [0.74, 1.26] }) }] }}>
      <Bit x={0.25} y={0.25} w={0.5} h={0.5} r={0.25} color="#ef233c" lit="ball" />
      <Shine x={0.16} y={0.13} w={0.15} h={0.085} />
    </Mover>
  );
}

/** Half the Picture: an eye patch, and it says so. */
function Patch() {
  const { s, ink } = useKit();
  const leather = "#262f45";
  const strap = (x: number, y: number, w: number, turn: number) => <Bit x={x} y={y} w={w} h={0.1} r={0.02} turn={turn} color={ink ? leather : "#56648a"} lit="down" />;
  return (
    <>
      {/* Its strap goes over the other eye's rim, and around the back. */}
      {strap(1.13, 0.105, 0.72, -14)}
      {strap(0.09, 0.3, 0.18, -28)}
      <Bit x={LEFT} y={0.54} w={0.86} h={0.82} color={leather} style={[{ borderTopLeftRadius: 0.16 * s, borderTopRightRadius: 0.16 * s, borderBottomLeftRadius: 0.44 * s, borderBottomRightRadius: 0.44 * s, borderWidth: 0.045 * s, borderColor: ink ?? "#8391b3", alignItems: "center", justifyContent: "center" }, ink ? null : { backgroundImage: "linear-gradient(160deg, #56648a 0%, #2b3550 40%, #151b2c 100%)" }]}>
        {ink ? null : (
          <Text allowFontScaling={false} style={{ color: "#f1f5f9", fontSize: 0.42 * s, lineHeight: 0.52 * s, fontWeight: "900", marginTop: -0.05 * s }}>
            ½
          </Text>
        )}
      </Bit>
    </>
  );
}

/** The Bean Counter: a beanie with a propeller that never stops. */
function Beanie() {
  const { s, ink, still } = useKit();
  const turn = useTurn(still, 1500);
  const round = useMemo(() => {
    const inputRange = Array.from({ length: 25 }, (_, i) => i / 24);
    return turn.interpolate({ inputRange, outputRange: inputRange.map((t) => 0.16 + 0.84 * Math.abs(Math.cos(t * Math.PI * 2))) });
  }, [turn]);
  const slice = (w: number, color: string) => <View key={w} style={{ position: "absolute", left: (0.6 - w / 2) * s, top: 0, width: w * s, height: 1.24 * s, borderRadius: s, backgroundColor: color }} />;
  return (
    <>
      <Bit x={MID} y={-0.13} w={1.2} h={0.6} color="#3b82f6" style={{ borderTopLeftRadius: 0.6 * s, borderTopRightRadius: 0.6 * s, overflow: "hidden" }}>
        {ink ? null : (
          <>
            {slice(1.2, "#3b82f6")}
            {slice(0.94, "#fbbf24")}
            {slice(0.56, "#ef4444")}
            <View style={[StyleSheet.absoluteFill, { backgroundImage: `radial-gradient(circle at 32% 26%, ${withAlpha("#ffffff", 0.6)} 0%, ${withAlpha("#ffffff", 0)} 42%, ${withAlpha("#000000", 0.45)} 100%)` }]} />
          </>
        )}
      </Bit>
      <Bit x={MID} y={0.15} w={1.32} h={0.15} r={0.075} color="#22c55e" lit="down" />
      <Bit x={MID} y={-0.5} w={0.05} h={0.18} color="#cbd5e1" />
      <Mover x={MID} y={-0.6} w={1} h={0.17} style={{ transform: [{ scaleX: round }] }}>
        <Bit x={0.26} y={0.085} w={0.5} h={0.15} r={0.075} color="#f43f5e" lit="down" turn={5} />
        <Bit x={0.74} y={0.085} w={0.5} h={0.15} r={0.075} color="#38bdf8" lit="down" turn={5} />
      </Mover>
      <Bit x={MID} y={-0.6} w={0.13} h={0.13} r={0.065} color={GOLD} lit="ball" />
    </>
  );
}

/** Half of the mustache: a quotation mark on its side, its tail curling up. */
const QUOTE = [
  [0.15, 0.93],
  [0.34, 1.02],
  [0.56, 1.03],
  [0.77, 0.92],
  [0.86, 0.76],
  [0.8, 0.64],
  [0.7, 0.67],
] as const;
const QUOTES = ([-1, 1] as const).map((side) => ({ line: QUOTE.map(([x, y]) => [MID + side * x, y] as const), light: QUOTE.slice(1, 5).map(([x, y]) => [MID + side * x - 0.015, y - 0.055] as const) }));

/** Curly Quotes: a mustache made of quotation marks. */
function Stache() {
  const { ink } = useKit();
  const ginger = "#c2622d";
  return QUOTES.map(({ line, light }, i) => (
    <View key={i} style={StyleSheet.absoluteFill}>
      <Curve at={line} from={0.32} to={0.045} color={mix(ginger, "#000000", 0.28)} n={18} />
      {ink ? null : <Curve at={light} from={0.13} to={0.05} color={ginger} n={8} />}
      <Bit x={line[0]![0]} y={line[0]![1]} w={0.32} h={0.32} r={0.16} color={ginger} lit="ball" />
    </View>
  ));
}

/** All Made Up, on its eyes: long lashes and painted lids. */
function LashesOn() {
  const { s, ink } = useKit();
  const lash = (cx: number, deg: number, long: number) => {
    const a = (deg * Math.PI) / 180;
    const d = 0.47 + long / 2;
    return <Bit key={`${cx}${deg}`} x={cx + Math.sin(a) * d} y={0.5 - Math.cos(a) * d} w={0.075} h={long} r={0.04} turn={deg} color="#f0abfc" lit="down" />;
  };
  return (
    <>
      {[-64, -42, -20, 2].map((d, i) => lash(LEFT, d, 0.24 + (i === 1 ? 0.05 : 0)))}
      {[64, 42, 20, -2].map((d, i) => lash(RIGHT, d, 0.24 + (i === 1 ? 0.05 : 0)))}
      {[LEFT, RIGHT].map((x) => (
        <Bit key={x} x={x} y={0.5} w={0.7} h={0.7} r={0.35} style={{ overflow: "hidden" }}>
          <View style={{ position: "absolute", left: 0, right: 0, top: 0, height: 0.27 * s, backgroundColor: ink ?? "#c084fc", backgroundImage: ink ? undefined : "linear-gradient(180deg, #e9d5ff 0%, #a855f7 100%)" }} />
        </Bit>
      ))}
    </>
  );
}
/** And in front of them: rosy cheeks, and lipstick. */
function LashesFront() {
  const { s, ink } = useKit();
  const lip = (x: number, y: number, w: number, h: number) => <Bit x={x} y={y} w={w} h={h} r={h / 2} color="#e11d48" lit="down" />;
  return (
    <>
      {ink ? null : [0.13, 1.63].map((x) => <Bit key={x} x={x} y={0.92} w={0.46} h={0.46} r={0.23} style={{ backgroundImage: "radial-gradient(circle at 50% 50%, rgba(251, 113, 133, 0.95) 0%, rgba(251, 113, 133, 0.5) 45%, rgba(251, 113, 133, 0) 72%)" }} />)}
      {lip(MID - 0.09, 0.93, 0.2, 0.11)}
      {lip(MID + 0.09, 0.93, 0.2, 0.11)}
      <Bit x={MID} y={0.99} w={0.32} h={0.13} color="#e11d48" lit="down" style={{ borderBottomLeftRadius: 0.13 * s, borderBottomRightRadius: 0.13 * s }} />
      <Shine x={MID - 0.03} y={1.0} w={0.1} h={0.03} turn={0} alpha={0.6} />
    </>
  );
}

/** The Tall Tale: a top hat that grows as it's told, and shrinks when nobody's looking. */
function Tall() {
  const { s, ink, still } = useKit();
  const grow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(grow, { toValue: 1, duration: 5200, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.delay(500),
        Animated.spring(grow, { toValue: 0, friction: 4, tension: 60, useNativeDriver: true }),
        Animated.delay(700),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [grow, still]);
  const felt = "#6d43d6";
  // Tall enough at rest, and a quarter taller at its tallest: it grows from its brim, so it moves up by half of what it gains.
  const tall = 0.98;
  const more = 0.27;
  return (
    <>
      <Mover x={MID} y={0.06 - tall / 2} w={1} h={tall} style={{ transform: [{ translateY: grow.interpolate({ inputRange: [0, 1], outputRange: [0, (-tall * more * s) / 2] }) }, { scaleY: grow.interpolate({ inputRange: [0, 1], outputRange: [1, 1 + more] }) }] }}>
        {/* Three lengths of it, none quite in line with the next. */}
        <Bit x={0.5} y={0.83} w={0.84} h={0.34} color={felt} lit="tube" />
        <Bit x={0.52} y={0.52} w={0.84} h={0.36} color={felt} lit="tube" skew={-5} />
        <Bit x={0.52} y={0.22} w={0.88} h={0.36} color={felt} lit="tube" skew={6} style={{ borderTopLeftRadius: 0.05 * s, borderTopRightRadius: 0.05 * s }} />
        <Bit x={0.5} y={0.87} w={0.86} h={0.19} color="#f43f5e" lit="tube" />
        {ink ? null : <Bit x={0.54} y={0.06} w={0.88} h={0.12} r={0.06} style={{ backgroundColor: mix(felt, "#ffffff", 0.38) }} />}
      </Mover>
      <Bit x={MID} y={0.1} w={1.5} h={0.19} r={0.095} color={felt} lit="down" />
    </>
  );
}

const HOOK = [
  [0.01, 0.5],
  [0.01, 0.6],
  [-0.06, 0.67],
  [-0.13, 0.62],
  [-0.13, 0.55],
] as const;

/** Gone Phishing: a fishing hat, and what's on the hook. */
function Bait() {
  const { s, ink, still } = useKit();
  const sway = useFloat(still, 2300);
  const cloth = "#a3b18a";
  return (
    <>
      <Bit x={MID} y={-0.16} w={0.98} h={0.5} color={cloth} lit="tube" style={{ borderTopLeftRadius: 0.24 * s, borderTopRightRadius: 0.24 * s }} />
      <Bit x={MID} y={0.02} w={1.0} h={0.12} color="#588157" lit="tube" />
      {/* The brim, sloping down on both sides. */}
      <Bit x={0.5} y={0.12} w={0.86} h={0.17} color={cloth} lit="down" style={{ transform: [{ skewY: "-11deg" }], borderTopLeftRadius: 0.1 * s, borderBottomLeftRadius: 0.05 * s }} />
      <Bit x={1.26} y={0.12} w={0.86} h={0.17} color={mix(cloth, "#000000", 0.16)} lit="down" style={{ transform: [{ skewY: "11deg" }], borderTopRightRadius: 0.1 * s, borderBottomRightRadius: 0.05 * s }} />
      {/* A float stuck in the band. */}
      <Bit x={0.62} y={-0.05} w={0.17} h={0.17} r={0.085} color="#f8fafc" style={{ overflow: "hidden" }}>
        {ink ? null : <View style={{ height: 0.085 * s, backgroundColor: "#ef233c" }} />}
      </Bit>
      <Bit x={0.62} y={-0.17} w={0.03} h={0.1} color="#ef233c" />
      {/* The line, the hook, and a coin that's too good to be true. */}
      <Mover x={1.66} y={0.2} w={0.02} h={0.02} style={{ transform: [{ rotate: sway.interpolate({ inputRange: [0, 1], outputRange: ["-9deg", "9deg"] }) }] }}>
        <Bit x={0.01} y={0.25} w={0.022} h={0.5} color="#e2e8f0" />
        <Curve at={HOOK} from={0.036} color="#e2e8f0" n={8} />
        <Bit x={-0.02} y={0.82} w={0.36} h={0.36} r={0.18} color={GOLD} lit="ball" style={[ink ? null : { boxShadow: `0px 0px ${Math.round(0.2 * s)}px ${withAlpha(GOLD, 0.7)}` }, { alignItems: "center", justifyContent: "center" }]}>
          {ink ? null : (
            <Text allowFontScaling={false} style={{ fontSize: 0.25 * s, lineHeight: 0.31 * s, fontWeight: "900", color: "#7c4a03" }}>
              $
            </Text>
          )}
        </Bit>
      </Mover>
    </>
  );
}

// ---------------------------------------------------------------- for feats, and the season

/** First Wings: a pilot's cap. */
function Cap() {
  const { s, ink } = useKit();
  const wing = (side: -1 | 1) => [0.17, 0.13, 0.09].map((w, i) => <Bit key={`${side}${i}`} x={MID + side * (0.1 + w / 2)} y={-0.055 + i * 0.045} w={w} h={0.036} r={0.018} color={GOLD} lit="down" />);
  return (
    <>
      <Bit x={MID} y={-0.15} w={1.4} h={0.44} color="#e8eef9" lit="down" style={{ borderTopLeftRadius: 0.3 * s, borderTopRightRadius: 0.3 * s, borderBottomLeftRadius: 0.2 * s, borderBottomRightRadius: 0.2 * s }} />
      <Bit x={MID} y={0.05} w={1.1} h={0.2} color="#2b4a8f" lit="tube" />
      {/* The visor, shiny. */}
      <Bit x={MID} y={0.19} w={1.12} h={0.17} color="#111a30" lit="down" style={[{ borderTopLeftRadius: 0.04 * s, borderTopRightRadius: 0.04 * s, borderBottomLeftRadius: 0.16 * s, borderBottomRightRadius: 0.16 * s }, ink ? null : { borderWidth: 0.75, borderColor: "#5b719f" }]} />
      <Shine x={0.62} y={0.16} w={0.3} h={0.035} turn={-3} alpha={0.55} />
      {ink ? null : (
        <>
          {wing(-1)}
          {wing(1)}
          <Bit x={MID} y={-0.03} w={0.17} h={0.17} r={0.085} color={GOLD} lit="ball" />
        </>
      )}
    </>
  );
}

const EYEBROW = [
  [0.98, -0.1],
  [1.2, -0.19],
  [1.42, -0.18],
  [1.62, -0.05],
] as const;

/** On the Dot: a monocle on its chain, and one eyebrow up. */
function Monocle() {
  const { s, ink } = useKit();
  const edge = useEdge();
  const chain = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return { x: 1.76 - 0.26 * t * t, y: 0.76 + 0.62 * t - 0.14 * Math.sin(t * Math.PI) * -1 };
  });
  return (
    <>
      {chain.map((c, i) => (
        <Bit key={i} x={c.x} y={c.y} w={0.065} h={0.065} r={0.033} color={GOLD} lit="ball" />
      ))}
      <Bit x={RIGHT} y={0.5} w={1.12} h={1.12} r={0.56} style={[edge(0.085, GOLD), ink ? { backgroundColor: withAlpha(ink, 0.4) } : { backgroundImage: "linear-gradient(135deg, rgba(255, 255, 255, 0.36) 0%, rgba(255, 255, 255, 0.04) 38%, rgba(255, 255, 255, 0) 62%, rgba(255, 255, 255, 0.18) 100%)", boxShadow: `0px 0px ${Math.round(0.18 * s)}px ${withAlpha(GOLD, 0.45)}` }]} />
      <Curve at={EYEBROW} from={0.14} to={0.06} color="#e2e8f0" n={10} />
      {/* A bow tie, since it's dressing up. */}
      <Bit x={MID - 0.17} y={1.1} w={0.3} h={0.24} r={0.05} turn={12} color="#f43f5e" lit="down" />
      <Bit x={MID + 0.17} y={1.1} w={0.3} h={0.24} r={0.05} turn={-12} color="#f43f5e" lit="down" />
      <Bit x={MID} y={1.1} w={0.13} h={0.16} r={0.05} color="#be123c" lit="ball" />
    </>
  );
}

/** Hot Streak: on fire, and enjoying it. */
function Flames() {
  const { s, ink, still } = useKit();
  const a = useFloat(still, 460);
  const b = useFloat(still, 610, 130);
  const c = useFloat(still, 380, 260);
  const tongue = (key: string, x: number, w: number, h: number, color: string, v: Animated.Value, k = 0.14) => (
    // It flickers from its foot, which stays where it is.
    <Mover key={key} x={x} y={0.3 - h / 2} w={w} h={h} style={{ transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [(h * k * s) / 2, (-h * k * s) / 2] }) }, { scaleY: v.interpolate({ inputRange: [0, 1], outputRange: [1 - k, 1 + k] }) }] }}>
      <View style={{ position: "absolute", left: 0, top: ((h - w) / 2) * s, width: w * s, height: w * s, borderRadius: (w / 2) * s, borderTopLeftRadius: 0, backgroundColor: ink ?? color, transform: [{ scaleY: h / w / 1.12 }, { rotate: "45deg" }, { scale: 0.84 }], boxShadow: ink ? undefined : `0px 0px ${Math.round(0.22 * s)}px ${withAlpha(color, 0.6)}` }} />
    </Mover>
  );
  return (
    <>
      {tongue("a", 0.24, 0.5, 0.62, "#ea580c", b)}
      {tongue("b", 1.52, 0.5, 0.62, "#ea580c", a)}
      {tongue("c", 0.56, 0.6, 0.88, "#f97316", a)}
      {tongue("d", 1.2, 0.6, 0.88, "#f97316", c)}
      {tongue("e", MID, 0.68, 1.1, "#fb923c", b)}
      {ink ? null : (
        <>
          {tongue("f", 0.58, 0.34, 0.56, "#fbbf24", c)}
          {tongue("g", 1.18, 0.34, 0.56, "#fbbf24", b)}
          {tongue("h", MID, 0.44, 0.76, "#fde047", a, 0.18)}
          {tongue("i", MID, 0.26, 0.48, "#fffbeb", c, 0.2)}
        </>
      )}
    </>
  );
}

/** Nothing Gets By: a crown. */
function Crown() {
  const { ink } = useKit();
  const gold = "#f5b82e";
  const tips = [
    [0.4, 0.42],
    [0.64, 0.5],
    [MID, 0.62],
    [1.12, 0.5],
    [1.36, 0.42],
  ] as const;
  return (
    <>
      {tips.map(([x, h]) => (
        <Point key={x} x={x} base={0.08} w={0.32} h={h} color={gold} />
      ))}
      {tips.map(([x, h], i) => (
        <Bit key={x} x={x} y={0.08 - h} w={0.13} h={0.13} r={0.065} color={i % 2 ? "#7dd3fc" : "#fb7185"} lit="ball" />
      ))}
      <Bit x={MID} y={0.05} w={1.2} h={0.24} r={0.05} color={gold} lit="tube" />
      {ink ? null : (
        <>
          <Bit x={MID} y={-0.05} w={1.2} h={0.03} style={{ backgroundColor: withAlpha("#ffffff", 0.55) }} />
          <Bit x={MID} y={0.05} w={0.14} h={0.14} r={0.03} turn={45} color="#34d399" lit="ball" />
          <Bit x={0.56} y={0.05} w={0.11} h={0.11} r={0.055} color="#fb7185" lit="ball" />
          <Bit x={1.2} y={0.05} w={0.11} h={0.11} r={0.055} color="#7dd3fc" lit="ball" />
        </>
      )}
    </>
  );
}

/** The path of the moon around Oo: how wide, how flat it's seen, and how far it leans (degrees). */
const ORBIT = { r: 1.22, flat: 0.3, lean: -13 };

/** Grand Tour: rings like Saturn's, around behind it and in front. `near`: the half of them on your side. */
function Rings({ near }: { near: boolean }) {
  const { s, ink } = useKit();
  const flat = 0.27;
  const band = (r: number, width: number, color: string) => {
    const R = r * s;
    return (
      <View key={r} style={{ position: "absolute", left: -R - 2, width: R * 2 + 4, top: near ? 0 : -R * flat - 2, height: R * flat + 2, overflow: "hidden" }}>
        <View style={{ position: "absolute", left: 2, top: near ? -R : -R + R * flat + 2, width: R * 2, height: R * 2, borderRadius: R, borderWidth: Math.max(1, width * s), borderColor: ink ?? color, transform: [{ scaleY: flat }] }} />
      </View>
    );
  };
  return (
    <View style={{ position: "absolute", left: MID * s, top: 0.55 * s, width: 0, height: 0, transform: [{ rotate: "-12deg" }] }}>
      {band(1.36, 0.04, withAlpha("#ffe9b8", near ? 1 : 0.55))}
      {band(1.29, 0.13, withAlpha("#e0a94a", near ? 0.95 : 0.5))}
      {band(1.13, 0.07, withAlpha("#ffdf9a", near ? 0.95 : 0.5))}
    </View>
  );
}

/** In Orbit: a moon of its own, passing behind it and in front again. `near`: the half of it on your side. */
function Moon({ near }: { near: boolean }) {
  const { s, ink, still } = useKit();
  const turn = useTurn(still, 7000);
  const R = ORBIT.r * s;
  const at = useMemo(() => {
    const inputRange = Array.from({ length: 49 }, (_, i) => i / 48);
    // It starts at the front right, so it's there to see while nothing moves.
    const of = (f: (a: number) => number) => turn.interpolate({ inputRange, outputRange: inputRange.map((t) => f(t * Math.PI * 2 + 0.7)) });
    const here = (a: number) => (Math.sin(a) >= 0 === near ? 1 : 0);
    return {
      opacity: of(here),
      transform: [{ translateX: of((a) => Math.cos(a) * R) }, { translateY: of((a) => Math.sin(a) * R * ORBIT.flat) }, { scale: of((a) => 1 + 0.24 * Math.sin(a)) }],
    };
  }, [turn, R, near]);
  const size = 0.4 * s;
  const gray = "#cbd5e1";
  return (
    <View style={{ position: "absolute", left: MID * s, top: 0.5 * s, width: 0, height: 0, transform: [{ rotate: `${ORBIT.lean}deg` }] }}>
      {/* Its path: this half of it. */}
      <View style={{ position: "absolute", left: -R - 2, width: R * 2 + 4, top: near ? 0 : -R * ORBIT.flat - 2, height: R * ORBIT.flat + 2, overflow: "hidden" }}>
        <View style={{ position: "absolute", left: 2, top: near ? -R : -R + R * ORBIT.flat + 2, width: R * 2, height: R * 2, borderRadius: R, borderWidth: 2, borderColor: ink ?? withAlpha("#a5b4fc", near ? 0.6 : 0.32), transform: [{ scaleY: ORBIT.flat }] }} />
      </View>
      <Animated.View style={[{ position: "absolute", left: -size / 2, top: -size / 2, width: size, height: size, borderRadius: size / 2, backgroundColor: ink ?? gray, backgroundImage: ink ? undefined : shade(gray, "ball"), boxShadow: ink ? undefined : `0px 0px ${Math.round(0.24 * s)}px ${withAlpha("#c7d2fe", 0.7)}` }, at]}>
        {ink ? null : (
          <>
            <View style={{ position: "absolute", left: size * 0.5, top: size * 0.24, width: size * 0.24, height: size * 0.22, borderRadius: size, backgroundColor: withAlpha("#64748b", 0.5) }} />
            <View style={{ position: "absolute", left: size * 0.26, top: size * 0.56, width: size * 0.3, height: size * 0.26, borderRadius: size, backgroundColor: withAlpha("#64748b", 0.45) }} />
          </>
        )}
      </Animated.View>
    </View>
  );
}

/** Deep Space: an astronaut's helmet. Behind Oo, what's inside it. */
function HelmetBack() {
  const { ink } = useKit();
  return <Bit x={MID} y={0.42} w={2.24} h={1.62} r={0.78} style={{ backgroundColor: ink ? withAlpha(ink, 0.55) : withAlpha("#0b1630", 0.72) }} />;
}
/** And in front: the glass, its collar, and a light that blinks. */
function HelmetFront() {
  const { s, ink, still } = useKit();
  const edge = useEdge();
  const blink = useFloat(still, 900);
  return (
    <>
      <Bit x={1.72} y={-0.5} w={0.05} h={0.3} turn={14} color="#cbd5e1" />
      <Mover x={1.76} y={-0.66} w={0.16} h={0.16} style={{ opacity: ink ? 1 : blink.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }) }}>
        <Bit x={0.08} y={0.08} w={0.16} h={0.16} r={0.08} color="#ef4444" lit="ball" style={ink ? null : { boxShadow: `0px 0px ${Math.round(0.24 * s)}px ${withAlpha("#ef4444", 0.95)}` }} />
      </Mover>
      <Bit x={MID} y={0.42} w={2.24} h={1.62} r={0.78} style={[edge(0.075, "#e2e8f0"), ink ? null : { backgroundImage: "linear-gradient(140deg, rgba(255, 255, 255, 0.3) 0%, rgba(186, 230, 253, 0.1) 30%, rgba(186, 230, 253, 0) 58%, rgba(186, 230, 253, 0.16) 100%)", boxShadow: "inset 0px 0px 10px rgba(186, 230, 253, 0.35), 0px 0px 12px rgba(186, 230, 253, 0.3)" }]} />
      <Shine x={0.24} y={-0.05} w={0.36} h={0.13} turn={-46} alpha={0.55} />
      <Bit x={MID} y={1.24} w={1.36} h={0.22} r={0.09} color="#e2e8f0" lit="tube" />
      <Bit x={MID} y={1.24} w={1.36} h={0.055} color="#f97316" lit="tube" />
    </>
  );
}

/** Case Closed: a detective's hat, and a magnifying glass (which makes the eye under it bigger: Oo.tsx). */
function Sleuth() {
  const { s, ink } = useKit();
  const edge = useEdge();
  const tweed = "#a97c50";
  return (
    <>
      <Bit x={0.68} y={-0.3} w={0.56} h={0.44} r={0.2} color={tweed} lit="tube" turn={-7} />
      <Bit x={1.08} y={-0.3} w={0.56} h={0.44} r={0.2} color={mix(tweed, "#000000", 0.1)} lit="tube" turn={7} />
      <Bit x={MID} y={-0.12} w={0.98} h={0.36} color={tweed} lit="tube" />
      <Bit x={MID} y={-0.0} w={1.0} h={0.15} color="#3f2a1a" lit="tube" />
      <Bit x={MID} y={0.11} w={1.76} h={0.16} r={0.08} color={tweed} lit="down" turn={-3} />
      {/* The magnifying glass. */}
      <Bit x={1.79} y={1.05} w={0.17} h={0.56} r={0.08} turn={-44} color="#7c4a21" lit="tube" />
      <Bit x={RIGHT} y={0.53} w={1.2} h={1.2} r={0.6} style={[edge(0.1, "#e8c264"), ink ? { backgroundColor: withAlpha(ink, 0.4) } : { backgroundImage: "linear-gradient(135deg, rgba(224, 242, 254, 0.42) 0%, rgba(224, 242, 254, 0.08) 40%, rgba(224, 242, 254, 0.02) 64%, rgba(224, 242, 254, 0.22) 100%)", boxShadow: `0px 0px ${Math.round(0.16 * s)}px ${withAlpha("#e8c264", 0.4)}` }]} />
    </>
  );
}

/** The end of the Santa hat, folded over to the right, from where it bends; and the light along it. */
const TIP = [
  [0, 0],
  [0.22, -0.03],
  [0.44, 0.05],
  [0.56, 0.22],
] as const;
const TIP_LIGHT = [
  [-0.02, -0.12],
  [0.22, -0.145],
  [0.42, -0.07],
] as const;

/** Checking It Twice: a Santa hat, its end swinging. */
function Santa() {
  const { s, ink, still } = useKit();
  const sway = useFloat(still, 3000);
  const red = "#dc2626";
  return (
    <>
      <Bit x={0.84} y={-0.16} w={1.12} h={0.62} color={red} style={[{ borderTopLeftRadius: 0.58 * s, borderTopRightRadius: 0.5 * s }, ink ? null : { backgroundImage: "linear-gradient(100deg, #b91c1c 0%, #f87171 22%, #dc2626 46%, #a31515 100%)" }]} />
      <Bit x={MID} y={0.09} w={1.42} h={0.25} r={0.125} color="#f1f5f9" lit="down" />
      {[0.32, 0.6, 0.88, 1.16, 1.44].map((x, i) => (
        <Bit key={x} x={x} y={0.09 + (i % 2 ? 0.012 : -0.012)} w={0.32} h={0.29} r={0.145} color="#f8fafc" lit="down" />
      ))}
      {/* The end of it, folded over in front. */}
      <Mover x={1.04} y={-0.27} w={0.02} h={0.02} style={{ transform: [{ rotate: sway.interpolate({ inputRange: [0, 1], outputRange: ["-6deg", "7deg"] }) }] }}>
        <Curve at={TIP} from={0.38} to={0.2} color={red} n={14} />
        {ink ? null : <Curve at={TIP_LIGHT} from={0.07} to={0.04} color="#f87171" n={8} />}
        <Bit x={0.62} y={0.36} w={0.38} h={0.38} r={0.19} color="#f8fafc" lit="ball" />
      </Mover>
    </>
  );
}

/** 3, 2, Troo!: a party hat, and confetti. */
function Party() {
  const { s, ink, still } = useKit();
  const fall = useTurn(still, 3600);
  const bits = [
    [0.02, 0.1, "#fcd34d"],
    [0.3, 0.55, "#fb7185"],
    [1.5, 0.3, "#7dd3fc"],
    [1.78, 0.75, "#34d399"],
    [1.3, 0.9, "#c4b5fd"],
    [0.5, 0.8, "#7dd3fc"],
  ] as const;
  const stripe = (at: number, color: string) => <View key={at} style={{ position: "absolute", left: `${at}%`, top: 0, bottom: 0, width: "13%", backgroundColor: color }} />;
  return (
    <>
      {ink || still
        ? null
        : bits.map(([x, from, color], i) => {
            const p = Animated.modulo(Animated.add(fall, from), 1);
            return (
              <Mover key={i} x={x} y={-0.7} w={0.09} h={0.14} style={{ opacity: p.interpolate({ inputRange: [0, 0.12, 0.8, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [-0.2 * s, 1.5 * s] }) }, { rotate: p.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${i % 2 ? 420 : -380}deg`] }) }] }}>
                <View style={{ flex: 1, borderRadius: 1, backgroundColor: color }} />
              </Mover>
            );
          })}
      <Point x={MID} base={0.1} w={0.98} h={1.1} color="#7c3aed">
        {[8, 34, 60, 86].map((at, i) => stripe(at, ["#fcd34d", "#fb7185", "#7dd3fc", "#34d399"][i]!))}
      </Point>
      <Bit x={MID} y={0.09} w={1.04} h={0.13} r={0.065} color="#fcd34d" lit="down" />
      <Bit x={MID} y={-1.0} w={0.27} h={0.27} r={0.135} color="#fb7185" lit="ball" />
    </>
  );
}

const LAYERS: Record<LookId, { back?: () => ReactNode; eyes?: () => ReactNode; front?: () => ReactNode }> = {
  paper: { front: Paper },
  specs: { front: Specs },
  third: { back: Third },
  nose: { front: Nose },
  patch: { front: Patch },
  beanie: { front: Beanie },
  stache: { front: Stache },
  lashes: { eyes: LashesOn, front: LashesFront },
  tall: { front: Tall },
  bait: { front: Bait },
  cap: { front: Cap },
  monocle: { front: Monocle },
  flames: { back: Flames },
  crown: { front: Crown },
  moon: { back: () => <Moon near={false} />, front: () => <Moon near /> },
  rings: { back: () => <Rings near={false} />, front: () => <Rings near /> },
  helmet: { back: HelmetBack, front: HelmetFront },
  sleuth: { front: Sleuth },
  santa: { front: Santa },
  party: { front: Party },
};

/** The looks that sit on top of its head: as Oo blinks, they go down with it. */
export const HATS: ReadonlySet<LookId> = new Set<LookId>(["paper", "beanie", "tall", "bait", "cap", "crown", "santa", "party"]);

/** The looks that hang under its eyes: as Oo blinks, they come up to meet them. */
export const LOWS: ReadonlySet<LookId> = new Set<LookId>(["stache", "lashes"]);

/** One layer of a look, over Oo's own box: `eyes` goes with its blinks, the others stay put. */
export function Wear({ id, layer, s, ink = null, still, gaze = null, oo }: Omit<Kit, "ink" | "gaze"> & { id: LookId; layer: "back" | "eyes" | "front"; ink?: string | null; gaze?: Kit["gaze"] }) {
  const kit = useMemo(() => ({ s, ink, still, gaze, oo }), [s, ink, still, gaze, oo]);
  const Layer = LAYERS[id][layer];
  return Layer ? (
    <KitContext.Provider value={kit}>
      <Layer />
    </KitContext.Provider>
  ) : null;
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
});
