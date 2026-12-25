import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { useKeepAwake } from "../../lib/keepAwake";
import { holdNotice } from "../../lib/newReviews";
import { LIGHTS, NUDGES, STAKES, TIMES, across, claimNow, courtOf, endFor, gotIt, newDuel, readingTime, saysTo, settle, stakeOf, whyTo, winnerOf, type Bout, type Duel, type Side, type Slap } from "../../lib/troolies/faceoff";
import { lineSize, sizeIn, wordWidth, type Layout } from "../../lib/troolies/layout";
import { unstranded } from "../../lib/troolies/quotes";
import type { Claim } from "../../lib/troolies/types";
import { useListening } from "./Act";
import { BigType } from "./BigType";
import { Burst } from "./Burst";
import { Fought } from "./FaceOffEnd";
import { feel } from "./feel";
import { GOLD, LIE, LOST, MAX_TEXT, N, OO_INK, SIDES, TROO, ball, burnt, girth, glassOf, sciFi, useGrown, zeros } from "./look";
import { from01, glide, useArrive, useLater } from "./motion";
import { Oo, ooWidth, type OoMood } from "./Oo";

/**
 * Where a Face-Off is: both saying that they're ready, the count, a breath before a light that could
 * settle it, a claim that's up, a hand down on it, the answer, the moment before the next, how it ended,
 * and the stories to read.
 */
type Step = "ready" | "count" | "warn" | "up" | "held" | "told" | "gap" | "over" | "stories";

/** How long each thing takes (ms): one of the three counts, the breath, from the hand to the answer and longer when that could settle it, the answer and more for each letter of its joke, from one claim to the next; and how long after something new a hand on it doesn't count. */
const BEAT = { count: 640, warn: 1300, hold: 700, long: 1750, told: 3300, letter: 36, gap: 420, deaf: 950, turn: 380 } as const;

type Pair = readonly [boolean, boolean];
const NEITHER: Pair = [false, false];
const marked = (pair: Pair, side: Side, on = true): Pair => (side ? [pair[0], on] : [on, pair[1]]);

/** Everything both halves show. */
interface Now {
  step: Step;
  duel: Duel;
  claim: Claim | null;
  slap: Slap | null;
  /** How long after the first hand the other one came down (ms). */
  late: number | null;
  /** Who couldn't wait for the pads to wake up. */
  early: Pair;
  /** Whose hand has come down on something that takes both. */
  down: Pair;
  count: number;
  /** What Oo says while nobody dares, if it's saying anything. */
  nudge: number | null;
  mood: OoMood;
}

/** One left partway, to go on with; or one that somebody starts a light up. */
let left: Duel | null = null;

/**
 * What answers the moment a finger comes down, each of two people's by itself: the app's buttons take
 * one touch at a time, and only once it's lifted. (On a computer a press of the mouse does.)
 */
let touchedAt = 0;
const onHand = (fn: () => void) => ({
  onTouchStart: () => {
    touchedAt = Date.now();
    fn();
  },
  ...(Platform.OS === "web" ? { onMouseDown: () => (Date.now() - touchedAt > 900 ? fn() : undefined) } : null),
});

/**
 * Face-Off: a round for exactly two, with the phone flat between them (lib/troolies/faceoff.ts). Each
 * has a half of it, the far one turned around (a flat turn), with the same claim in both. The pads wake
 * up once there has been time to read; the first hand down says it for both of them, Oo spins around to
 * whoever that was, and the light goes to them or, when they're wrong, across the net.
 */
export function FaceOff({ l, still, deal, onHeard, onHop, onShake, onHome }: { l: Layout; still: boolean; deal(): Claim[]; /** Stories the two of them have been told. */ onHeard(claims: readonly Claim[]): void; onHop(times?: number): void; onShake(): void; onHome(): void }) {
  const later = useLater();
  const listening = useListening();
  const [state, show] = useState<Now>(() => ({ step: "ready", duel: left ?? newDuel(deal()), claim: null, slap: null, late: null, early: NEITHER, down: NEITHER, count: 3, nudge: null, mood: "calm" }));
  // (A hand comes down between two drawings of the screen: what counts is how things are, not how they were last drawn.)
  const now = useRef(state);
  const set = (more: Partial<Now>) => show((now.current = { ...now.current, ...more }));
  useKeepAwake(true, "troolies-faceoff");
  // A review that finishes now is announced once they're done: its notice would come up under the far side's hand.
  useEffect(holdNotice, []);

  // What a step still had coming is dropped as soon as there's another.
  const turn = useRef({ n: 0, at: 0 });
  const to = (step: Step, more: Partial<Now> = {}) => {
    turn.current = { n: turn.current.n + 1, at: Date.now() };
    set({ step, down: NEITHER, ...more });
  };
  const soon = (ms: number, then: () => void) => {
    const { n } = turn.current;
    later(() => (n === turn.current.n ? then() : undefined), ms);
  };

  // While it's nobody's, Oo has an eye on each of them; then it looks at whoever it has turned to.
  const nobodys = !(state.slap && (state.step === "held" || state.step === "told")) && !(state.step === "over" && winnerOf(state.duel) !== null);
  const eyes = useRef({ x: new Animated.Value(0), y: new Animated.Value(0) }).current;
  useEffect(() => {
    glide(eyes.y, nobodys ? 0 : 0.7, still ? 1 : 260).start();
  }, [nobodys, still, eyes]);

  // Oo in the middle, in half turns: even ones face the phone's foot, odd ones the far side, and in between it lies down, so it's nobody's.
  const pose = useRef({ v: new Animated.Value(0.5), at: 0.5 }).current;
  const poseAt = (at: number, ms: number = BEAT.turn, delay = 0) => {
    pose.at = at;
    return glide(pose.v, at, still ? 1 : ms, Easing.out(Easing.cubic), still ? 0 : delay);
  };
  /** The next half turn that faces `side`, at least `more` of them on. */
  const facing = (side: Side, more = 0) => {
    const from = Math.ceil(pose.at + more);
    return from + ((((from - side) % 2) + 2) % 2);
  };

  // How awake each one's pads are (0 to 1), and when they will be; and the jolt they wake up with: it's the starting gun.
  const wake = useRef([new Animated.Value(0), new Animated.Value(0)] as const).current;
  const jolt = useRef([new Animated.Value(0), new Animated.Value(0)] as const).current;
  const wakes = useRef<[number, number]>([0, 0]);
  const rouse = (side: Side, ms: number) => Animated.sequence([glide(wake[side], 1, ms, Easing.linear), ...(still ? [] : [glide(jolt[side], 1, 75), glide(jolt[side], 0, 210)])]).start();

  const begin = () => {
    const next = (n: number) =>
      soon(BEAT.count, () => {
        if (!n) return up();
        set({ count: n });
        feel.grab();
        next(n - 1);
      });
    to("count", { count: 3, claim: null, slap: null, mood: "calm" });
    poseAt(Math.floor(pose.at) + 0.5).start();
    feel.grab();
    next(2);
  };

  const up = () => {
    const { duel } = now.current;
    const claim = claimNow(duel);
    if (!claim) return;
    const put = () => {
      const ms = readingTime(claim.say);
      wakes.current = [Date.now() + ms, Date.now() + ms];
      for (const side of [0, 1] as const) {
        wake[side].setValue(0);
        rouse(side, ms);
      }
      to("up", { claim, slap: null, late: null, early: NEITHER, nudge: null, mood: "calm" });
      soon(ms, feel.beam);
      soon(TIMES.nudge, () => set({ nudge: duel.bouts.length % NUDGES.length, mood: "wow" }));
      soon(TIMES.nudge + 3200, () => set({ nudge: null, mood: "calm" }));
      soon(TIMES.tell, () => tell(null));
    };
    if (!stakeOf(duel, 0)) return put();
    to("warn", { claim: null, slap: null });
    feel.beam();
    soon(BEAT.warn, put);
  };

  /** A hand on TROO or LIE. */
  const slap = (side: Side, troo: boolean) => {
    const { step, early, duel, late, slap: first } = now.current;
    const t = Date.now();
    if (step === "held" && first && first.side !== side && late === null) set({ late: t - turn.current.at });
    if (step !== "up") return;
    if (t < wakes.current[side]) {
      if (early[side]) return;
      // Too soon: that side's pads sleep a little longer.
      wakes.current[side] += TIMES.soon;
      rouse(side, wakes.current[side] - t);
      set({ early: marked(early, side) });
      soon(wakes.current[side] - t, () => set({ early: marked(now.current.early, side, false) }));
      feel.grab();
      return;
    }
    const mine: Slap = { side, troo };
    const hot = stakeOf(duel, 0) !== null;
    to("held", { slap: mine, nudge: null, mood: "wow" });
    feel.burst();
    // Oo spins around to whoever it was; when it could settle it, it takes its time, with a look at the other one too.
    const first_ = facing(side, 1);
    if (!hot || still) poseAt(first_).start();
    else Animated.sequence([poseAt(first_), poseAt(first_ + 1, 300, 260), poseAt(first_ + 2, 300, 200)]).start();
    soon(hot ? BEAT.long : BEAT.hold, () => tell(mine));
  };

  const tell = (mine: Slap | null) => {
    const duel = settle(now.current.duel, mine);
    const bout = duel.bouts[duel.bouts.length - 1]!;
    left = winnerOf(duel) === undefined ? duel : null;
    const right = gotIt(bout);
    to("told", { duel, slap: mine, nudge: null, mood: !mine ? "calm" : right ? "wink" : "oops" });
    onHeard([bout.claim]);
    if (!mine) feel.tap();
    else if (right) feel.right(duel.lights[mine.side]);
    else {
      feel.wrong();
      onShake();
      // Its light goes across the net, and Oo turns around after it.
      soon(620, () => {
        poseAt(facing(across(mine.side), 1)).start();
        set({ mood: "wink" });
      });
    }
    soon(BEAT.told + BEAT.letter * bout.claim.punch.length, next);
  };

  const next = () => {
    if (winnerOf(now.current.duel) !== undefined) {
      const winner = winnerOf(now.current.duel);
      to("over", { claim: null, mood: "wow" });
      if (winner === 0 || winner === 1) poseAt(facing(winner, 1), 620).start();
      feel.win();
      return;
    }
    to("gap", { claim: null, mood: "calm" });
    poseAt(Math.floor(pose.at) + 0.5).start();
    onHop(0.5);
    soon(BEAT.gap, up);
  };

  /** A hand on something that takes both of them: it goes on once the other one's is down too. */
  const hand = (side: Side) => {
    const { step, down, duel } = now.current;
    if (!listening || down[side] || Date.now() - turn.current.at < (step === "ready" ? 0 : BEAT.deaf)) return;
    const all = marked(down, side);
    feel.grab();
    set({ down: all });
    if (!all[0] || !all[1]) return;
    if (step === "ready") begin();
    else if (step === "told") next();
    else if (step === "over") {
      const winner = winnerOf(duel);
      set({ duel: (left = newDuel(deal(), winner === null || winner === undefined ? null : across(winner))) });
      begin();
    }
  };
  const done = () => {
    if (now.current.step !== "over" || Date.now() - turn.current.at < BEAT.deaf) return;
    feel.tap();
    to("stories");
  };

  if (state.step === "stories")
    return (
      <Fought
        l={l}
        still={still}
        duel={state.duel}
        onAgain={() => {
          const winner = winnerOf(now.current.duel);
          onHop(1);
          to("ready", { duel: (left = newDuel(deal(), winner === null || winner === undefined ? null : across(winner))), claim: null, slap: null, mood: "calm" });
          poseAt(Math.floor(pose.at) + 0.5).start();
        }}
        onHome={onHome}
      />
    );

  const c = courtOf(l);
  const eye = l.small ? 26 : 36;
  const half = (side: Side) => <Half key={side} l={l} c={c} side={side} now={state} still={still} wake={wake[side]} jolt={jolt[side]} onSlap={(troo) => slap(side, troo)} onBoth={() => hand(side)} onDone={done} />;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {half(1)}
      {half(0)}
      {/* The net, with Oo in the middle of it. */}
      <View pointerEvents="box-none" style={{ position: "absolute", left: l.left, width: l.cw, top: c.middle - c.net / 2, height: c.net, justifyContent: "center" }}>
        {([0, 1] as const).map((k) => (
          <View key={k} pointerEvents="none" style={{ position: "absolute", top: c.net / 2 - 1, height: 2, width: l.cw / 2 - ooWidth(eye) / 2 - 12, ...(k ? { right: 0 } : { left: 0 }), backgroundImage: `linear-gradient(${k ? 270 : 90}deg, ${withAlpha(N.accent, 0)} 0%, ${withAlpha(N.accent, 0.75)} 100%)` }} />
        ))}
        <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.cw / 2 - ooWidth(eye) / 2, top: c.net / 2 - eye / 2, width: ooWidth(eye), height: eye, transform: [{ rotate: pose.v.interpolate({ inputRange: [0, 2], outputRange: ["0deg", "360deg"] }) }] }}>
          {/* (With a cap, or on its side it would be an 8 in glowing letters.) */}
          <Oo size={eye} still={still} mood={state.mood} wear="cap" look={eyes} apart={nobodys} />
        </Animated.View>
        <Pressable onPress={onHome} accessibilityRole="button" accessibilityLabel="Leave the Face-Off" hitSlop={8} style={({ pressed }) => [styles.close, { opacity: pressed ? 0.6 : 1 }]}>
          <Text allowFontScaling={false} style={styles.x}>
            ✕
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

type Court = ReturnType<typeof courtOf>;

/** One half of it, with its foot at whoever plays there. */
function Half({ l, c, side, now, still, wake, jolt, onSlap, onBoth, onDone }: { l: Layout; c: Court; side: Side; now: Now; still: boolean; wake: Animated.Value; jolt: Animated.Value; onSlap(troo: boolean): void; onBoth(): void; onDone(): void }) {
  const { step, duel, claim, slap, early, down, nudge } = now;
  const color = SIDES[side];
  const bout = step === "told" ? duel.bouts[duel.bouts.length - 1]! : null;
  const padY = c.h - c.pads.h;
  const over = step === "over" ? endFor(side, duel) : null;
  const winner = over ? winnerOf(duel) : undefined;
  const won = winner === side;
  return (
    <View pointerEvents="box-none" style={[{ position: "absolute", left: l.left, width: l.cw, top: c.y[side], height: c.h }, side ? { transform: [{ rotate: "180deg" }] } : null]}>
      <View pointerEvents="none" style={{ position: "absolute", left: -l.left, right: -l.left, top: c.h * 0.3, bottom: -c.foot[side] - 2, backgroundImage: `linear-gradient(0deg, ${withAlpha(color, 0.26)} 0%, ${withAlpha(color, 0)} 100%)` }} />
      {/* Once it's over, the lights go up on whoever won, and down on the other one. */}
      {winner === 0 || winner === 1 ? <Curtain l={l} foot={c.foot[side]} color={won ? color : "#050a16"} alpha={won ? 0.62 : 0.55} still={still} /> : null}
      <Lights c={c} side={side} color={color} duel={duel} flying={step === "told"} still={still} hidden={nudge !== null} />
      {nudge !== null ? <Nudge text={NUDGES[nudge]!} c={c} still={still} /> : null}

      {step === "ready" ? (
        <Ready c={c} side={side} l={l} still={still} color={color} down={down[side]} other={down[across(side)]} duel={duel} onBoth={onBoth} />
      ) : step === "count" ? (
        <Middle c={c}>
          <Pop key={now.count} still={still} from={1.9}>
            <BigType text={String(now.count)} size={l.small ? 78 : 108} color={color} silent />
          </Pop>
        </Middle>
      ) : step === "warn" ? (
        <Middle c={c}>
          <Pop still={still} from={0.4}>
            <Word text={STAKES[stakeOf(duel, side)!]} color={stakeOf(duel, side) === "stop" ? "#ffffff" : GOLD} size={l.small ? 25 : 32} width={c.wide} />
          </Pop>
        </Middle>
      ) : null}

      {claim && (step === "up" || step === "held") ? (
        <Pop key={claim.id} still={still} from={0.7} style={{ position: "absolute", left: c.pads.side + 4, width: c.wide - 8, top: c.say.y, height: c.say.h, alignItems: "center", justifyContent: "center" }}>
          <Say claim={claim} width={c.wide - 8} height={c.say.h} />
        </Pop>
      ) : null}
      {claim && (step === "up" || step === "held")
        ? ([false, true] as const).map((troo) => (
            <Pad
              key={String(troo)}
              x={c.pads.side + (troo ? c.pad + c.pads.gap : 0)}
              y={padY}
              w={c.pad}
              h={c.pads.h}
              title={troo ? "TROO" : "LIE"}
              color={troo ? TROO : LIE}
              wake={wake}
              jolt={jolt}
              still={still}
              label={`${troo ? "Troo" : "Lie"}, ${side ? "far" : "near"} side`}
              tooSoon={early[side]}
              pressed={slap?.side === side && slap.troo === troo}
              faded={step === "held" && !(slap?.side === side && slap.troo === troo)}
              onHand={() => onSlap(troo)}
            />
          ))
        : null}

      {bout ? <Told l={l} c={c} side={side} bout={bout} nth={duel.bouts.length - 1} late={now.late} down={down[side]} still={still} onBoth={onBoth} /> : null}

      {over ? (
        <>
          <Middle c={c}>
            <Pop still={still} from={0.4}>
              <View style={{ alignItems: "center" }}>
                {won ? (
                  <Text allowFontScaling={false} style={{ fontSize: l.small ? 30 : 44, lineHeight: l.small ? 36 : 54 }}>
                    👑
                  </Text>
                ) : null}
                <Word text={over.word} color={won ? GOLD : winner === null ? N.hue.sky : LOST} size={won ? (l.small ? 38 : 60) : winner === null ? (l.small ? 32 : 44) : l.small ? 24 : 32} width={c.wide} />
                <Text maxFontSizeMultiplier={1.1} style={{ color: "#ffffff", fontSize: l.small ? 15 : 17, fontWeight: "700", textAlign: "center", marginTop: l.small ? 4 : 10 }}>
                  {over.line}
                </Text>
              </View>
            </Pop>
          </Middle>
          {won ? <Burst x={l.cw / 2} y={c.say.y + c.say.h / 2} reach={l.cw * 0.62} color={GOLD} count={34} rings={2} still={still} seed={duel.bouts.length} ms={1700} /> : null}
          <Pad x={c.pads.side} y={padY} w={c.pad * 0.72} h={c.pads.h} title="DONE" color={N.text2} still={still} label={`Done, ${side ? "far" : "near"} side: read the stories`} onHand={onDone} quiet />
          <Pad x={c.pads.side + c.pad * 0.72 + c.pads.gap} y={padY} w={c.pad * 1.28} h={c.pads.h} title={down[side] ? "READY ✓" : over.again} color={color} still={still} label={`${over.again}, ${side ? "far" : "near"} side`} pressed={down[side]} onHand={onBoth} />
        </>
      ) : null}
    </View>
  );
}

/** In the middle of where the claim goes. */
const Middle = ({ c, children }: { c: Court; children: ReactNode }) => (
  <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: c.say.y, height: c.say.h, alignItems: "center", justifyContent: "center" }}>
    {children}
  </View>
);

/** Something that comes up, a little too big or too small at first. */
function Pop({ still, from, delay = 0, style, children }: { still: boolean; from: number; delay?: number; style?: object; children: ReactNode }) {
  const v = useArrive(still, delay, 300, true);
  return (
    <Animated.View pointerEvents="none" style={[style, { opacity: v.interpolate({ inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: "clamp" }), transform: still ? [] : [{ scale: from01(v, from, 1, true) }] }]}>
      {children}
    </Animated.View>
  );
}

/** A word or two in raised letters, as large as they fit. */
const Word = ({ text, color, size, width }: { text: string; color: string; size: number; width: number }) => <BigType text={text} size={Math.min(size, (width - 16) / wordWidth(text))} color={color} silent />;

const SAY = [31, 29, 27, 25, 23, 21, 19.5, 18, 17, 16, 15];
/** What it says, as large as it goes, with its emoji over it where there's room. */
function Say({ claim, width, height }: { claim: Claim; width: number; height: number }) {
  const grown = useGrown();
  const emoji = height > 148 ? 40 : 0;
  const size = sizeIn(claim.say, width / grown, (height - (emoji ? emoji * 1.3 : 0)) / grown, SAY, 1.27);
  return (
    <>
      {emoji ? (
        <Text allowFontScaling={false} style={[{ fontSize: emoji, lineHeight: emoji * 1.3 }, girth(claim)]}>
          {claim.emoji}
        </Text>
      ) : null}
      <Text maxFontSizeMultiplier={MAX_TEXT} style={{ color: "#ffffff", fontSize: size, lineHeight: size * 1.25, fontWeight: "800", textAlign: "center" }}>
        {unstranded(claim.say)}
      </Text>
    </>
  );
}

/** The five lights of a side, at the net. The one just won comes flying from the middle of it. */
function Lights({ c, side, color, duel, flying, still, hidden }: { c: Court; side: Side; color: string; duel: Duel; flying: boolean; still: boolean; hidden: boolean }) {
  const { size, gap, y } = c.lights;
  const have = duel.lights[side];
  const last = duel.bouts[duel.bouts.length - 1];
  const wide = LIGHTS * size + (LIGHTS - 1) * gap;
  return (
    <View accessible accessibilityLabel={`${side ? "Far" : "Near"} side: ${have} of ${LIGHTS} lights`} pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: y, alignItems: "center", opacity: hidden ? 0 : 1 }}>
      <View style={{ width: wide, height: size, flexDirection: "row", gap }}>
        {Array.from({ length: LIGHTS }, (_, i) => {
          const isNew = flying && last?.light === side && i === have - 1;
          return (
            <View key={i} style={{ width: size, height: size }}>
              <View style={[StyleSheet.absoluteFill, burnt(color, size)]} />
              {i < have ? isNew ? <Flying key={`new${duel.bouts.length}`} color={color} size={size} dx={wide / 2 - size / 2 - i * (size + gap)} dy={-(c.net / 2 + y + size / 2)} still={still} delay={gotIt(last!) ? 160 : 760} /> : <View style={[StyleSheet.absoluteFill, ball(color, size, 0.8)]} /> : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** On its way to its place; there, it has a white ring around it until the next claim, so nobody has to wonder which one it was. */
function Flying({ color, size, dx, dy, still, delay }: { color: string; size: number; dx: number; dy: number; still: boolean; delay: number }) {
  const v = useArrive(still, delay, 560);
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, ball(color, size, 0.8), { opacity: v.interpolate({ inputRange: [0, 0.06], outputRange: [0, 1], extrapolate: "clamp" }), transform: still ? [] : [{ translateX: from01(v, dx, 0) }, { translateY: from01(v, dy, 0) }, { scale: v.interpolate({ inputRange: [0, 0.55, 1], outputRange: [2.4, 2.1, 1] }) }] }]} />
      <Animated.View style={{ position: "absolute", left: -4, right: -4, top: -4, bottom: -4, borderRadius: size, borderWidth: 2, borderColor: "#ffffff", opacity: v.interpolate({ inputRange: [0, 0.93, 1], outputRange: [0, 0, 1] }), transform: still ? [] : [{ scale: v.interpolate({ inputRange: [0, 0.93, 1], outputRange: [1.8, 1.8, 1] }) }] }} />
    </>
  );
}

/** What comes down over a half once it's over: its own light on the one, the dark on the other. */
function Curtain({ l, foot, color, alpha, still }: { l: Layout; foot: number; color: string; alpha: number; still: boolean }) {
  const v = useArrive(still, 0, 900);
  return <Animated.View pointerEvents="none" style={{ position: "absolute", left: -l.left, right: -l.left, top: 0, bottom: -foot - 2, opacity: from01(v, 0, 1), backgroundImage: `linear-gradient(0deg, ${withAlpha(color, alpha)} 0%, ${withAlpha(color, alpha * 0.7)} 45%, ${withAlpha(color, 0)} 100%)` }} />;
}

/** What Oo says while nobody dares, where the lights were. */
function Nudge({ text, c, still }: { text: string; c: Court; still: boolean }) {
  return (
    <Pop still={still} from={0.6} style={{ position: "absolute", left: c.pads.side, width: c.wide, top: c.lights.y + c.lights.size / 2 - 15, alignItems: "center" }}>
      <View style={styles.nudge}>
        <Text allowFontScaling={false} numberOfLines={1} style={{ color: OO_INK, fontSize: lineSize(text, c.wide - 30, 15, 11), fontWeight: "800" }}>
          {text}
        </Text>
      </View>
    </Pop>
  );
}

/** What it's about, in as few words as it takes, and READY. */
function Ready({ c, side, l, still, color, down, other, duel, onBoth }: { c: Court; side: Side; l: Layout; still: boolean; color: string; down: boolean; other: boolean; duel: Duel; onBoth(): void }) {
  const s = l.small;
  const [mine, theirs] = [duel.lights[side], duel.lights[across(side)]];
  const lines = !duel.bouts.length && mine !== theirs ? [mine > theirs ? "You start a light up." : "They start a light up.", "Put it down flat between you, and on we go."] : duel.bouts.length ? [mine === theirs ? `It’s ${mine} to ${theirs}.` : mine > theirs ? `You’re ahead, ${mine} to ${theirs}.` : `You’re behind, ${mine} to ${theirs}.`, "Put it down flat between you, and on we go."] : ["Lay the phone flat between you.", "The first slap answers for both.", "Right? Your light. Wrong? Theirs.", ...(c.say.h > 130 ? ["First to five."] : [])];
  return (
    <>
      <Middle c={c}>
        <BigType text="FACE-OFF" size={s ? 28 : 38} color={color} />
        <View style={{ marginTop: s ? 6 : 14, gap: s ? 2 : 5, width: c.wide - 8 }}>
          {lines.map((text) => (
            <Text key={text} maxFontSizeMultiplier={1.1} style={{ color: "#ffffff", fontSize: s ? 13.5 : 16, lineHeight: s ? 17.5 : 21, fontWeight: "700", textAlign: "center" }}>
              {unstranded(text)}
            </Text>
          ))}
        </View>
      </Middle>
      <Pad x={c.pads.side} y={c.h - c.pads.h} w={c.wide} h={c.pads.h} title={down ? (other ? "GO!" : "READY ✓") : "I’M READY"} color={color} still={still} label={`Ready, ${side ? "far" : "near"} side`} pressed={down} onHand={onBoth} />
    </>
  );
}

/**
 * A big glass pad that answers the moment a hand comes down on it. Asleep it's dark, filling up with
 * light until it wakes (`wake`), bright all at once and with a `jolt`; without that, it's awake.
 */
function Pad({ x, y, w, h, title, color, wake, jolt, still, label, tooSoon, pressed, faded, quiet, onHand: act }: { x: number; y: number; w: number; h: number; title: string; color: string; wake?: Animated.Value; jolt?: Animated.Value; still: boolean; label: string; /** It's kept asleep a little longer, for a hand that couldn't wait. */ tooSoon?: boolean; pressed?: boolean; faded?: boolean; quiet?: boolean; onHand(): void }) {
  const loaded = useSciFi();
  const v = useArrive(still, 0, 320, true);
  const size = Math.min(w < 130 ? 20 : 38, h * 0.36, (w - 30) / wordWidth(title));
  const awake = wake ? wake.interpolate({ inputRange: [0, 0.995, 1], outputRange: [0, 0, 1] }) : 1;
  const face = mix("#0b1220", color, quiet ? 0.12 : 0.85);
  return (
    <Animated.View collapsable={false} {...onHand(act)} accessible accessibilityRole="button" accessibilityLabel={label} style={{ position: "absolute", left: x, top: y, width: w, height: h, opacity: faded ? 0.28 : 1, transform: still ? [] : [{ scale: from01(v, 0.86, 1, true) }, ...(jolt ? [{ scale: from01(jolt, 1, 1.05) }] : [])] }}>
      {quiet ? null : <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 22, opacity: awake, boxShadow: `0px 0px 20px 1px ${withAlpha(color, 0.6)}` }]} />}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.pad, { top: 6, bottom: -6, borderColor: withAlpha(mix(color, "#000000", 0.45), 0.9), backgroundColor: mix(color, "#000000", 0.7) }]} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.pad, { overflow: "hidden", borderColor: withAlpha(color, 0.5), backgroundColor: mix("#0b1220", color, 0.13), transform: [{ translateY: pressed ? 5 : 0 }] }]}>
        {wake ? <Animated.View style={[StyleSheet.absoluteFill, { borderTopWidth: 2, borderColor: withAlpha(mix(color, "#ffffff", 0.4), 0.95), backgroundColor: withAlpha(color, 0.2), transform: [{ translateY: from01(wake, h, 0) }] }]} /> : null}
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: awake, backgroundColor: pressed ? mix(face, "#ffffff", 0.22) : face, backgroundImage: "linear-gradient(172deg, rgba(255, 255, 255, 0.3) 0px, rgba(255, 255, 255, 0.05) 34px, rgba(255, 255, 255, 0) 66px)" }]} />
      </View>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", transform: [{ translateY: pressed ? 5 : 0 }] }]}>
        <Animated.View style={{ opacity: wake ? wake.interpolate({ inputRange: [0, 0.995, 1], outputRange: [0.4, 0.4, 1] }) : 1 }}>
          <BigType text={title} size={size} color={quiet ? "#dbe4f5" : "#ffffff"} side={quiet ? undefined : mix(color, "#000000", 0.62)} silent glow={false} />
        </Animated.View>
        {tooSoon ? (
          <Text allowFontScaling={false} style={[sciFi(loaded, 0.8), { position: "absolute", left: 0, right: 0, top: Math.max(5, (h - size * 1.24) / 4 - 7), textAlign: "center", color: "#ffffff", fontSize: 13 }]}>
            {zeros("TOO SOON", loaded)}
          </Text>
        ) : null}
      </View>
    </Animated.View>
  );
}

const PUNCH = [20, 19, 18, 17, 16, 15, 14];
/** The answer: what it means for this side, what was said, and on a pane where the pads were, what it is and why that's funny. A hand anywhere on it: read it, go on. */
function Told({ l, c, side, bout, nth, late, down, still, onBoth }: { l: Layout; c: Court; side: Side; bout: Bout; nth: number; late: number | null; down: boolean; still: boolean; onBoth(): void }) {
  const s = l.small;
  const grown = useGrown(1.15);
  const { claim, slap, light } = bout;
  const answer = claim.troo ? TROO : LIE;
  const emoji = s ? 42 : 56;
  const inner = c.wide - 2 * (s ? 12 : 16) - emoji * 1.2 - (s ? 10 : 14);
  const word = saysTo(side, bout, nth);
  const paneH = Math.max(c.pads.h, s ? 104 : 0);
  const top = c.h - paneH;
  const say = sizeIn(claim.say, c.wide / grown, (s ? 36 : 62) / grown, [17, 16, 15, 14, 13], 1.3);
  return (
    <View {...onHand(onBoth)} collapsable={false} style={StyleSheet.absoluteFill}>
      <View pointerEvents="none" style={{ position: "absolute", left: c.pads.side, width: c.wide, top: c.lights.y + c.lights.size + 2, height: top - c.lights.y - c.lights.size - 6, alignItems: "center", justifyContent: "center" }}>
        <Pop still={still} from={light === side ? 0.4 : 1.5} delay={slap && !gotIt(bout) && slap.side !== side ? 620 : 0}>
          <View style={{ alignItems: "center" }}>
            <Word text={word} color={!slap ? "#ffffff" : light === side ? GOLD : LOST} size={s ? 25 : 38} width={c.wide} />
            <Text allowFontScaling={false} numberOfLines={1} style={{ color: "#ffffff", fontSize: s ? 13.5 : 16, fontWeight: "800", marginTop: s ? 0 : 5 }}>
              {whyTo(side, bout, late)}
            </Text>
          </View>
        </Pop>
        <Text maxFontSizeMultiplier={1.15} style={{ color: N.text2, fontSize: say, lineHeight: say * 1.28, fontWeight: "600", textAlign: "center", marginTop: s ? 3 : 10 }}>
          {unstranded(claim.say)}
        </Text>
      </View>
      <Pop still={still} from={0.8} style={{ position: "absolute", left: c.pads.side, width: c.wide, top, height: paneH }}>
        <View style={[StyleSheet.absoluteFill, styles.pad, { borderColor: withAlpha(answer, 0.95), backgroundColor: withAlpha(glassOf(answer, 0.24), 0.96), boxShadow: `0px 0px 20px ${withAlpha(answer, 0.4)}`, flexDirection: "row", alignItems: "center", paddingHorizontal: s ? 12 : 16, gap: s ? 10 : 14 }]}>
          <Text allowFontScaling={false} style={[{ width: emoji * 1.2, fontSize: emoji, lineHeight: emoji * 1.2, textAlign: "center" }, girth(claim)]}>
            {claim.emoji}
          </Text>
          <View style={{ width: inner }}>
            <View style={{ alignItems: "flex-start" }}>
              <BigType text={claim.troo ? "TROO" : "LIE"} size={s ? 21 : 27} color={answer} />
            </View>
            <Text maxFontSizeMultiplier={1.15} style={{ color: "#ffffff", fontWeight: "800", marginTop: s ? 3 : 7, ...lined(sizeIn(claim.punch, inner / grown, (paneH - (s ? 46 : 62)) / grown, PUNCH, 1.27)) }}>
              {unstranded(claim.punch)}
            </Text>
          </View>
          {down ? (
            <Text allowFontScaling={false} style={{ position: "absolute", right: 12, top: 8, color: answer, fontSize: 17, fontWeight: "900" }}>
              ✓
            </Text>
          ) : null}
        </View>
      </Pop>
    </View>
  );
}
const lined = (size: number) => ({ fontSize: size, lineHeight: size * 1.25 });

const styles = StyleSheet.create({
  pad: { borderRadius: 22, borderWidth: 1.6 },
  nudge: { backgroundColor: N.accent, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 5 },
  close: { position: "absolute", left: 12, width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: withAlpha("#0b1220", 0.72), borderWidth: 1, borderColor: withAlpha("#ffffff", 0.2) },
  x: { color: "#e2e8f0", fontSize: 15, fontWeight: "700" },
});
