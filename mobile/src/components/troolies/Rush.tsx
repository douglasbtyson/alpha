import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, PanResponder, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { dayOf } from "../../lib/troolies/flight";
import { RUSH, jokeMs, passes, rushAnswer, rushLate, rushOver, rushTimes, startRush, type RushRun } from "../../lib/troolies/game";
import { evenWidth, inTwo, type Layout } from "../../lib/troolies/layout";
import { nextOf } from "../../lib/troolies/lines";
import { fitted, newLooks, wornOn } from "../../lib/troolies/looks";
import { flickSide, leanOf } from "../../lib/troolies/space";
import { currentProgress } from "../../lib/troolies/store";
import type { Claim } from "../../lib/troolies/types";
import { DEAF_MS } from "./Act";
import { BigType } from "./BigType";
import { Burst } from "./Burst";
import { useClock } from "./clock";
import { Even } from "./Even";
import { feel } from "./feel";
import { GlassButton, Pane } from "./Glass";
import { heatColor } from "./Heat";
import { Close, Orb, Score } from "./Hud";
import { GOLD, LIE, LOST, MAX_TEXT, N, SPHERE_COLORS, TROO, WON, glowText, sciFi, useGrown, zeros, numerals } from "./look";
import { useMoveOn, useOnceLifted } from "./hand";
import { bounce, from01, glide, useArrive, useFloat, useLater } from "./motion";
import { Oo, ooWidth, upOf, useWorn, type OoMood } from "./Oo";
import { Poke } from "./Poke";
import { RushEnd } from "./RushEnd";

/**
 * Rush: a minute, and claims coming at you one after another. Swipe each left (LIE) or right (TROO),
 * or tap a side. After each, the clock stands still while its joke is told, big; a touch goes on. Three
 * in a row is worth double, and so on up; a right one buys a moment, a wrong one costs two seconds and
 * a sphere, and the third ends it. Most are stories you've met, and Oo has flipped about half of those. When the time runs out, the one you were on is told too, for as long as you like.
 * Once you're past your best, with the clock still going, the score turns gold: from there every one is a new best.
 */
export function Rush({ l, still, hint, claims, best, onHop, onShake, onOver, onAgain, onLooks, onHome }: { l: Layout; still: boolean; /** The first one: how it's played is told before it starts. */ hint: boolean; claims: Claim[]; best: number; onHop(times?: number): void; onShake(): void; onOver(r: RushRun): void; onAgain(): void; onLooks(): void; onHome(): void }) {
  const [stage, setStage] = useState<"ready" | "go" | "over">("ready");
  const [end, setEnd] = useState<RushRun | null>(null);
  // The best so far, and what was kept, before this one counted.
  const was = useRef(best).current;
  const before = useRef(currentProgress()).current;
  // It counts once: when it's over, or when it's left with something answered.
  const counted = useRef(false);
  const count = (r: RushRun) => {
    if (counted.current || !r.answered.length) return;
    counted.current = true;
    onOver(r);
  };
  if (stage === "over" && end) return <RushEnd l={l} still={still} run={end} claims={claims} best={was} came={wornOn(before, dayOf(new Date()))} won={newLooks(before, currentProgress())} onAgain={onAgain} onLooks={onLooks} onHome={onHome} />;
  if (stage === "ready")
    return (
      <Ready
        l={l}
        still={still}
        hint={hint}
        onHome={onHome}
        onGo={() => {
          onHop();
          setStage("go");
        }}
      />
    );
  return (
    <Going
      l={l}
      still={still}
      hint={hint}
      claims={claims}
      best={was}
      onHop={onHop}
      onShake={onShake}
      onLeave={(r) => {
        count(r);
        onHome();
      }}
      onOver={(r) => {
        count(r);
        setEnd(r);
        setStage("over");
        onHop();
      }}
    />
  );
}

/** How long each of 3, 2, 1 is up (ms). */
const COUNT_MS = 520;

/** Before it starts: the first time, how it's played; and then 3, 2, 1. */
function Ready({ l, still, hint, onGo, onHome }: { l: Layout; still: boolean; hint: boolean; onGo(): void; onHome(): void }) {
  const loaded = useSciFi();
  const later = useLater();
  const moveOn = useMoveOn();
  const [count, setCount] = useState(0);
  const { eye, down } = fitted(l.small ? 54 : 70, upOf(useWorn()), l.page.y + l.page.h * 0.2 - l.hud.y - l.hud.h);
  const started = useRef(false);
  const start = () => {
    if (started.current) return;
    started.current = true;
    [3, 2, 1].forEach((n, i) =>
      later(() => {
        setCount(n);
        feel.grab();
      }, i * COUNT_MS),
    );
    // (Not from under a finger that's still poking Oo: an iPhone would lose the first answer for it.)
    moveOn(onGo, 3 * COUNT_MS);
  };
  useEffect(() => {
    if (!hint) later(start, 420);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Close l={l} label="Back to the start" onPress={onHome} />
      <View style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.page.y + l.page.h * 0.2, alignItems: "center" }} pointerEvents="box-none">
        <View style={{ paddingTop: down }}>
          <Poke still={still} size={eye}>
            {(poked) => <Oo size={eye} still={still} mood={poked ?? "wow"} />}
          </Poke>
        </View>
        <BigType text="RUSH" size={l.small ? 50 : 62} color={N.hue.sky} style={{ marginTop: 18 }} />
        {count ? (
          <Count key={count} n={count} still={still} />
        ) : hint ? (
          <View style={{ marginTop: 16, alignSelf: "stretch" }}>
            <Pane color={N.hue.sky} pad={20}>
              {[
                ["60", "seconds on the clock"],
                ["‹ ›", "Swipe left for LIE, right for TROO"],
                ["3", "misses and it’s over"],
              ].map(([mark, text]) => (
                <View key={text} style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 6 }}>
                  <Text allowFontScaling={false} accessibilityLabel={mark} style={[sciFi(loaded, 0.5), { color: N.hue.sky, fontSize: 18, width: 46, textAlign: "center" }]}>
                    {zeros(mark!, loaded)}
                  </Text>
                  <Text maxFontSizeMultiplier={MAX_TEXT} style={{ flex: 1, color: "#ffffff", fontSize: 17, lineHeight: 23, fontWeight: "600" }}>
                    {text}
                  </Text>
                </View>
              ))}
            </Pane>
          </View>
        ) : null}
      </View>
      {hint && !count ? (
        <View style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.next.y }}>
          <GlassButton
            title="GO"
            color={N.hue.sky}
            onPress={() => {
              feel.tap();
              start();
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

function Count({ n, still }: { n: number; still: boolean }) {
  const v = useArrive(still, 0, COUNT_MS - 40);
  return (
    <Animated.View style={still ? { marginTop: 40 } : { marginTop: 40, opacity: v.interpolate({ inputRange: [0, 0.2, 0.75, 1], outputRange: [0, 1, 1, 0.2] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [2.4, 0.8] }) }] }}>
      <BigType text={String(n)} size={96} color={GOLD} />
    </Animated.View>
  );
}

/** What's said of one you'd met that came back told the other way around takes this much longer to read (ms). */
const FLIPPED_MS = 650;

/** How long the one the time ran out on stays, whatever's tapped (ms). */
const LAST_MS = 750;

/** The answer to a claim, as it's told: right, wrong, or (null) the one you were on when the time ran out. */
interface Joke {
  n: number;
  claim: Claim;
  ok: boolean | null;
  points: number;
  /** It took you past your best. */
  record?: boolean;
  /** Under its joke, when it's one you'd met, and it got you told the other way around. */
  flip: string | null;
}

function Going({ l, still, hint, claims, best, onHop, onShake, onOver, onLeave }: { l: Layout; still: boolean; /** The first one: that a tap goes on is told with the first joke. */ hint: boolean; claims: Claim[]; /** The best so far; 0 the first time. */ best: number; onHop(times?: number): void; onShake(): void; onOver(r: RushRun): void; /** Left before it was over: what was answered still counts. */ onLeave(r: RushRun): void }) {
  const [run, setRun] = useState(startRush);
  const live = useRef(run);
  const [at, setAt] = useState(0);
  const atRef = useRef(0);
  const [joke, setJoke] = useState<Joke | null>(null);
  const [gone, setGone] = useState<{ n: number; claim: Claim; side: -1 | 1; ok: boolean; x: number }[]>([]);
  const [mood, setMood] = useState<OoMood>("calm");
  // It's over, or being left: nothing more can be answered. `slam`: the words that say why, big.
  const over = useRef(false);
  const left = useRef(false);
  const [slam, setSlam] = useState<{ text: string; color: string } | null>(null);
  /** The one that took you past your best: from there on the score is gold. */
  const [recordAt, setRecordAt] = useState<number | null>(null);
  const later = useLater();
  const onceLifted = useOnceLifted();
  const lean = useRef(new Animated.Value(0)).current;
  const x = useRef(new Animated.Value(0)).current;

  // With VoiceOver on, a joke takes longer to hear than to read. (Browsers always say it's on.)
  const slow = useRef(false);
  useEffect(() => {
    if (Platform.OS !== "web") void AccessibilityInfo.isScreenReaderEnabled().then((on) => (slow.current = on));
  }, []);

  // What comes after the joke that's up: once it has been up long enough, or at a touch.
  const next = useRef<(() => void) | null>(null);
  /** When the last joke went, or the count before the first claim: a tap that was still meant for that isn't an answer to the claim that has only just come up. */
  const went = useRef(Date.now());
  /** When the one the time ran out on came up: a touch that was still an answer to it doesn't take it away unread. */
  const lastUp = useRef(0);
  const goOn = () => {
    const f = next.current;
    next.current = null;
    went.current = Date.now();
    setJoke(null);
    f?.();
  };
  const touched = () => {
    if (Date.now() - lastUp.current >= LAST_MS) goOn();
  };
  const tell = (j: Omit<Joke, "n" | "flip">, then: () => void) => {
    next.current = then;
    if (j.ok === null) lastUp.current = Date.now();
    const { punch, troo, flipped } = j.claim;
    const flip = flipped && j.ok === false ? nextOf("turnedAround") : null;
    setJoke({ ...j, n: atRef.current, flip });
    if (slow.current) AccessibilityInfo.announceForAccessibility(`${j.ok === null ? "Time’s up." : j.ok ? "Right." : "Wrong."} It’s ${troo ? "troo" : "a lie"}. ${punch}${flip ? ` ${flip}` : ""}${j.record ? " A new best." : ""}`);
    // (There's no hurry with the last one: it waits for a touch.)
    if (j.ok === null && !slow.current) return;
    later(
      () => {
        if (next.current === then) goOn();
      },
      jokeMs(punch.length, j.ok === true) * (slow.current ? 2.6 : 1) + (j.ok === null ? 500 : 0) + (flip ? FLIPPED_MS : 0),
    );
  };

  // (The touch that goes on from the last joke is still down.)
  const finish = () => onceLifted(() => (left.current ? undefined : onOver(live.current)));
  /** The words that end it, slammed down; then on. */
  const ends = (text: string, color: string, then: () => void) => {
    over.current = true;
    Animated.parallel([glide(x, 0, 160), glide(lean, 0, 160)]).start();
    setSlam({ text, color });
    feel.burst();
    onShake();
    later(() => {
      setSlam(null);
      if (!left.current) then();
    }, 950);
  };
  const clock = useClock(RUSH.ms, feel.tick, () => {
    const c = claims[atRef.current];
    if (c) live.current = rushLate(live.current, c);
    ends("TIME!", N.hue.sky, () => (c ? tell({ claim: c, ok: null, points: 0 }, finish) : finish()));
  });
  useEffect(() => clock.go(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const claim = claims[at];
  /** Says whether it was taken as an answer. */
  const reply = (side: -1 | 1, dx = 0): boolean => {
    // While a joke is up, a tap on a side goes on, like any touch.
    if (next.current) {
      touched();
      return false;
    }
    const c = claims[atRef.current];
    if (!c || over.current || Date.now() - went.current < DEAF_MS) return false;
    const r = rushAnswer(live.current, c, side === 1);
    const record = passes(best, live.current.score, r.run.score);
    live.current = r.run;
    setRun(r.run);
    clock.stop();
    clock.add(r.ok ? RUSH.gainMs : -RUSH.loseMs);
    setGone((all) => [...all.slice(-2), { n: atRef.current, claim: c, side, ok: r.ok, x: dx }]);
    setMood(record ? "wow" : r.ok ? "wink" : "dizzy");
    lean.setValue(0);
    x.setValue(0);
    if (r.ok) {
      feel.right(r.times);
      if (!still) onHop(0.16 + r.times * 0.12);
      if (record) {
        setRecordAt(atRef.current);
        later(feel.gold, 340);
      }
    } else {
      feel.wrong();
      onShake();
    }
    tell({ claim: c, ok: r.ok, points: r.points, record }, () => {
      setMood("calm");
      atRef.current++;
      if (rushOver(r.run)) ends("3 MISSES", LOST, finish);
      else if (atRef.current >= claims.length) ends("ALL OF THEM!", GOLD, finish);
      else if (clock.left() <= 0) ends("TIME!", N.hue.sky, finish);
      else {
        setAt(atRef.current);
        clock.go();
      }
    });
    return true;
  };
  const now = useRef({ reply, touched });
  now.current = { reply, touched };

  const pan = useMemo(() => {
    const back = () => Animated.parallel([bounce(x, 0, 6, 90), bounce(lean, 0, 6, 90)]).start();
    // The touch that goes on from a joke does nothing else: it can't answer the next claim by accident.
    let spent = false;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => next.current !== null || !over.current,
      onMoveShouldSetPanResponder: (_e, g) => !over.current && Math.abs(g.dx) > 6,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        spent = next.current !== null;
        if (spent) now.current.touched();
      },
      onPanResponderMove: (_e, g) => {
        if (spent || over.current) return;
        x.setValue(g.dx);
        lean.setValue(leanOf(g.dx));
      },
      onPanResponderRelease: (_e, g) => {
        if (spent || over.current) return;
        const side = flickSide(g.dx, 0, g.vx, 0);
        // (Too soon after a joke for anybody to have read it, it isn't taken, and the card comes back.)
        if (!side || !now.current.reply(side, g.dx)) back();
      },
      onPanResponderTerminate: back,
    });
  }, [x, lean]);

  const times = rushTimes(run.streak + 1);
  const lit = Math.max(0, RUSH.misses - run.wrong);
  const btnH = 62;
  const btnY = l.h - Math.max(l.bottom, 12) - btnH - 8;
  // Oo peeks over the card, which hangs from the same height whatever its words take; what's told comes up under Oo.
  const cardTop = l.route + Math.round((btnY - l.route) * (l.small ? 0.22 : 0.33));
  const { eye } = fitted(l.small ? 46 : 60, upOf(useWorn()), cardTop - l.route - (l.small ? 46 : 56));
  const ooTop = cardTop - eye * PEEK;
  const told = { top: ooTop + eye + (l.small ? 8 : 16), height: 0 };
  told.height = btnY - (l.small ? 34 : 60) - told.top;
  const cardH = btnY - cardTop - (l.small ? 26 : 40);
  const wide = l.cw - 36;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* Each side lights up as you lean toward it. */}
      {([-1, 1] as const).map((side) => (
        <Animated.View
          key={side}
          pointerEvents="none"
          style={{ position: "absolute", top: 0, bottom: 0, width: l.w * 0.5, ...(side === 1 ? { right: 0 } : { left: 0 }), backgroundImage: `linear-gradient(${side === 1 ? 270 : 90}deg, ${withAlpha(side === 1 ? TROO : LIE, 0.55)} 0%, ${withAlpha(side === 1 ? TROO : LIE, 0)} 100%)`, opacity: lean.interpolate({ inputRange: [-1, 0, 1], outputRange: side === 1 ? [0, 0, 1] : [1, 0, 0], extrapolate: "clamp" }) }}
        />
      ))}
      <View {...pan.panHandlers} style={StyleSheet.absoluteFill} />
      <Close
        l={l}
        label="Leave Rush"
        onPress={() => {
          left.current = true;
          over.current = true;
          next.current = null;
          clock.stop();
          onLeave(live.current);
        }}
      />
      <View pointerEvents="none" style={{ position: "absolute", left: l.left, width: l.cw, top: l.hud.y, height: l.hud.h }}>
        <View accessible accessibilityLabel={`${lit} ${lit === 1 ? "miss" : "misses"} left`} style={{ ...StyleSheet.absoluteFill, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 13 }}>
          {SPHERE_COLORS.map((c, i) => (
            <Orb key={c} color={c} on={i < lit} still={still} />
          ))}
        </View>
        <Score score={run.score} times={times} gold={recordAt !== null} said={joke && joke.n === recordAt ? "NEW BEST!" : undefined} still={still} ms={300} />
      </View>
      {recordAt !== null ? <Burst x={l.left + l.cw - 46} y={l.hud.y + l.hud.h / 2} reach={96} color={GOLD} count={18} rings={2} still={still} seed={run.score} ms={1100} /> : null}
      {/* The clock: paler while it stands still. */}
      <View pointerEvents="none" style={{ position: "absolute", left: l.left + 18, width: wide, top: l.route - 3, height: 7, borderRadius: 4, overflow: "hidden", backgroundColor: withAlpha("#ffffff", 0.12) }}>
        <Animated.View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: wide, borderRadius: 4, backgroundColor: joke ? "#dbeafe" : clock.late ? LIE : N.hue.sky, transform: [{ translateX: from01(clock.bar, -wide, 0) }] }} />
      </View>
      <View pointerEvents="none" style={{ position: "absolute", left: l.cx - ooWidth(eye) / 2, top: ooTop }}>
        <Oo size={eye} still={still} mood={mood} look={{ x: lean, y: lookDown }} />
      </View>

      {/* (Not while a joke or the end is there: they take its place.) */}
      {claim && !joke && !slam && !over.current ? <Card key={claim.id} claim={claim} top={cardTop} l={l} still={still} heat={times} x={x} lean={lean} /> : null}
      {gone.map((g) => (
        <GoneCard key={g.n} {...g} top={cardTop} height={cardH} l={l} still={still} />
      ))}
      {joke ? <Told key={joke.n} {...joke} {...told} l={l} still={still} /> : null}
      {joke && ((hint && joke.n === 0) || joke.ok === null) ? (
        <Text pointerEvents="none" maxFontSizeMultiplier={1.15} style={{ position: "absolute", left: l.left, width: l.cw, top: btnY - (l.small ? 26 : 34), color: N.text2, fontSize: 15, lineHeight: 20, fontWeight: "600", textAlign: "center" }}>
          {joke.ok === null ? "Tap to see how you did" : "The clock’s stopped. Tap to go on."}
        </Text>
      ) : null}

      <View style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: btnY, height: btnH, flexDirection: "row", gap: 14 }} pointerEvents="box-none">
        <Side side={-1} onPress={() => reply(-1)} />
        <Side side={1} onPress={() => reply(1)} />
      </View>
      {slam ? (
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: cardTop + cardH / 2 - 40, alignItems: "center" }}>
          <Slam {...slam} size={Math.min(54, (l.cw - 40) / (slam.text.length * 0.86))} still={still} />
        </View>
      ) : null}
    </View>
  );
}

/** How much of Oo shows over the card. */
const PEEK = 0.74;
const lookDown = new Animated.Value(0.9);

/** Words coming down hard. */
function Slam({ text, color, size, still }: { text: string; color: string; size: number; still: boolean }) {
  const v = useArrive(still, 0, 300, true);
  return (
    <Animated.View style={{ transform: [{ scale: from01(v, 2.6, 1, true) }], opacity: from01(v, 0, 1) }}>
      <BigType text={text} size={size} color={color} />
    </Animated.View>
  );
}

function CardFace({ claim, l, lean, color, strong }: { claim: Claim; l: Layout; lean?: Animated.Value; color: string; strong?: boolean }) {
  const long = claim.say.length;
  const size = (long > 66 ? 25 : long > 44 ? 28 : 31) - (l.small ? 5 : 0);
  return (
    <Pane color={color} lean={lean} strong={strong} solid={0.97} pad={l.small ? 18 : 24}>
      <Text allowFontScaling={false} style={{ fontSize: l.small ? 38 : 58, textAlign: "center", marginBottom: l.small ? 6 : 12 }}>
        {claim.emoji}
      </Text>
      <Even room={l.cw - 39 - 2 * (l.small ? 18 : 24)} size={size} lead={Math.round(size * 1.26)} grows={1.15} centered>
        {claim.say}
      </Even>
    </Pane>
  );
}

/** The claim to answer: it comes out of the distance fast, its edge as hot as your streak, and follows your finger. */
function Card({ claim, top, l, still, heat, x, lean }: { claim: Claim; top: number; l: Layout; still: boolean; heat: number; x: Animated.Value; lean: Animated.Value }) {
  const v = useArrive(still, 0, 260);
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left + 18, width: l.cw - 36, top, opacity: from01(v, 0, 1), transform: [{ translateX: x }, { rotate: x.interpolate({ inputRange: [-200, 200], outputRange: ["-9deg", "9deg"] }) }, { scale: from01(v, 0.35, 1) }] }}>
      <CardFace claim={claim} l={l} lean={lean} color={heatColor(heat)} strong={heat > 1} />
    </Animated.View>
  );
}

/** One just answered, flying off to its side in the color of how it went. */
function GoneCard({ claim, side, ok, x, top, height, l, still }: { claim: Claim; side: -1 | 1; ok: boolean; x: number; top: number; height: number; l: Layout; still: boolean }) {
  const v = useArrive(false, 0, still ? 120 : 380);
  return (
    <>
      <Animated.View
        pointerEvents="none"
        // (It stays, see-through, until the next one goes: VoiceOver has the new card to read.)
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          position: "absolute",
          left: l.left + 18,
          width: l.cw - 36,
          top,
          opacity: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 0.9, 0] }),
          transform: still ? [] : [{ translateX: from01(v, x, side * l.w * 1.05) }, { translateY: from01(v, 0, ok ? -60 : 120) }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: [`${x * 0.045}deg`, `${side * (ok ? 20 : 46)}deg`] }) }],
        }}
      >
        <CardFace claim={claim} l={l} color={ok ? WON : LOST} />
      </Animated.View>
      <Burst x={side === 1 ? l.w - 30 : 30} y={top + height / 2} reach={120} color={ok ? WON : "#94a3b8"} count={ok ? 10 : 6} rings={1} still={still} seed={claim.id.length + (ok ? 1 : 0)} ms={620} />
    </>
  );
}

/** How far the dark around a joke reaches (points). */
const GLOW = 8;

/** What a claim was, and its joke, big, in the card's place, under what was said: the joke is on that. The clock stands still for it. */
function Told({ claim, ok, points, flip, top, height, l, still }: Joke & { top: number; height: number; l: Layout; still: boolean }) {
  const loaded = useSciFi();
  const word = useArrive(still, still ? 0 : 60, 300, true);
  const line = useArrive(still, still ? 0 : 200, 260);
  const float = useFloat(still, 2200);
  // (On the smallest phone with larger text it can be taller than its place: then it's drawn a little smaller, so that it stays off Oo's eyes.)
  const [tall, setTall] = useState(0);
  const fit = tall > height ? height / tall : 1;
  // (Gold for right and violet for wrong, as everywhere: a big rose LIE you had caught looked like a miss.)
  const color = ok === null ? (claim.troo ? TROO : LIE) : ok ? WON : LOST;
  const size = (claim.punch.length > 34 ? 25 : 28) - (l.small ? 3 : 0);
  const grown = useGrown(1.15);
  const joke = inTwo(claim.punch, l.cw - 54, size * grown);
  // (With the room its glow takes on either side.)
  const jokeIn = joke.includes("\n") ? undefined : evenWidth(joke, l.cw - 52, size * grown) + 2 * GLOW;
  return (
    <View pointerEvents="none" accessible accessibilityLiveRegion="polite" style={{ position: "absolute", left: l.left + 26, width: l.cw - 52, top, height, justifyContent: "center" }}>
      <View onLayout={(e) => setTall(e.nativeEvent.layout.height)} style={{ alignItems: "center", transform: [{ scale: fit }] }}>
        <Animated.View style={{ opacity: line }}>
          <Even room={l.cw - 52} size={l.small ? 14.5 : 17} lead={l.small ? 19 : 23} grows={1.15} centered style={{ color: N.text2, fontWeight: "600", marginBottom: l.small ? 8 : 14 }}>
            {claim.say}
          </Even>
        </Animated.View>
        {ok === null ? null : (
          <Animated.View style={{ opacity: line }}>
            <Text allowFontScaling={false} accessibilityLabel={ok ? `${points} points.` : "Nope."} style={[sciFi(loaded, 1.2), { color: ok ? GOLD : LOST, fontSize: ok ? 20 : 17, marginBottom: 8 }]}>
              {ok ? `+${numerals(points, loaded)}` : "NOPE"}
            </Text>
          </Animated.View>
        )}
        <Animated.View style={{ opacity: from01(word, 0, 1), transform: [{ scale: from01(word, 1.9, 1, true) }, { rotate: "-4deg" }] }}>
          <BigType text={claim.troo ? "TROO" : "LIE"} size={l.small ? 46 : 58} color={color} />
        </Animated.View>
        <Animated.View style={{ marginTop: l.small ? 14 : 22, alignItems: "center", opacity: line, transform: [{ translateY: from01(line, 18, 0) }, { translateY: from01(float, -1.5, 1.5) }] }}>
          <Text maxFontSizeMultiplier={1.15} style={[{ color: "#ffffff", fontSize: size, lineHeight: Math.round(size * 1.28), fontWeight: "800", textAlign: "center", maxWidth: jokeIn }, glowText("#000000", GLOW, 0.7)]}>
            {joke}
          </Text>
          {flip ? (
            <Text maxFontSizeMultiplier={1.15} style={{ color: ok ? GOLD : N.hue.sky, fontSize: l.small ? 14.5 : 16, lineHeight: l.small ? 20 : 22, fontWeight: "700", textAlign: "center", marginTop: l.small ? 10 : 16 }}>
              {flip}
            </Text>
          ) : null}
        </Animated.View>
      </View>
    </View>
  );
}

function Side({ side, onPress }: { side: -1 | 1; onPress(): void }) {
  const loaded = useSciFi();
  const color = side === 1 ? TROO : LIE;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={side === 1 ? "Troo" : "Lie"} style={({ pressed }) => [styles.side, { borderColor: color, backgroundColor: mix("#0b1220", color, pressed ? 0.5 : 0.24), boxShadow: `0px ${pressed ? 1 : 5}px 0px ${mix(color, "#000000", 0.6)}, 0px 0px 16px ${withAlpha(color, 0.4)}`, transform: [{ translateY: pressed ? 4 : 0 }] }]}>
      <Text allowFontScaling={false} style={[sciFi(loaded, 1.4), { color: mix(color, "#ffffff", 0.55), fontSize: 18 }]}>
        {side === 1 ? "TROO " : null}
        <Text style={styles.mark}>{side === 1 ? "✓" : "✕"}</Text>
        {side === 1 ? null : " LIE"}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  side: { flex: 1, borderWidth: 1.6, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  // (In the iPhone's own letters, as heavy as on the portals.)
  mark: { fontFamily: "System", fontWeight: "900" },
});
