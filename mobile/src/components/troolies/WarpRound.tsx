import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { warpClose, warpPoints, warpReach, type Outcome } from "../../lib/troolies/game";
import { nextOf } from "../../lib/troolies/lines";
import { DIAL, NEAR_AT, labeledYears, nearness, pointsPerYear, startYear, yearAfter } from "../../lib/troolies/space";
import type { Warp } from "../../lib/troolies/types";
import { BigType } from "./BigType";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { GlassButton, Pane } from "./Glass";
import { GOLD, LOST, MAX_TEXT, N, WON, sciFi } from "./look";
import { bounce, from01, glide, useArrive, useLater } from "./motion";
import { Reveal } from "./Reveal";
import type { RoundProps } from "./round";

/**
 * Time Warp: when did it really happen? You fly through a tunnel of years: drag anywhere, or the ruler
 * at the bottom, and the rings rush at you as the years go forward and fall back as they go back. The
 * lit stretch round the needle is how near counts as a hit. Lock a year in and that stretch stays with
 * it as the ship carries on to the true one, however far that is: still under the needle, it's a hit.
 * Closer is worth more; the exact year is worth the most.
 */
export function WarpRound({ story, l, still, hint, last, onAnswer, onShake, onDone }: RoundProps<Warp>) {
  const loaded = useSciFi();
  const later = useLater();
  const { from, to } = story;
  const span = to - from;
  const per = pointsPerYear(from, to);
  const reach = warpReach(span);
  const first = useMemo(() => startYear(from, to, story.year), [from, to, story.year]);
  const [year, setYear] = useState(first);
  const [phase, setPhase] = useState<"ask" | "fly" | "there" | "told">("ask");
  const [guess, setGuess] = useState<number | null>(null);
  const [out, setOut] = useState<Outcome | null>(null);
  const [exact] = useState(() => nextOf("exact"));
  const v = useRef(new Animated.Value(first)).current;
  const at = useRef<number>(first);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const [moved, setMoved] = useState(false);
  const arrive = useArrive(still, 380, 620);
  const pop = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let shown = first;
    const id = v.addListener(({ value }) => {
      at.current = value;
      const y = Math.max(from, Math.min(to, Math.round(value)));
      if (y === shown) return;
      shown = y;
      setYear(y);
      feel.tick();
    });
    return () => v.removeListener(id);
  }, [v, first, from, to]);

  const settle = (target: number, ms: number) => glide(v, Math.max(from, Math.min(to, Math.round(target))), still ? 1 : ms).start();
  const step = (by: number) => {
    if (phaseRef.current !== "ask") return;
    setMoved(true);
    settle(Math.round(at.current) + by, 160);
  };
  const pan = useMemo(() => {
    let start: number = first;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => phaseRef.current === "ask",
      onMoveShouldSetPanResponder: () => phaseRef.current === "ask",
      // A drag that starts on an arrow or on the button still flies through time.
      onMoveShouldSetPanResponderCapture: (_e, g) => phaseRef.current === "ask" && Math.abs(g.dx) > 7 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        v.stopAnimation();
        start = at.current;
      },
      onPanResponderMove: (_e, g) => {
        if (phaseRef.current !== "ask") return;
        setMoved(true);
        v.setValue(yearAfter(start, g.dx, per, from, to));
      },
      onPanResponderRelease: (_e, g) => {
        if (phaseRef.current !== "ask") return;
        // A flick carries on a little, then it settles on a year.
        settle(yearAfter(start, g.dx + g.vx * 170, per, from, to), Math.min(700, 180 + Math.abs(g.vx) * 260));
      },
      onPanResponderTerminate: () => settle(at.current, 160),
    });
  }, [v, per, from, to, first]); // eslint-disable-line react-hooks/exhaustive-deps

  const lock = () => {
    if (phaseRef.current !== "ask") return;
    v.stopAnimation();
    const g = Math.max(from, Math.min(to, Math.round(at.current)));
    setGuess(g);
    setPhase("fly");
    feel.beam();
    const off = Math.abs(g - story.year);
    const ms = still ? 1 : off === 0 ? 260 : Math.min(1900, 760 + off * 24);
    glide(v, story.year, ms, Easing.inOut(Easing.cubic), still ? 0 : 240).start();
    later(
      () => {
        const close = warpClose(off, span);
        // (The points come up under the year, clear of it.)
        const o = onAnswer(close, warpPoints(off, span), { x: l.cx, y: rulerY - (l.small ? 34 : 46) }, off);
        setYear(story.year);
        setOut(o);
        setPhase("there");
        if (!still) {
          pop.setValue(1);
          bounce(pop, 0, 4, 80).start();
        }
        if (off === 0) {
          feel.burst();
          later(() => feel.right(o.times), 140);
          onShake();
        } else if (close) feel.right(o.times);
        else feel.wrong();
        later(() => setPhase("told"), 1300);
      },
      ms + (still ? 0 : 280),
    );
  };

  const askTop = l.route + (l.small ? 14 : 20);
  const rulerH = 74;
  const rulerY = l.next.y - rulerH - (l.small ? 12 : 22);
  const mid = askTop + (l.small ? 112 : 132) + (rulerY - askTop - (l.small ? 112 : 132)) / 2;
  const off = guess === null ? 0 : guess - story.year;
  const close = warpClose(off, span);
  const years = `${Math.abs(off)} ${Math.abs(off) === 1 ? "year" : "years"}`;

  if (phase === "told" && out && guess !== null) {
    return (
      <Reveal
        l={l}
        still={still}
        story={story}
        stamp={String(story.year)}
        ok={close}
        word={off === 0 ? exact : close ? `You said ${guess}. Close enough!` : `You said ${guess}: ${years} off.`}
        points={out.points}
        said={story.say}
        next={last ? "LAND" : "FLY ON"}
        onNext={onDone}
      />
    );
  }
  const flying = phase !== "ask";
  const there = phase === "there";
  return (
    <View {...pan.panHandlers} style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Tunnel v={v} from={from} span={span} x={l.cx} y={mid} still={still} />
      <View collapsable={false} style={{ position: "absolute", left: 0, right: 0, top: askTop + 90, bottom: 0 }} />

      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: mid - 46, alignItems: "center" }}>
        <Animated.View style={{ transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }] }}>
          <BigType text={String(year)} size={l.small ? 58 : 68} color={there ? (close ? WON : LOST) : flying ? N.hue.violet : N.accent} depth={7} silent />
        </Animated.View>
        {there ? <Verdict text={off === 0 ? "THE EXACT YEAR!" : close ? `${years} off. That counts!` : `${years} off. Too far.`} good={close} still={still} /> : null}
      </View>
      {there && close ? <Burst x={l.cx} y={mid} reach={off === 0 ? 240 : 150} color={GOLD} count={off === 0 ? 34 : 14} rings={off === 0 ? 3 : 1} still={still} seed={story.year} ms={1100} /> : null}

      <View pointerEvents="none" style={{ position: "absolute", left: l.left + 18, width: l.cw - 36, top: askTop }}>
        <Pane color={GOLD} pad={l.small ? 14 : 17} depth={22}>
          <Text maxFontSizeMultiplier={1.1} style={[styles.kicker, sciFi(loaded, 1.4)]}>
            TIME WARP
          </Text>
          <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
            <Text allowFontScaling={false} style={{ fontSize: l.small ? 30 : 36 }}>
              {story.emoji}
            </Text>
            <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.say, l.small ? { fontSize: 18, lineHeight: 23 } : null]}>
              {story.say}
            </Text>
          </View>
        </Pane>
      </View>

      <Animated.View style={{ position: "absolute", left: l.left, width: l.cw, top: rulerY, height: rulerH, opacity: arrive, transform: [{ translateY: from01(arrive, 40, 0) }] }} pointerEvents="box-none">
        <Ruler v={v} from={from} to={to} per={per} width={l.cw} reach={reach} guess={guess} answer={there ? story.year : null} close={close} />
        <View
          accessible={!flying}
          accessibilityRole="adjustable"
          accessibilityLabel="Year"
          accessibilityValue={{ text: String(year) }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => step(e.nativeEvent.actionName === "increment" ? 1 : -1)}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />
        {flying ? null : (
          <>
            <Nudge side="left" onPress={() => step(-1)} />
            <Nudge side="right" onPress={() => step(1)} />
          </>
        )}
      </Animated.View>

      {phase === "ask" ? (
        <Text maxFontSizeMultiplier={1.15} pointerEvents="none" style={[styles.hint, { left: l.left, width: l.cw, top: rulerY - 26 }]}>
          {hint && !moved ? "Drag to fly through time" : `Within ${reach} years is a hit`}
        </Text>
      ) : null}
      <Animated.View pointerEvents={flying ? "none" : "auto"} style={{ position: "absolute", left: l.left + 40, width: l.cw - 80, top: l.next.y, opacity: flying ? 0 : arrive }}>
        <GlassButton title={`LOCK IN ${year}`} color={GOLD} onPress={lock} />
      </Animated.View>
    </View>
  );
}

/** How far off you were, and whether that counts, under the true year. */
function Verdict({ text, good, still }: { text: string; good: boolean; still: boolean }) {
  const come = useArrive(still, 120, 260);
  return (
    <Animated.View accessibilityLiveRegion="polite" style={[styles.pill, { borderColor: withAlpha(good ? WON : LOST, 0.7), opacity: come, transform: [{ translateY: from01(come, 10, 0) }] }]}>
      <Text maxFontSizeMultiplier={1.15} style={[styles.verdict, { color: good ? "#fff1b8" : "#e4d5ff" }]}>
        {text}
      </Text>
    </Animated.View>
  );
}

/** How big the arrows at the ruler's ends are, and how far from its edges (points). */
const NUDGE = { size: 40, edge: 10 };

/** One year back or forward, at the ruler's ends. */
function Nudge({ side, onPress }: { side: "left" | "right"; onPress(): void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={side === "left" ? "One year earlier" : "One year later"} hitSlop={8} style={({ pressed }) => [styles.nudge, side === "left" ? { left: NUDGE.edge } : { right: NUDGE.edge }, { opacity: pressed ? 0.55 : 1 }]}>
      <Text allowFontScaling={false} style={styles.nudgeMark}>
        {side === "left" ? "‹" : "›"}
      </Text>
    </Pressable>
  );
}

/** The tunnel: rings of light, one for each year (or few years) you pass, coming at you as time goes forward. Drawn once: the year going by doesn't redraw it. */
const Tunnel = memo(function Tunnel({ v, from, span, x, y, still }: { v: Animated.Value; from: number; span: number; x: number; y: number; still: boolean }) {
  const rings = useMemo(() => {
    const years = Math.max(1, Math.round(span / 28)) * DIAL.rings;
    const near = NEAR_AT.map((p) => nearness(p));
    return Array.from({ length: DIAL.rings }, (_, i) => {
      const p = Animated.modulo(Animated.add(Animated.divide(Animated.add(v, -from), years), i / DIAL.rings), 1);
      return {
        scale: p.interpolate({ inputRange: [...NEAR_AT], outputRange: near }),
        opacity: p.interpolate({ inputRange: [0, 0.12, 0.7, 0.96, 1], outputRange: [0, 0.5, 0.95, 0.35, 0] }),
      };
    });
  }, [v, from, span]);
  const size = 74;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: x, top: y, width: 0, height: 0 }}>
      <View style={{ position: "absolute", left: -110, top: -110, width: 220, height: 220, backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha(GOLD, still ? 0.16 : 0.26)} 0%, ${withAlpha(GOLD, 0)} 68%)` }} />
      {rings.map((r, i) => {
        const color = i % 2 ? GOLD : N.hue.violet;
        return (
          <Animated.View
            key={i}
            style={{
              position: "absolute",
              left: -size / 2,
              top: -size / 2,
              width: size,
              height: size,
              borderRadius: size / 2,
              borderWidth: 1.1,
              borderColor: mix(color, "#ffffff", 0.2),
              boxShadow: `0px 0px 6px ${withAlpha(color, 0.8)}, inset 0px 0px 5px ${withAlpha(color, 0.5)}`,
              opacity: r.opacity,
              transform: [{ scale: r.scale }],
            }}
          />
        );
      })}
    </View>
  );
});

/** The ruler of years, sliding under a needle, with the stretch that counts as a hit lit round it. Drawn once, like the tunnel. */
const Ruler = memo(function Ruler({ v, from, to, per, width, reach, guess, answer, close }: { v: Animated.Value; from: number; to: number; per: number; width: number; reach: number; guess: number | null; answer: number | null; close: boolean }) {
  const loaded = useSciFi();
  const labels = useMemo(() => new Set(labeledYears(from, to)), [from, to]);
  const long = (to - from) * per;
  const shift = v.interpolate({ inputRange: [from, to], outputRange: [0, -long], extrapolate: "clamp" });
  const flag = (year: number, color: string, text: string) => (
    <View style={{ position: "absolute", left: (year - from) * per - 40, top: 0, width: 80, alignItems: "center" }}>
      <Text allowFontScaling={false} style={[sciFi(loaded, 0.6), { color, fontSize: 11 }]}>
        {text}
      </Text>
      <View style={{ width: 2, height: 30, borderRadius: 1, backgroundColor: color, marginTop: 3 }} />
    </View>
  );
  // Half a year past the last one that counts, so its mark is well inside.
  const half = (reach + 0.5) * per;
  // The years between the arrows: each number fades before it would go under one.
  const clear = (width / 2 - NUDGE.edge - NUDGE.size - 20) / per;
  const tint = answer === null || close ? GOLD : LOST;
  const lit = <View style={[styles.lit, { width: half * 2, borderColor: withAlpha(tint, 0.75), backgroundColor: withAlpha(tint, 0.2) }]} />;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      <View style={[StyleSheet.absoluteFill, { top: 16, backgroundImage: `linear-gradient(90deg, ${withAlpha(N.accent, 0)} 0%, ${withAlpha(N.accent, 0.13)} 50%, ${withAlpha(N.accent, 0)} 100%)` }]} />
      {guess === null ? <View style={{ position: "absolute", left: width / 2 - half, top: 0 }}>{lit}</View> : null}
      <Animated.View style={{ position: "absolute", left: width / 2, top: 0, width: long, height: 74, transform: [{ translateX: shift }] }}>
        {guess === null ? null : <View style={{ position: "absolute", left: (guess - from) * per - half, top: 0 }}>{lit}</View>}
        {Array.from({ length: to - from + 1 }, (_, i) => {
          const y = from + i;
          const big = labels.has(y);
          return <View key={y} style={{ position: "absolute", left: i * per - 0.75, top: big ? 22 : 30, width: 1.5, height: big ? 22 : 12, borderRadius: 1, backgroundColor: withAlpha(big ? "#ffffff" : N.text2, big ? 0.85 : 0.4) }} />;
        })}
        {[...labels].map((y) => (
          <Animated.Text key={y} allowFontScaling={false} style={[sciFi(loaded, 0.4), { position: "absolute", left: (y - from) * per - 40, top: 51, width: 80, textAlign: "center", color: N.text2, fontSize: 12, opacity: v.interpolate({ inputRange: [y - clear - 1.2, y - clear, y + clear, y + clear + 1.2], outputRange: [0, 1, 1, 0], extrapolate: "clamp" }) }]}>
            {y}
          </Animated.Text>
        ))}
        {guess !== null && guess !== answer ? flag(guess, answer === null ? "#ffffff" : tint, "YOU") : null}
      </Animated.View>
      <View style={{ position: "absolute", left: width / 2 - 1.5, top: 14, width: 3, height: 34, borderRadius: 1.5, backgroundColor: GOLD, boxShadow: `0px 0px 10px ${withAlpha(GOLD, 0.95)}` }} />
    </View>
  );
});

const styles = StyleSheet.create({
  kicker: { color: GOLD, fontSize: 11, marginBottom: 6 },
  say: { flex: 1, color: "#ffffff", fontSize: 20, lineHeight: 25.5, fontWeight: "800" },
  hint: { position: "absolute", textAlign: "center", color: N.text2, fontSize: 15, fontWeight: "600" },
  pill: { marginTop: 8, borderRadius: 18, borderWidth: 1.4, paddingHorizontal: 16, paddingVertical: 5, backgroundColor: withAlpha("#0b1220", 0.88) },
  verdict: { textAlign: "center", fontSize: 17, lineHeight: 24, fontWeight: "800" },
  lit: { position: "absolute", left: 0, top: 16, height: 34, borderRadius: 9, borderWidth: 1.4 },
  nudge: { position: "absolute", top: 18, width: NUDGE.size, height: NUDGE.size, borderRadius: NUDGE.size / 2, alignItems: "center", justifyContent: "center", borderWidth: 1.2, borderColor: withAlpha(N.accent, 0.6), backgroundColor: withAlpha("#0b1220", 0.85) },
  nudgeMark: { color: N.accent, fontSize: 25, lineHeight: 28, fontWeight: "700", marginTop: -2 },
});
