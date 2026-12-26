import { memo, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, PanResponder, Platform, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import type { Shot } from "../../lib/troolies/ballpark";
import { warpAlmost, warpClose, warpPoints, warpReach, type Outcome } from "../../lib/troolies/game";
import { nextOf } from "../../lib/troolies/lines";
import { unstranded } from "../../lib/troolies/quotes";
import { DIAL, NEAR_AT, labeledYears, nearness, pointsPerYear, startYear, yearAfter } from "../../lib/troolies/space";
import type { Warp } from "../../lib/troolies/types";
import { ERA, erasOn, warpCall, warpLeft, warpShot, yearShut, yearsFree, yearsOpen } from "../../lib/troolies/warp";
import { BigType } from "./BigType";
import { Burst } from "./Burst";
import { Band, Called, Flag, HINT_TEXT, Lit, NUDGE, Needle, Nudge, RULER, Shut, Verdict, askStyles, callMs, useDial } from "./Dial";
import { feel } from "./feel";
import { GlassButton, Pane } from "./Glass";
import { useMoveOn } from "./hand";
import { GOLD, KIND_COLOR, LOST, MAX_TEXT, N, WON, sciFi, zeros } from "./look";
import { bounce, from01, glide, useArrive, useLater } from "./motion";
import { Reveal } from "./Reveal";
import { seedOfId, type RoundProps } from "./round";

/**
 * Time Warp: when did it really happen? You fly through a tunnel of years: drag anywhere, or the ruler
 * at the bottom, and the rings rush at you as the years go forward and fall back as they go back, with
 * what those years had flying past. The lit stretch around the needle is how near counts as a hit. A
 * first year that's out only tells you which way the real one is: LATER, or EARLIER, or a long way either
 * way. Then there's one more. Once it's settled the ship carries on to the true year, however far that
 * is, and the lit stretch stays with yours: still under the needle, it's a hit. Closer is worth more; the
 * exact year is worth the most.
 */
export function WarpRound({ story, l, still, hint, last, locked, onLock, gone, onAnswer, onShake, onDone }: RoundProps<Warp>) {
  const loaded = useSciFi();
  const later = useLater();
  const moveOn = useMoveOn();
  const { from, to } = story;
  const span = to - from;
  const per = pointsPerYear(from, to);
  const reach = warpReach(span);
  // Left partway and picked up again: a first year that was out is spent, and one that settled it flies on from where it was.
  const [left] = useState(() => warpLeft(locked, story));
  const [first] = useState(() => left.settled ?? left.missed ?? startYear(from, to, story.year, reach, seedOfId(story.id)));
  const [year, setYear] = useState(first);
  const [phase, setPhase] = useState<"ask" | "fly" | "there" | "told">(left.settled === null ? "ask" : "fly");
  const [shot, setShot] = useState<Shot>(warpShot(left.missed));
  /** The first year, once it's out; and the one that's locked in. */
  const [missed, setMissed] = useState<number | null>(left.missed);
  const [guess, setGuess] = useState<number | null>(left.settled);
  const [call, setCall] = useState<{ word: string; line: string } | null>(null);
  const [out, setOut] = useState<Outcome | null>(null);
  const open = useRef(yearsOpen(story, left.missed));
  const free = useRef(yearsFree(story, left.missed));
  const outYear = useRef(left.missed);
  const [exact] = useState(() => nextOf("exact"));
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const [moved, setMoved] = useState(false);
  const arrive = useArrive(still, 380, 620);
  const pop = useRef(new Animated.Value(0)).current;

  const shown = useRef<number>(first);
  const { v, at, drag, letGo, runOn, restAt } = useDial(first, (place) => {
    const y = Math.round(place);
    if (y === shown.current) return;
    shown.current = y;
    setYear(y);
    feel.tick();
  });

  const isShut = (y: number) => yearShut(story, outYear.current, y);
  const settle = (target: number, ms: number) => glide(v, Math.max(open.current[0], Math.min(open.current[1], Math.round(target))), still ? 1 : ms).start();
  const step = (by: number) => {
    if (phaseRef.current !== "ask") return;
    setMoved(true);
    settle(Math.round(at.current) + by, 160);
  };
  /** An arrow held down: the years run by, faster and faster, until the finger lifts. */
  const hold = (by: 1 | -1) => {
    if (phaseRef.current !== "ask") return;
    setMoved(true);
    feel.grab();
    runOn(by, open.current[by > 0 ? 1 : 0], span);
  };
  const rest = () => {
    if (phaseRef.current === "ask") settle(restAt(), 200);
  };
  const pan = useMemo(() => {
    let start: number = first;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => phaseRef.current === "ask",
      // A drag that starts on an arrow or on the button still flies through time; a finger that only slips a little there still presses it.
      onMoveShouldSetPanResponderCapture: (_e, g) => phaseRef.current === "ask" && Math.abs(g.dx) > 7 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        v.stopAnimation();
        start = at.current;
      },
      onPanResponderMove: (_e, g) => {
        if (phaseRef.current !== "ask") return;
        setMoved(true);
        drag(yearAfter(start, g.dx, per, ...free.current));
      },
      onPanResponderRelease: (_e, g) => {
        letGo();
        // (Only touched, it stays where a first year that was out left it: which way it goes from there is theirs to say.)
        if (phaseRef.current !== "ask" || (Math.abs(g.dx) < 2 && Math.abs(g.vx) < 0.05 && isShut(at.current))) return;
        // A flick carries on a little, then it settles on a year.
        settle(yearAfter(start, g.dx + g.vx * 170, per, ...open.current), Math.min(700, 180 + Math.abs(g.vx) * 260));
      },
      onPanResponderTerminate: () => {
        letGo();
        if (!isShut(at.current)) settle(at.current, 160);
      },
    });
  }, [v, per, from, to, first]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * A first year that's out: you're told which way the real one is, and the dial stays where it is. (Moved by itself to
   * where what's open begins, it was on a winning year after four near misses in ten: all it took was LOCK IN again.)
   */
  const tellWay = (g: number) => {
    const { later: up, way } = warpCall(g, story);
    later(
      () => {
        if (gone()) return;
        const word = `${way ? "WAY " : ""}${up ? "LATER" : "EARLIER"}!`;
        const line = nextOf(way ? (up ? "wayLater" : "wayEarlier") : up ? "later" : "earlier");
        setCall({ word, line });
        setMissed(g);
        setGuess(null);
        setShot(2);
        open.current = yearsOpen(story, g);
        free.current = yearsFree(story, g);
        outYear.current = g;
        setPhase("ask");
        feel.burst();
        if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibility(`${way ? "Way " : ""}${up ? "later" : "earlier"} than ${g}. One more shot.`);
        later(() => setCall(null), callMs(still));
      },
      still ? 1 : 520,
    );
  };
  const lock = () => {
    if (phaseRef.current !== "ask" || isShut(at.current)) return;
    phaseRef.current = "fly";
    v.stopAnimation();
    const g = Math.max(open.current[0], Math.min(open.current[1], Math.round(at.current)));
    onLock(g);
    shoot(g);
  };
  /** Locked in: on to the true year, unless it's a first one that's out. */
  const shoot = (g: number) => {
    setGuess(g);
    setPhase("fly");
    setCall(null);
    feel.beam();
    const off = Math.abs(g - story.year);
    const close = warpClose(off, span);
    if (!close && shot === 1) return tellWay(g);
    const ms = still ? 1 : off === 0 ? 260 : Math.min(1900, 760 + off * 24);
    glide(v, story.year, ms, Easing.inOut(Easing.cubic), still ? 0 : 240).start();
    later(
      () => {
        if (gone()) return;
        // (The points come up under the year, clear of it.)
        const o = onAnswer(close, warpPoints(off, span, shot), { x: l.cx, y: rulerY - (l.small ? 34 : 46) }, off);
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
        moveOn(() => setPhase("told"), 1300);
      },
      ms + (still ? 0 : 280),
    );
  };

  useEffect(() => {
    if (left.settled !== null) later(() => shoot(left.settled!), still ? 1 : 900);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const askTop = l.route + (l.small ? 14 : 20);
  const rulerY = l.next.y - RULER.height - (l.small ? 12 : 22);
  const mid = askTop + (l.small ? 112 : 132) + (rulerY - askTop - (l.small ? 112 : 132)) / 2;
  const off = guess === null ? 0 : guess - story.year;
  const close = warpClose(off, span);
  const years = `${Math.abs(off)} ${Math.abs(off) === 1 ? "year" : "years"}`;
  const almost = warpAlmost(off, span);

  if (phase === "told" && out && guess !== null) {
    return (
      <Reveal
        l={l}
        still={still}
        story={story}
        about={{ text: story.say }}
        stamp={String(story.year)}
        ok={close}
        word={off === 0 ? exact : close ? `You said ${guess}. Only ${years} off!` : `You said ${guess}: ${years} off.${almost ? " So close!" : ""}`}
        points={out.points}
        next={last ? "LAND" : "FLY ON"}
        onNext={onDone}
      />
    );
  }
  const flying = phase !== "ask";
  const there = phase === "there";
  /** It's still on what the first year ruled out. */
  const shut = !flying && yearShut(story, missed, year);
  return (
    <View {...pan.panHandlers} style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Tunnel v={v} from={from} span={span} x={l.cx} y={mid} still={still} />
      {still ? null : <Eras v={v} story={story} x={l.cx} y={mid} />}
      <View collapsable={false} style={{ position: "absolute", left: 0, right: 0, top: askTop + 90, bottom: 0 }} />

      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: mid - 46, alignItems: "center" }}>
        {/* (It makes way for LATER! or EARLIER!, which comes down in its place.) */}
        <Animated.View style={{ opacity: call ? 0 : 1, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }] }}>
          <BigType text={String(year)} size={l.small ? 58 : 68} color={there ? (close ? WON : LOST) : flying ? "#ffffff" : N.accent} depth={7} silent />
        </Animated.View>
        {there ? <Verdict text={off === 0 ? "THE EXACT YEAR!" : close ? `${years} off. That counts!` : almost ? `${years} off. So close!` : `${years} off. Too far.`} good={close} still={still} /> : null}
      </View>
      {there && close ? <Burst x={l.cx} y={mid} reach={off === 0 ? 240 : 150} color={GOLD} count={off === 0 ? 34 : 14} rings={off === 0 ? 3 : 1} still={still} seed={story.year} ms={1100} /> : null}
      {call ? <Called {...call} l={l} y={mid} color={WARPED} still={still} /> : null}

      <View pointerEvents="none" style={{ position: "absolute", left: l.left + 18, width: l.cw - 36, top: askTop }}>
        <Pane color={WARPED} pad={l.small ? 14 : 17} depth={22}>
          <Text maxFontSizeMultiplier={1.1} style={[askStyles.kicker, sciFi(loaded, 1.4), { color: WARPED }]}>
            TIME WARP: WHAT YEAR?
          </Text>
          <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
            <Text allowFontScaling={false} style={{ fontSize: l.small ? 30 : 36 }}>
              {story.emoji}
            </Text>
            <Text maxFontSizeMultiplier={MAX_TEXT} style={[askStyles.say, l.small ? { fontSize: 18, lineHeight: 23 } : null]}>
              {unstranded(story.say)}
            </Text>
          </View>
        </Pane>
      </View>

      <Animated.View style={{ position: "absolute", left: l.left, width: l.cw, top: rulerY, height: RULER.height, opacity: arrive, transform: [{ translateY: from01(arrive, 40, 0) }] }} pointerEvents="box-none">
        <Ruler v={v} from={from} to={to} per={per} width={l.cw} reach={reach} guess={guess} missed={missed} later={missed !== null && missed < story.year} answer={there ? story.year : null} close={close} />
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
            <Nudge side="left" label="One year earlier" onPress={() => step(-1)} onHold={() => hold(-1)} onRest={rest} />
            <Nudge side="right" label="One year later" onPress={() => step(1)} onHold={() => hold(1)} onRest={rest} />
          </>
        )}
      </Animated.View>

      {phase === "ask" ? (
        <Text maxFontSizeMultiplier={HINT_TEXT} pointerEvents="none" style={[askStyles.hint, { left: l.left, width: l.cw, top: rulerY - 26 }, missed === null ? null : { color: WARPED, fontWeight: "800" }]}>
          {missed !== null ? `${missed < story.year ? "Later" : "Earlier"} than ${missed}. One more shot.` : hint && !moved ? "Drag to fly through time" : `Within ${reach} years is a hit`}
        </Text>
      ) : null}
      <Animated.View pointerEvents={flying ? "none" : "auto"} style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.next.y, opacity: flying ? 0 : arrive }}>
        <GlassButton title={!shut ? `LOCK IN ${year}` : missed! < story.year ? "FLY LATER ›" : "‹ FLY EARLIER"} disabled={call !== null || shut} onPress={lock} />
      </Animated.View>
    </View>
  );
}

/** The color it goes by, until you're right. */
const WARPED = KIND_COLOR.warp;

/** How many years bring something from the far end of the tunnel to past you. */
const yearsThrough = (span: number): number => Math.max(1, Math.round(span / 28)) * DIAL.rings;

/** The tunnel: rings of light, one for each year (or few years) you pass, coming at you as time goes forward. Drawn once: the year going by doesn't redraw it. */
const Tunnel = memo(function Tunnel({ v, from, span, x, y, still }: { v: Animated.Value; from: number; span: number; x: number; y: number; still: boolean }) {
  const rings = useMemo(() => {
    const years = yearsThrough(span);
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
      <View style={{ position: "absolute", left: -110, top: -110, width: 220, height: 220, backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha(WARPED, still ? 0.16 : 0.26)} 0%, ${withAlpha(WARPED, 0)} 68%)` }} />
      {rings.map((r, i) => {
        const color = i % 2 ? WARPED : N.hue.violet;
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

/** How large what flies past is drawn (points): it's scaled from there, so it isn't blurred while it can be made out. A little light behind each: a phone is as dark as the sky. */
const DRAWN = 40;
const ERA_GLOW = `radial-gradient(circle at 50% 50%, ${withAlpha("#dff6ff", 0.42)} 0%, ${withAlpha("#dff6ff", 0)} 68%)`;

/** What the years had, riding the tunnel's wall toward you and past as they go by: first seen as it comes out from behind the year. Drawn once, like the tunnel. */
const Eras = memo(function Eras({ v, story, x, y }: { v: Animated.Value; story: Warp; x: number; y: number }) {
  const eras = useMemo(() => {
    const years = yearsThrough(story.to - story.from);
    const near = NEAR_AT.map((p) => nearness(p));
    return erasOn(story).map((e) => {
      const at = (p: number) => e.year + (p - ERA.own) * years;
      const along = (by: number) => v.interpolate({ inputRange: NEAR_AT.map(at), outputRange: near.map((s) => s * by), extrapolate: "clamp" });
      return {
        ...e,
        opacity: v.interpolate({ inputRange: [0.3, 0.46, 0.86, 0.96].map(at), outputRange: [0, 1, 1, 0], extrapolate: "clamp" }),
        transform: [{ translateX: along(ERA.wall * Math.cos(e.way)) }, { translateY: along(ERA.wall * Math.sin(e.way)) }, { scale: along(ERA.size / DRAWN) }],
      };
    });
  }, [v, story]);
  const box = DRAWN * 1.5;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", left: x, top: y, width: 0, height: 0 }}>
      {eras.map((e) => (
        <Animated.View key={e.year} style={{ position: "absolute", left: -box / 2, top: -box / 2, width: box, height: box, backgroundImage: ERA_GLOW, opacity: e.opacity, transform: e.transform }}>
          <Text allowFontScaling={false} style={{ width: box, height: box, fontSize: DRAWN, lineHeight: box, textAlign: "center" }}>
            {e.emoji}
          </Text>
        </Animated.View>
      ))}
    </View>
  );
});

/** The ruler of years, sliding under a needle, with the stretch that counts as a hit lit around it, and what a first year ruled out in the dark (`later`: the real one is past it). Drawn once, like the tunnel. */
const Ruler = memo(function Ruler({ v, from, to, per, width, reach, guess, missed, later, answer, close }: { v: Animated.Value; from: number; to: number; per: number; width: number; reach: number; guess: number | null; missed: number | null; later: boolean; answer: number | null; close: boolean }) {
  const loaded = useSciFi();
  const labels = useMemo(() => new Set(labeledYears(from, to)), [from, to]);
  const long = (to - from) * per;
  const shift = v.interpolate({ inputRange: [from, to], outputRange: [0, -long], extrapolate: "clamp" });
  // Half a year past the last one that counts, so its mark is well inside.
  const half = (reach + 0.5) * per;
  // The years between the arrows: each number fades before it would go under one.
  const clear = (width / 2 - NUDGE.edge - NUDGE.size - 20) / per;
  const tint = answer === null ? WARPED : close ? GOLD : LOST;
  const lit = <Lit half={half} tint={tint} />;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      <Band />
      {guess === null ? <View style={{ position: "absolute", left: width / 2 - half, top: 0 }}>{lit}</View> : null}
      <Animated.View style={{ position: "absolute", left: width / 2, top: 0, width: long, height: RULER.height, transform: [{ translateX: shift }] }}>
        {guess === null ? null : <View style={{ position: "absolute", left: (guess - from) * per - half, top: 0 }}>{lit}</View>}
        {Array.from({ length: to - from + 1 }, (_, i) => {
          const y = from + i;
          const big = labels.has(y);
          return <View key={y} style={{ position: "absolute", left: i * per - 0.75, top: big ? 22 : 30, width: 1.5, height: big ? 22 : 12, borderRadius: 1, backgroundColor: withAlpha(big ? "#ffffff" : N.text2, big ? 0.85 : 0.4) }} />;
        })}
        {missed === null ? null : <Shut x={(missed - from) * per + (later ? half : -half)} before={later} long={long} width={width} />}
        {[...labels].map((y) => (
          <Animated.Text key={y} allowFontScaling={false} style={[sciFi(loaded, 0.4), { position: "absolute", left: (y - from) * per - 40, top: 51, width: 80, textAlign: "center", color: N.text2, fontSize: 12, opacity: v.interpolate({ inputRange: [y - clear - 1.2, y - clear, y + clear, y + clear + 1.2], outputRange: [0, 1, 1, 0], extrapolate: "clamp" }) }]}>
            {zeros(String(y), loaded)}
          </Animated.Text>
        ))}
        {missed === null ? null : <Flag x={(missed - from) * per} color={withAlpha(N.text2, 0.9)} text="1ST" />}
        {guess !== null && guess !== answer ? <Flag x={(guess - from) * per} color={answer === null ? "#ffffff" : tint} text="YOU" /> : null}
      </Animated.View>
      <Needle width={width} />
    </View>
  );
});
