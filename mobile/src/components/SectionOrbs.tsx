import * as Haptics from "expo-haptics";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, PanResponder, Platform, Pressable, StyleSheet, View } from "react-native";
import { SCI_FI, useSciFi } from "../lib/fonts";
import { mix, withAlpha } from "../lib/glass";
import { zap } from "../lib/sound";
import { SECTIONS, SECTION_NAME, SECTION_SAID, TRIO, beatTrack, floatTrack, knockDir, nameMiddle, sectionAt, swipedTo, trioSpots, type Section } from "../lib/sections";
import { useColors } from "../lib/theme";

/** The spheres' colors, left to right: blue for Posts, green for HQ, purple for Products (the owner asked for these in December 2026). */
export function useSectionColors(): string[] {
  const c = useColors();
  return [c.hue.blue, c.hue.green, c.hue.violet];
}

/** How a sphere is drawn: lit from the top left, darker underneath, glowing in its own color. */
function sphereLook(color: string, size: number) {
  return {
    width: size,
    height: size,
    borderRadius: size / 2,
    backgroundColor: color,
    backgroundImage: `radial-gradient(circle at 34% 30%, rgba(255, 255, 255, 0.95) 0%, ${color} 46%, ${mix(color, "#000000", 0.45)} 100%)`,
    boxShadow: `0px 0px ${Math.max(5, Math.round(size * 0.55))}px ${withAlpha(color, 0.9)}`,
  };
}

/** Each name's width once measured, so a stand-in drawn later has them at once. */
const measured: Record<string, number> = {};
/** A guess at a name's width until it's measured. */
const guessWidth = (name: string) => name.length * 11.5;

/**
 * The trio of spheres for HQ's sections (the owner asked for it in December 2026, and later that
 * month for it to be locked at the top of every page: `SectionBar` in TopBar.tsx): blue for
 * **Posts** on the left, green for **HQ** in the middle, purple for **Products** on the right,
 * lined up side by side, the one for the section you're on enlarged, with its name above it in
 * futuristic lettering. Tap a sphere, or swipe across them, to change section: the enlarged sphere
 * follows your finger. They float a little, and on HQ a tap on the enlarged one jostles them;
 * while a review is in progress (`pulsing`) they grow and shrink one after another. (`away`, smaller
 * and against the right edge, is how they sat beside the in-progress block's words; no longer
 * used.) Everything moves on the phone's animation thread; with Reduce Motion they stay still.
 * Without `onSection` (a stand-in), nothing can be tapped.
 */
export function SectionOrbs({
  section,
  onSection,
  onCurrent,
  away,
  pulsing,
  width,
  height,
  reduceMotion,
}: {
  section: Section;
  onSection?(next: Section): void;
  /** A tap on the enlarged sphere, in place of the jostle (on pages other than HQ, it goes to HQ). */
  onCurrent?(): void;
  away: boolean;
  pulsing: boolean;
  /** The block the trio is in (points). */
  width: number;
  height: number;
  reduceMotion: boolean;
}) {
  const c = useColors();
  const colors = useSectionColors();
  const sciFi = useSciFi();
  const index = SECTIONS.indexOf(section);
  // 0 at rest, in the middle; 1 with a review in progress, smaller and on the right.
  const mode = useRef(new Animated.Value(away ? 1 : 0)).current;
  // Each sphere: 1 when its section is the one you're on.
  const chosen = useRef(SECTIONS.map((_, i) => new Animated.Value(i === index ? 1 : 0))).current;
  const beat = useRef(new Animated.Value(0)).current;
  const swell = useRef(new Animated.Value(0)).current;
  const drift = useRef(new Animated.Value(0)).current;
  // A tap's jostle: 0 at rest, 1 knocked all the way out, springing back through 0 a few times.
  const kick = useRef(new Animated.Value(0)).current;
  const born = useRef(false);

  useEffect(() => {
    if (!born.current || reduceMotion) {
      mode.setValue(away ? 1 : 0);
      return;
    }
    const move = Animated.timing(mode, { toValue: away ? 1 : 0, duration: TRIO.moveMs, easing: Easing.inOut(Easing.cubic), useNativeDriver: true });
    move.start();
    return () => move.stop();
  }, [away, reduceMotion, mode]);

  useEffect(() => {
    if (!born.current || reduceMotion) {
      chosen.forEach((v, i) => v.setValue(i === index ? 1 : 0));
      return;
    }
    const move = Animated.parallel(
      chosen.map((v, i) => Animated.timing(v, { toValue: i === index ? 1 : 0, duration: TRIO.chooseMs, easing: Easing.out(Easing.cubic), useNativeDriver: true })),
    );
    move.start();
    return () => move.stop();
  }, [index, reduceMotion, chosen]);

  // A review in progress: all three grow and shrink together, as one wave passing along them, round
  // and round. The wave rises as the review starts and settles when it ends (`swell`: 0 still, 1 full).
  useEffect(() => {
    if (!pulsing || reduceMotion) return;
    beat.setValue(0);
    const loop = Animated.loop(Animated.timing(beat, { toValue: 1, duration: TRIO.beatMs, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    Animated.timing(swell, { toValue: 1, duration: TRIO.beatFadeMs, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start();
    return () => {
      Animated.timing(swell, { toValue: 0, duration: TRIO.beatFadeMs, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start(({ finished }) => {
        if (finished) loop.stop();
      });
    };
  }, [pulsing, reduceMotion, beat, swell]);

  // At rest they float a little, each out of step with the others.
  useEffect(() => {
    if (away || reduceMotion) return;
    const loop = Animated.loop(Animated.timing(drift, { toValue: 1, duration: TRIO.floatMs, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [away, reduceMotion, drift]);

  useEffect(() => {
    born.current = true;
  }, []);

  /** A tap on the enlarged sphere jostles them: each is knocked a little way out and springs back. */
  const jostle = () => {
    if (reduceMotion || away) return;
    if (Platform.OS === "ios") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    zap();
    kick.stopAnimation();
    Animated.sequence([
      Animated.timing(kick, { toValue: 1, duration: TRIO.outMs, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(kick, { toValue: 0, friction: TRIO.friction, tension: TRIO.tension, useNativeDriver: true }),
    ]).start();
  };

  // The names' widths, measured as they're laid out (they change when the lettering has loaded).
  const [widths, setWidths] = useState<number[]>(() => SECTIONS.map((s) => measured[`${sciFi}-${s}`] ?? guessWidth(SECTION_NAME[s])));
  useEffect(() => {
    setWidths((prev) => SECTIONS.map((s, i) => measured[`${sciFi}-${s}`] ?? prev[i]!));
  }, [sciFi]);

  const spots = useMemo(() => ({ rest: trioSpots(width, height, false), busy: trioSpots(width, height, true) }), [width, height]);
  const parts = useMemo(() => {
    const along = (a: number, b: number) => mode.interpolate({ inputRange: [0, 1], outputRange: [a, b] });
    const half = TRIO.size / 2;
    const resting = along(1, 0);
    return SECTIONS.map((s, i) => {
      const beats = beatTrack(i);
      const floats = floatTrack(i);
      const dir = knockDir(i);
      const knock = (amount: number) => kick.interpolate({ inputRange: [-1, 1], outputRange: [-amount, amount] });
      const float = reduceMotion ? null : Animated.multiply(drift.interpolate({ inputRange: floats.at, outputRange: floats.y }), resting);
      const y = along(spots.rest.y - half, spots.busy.y - half);
      const w = widths[i]!;
      return {
        sphere: {
          opacity: chosen[i]!.interpolate({ inputRange: [0, 1], outputRange: [0.78, 1] }),
          transform: [
            { translateX: Animated.add(along(spots.rest.xs[i]! - half, spots.busy.xs[i]! - half), knock(TRIO.push * dir.x)) },
            { translateY: Animated.add(float ? Animated.add(y, float) : y, knock(TRIO.push * dir.y)) },
            {
              scale: Animated.multiply(
                Animated.multiply(along(1, TRIO.busy), chosen[i]!.interpolate({ inputRange: [0, 1], outputRange: [1, TRIO.chosen] })),
                // 1 at rest; the wave's share of it while a review is in progress.
                Animated.add(1, Animated.multiply(swell, beat.interpolate({ inputRange: beats.at, outputRange: beats.scale.map((v) => v - 1) }))),
              ),
            },
          ],
        },
        name: {
          opacity: chosen[i]!,
          transform: [
            { translateX: along(nameMiddle(i, w, spots.rest, width) - w / 2, nameMiddle(i, w, spots.busy, width) - w / 2) },
            { translateY: along(spots.rest.nameY - TRIO.nameLine / 2, spots.busy.nameY - TRIO.nameLine / 2) },
            { scale: along(1, TRIO.nameBusy) },
          ],
        },
      };
    });
  }, [mode, chosen, beat, drift, kick, spots, widths, width, reduceMotion]);

  // Swiping across the spheres: the enlarged one follows the finger, a section at a time. A drag
  // that starts out up or down scrolls the list as usual; taps go to the spheres.
  const now = useRef({ section, onSection });
  now.current = { section, onSection };
  const drag = useRef<{ from: Section; last: Section; stepped: boolean } | null>(null);
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Boolean(now.current.onSection) && Math.abs(g.dx) > TRIO.grab && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderGrant: () => {
        drag.current = { from: now.current.section, last: now.current.section, stepped: false };
      },
      onPanResponderMove: (_e, g) => {
        const d = drag.current;
        if (!d) return;
        const to = swipedTo(d.from, g.dx);
        if (to === d.last) return;
        d.last = to;
        d.stepped = true;
        now.current.onSection?.(to);
      },
      onPanResponderRelease: (_e, g) => {
        const d = drag.current;
        drag.current = null;
        // A quick flick too short to reach the next sphere still steps one section.
        if (d && !d.stepped && Math.abs(g.vx) > TRIO.flick) {
          const to = sectionAt(d.from, Math.sign(g.dx));
          if (to !== d.from) now.current.onSection?.(to);
        }
      },
      onPanResponderTerminate: () => {
        drag.current = null;
      },
      // Keep following the finger even if the list would like to scroll.
      onPanResponderTerminationRequest: () => false,
    }),
  ).current;

  // Where the spheres can be touched: a column for each, the whole height of the block.
  const at = away ? spots.busy : spots.rest;
  const step = TRIO.step * at.k;
  const pad = away ? 6 : 16;
  const left = Math.max(0, at.xs[0]! - step / 2 - pad);
  const right = Math.min(width + 4, at.xs[2]! + step / 2 + pad);

  const glow = c.isDark ? 0.95 : 0.45;
  return (
    <View pointerEvents="box-none" style={[styles.fill, { width, height }]}>
      {SECTIONS.map((s, i) => (
        <Animated.View key={s} pointerEvents="none" style={[styles.at, sphereLook(colors[i]!, TRIO.size), parts[i]!.sphere]} />
      ))}
      {SECTIONS.map((s, i) => (
        <Animated.Text
          key={s}
          pointerEvents="none"
          numberOfLines={1}
          importantForAccessibility="no"
          accessibilityElementsHidden
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width;
            measured[`${sciFi}-${s}`] = w;
            setWidths((prev) => (Math.abs(prev[i]! - w) < 0.5 ? prev : prev.map((v, n) => (n === i ? w : v))));
          }}
          style={[
            styles.at,
            styles.name,
            sciFi ? styles.sciFi : styles.plain,
            {
              color: c.isDark ? mix(colors[i]!, "#ffffff", 0.55) : mix(colors[i]!, "#000000", 0.15),
              textShadowColor: withAlpha(colors[i]!, glow),
            },
            parts[i]!.name,
          ]}
        >
          {SECTION_NAME[s]}
        </Animated.Text>
      ))}
      {onSection ? (
        <View style={[styles.touch, { left, width: right - left, height }]} accessibilityRole="tablist" {...pan.panHandlers}>
          {SECTIONS.map((s, i) => (
            <Pressable
              key={s}
              accessibilityRole="tab"
              accessibilityState={{ selected: i === index }}
              accessibilityLabel={SECTION_SAID[s]}
              accessibilityHint={i === index ? "The section you're on" : `Shows ${s === "hq" ? "the Trending feed" : s === "posts" ? "your post reviews" : "your product reviews"}`}
              onPress={() => (i !== index ? onSection(s) : onCurrent ? onCurrent() : jostle())}
              style={i === 1 ? { width: step } : styles.end}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Three small spheres in a row, growing and shrinking one after another: something is loading (the
 * owner asked for this rhythm, in place of circling, in December 2026). Still with Reduce Motion.
 */
export function PulsingTrio({ reduceMotion, size = 11 }: { reduceMotion: boolean; size?: number }) {
  const colors = useSectionColors();
  const beat = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) {
      beat.setValue(0);
      return;
    }
    beat.setValue(0);
    const loop = Animated.loop(Animated.timing(beat, { toValue: 1, duration: TRIO.beatMs, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, beat]);
  const scales = useMemo(
    () =>
      SECTIONS.map((_, i) => {
        const track = beatTrack(i);
        return beat.interpolate({ inputRange: track.at, outputRange: track.scale });
      }),
    [beat],
  );
  return (
    <View style={[styles.row, { gap: size * 1.1, height: size * (1 + TRIO.swell) + 4 }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {SECTIONS.map((s, i) => (
        <Animated.View key={s} style={[sphereLook(colors[i]!, size), { transform: [{ scale: scales[i]! }] }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: "absolute", left: 0, top: 0 },
  at: { position: "absolute", left: 0, top: 0 },
  // The section's name: futuristic lettering, glowing in its sphere's color.
  name: { fontSize: 12, lineHeight: TRIO.nameLine, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 8 },
  sciFi: { fontFamily: SCI_FI, letterSpacing: 2.5 },
  // Until the lettering has loaded: the system's own bold letters, spaced out.
  plain: { fontWeight: "800", letterSpacing: 3 },
  touch: { position: "absolute", top: 0, flexDirection: "row" },
  end: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
});
