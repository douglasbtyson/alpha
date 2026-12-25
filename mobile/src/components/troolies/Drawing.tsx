import { useMemo } from "react";
import { Animated } from "react-native";
import { mix, withAlpha } from "../../lib/glass";
import { FIGURES, drawnTo, type Bit } from "../../lib/troolies/figures";
import type { Topic } from "../../lib/troolies/types";
import { GOLD } from "./look";

/** The cloud each corner of the sky glows with, brighter the more of it is uncovered; its picture is drawn in a paler one. */
export const CLOUD: Record<Topic, string> = { ai: "#22d3ee", photos: "#f472b6", space: "#818cf8", nature: "#34d399", science: "#38bdf8", tech: "#60a5fa", money: "#fbbf24", food: "#fb923c", history: "#f59e6b", culture: "#e879f9" };

/**
 * A corner's picture (figures.ts), with this `share` of it drawn, in gold once it's whole; the rest is as
 * faint as on an old star map. Its middle is at (`x`, `y`), and it reaches `unit` points from there. With
 * a `pen` (0 to 1), what's drawn past `was` is drawn as you watch.
 */
export function Drawing({ topic, share, was = 0, x, y, unit, pen }: { topic: Topic; share: number; was?: number; x: number; y: number; unit: number; pen: Animated.Value | null }) {
  const bits = useMemo(() => {
    const long = (b: Bit) => ("ring" in b ? Math.PI * 2 * b.ring[2] : Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]));
    const all = drawnTo(FIGURES[topic], share);
    const drawn = all.reduce((sum, b) => sum + (b.drawn ? long(b) : 0), 0) || 1;
    // Where each bit begins and ends on the way from what was there to all that's drawn now.
    const from = share > 0 ? was / share : 0;
    let gone = 0;
    const at = (n: number) => (n / drawn - from) / Math.max(1e-6, 1 - from);
    return all.map((b) => ({ ...b, from: at(gone), to: at((gone += b.drawn ? long(b) : 0)) }));
  }, [topic, share, was]);
  const whole = share >= 1;
  return bits.map((bit, i) => {
    const thick = bit.drawn ? (whole ? 2 : 1.7) : 1;
    const color = bit.drawn ? (whole ? GOLD : mix(CLOUD[topic], "#ffffff", 0.55)) : withAlpha("#a5b4fc", 0.34);
    const along = pen && bit.drawn && bit.to > 0 ? (a: number, b: number) => pen.interpolate({ inputRange: [bit.from, Math.max(bit.to, bit.from + 1e-3)], outputRange: [a, b], extrapolate: "clamp" }) : null;
    if ("ring" in bit) {
      const [rx, ry, r] = bit.ring;
      const half = r * unit + thick / 2;
      return <Animated.View key={i} style={{ position: "absolute", left: x + rx * unit - half, top: y - ry * unit - half, width: half * 2, height: half * 2, borderRadius: half, borderWidth: thick, borderColor: color, opacity: along ? along(0, 1) : 1 }} />;
    }
    const dx = (bit.b[0] - bit.a[0]) * unit;
    const dy = -(bit.b[1] - bit.a[1]) * unit;
    // (Its round ends reach over the next one's.)
    const long = Math.hypot(dx, dy) + thick;
    const lies = { rotate: `${Math.atan2(dy, dx)}rad` };
    return (
      <Animated.View
        key={i}
        style={{
          position: "absolute",
          left: x + ((bit.a[0] + bit.b[0]) / 2) * unit - long / 2,
          top: y - ((bit.a[1] + bit.b[1]) / 2) * unit - thick / 2,
          width: long,
          height: thick,
          borderRadius: thick / 2,
          backgroundColor: color,
          transform: along ? [lies, { translateX: along(-long / 2, 0) }, { scaleX: along(0, 1) }] : [lies],
        }}
      />
    );
  });
}
