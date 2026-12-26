import { memo, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, PanResponder, Platform, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { withAlpha } from "../../lib/glass";
import { PARK, REACH, beside, callOf, counted, farOff, freeOf, inPark, inShort, inWords, leftAt, marksOn, marksPast, nudged, numberAt, onNose, openOf, parkPoints, roundStep, runMs, shutAt, written, type Shot } from "../../lib/troolies/ballpark";
import type { Outcome } from "../../lib/troolies/game";
import { wordWidth } from "../../lib/troolies/layout";
import { nextOf } from "../../lib/troolies/lines";
import type { Guess } from "../../lib/troolies/types";
import { BigType } from "./BigType";
import { Burst } from "./Burst";
import { Band, Called, Flag, HINT_TEXT, Lit, NUDGE, Needle, Nudge, RULER, Shut, Verdict, askStyles, askedIn, callMs, useDial } from "./Dial";
import { Even } from "./Even";
import { feel } from "./feel";
import { GlassButton, Pane } from "./Glass";
import { useMoveOn } from "./hand";
import { GOLD, KIND_COLOR, LOST, N, WON, sciFi, zeros } from "./look";
import { bounce, from01, glide, useArrive, useLater } from "./motion";
import { Reveal } from "./Reveal";
import { seedOfId, type RoundProps } from "./round";
import { Swarm } from "./Swarm";

const PARKED = KIND_COLOR.guess;

/**
 * Ballpark: how many, or how much, really? You drag a dial of powers of ten, and a swarm of whatever
 * it counts grows around you as it goes up. From half of it to twice it counts, which is the lit stretch
 * around the needle. A first shot that's out only tells you which way it is: HIGHER, or LOWER, or a long
 * way either way. Then there's one more. Once it's settled the number runs on to the real one, and the
 * swarm with it, however far that is.
 */
export function BallparkRound({ story, l, still, hint, last, locked, onLock, gone, onAnswer, onShake, onDone }: RoundProps<Guess>) {
  const loaded = useSciFi();
  const later = useLater();
  const moveOn = useMoveOn();
  const { n: real, unit, from } = story;
  const goal = Math.log10(real);
  // Left partway and picked up again: a first shot that missed was spent, and one that settled it runs on from where it was.
  const [left] = useState(() => leftAt(locked, real));
  const [begin] = useState(() => left.settled ?? left.missed ?? from);
  const [n, setN] = useState(begin);
  const [phase, setPhase] = useState<"ask" | "fly" | "there" | "told">(left.settled === null ? "ask" : "fly");
  const [shot, setShot] = useState<Shot>(left.missed === null ? 1 : 2);
  /** The first shot, once it has missed; and the one that's locked in. */
  const [missed, setMissed] = useState<number | null>(left.missed);
  const [said, setSaid] = useState<number | null>(left.settled);
  const [call, setCall] = useState<{ word: string; line: string } | null>(null);
  const [out, setOut] = useState<Outcome | null>(null);
  const [moved, setMoved] = useState(false);
  const [lines] = useState(() => ({ nose: nextOf("nose"), whisker: nextOf("whisker"), park: nextOf("park") }));
  const [paneH, setPaneH] = useState(0);
  // (With Reduce Motion the swarm doesn't rush at you: it changes in steps.)
  const steps = useRef(new Animated.Value(Math.log10(begin))).current;
  const shownN = useRef(begin);
  const mark = useRef(marksPast(Math.log10(begin)));
  const { v, at, drag, letGo, runOn, restAt } = useDial(Math.log10(begin), (place) => {
    if (still) steps.setValue(Math.ceil(place * 2 - 0.05) / 2);
    const x = numberAt(place);
    if (x !== shownN.current) {
      shownN.current = x;
      setN(x);
    }
    const m = marksPast(place);
    if (m === mark.current) return;
    // Each mark on the ruler ticks, and ten times as many can be felt.
    if (Math.floor(m / 9) !== Math.floor(mark.current / 9)) feel.grab();
    else feel.tick();
    mark.current = m;
  });
  const open = useRef(openOf(story, left.missed));
  const free = useRef(freeOf(story, left.missed));
  const outShot = useRef(left.missed);
  const [lowest, highest] = openOf(story, null);
  const long = highest - lowest;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const arrive = useArrive(still, 380, 620);
  const pop = useRef(new Animated.Value(0)).current;

  const within = (x: number) => Math.max(open.current[0], Math.min(open.current[1], x));
  const isShut = (x: number) => shutAt(story, outShot.current, x);
  const settle = (to: number, ms: number) => glide(v, within(to), still ? 1 : ms).start();
  const goTo = (x: number) => {
    if (phaseRef.current !== "ask") return;
    setMoved(true);
    settle(Math.log10(x), 180);
  };
  /** An arrow held down: the number runs up or down, faster and faster, until the finger lifts. */
  const hold = (by: 1 | -1) => {
    if (phaseRef.current !== "ask") return;
    setMoved(true);
    feel.grab();
    runOn(by, open.current[by > 0 ? 1 : 0], long);
  };
  const rest = () => {
    if (phaseRef.current === "ask") settle(restAt(), 200);
  };
  const pan = useMemo(() => {
    let start = 0;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => phaseRef.current === "ask",
      // A drag that starts on an arrow or on the button still turns the dial; a finger that only slips a little there still presses it.
      onMoveShouldSetPanResponderCapture: (_e, g) => phaseRef.current === "ask" && Math.abs(g.dx) > 7 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        v.stopAnimation();
        start = at.current;
      },
      onPanResponderMove: (_e, g) => {
        if (phaseRef.current !== "ask") return;
        setMoved(true);
        drag(Math.max(free.current[0], Math.min(free.current[1], start - g.dx / PARK.perTen)));
      },
      onPanResponderTerminate: letGo,
      onPanResponderRelease: (_e, g) => {
        letGo();
        if (phaseRef.current !== "ask") return;
        // (Let go of on what the first shot ruled out, it goes on to where what's open begins; only touched there, it stays.)
        if (Math.abs(g.vx) < 0.05) return Math.abs(g.dx) >= 2 && isShut(at.current) ? settle(at.current, 200) : undefined;
        // A flick carries on a little.
        settle(start - (g.dx + g.vx * PARK.carry) / PARK.perTen, Math.min(900, 240 + Math.abs(g.vx) * 320));
      },
    });
  }, [v]); // eslint-disable-line react-hooks/exhaustive-deps

  /** A first shot that's out: you're told which way it is, and the dial stays where it is, for you to move. */
  const tellWay = (g: number) => {
    const { up, way } = callOf(g, real);
    later(
      () => {
        if (gone()) return;
        const word = `${way ? "WAY " : ""}${up ? "HIGHER" : "LOWER"}!`;
        const line = nextOf(way ? (up ? "wayHigher" : "wayLower") : up ? "higher" : "lower");
        setCall({ word, line });
        setMissed(g);
        setSaid(null);
        setShot(2);
        open.current = openOf(story, g);
        free.current = freeOf(story, g);
        outShot.current = g;
        setPhase("ask");
        feel.burst();
        if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibility(`${way ? "Way " : ""}${up ? "higher" : "lower"} than ${inWords(g, unit)}. One more shot.`);
        later(() => setCall(null), callMs(still));
      },
      still ? 1 : 520,
    );
  };
  const lock = () => {
    // (What it would lock in is the number that's shown, which is what the button goes by, too.)
    const g = numberAt(at.current);
    if (phaseRef.current !== "ask" || isShut(Math.log10(g))) return;
    phaseRef.current = "fly";
    v.stopAnimation();
    onLock(g);
    shoot(g);
  };
  /** Locked in: on to the real number, unless it's a first shot that's out. */
  const shoot = (g: number) => {
    setSaid(g);
    setPhase("fly");
    setCall(null);
    feel.beam();
    const ok = inPark(g, real);
    if (!ok && shot === 1) return tellWay(g);
    const nose = onNose(g, real);
    const ms = still ? 1 : runMs(Math.abs(Math.log10(g) - goal));
    glide(v, goal, ms, Easing.inOut(Easing.cubic), still ? 0 : 240).start();
    later(
      () => {
        if (gone()) return;
        const o = onAnswer(ok, parkPoints(g, real, shot), { x: l.cx, y: numberY - 6 }, nose ? 0 : shot);
        setOut(o);
        setPhase("there");
        if (!still) {
          pop.setValue(1);
          bounce(pop, 0, 4, 80).start();
        }
        if (nose) {
          feel.burst();
          later(() => feel.right(o.times), 140);
          onShake();
        } else if (ok) feel.right(o.times);
        else feel.wrong();
        moveOn(() => setPhase("told"), 1700);
      },
      ms + (still ? 0 : 280),
    );
  };

  useEffect(() => {
    if (left.settled !== null) later(() => shoot(left.settled!), still ? 1 : 900);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const flying = phase !== "ask";
  const there = phase === "there";
  /** It's still on what the first shot ruled out. */
  const shut = !flying && shutAt(story, missed, Math.log10(n));
  const shown = there ? real : n;
  const w = written(shown, unit);
  const what = counted(story, shown);
  // As large as the longest number on this dial can be, so it doesn't jump about as it grows.
  const size = Math.min(l.small ? 48 : 62, (l.cw - 24) / wordWidth(unit === "$" ? "$950,000" : "950,000"));
  const askTop = l.route + (l.small ? 14 : 20);
  const rulerY = l.next.y - RULER.height - (l.small ? 12 : 22);
  const numberH = size * 1.24 + (l.small ? 20 : 24);
  const numberY = rulerY - (l.small ? 34 : 40) - numberH;
  const skyTop = askTop + (paneH || (l.small ? 88 : 104));
  const reach = Math.max(44, Math.min(l.cw / 2 - 6, 168, (numberY - skyTop) / 2 + (l.small ? 8 : 4)));
  const swarmY = (skyTop + numberY) / 2;
  const close = said !== null && inPark(said, real);
  const nose = said !== null && onNose(said, real);
  /** What's said of a hit. (Not that it's dead on, next to two numbers that aren't the same.) */
  const hit = !close || said === null ? "" : !nose ? lines.park : inShort(said, unit) === inShort(real, unit) ? lines.nose : lines.whisker;

  if (phase === "told" && out && said !== null) {
    return (
      <Reveal
        l={l}
        still={still}
        story={story}
        about={{ text: story.say }}
        stamp={inShort(real, unit)}
        ok={close}
        word={beside(story, said, hit)}
        points={out.points}
        next={last ? "LAND" : "FLY ON"}
        onNext={onDone}
      />
    );
  }
  const button = shot === 2 && missed !== null ? `${missed < real ? "Higher" : "Lower"} than ${inWords(missed, unit)}. One more shot.` : hint && !moved ? "Drag to take a guess" : `Right if it’s ${inWords(Math.ceil(n / 2), unit)} to ${inWords(n * 2, unit)}`;
  return (
    <View {...pan.panHandlers} style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: arrive }]}>
        <Swarm v={still ? steps : v} n={shown} story={story} x={l.cx} y={swarmY} reach={reach} still={still} seed={seedOfId(story.id)} />
      </Animated.View>
      <View collapsable={false} style={{ position: "absolute", left: 0, right: 0, top: skyTop, bottom: 0 }} />

      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: numberY, alignItems: "center" }}>
        <Animated.View style={{ alignItems: "center", transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [1, 1.3] }) }] }}>
          <BigType text={w.figures} size={size} color={there ? (close ? WON : LOST) : flying ? "#ffffff" : N.accent} depth={6} silent />
          <Text allowFontScaling={false} style={[styles.unit, l.small ? { fontSize: 14.5, lineHeight: 20 } : null]}>
            {w.word ? <Text style={[sciFi(loaded, 1), { color: "#ffffff" }]}>{w.word.toUpperCase()}</Text> : null}
            {w.word && what ? "  " : ""}
            {what}
          </Text>
        </Animated.View>
      </View>
      {there && close ? <Burst x={l.cx} y={numberY + size * 0.6} reach={nose ? 240 : 150} color={GOLD} count={nose ? 34 : 14} rings={nose ? 3 : 1} still={still} seed={seedOfId(story.id)} ms={1100} /> : null}
      {call ? <Called {...call} l={l} y={swarmY} color={PARKED} still={still} /> : null}

      <View pointerEvents="none" onLayout={(e) => setPaneH(e.nativeEvent.layout.height)} style={{ position: "absolute", left: l.left + 18, width: l.cw - 36, top: askTop }}>
        <Pane color={PARKED} pad={l.small ? 14 : 17} depth={22}>
          <Text maxFontSizeMultiplier={1.1} style={[askStyles.kicker, sciFi(loaded, 1.4), { color: PARKED }]}>
            BALLPARK
          </Text>
          <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
            <Text allowFontScaling={false} style={{ fontSize: l.small ? 30 : 36 }}>
              {story.emoji}
            </Text>
            <Even {...askedIn(l)} style={{ flex: 1 }}>
              {story.say}
            </Even>
          </View>
        </Pane>
      </View>

      <Animated.View style={{ position: "absolute", left: l.left, width: l.cw, top: rulerY, height: RULER.height, opacity: arrive, transform: [{ translateY: from01(arrive, 40, 0) }] }} pointerEvents="box-none">
        <Tens v={v} story={story} width={l.cw} said={said} missed={missed} answer={there} close={close} />
        <View
          accessible={!flying}
          accessibilityRole="adjustable"
          accessibilityLabel={unit === "$" ? "How much" : `How many ${counted(story)}`}
          accessibilityValue={{ text: inWords(n, unit) }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => goTo(roundStep(n, e.nativeEvent.actionName === "increment" ? 1 : -1))}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />
        {flying ? null : (
          <>
            <Nudge side="left" label="A little less" onPress={() => goTo(nudged(n, -1))} onHold={() => hold(-1)} onRest={rest} />
            <Nudge side="right" label="A little more" onPress={() => goTo(nudged(n, 1))} onHold={() => hold(1)} onRest={rest} />
          </>
        )}
      </Animated.View>

      {phase === "ask" ? (
        <Text maxFontSizeMultiplier={HINT_TEXT} pointerEvents="none" style={[askStyles.hint, { left: l.left, width: l.cw, top: rulerY - (l.small ? 26 : 30) }, shot === 2 ? { color: PARKED, fontWeight: "800" } : null]}>
          {button}
        </Text>
      ) : null}
      {there && said !== null ? (
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: rulerY - (l.small ? 44 : 48), alignItems: "center" }}>
          <Verdict text={hit || `${farOff(said, real)[0]!.toUpperCase()}${farOff(said, real).slice(1)}.`} good={close} still={still} />
        </View>
      ) : null}
      <Animated.View pointerEvents={flying ? "none" : "auto"} style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.next.y, opacity: flying ? 0 : arrive }}>
        <GlassButton title={!shut ? `LOCK IN ${inShort(n, unit)}` : missed! < real ? "GO HIGHER ›" : "‹ GO LOWER"} disabled={call !== null || shut || (missed === null && !moved)} onPress={lock} />
      </Animated.View>
    </View>
  );
}

/** The ruler of powers of ten, sliding under a needle: the stretch that counts as a hit lit around it, and what the first shot ruled out in the dark. Drawn once: the number going by doesn't redraw it. */
const Tens = memo(function Tens({ v, story, width, said, missed, answer, close }: { v: Animated.Value; story: Guess; width: number; said: number | null; missed: number | null; answer: boolean; close: boolean }) {
  const loaded = useSciFi();
  const marks = useMemo(() => marksOn(story), [story]);
  const [lo, hi] = openOf(story, null);
  const per = PARK.perTen;
  const long = (hi - lo) * per;
  const shift = v.interpolate({ inputRange: [lo, hi], outputRange: [0, -long], extrapolate: "clamp" });
  const half = REACH * per;
  // How far from the needle a number can be read before it would go under an arrow.
  const clear = (width / 2 - NUDGE.edge - NUDGE.size - 26) / per;
  const tint = answer ? (close ? GOLD : LOST) : PARKED;
  const xOf = (n: number) => (Math.log10(n) - lo) * per;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      <Band />
      {said === null ? (
        <View style={{ position: "absolute", left: width / 2 - half, top: 0 }}>
          <Lit half={half} tint={tint} />
        </View>
      ) : null}
      <Animated.View style={{ position: "absolute", left: width / 2, top: 0, width: long, height: RULER.height, transform: [{ translateX: shift }] }}>
        {said === null ? null : (
          <View style={{ position: "absolute", left: xOf(said) - half, top: 0 }}>
            <Lit half={half} tint={tint} />
          </View>
        )}
        {marks.map((m) => (
          <View key={m.at} style={{ position: "absolute", left: (m.at - lo) * per - 0.75, top: m.big ? 22 : 30, width: 1.5, height: m.big ? 22 : 12, borderRadius: 1, backgroundColor: withAlpha(m.big ? "#ffffff" : N.text2, m.big ? 0.85 : 0.4) }} />
        ))}
        {missed === null ? null : <Shut x={xOf(missed) + (missed < story.n ? half : -half)} before={missed < story.n} long={long} width={width} />}
        {marks
          .filter((m) => m.big)
          .map((m) => (
            <Animated.Text key={m.at} allowFontScaling={false} numberOfLines={1} style={[sciFi(loaded, 0.2), { position: "absolute", left: (m.at - lo) * per - 60, top: 51, width: 120, textAlign: "center", color: N.text2, fontSize: 12, opacity: v.interpolate({ inputRange: [m.at - clear - 0.12, m.at - clear, m.at + clear, m.at + clear + 0.12], outputRange: [0, 1, 1, 0], extrapolate: "clamp" }) }]}>
              {zeros(m.label, loaded)}
            </Animated.Text>
          ))}
        {missed === null ? null : <Flag x={xOf(missed)} color={withAlpha(N.text2, 0.9)} text={said === null || answer ? "1ST" : ""} />}
        {said === null ? null : <Flag x={xOf(said)} color={answer ? tint : "#ffffff"} text="YOU" />}
      </Animated.View>
      <Needle width={width} />
    </View>
  );
});

const styles = StyleSheet.create({
  unit: { color: N.text, fontSize: 17, lineHeight: 23, fontWeight: "700", textAlign: "center", marginTop: -1 },
});
