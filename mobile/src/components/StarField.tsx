import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { withAlpha } from "../lib/glass";
import { makeStars, SKY, scrollShift, skyShift, type Sky } from "../lib/stars";
import { SECTION_MOVE } from "../lib/sectionMove";
import { sampled, skyAt } from "../lib/travel";
import { useColors } from "../lib/theme";

/** How long each group of stars takes to fade a little and come back (ms): different, so the sky never pulses as one. */
const TWINKLE_MS = [3400, 4700, 6100];
const LAYERS = SKY.layerSpeed.length;
/** The sky's color at its top. */
const SKY_TOP = { dark: "#070b18", light: "#e8ecf8" };

/**
 * A starry sky behind the 3D tree: it fills the screen and stays put while the page scrolls. Stars
 * twinkle gently in three groups. With `sky`, the stars turn with the tree, as if the whole universe
 * turned around it: when a branch swings to the front or the tree is dragged, the stars behind it
 * sweep the other way, the near (bright) ones faster than the far ones. With `drift` (how far HQ's
 * list has scrolled), the stars drift up as it scrolls, far slower than the list, the near ones a
 * little faster, and wrap round (`scrollShift`). Not with Reduce Motion, when the sky stays still
 * and doesn't twinkle. In light mode the stars are faint and slate blue, like a sky at dawn.
 */
export function StarField({
  reduceMotion,
  sky,
  drift,
  settle,
  pan,
  flat,
}: {
  reduceMotion: boolean;
  /** The strip of sky at the top of every page (TopBar.tsx): one color, the sky's own at its top, so it joins the sky under it. Or a color of its own. */
  flat?: boolean | string;
  sky?: Sky;
  drift?: Animated.Value;
  /**
   * On HQ, moving to a review or arriving from one (lib/travel.ts): how far through the move it is
   * (`p`) and how far the list is scrolled. The drifted stars glide to where a review's sky has them by
   * the middle of the move (and back once HQ shows again), so the sky doesn't jump when the
   * screens change over.
   */
  settle?: { p: Animated.Value; scroll: number } | null;
  /**
   * On HQ, where the view is among its sections (-1 Posts, 0 HQ, 1 Products; lib/sectionMove.ts):
   * as it moves from one to the next the stars sweep the other way, the near ones farther. Like the
   * drift, it glides away while the view moves to a review (`settle`).
   */
  pan?: Animated.Value;
}) {
  const c = useColors();
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  // The sky reaches past the top and bottom of the screen, so tipping the tree never shows its edge.
  const margin = size ? Math.round(SKY.margin * size.w) : 0;
  const tileH = size ? size.h + 2 * margin : 0;
  const stars = useMemo(() => (size ? makeStars(size.w, tileH) : []), [size, tileH]);
  const twinkle = useRef(Array.from({ length: SKY.groups }, () => new Animated.Value(1))).current;
  const shift = useRef(Array.from({ length: LAYERS }, () => new Animated.ValueXY({ x: 0, y: 0 }))).current;

  useEffect(() => {
    if (reduceMotion) {
      twinkle.forEach((v) => v.setValue(1));
      return;
    }
    const loops = twinkle.map((v, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(v, { toValue: 0.35, duration: TWINKLE_MS[i]! / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(v, { toValue: 1, duration: TWINKLE_MS[i]! / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [reduceMotion, twinkle]);

  // Moving between HQ and a review: each drifted layer glides, the shorter way round, back to no drift.
  const settles = useMemo(() => {
    if (!settle || !drift || tileH <= 0 || reduceMotion) return null;
    return SKY.scroll.map((_speed, layer) => {
      const now = scrollShift(settle.scroll, tileH, layer);
      const by = (now > -tileH / 2 ? 0 : -tileH) - now;
      return settle.p.interpolate({ ...sampled((q) => by * skyAt(q)), extrapolate: "clamp" });
    });
  }, [settle, drift, tileH, reduceMotion]);

  // Each frame the tree moves, each layer of stars moves as one (no redrawing of the stars themselves).
  useEffect(() => {
    if (!sky || !size || reduceMotion) {
      shift.forEach((v) => v.setValue({ x: 0, y: 0 }));
      return;
    }
    return sky.subscribe((turn, tip) => {
      for (let l = 0; l < LAYERS; l++) shift[l]!.setValue(skyShift(turn, tip, size.w, l));
    });
  }, [sky, size, reduceMotion, shift]);

  // HQ's stars drift as its list scrolls, on the UI thread (the same sum as `scrollShift`).
  const drifts = useMemo(
    () =>
      drift && tileH > 0 && !reduceMotion
        ? SKY.scroll.map((speed) => Animated.multiply(Animated.modulo(Animated.multiply(drift, speed), tileH), -1))
        : null,
    [drift, tileH, reduceMotion],
  );

  // The sweep between HQ's sections, on the UI thread.
  const pans = useMemo(() => {
    if (!pan || reduceMotion) return null;
    const left = settle ? settle.p.interpolate({ ...sampled((q) => 1 - skyAt(q)), extrapolate: "clamp" }) : null;
    return SECTION_MOVE.stars.map((far) => {
      const x = Animated.multiply(pan, -far);
      return left ? Animated.multiply(x, left) : x;
    });
  }, [pan, settle, reduceMotion]);

  const star = c.isDark ? "#ffffff" : "#5b6b9a";
  const tint = c.isDark ? "#cfe0ff" : "#7c8bc0";
  const fade = c.isDark ? 1 : 0.55;
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        styles.clip,
        flat
          ? { backgroundColor: typeof flat === "string" ? flat : c.isDark ? SKY_TOP.dark : SKY_TOP.light }
          : { backgroundImage: `linear-gradient(180deg, ${c.isDark ? SKY_TOP.dark : SKY_TOP.light} 0%, ${c.bg} 80%)` },
      ]}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        if (!size || Math.abs(size.w - w) > 1 || Math.abs(size.h - h) > 1) setSize({ w, h });
      }}
    >
      {size
        ? shift.map((xy, layer) => (
            // A layer of stars, drawn twice side by side so the sky wraps round as it turns (on HQ, one above the other, as it drifts).
            <Animated.View
              key={layer}
              style={[
                StyleSheet.absoluteFill,
                {
                  transform: drifts
                    ? [{ translateY: drifts[layer]! }, ...(settles ? [{ translateY: settles[layer]! }] : []), ...(pans ? [{ translateX: pans[layer]! }] : [])]
                    : xy.getTranslateTransform(),
                },
              ]}
            >
              {twinkle.map((v, g) => (
                <Animated.View key={g} style={[StyleSheet.absoluteFill, { opacity: v }]}>
                  {[0, 1].map((copy) =>
                    stars.map((s, i) => {
                      if (s.layer !== layer || s.group !== g) return null;
                      const color = i % 4 === 0 ? tint : star;
                      return (
                        <View
                          key={`${copy}-${i}`}
                          style={{
                            position: "absolute",
                            left: (s.x + (drift ? 0 : copy)) * size.w - s.size / 2,
                            top: (s.y + (drift ? copy : 0)) * tileH - margin - s.size / 2,
                            width: s.size,
                            height: s.size,
                            borderRadius: s.size / 2,
                            backgroundColor: withAlpha(color, s.alpha * fade),
                            boxShadow: s.glow ? `0px 0px ${(s.size * 2.5).toFixed(1)}px ${withAlpha(color, 0.7 * fade)}` : undefined,
                          }}
                        />
                      );
                    }),
                  )}
                </Animated.View>
              ))}
            </Animated.View>
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: "hidden" },
});
