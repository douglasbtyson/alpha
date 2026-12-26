import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { seeded } from "../../lib/stars";
import { planetOf } from "../../lib/troolies/days";
import { BUILT_IN } from "../../lib/troolies/deck";
import { dayOf, lastTime } from "../../lib/troolies/flight";
import { SCORE, bombPays, bossPays, multiplier } from "../../lib/troolies/game";
import { bossSpots, wordsSize } from "../../lib/troolies/layout";
import { nextOf } from "../../lib/troolies/lines";
import { fitted } from "../../lib/troolies/looks";
import { commas } from "../../lib/troolies/share";
import { flickSide, flickUp } from "../../lib/troolies/space";
import { unstranded } from "../../lib/troolies/quotes";
import { currentProgress } from "../../lib/troolies/store";
import type { Boss } from "../../lib/troolies/types";
import { useListening } from "./Act";
import { Beams } from "./Beams";
import { BigType } from "./BigType";
import { Bubble } from "./Bubble";
import { Burst } from "./Burst";
import { Even } from "./Even";
import { feel } from "./feel";
import { THROW, useFlick } from "./flick";
import { GlassButton, Pane } from "./Glass";
import { useMoveOn } from "./hand";
import { Twinkles } from "./GoldStar";
import { Flames, HEAT, Tail } from "./Heat";
import { GOLD, GOLD_SIDE, INK, LOST, MAX_TEXT, N, SPHERE_COLORS, WON, girth, sciFi, useGrown } from "./look";
import { bounce, from01, glide, useArrive, useFloat, useLater, useTurn } from "./motion";
import { OO_SHAPE, Oo, ooWidth, upOf, useWorn, type OoMood } from "./Oo";
import { Globe, Ring, SmallPlanet, skinOf } from "./Planet";
import { Reveal } from "./Reveal";
import type { RoundProps } from "./round";

/**
 * intro: what it is. ask: a question, and the bubble to throw at an answer. fly, hit: it's thrown, and
 * what comes of it. told: why, until you tap. last: the truth bomb is in your hands. strike, boom: it's
 * thrown at the planet itself, which bursts. away: it gets away. over: its story.
 */
type Phase = "intro" | "ask" | "fly" | "hit" | "told" | "last" | "strike" | "boom" | "away" | "over";

/** What the bubble holds: something to look into it with, and for the last throw, the truth bomb. */
const HOLDS = { ask: "🔍", last: "💣" };

/** The question that decides it. */
const LAST = SCORE.bossAsks - 1;

/**
 * The Big One: a famous story nearly everyone has wrong, as a huge dark planet with the truth shut up
 * inside. Three questions about it, three answers to each (or two): throw the bubble at one, straight
 * ahead or to either side. A right one has Oo's eyes crack the planet open a little more; a wrong one has it lunge and throw the bubble back. The
 * last one decides. With the first two both right the truth bomb is armed, and it's your call: throw it
 * now for a sure thing, or go for one more, worth half as much again, and a dud if it's wrong. With a miss behind you
 * it's your last chance: right, and you get the bomb after all. If it gets away, its true story is
 * still told.
 *
 * One you've met before is back for its second round, with three other questions about the same story;
 * and if you cracked it then, with bandages on. One from the week's news is BIG NEWS, and comes once.
 */
export function BossRound({ story, tag, l, still, hint, last, part, heat: hot, onAnswer, onBoom, onShake, onDone }: RoundProps<Boss>) {
  const loaded = useSciFi();
  const later = useLater();
  const moveOn = useMoveOn();
  // Left partway, it goes on with the next question, with the hits it had.
  const [step, setStep] = useState(part ? part.asked : -1);
  const [phase, setPhase] = useState<Phase>(part ? "ask" : "intro");
  const phaseRef = useRef(phase);
  const go = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };
  const [marks, setMarks] = useState<boolean[]>(() => Array.from({ length: part?.asked ?? 0 }, (_, i) => i < (part?.hits ?? 0)));
  const [picked, setPicked] = useState<number | null>(null);
  const [earned, setEarned] = useState(part?.points ?? 0);
  // Whether none was ever cracked before this one: only then is it told what becomes of it.
  const [firstOne] = useState(() => {
    const { met, kept } = currentProgress();
    return ![...BUILT_IN.bosses, ...kept.filter((s) => s.kind === "boss")].some((b) => met[b.id]?.ok);
  });
  const [shots, setShots] = useState(0);
  // How hot the streak is: it changes from one question to the next.
  const [heat, setHeat] = useState(hot);
  // The bomb's thrown without the last question.
  const [early, setEarly] = useState(false);
  const [stamps] = useState(() => [nextOf("solved"), nextOf("away")] as const);
  // How the first round went, when this is the second.
  const [before] = useState(() => {
    const met = story.first && currentProgress().met[story.id];
    return met ? { cracked: met.ok > 0 && !met.won, when: lastTime(met.last, dayOf(new Date())) } : null;
  });
  const name = tag ?? (story.first ? "ROUND TWO" : story.fresh ? "BIG NEWS" : "THE BIG ONE");
  const hits = marks.filter(Boolean).length;
  const cracked = early || marks[LAST] === true;
  /** The first two were both right: the bomb's there for the taking while the last question is asked. */
  const offered = step === LAST && marks.slice(0, LAST).every(Boolean);
  const dud = offered && marks[LAST] === false;
  const q = story.steps[step];
  const right = picked !== null && q ? picked === q.right : null;

  const jolt = useRef(new Animated.Value(0)).current;
  const lunge = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  const final = useRef(new Animated.Value(0)).current;
  const leave = useRef(new Animated.Value(0)).current;
  const dock = useRef(new Animated.Value(0)).current;
  const fold = useRef(new Animated.Value(0)).current;
  const float = useFloat(still, 3600);

  const at = bossSpots(l);
  const orb = { x: at.x, y: at.y };
  const { eye, down } = fitted(l.small ? 40 : 50, upOf(useWorn()), l.small ? 46 : 70);
  const oo = { x: l.left + 18, y: orb.y - (eye + down) / 2 + 6 + down };
  const eyes = { x: oo.x + eye / 2, y: oo.y + eye / 2, apart: eye * OO_SHAPE.apart };

  // The question and its answers: as tall as their words need, and up over the planet's lower edge rather than down onto the bubble.
  const [tall, setTall] = useState(0);
  const [row, setRow] = useState({ y: 130, h: 86 });
  // With three answers, the first has the row over the other two, and the way to it is between them.
  const three = q?.options.length === 3;
  const [over, setOver] = useState(60);
  const sides: readonly Side[] = three ? [0, -1, 1] : [-1, 1];
  const asking = phase === "ask" || phase === "fly" || phase === "hit";
  const floor = asking ? l.bubble.y - l.bubble.size / 2 - (l.small ? 16 : 22) : l.h - Math.max(l.bottom, 12) - (l.small ? 24 : 34);
  const top = Math.min(at.below, floor - tall);
  const wide = (l.cw - 36 - GAP) / 2;
  const broad = Math.round((l.cw - 36) * BROAD);
  const spot = (i: number) => {
    const side = sides[i]!;
    const above = three ? over + GAP : 0;
    return side ? { x: l.left + 18 + wide / 2 + (side < 0 ? 0 : wide + GAP), y: top + row.y + above + (row.h - above) / 2 } : { x: l.cx, y: top + row.y + over / 2 };
  };
  // All the answers in letters of one size, small enough that no word is cut in two, and none has a last line of one short word if they needn't be much smaller for it.
  const grows = three && l.h < TIGHT ? 1 : MAX_TEXT;
  const grown = useGrown(grows);
  const room = (i: number) => (sides[i] ? wide : broad) - 25;
  const most = l.small ? 16 : 17.5;
  const letters = q ? Math.min(...q.options.map((o, i) => Math.min(wordsSize(o, room(i) / grown, most, 11), wordsSize(unstranded(o), room(i) / grown, most, 14.5)))) : most;

  const choose = (i: number) => {
    if (phaseRef.current !== "ask" || !q) return;
    go("fly");
    const to = spot(i);
    const ms = still ? 1 : THROW.flyMs - 40;
    ball.fly(to, sides[i]!, ms);
    later(() => {
      const ok = i === q.right;
      // Its points come up on the planet, as the beams hit it.
      const o = onAnswer(ok, ok ? bossPays({ asked: step, hits }) : 0, { ...orb, after: BEAM_MS + 170 });
      setEarned((n) => n + o.points);
      setPicked(i);
      setMarks((m) => [...m, ok]);
      go("hit");
      if (ok) crack(o.times);
      else swat(sides[i] || 1);
      moveOn(() => {
        setHeat(multiplier(o.run.streak + 1));
        go("told");
        glide(dock, 0, 220).start();
        if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibility(`${ok ? "Right." : "Not quite."} ${unstranded(q.because)}`);
      }, still ? 250 : ok ? 800 : THROW.backMs + 380);
    }, ms);
  };

  /** Oo's eyes light up and burn into it: it stands still for a beat, then everything gives. */
  const crack = (times: number) => {
    setShots((n) => n + 1);
    feel.beam();
    later(
      () => {
        feel.right(times);
        flash.setValue(1);
        glide(flash, 0, still ? 500 : 380, Easing.in(Easing.quad)).start();
        if (still) return;
        later(() => {
          onShake();
          jolt.setValue(1);
          bounce(jolt, 0, 3, 200).start();
        }, 90);
      },
      still ? 0 : BEAM_MS,
    );
  };

  /** It lunges at you and throws the bubble back. */
  const swat = (side: -1 | 1) => {
    feel.wrong();
    onShake();
    if (still) return;
    glide(lunge, 1, 120).start(() => bounce(lunge, 0, 4, 70).start());
    ball.back(side);
  };

  const next = () => {
    if (phaseRef.current !== "told") return;
    feel.tap();
    if (step < LAST) {
      setPicked(null);
      setStep(step + 1);
      go("ask");
    } else if (cracked) finish();
    else {
      go("away");
      glide(leave, 1, still ? 1 : 1300, Easing.in(Easing.cubic)).start();
      moveOn(() => go("over"), still ? 300 : 1300);
    }
  };

  /** The planet comes to the middle, and the bomb is yours to throw. */
  const finish = () => {
    go("last");
    glide(final, 1, still ? 1 : 720, Easing.inOut(Easing.cubic)).start();
  };

  /** You take the bomb as it is. */
  const take = () => {
    if (phaseRef.current !== "ask" || !offered) return;
    feel.gold();
    setEarly(true);
    finish();
  };

  const strike = () => {
    if (phaseRef.current !== "last") return;
    go("strike");
    const ms = still ? 1 : 380;
    ball.fly(at.last, 0, ms);
    later(() => {
      flash.setValue(1);
      feel.stamp();
      // A beat with nothing but its flash; then it goes.
      later(
        () => {
          go("boom");
          feel.burst();
          onShake();
          // (What it adds comes up under the blast, where it can be read.)
          const more = onBoom({ x: at.last.x, y: at.last.y + at.size * 0.61 + (l.small ? 40 : 58), after: 120 });
          setEarned((n) => n + more);
          glide(flash, 0, 300).start();
          glide(leave, 1, still ? 1 : 420, Easing.out(Easing.quad)).start();
          later(() => feel.win(), 280);
          // What was inside goes into the glass its story comes up on.
          later(() => glide(fold, 1, 240, Easing.in(Easing.quad)).start(), still ? 660 : 1760);
          moveOn(() => go("over"), still ? 900 : 1990);
        },
        still ? 1 : 130,
      );
    }, ms);
  };

  const ball = useFlick({
    l,
    still,
    zone: phase === "last" ? 0 : top + row.y + row.h,
    ready: () => phaseRef.current === "ask" || phaseRef.current === "last",
    onThrow: (side) => (phaseRef.current === "last" ? strike() : choose(sides.indexOf(side))),
    onAhead: three && phase !== "last" ? () => choose(0) : undefined,
    pick: (dx, dy, vx, vy) => (phaseRef.current === "last" ? (flickUp(dx, dy, vx, vy) ? 1 : 0) : flickSide(dx, dy, vx, vy)),
    burning: heat >= HEAT.tail,
  });
  const { fresh, lean, held } = ball;

  // A bubble comes up for each question, and for the last throw.
  const loads = phase === "ask" ? step : phase === "last" ? 9 : null;
  useEffect(() => {
    if (loads === null) return;
    fresh();
    dock.setValue(0);
    glide(dock, 1, still ? 160 : 420, undefined, still ? 0 : loads === 9 ? 520 : 260).start();
    if (loads === LAST && offered) return later(() => feel.gold(), 420);
  }, [loads, fresh, dock, still]); // eslint-disable-line react-hooks/exhaustive-deps

  const parts = useMemo(() => {
    const far = { x: l.far.x - at.x, y: l.far.y - l.h * 0.3 - at.y };
    const away = phase === "away";
    return {
      planet: {
        opacity: away ? leave.interpolate({ inputRange: [0, 0.82, 1], outputRange: [1, 1, 0] }) : from01(fold, 1, 0),
        transform: [
          { translateX: Animated.add(from01(jolt, 0, 16, true), Animated.add(from01(final, 0, at.last.x - at.x), away ? from01(leave, 0, far.x) : 0)) },
          { translateY: Animated.add(Animated.add(from01(float, -5, 5), from01(lunge, 0, 20, true)), Animated.add(from01(final, 0, at.last.y - at.y), away ? from01(leave, 0, far.y) : 0)) },
          { scale: Animated.multiply(Animated.multiply(from01(final, 1, 1.22), from01(lunge, 1, 1.17, true)), away ? from01(leave, 1, 0.05) : from01(fold, 1, 0.4)) },
        ],
      },
      // Oo has its eyes on the planet, until you pick up the bubble.
      look: { x: Animated.add(from01(held, 1, 0), Animated.multiply(held, lean)), y: from01(held, 0, 0.8) },
      dock: Animated.multiply(dock, from01(ball.gone, 1, 0)),
    };
  }, [phase, l, at.x, at.y, at.last.x, at.last.y, jolt, float, lunge, final, leave, fold, held, lean, dock, ball.gone]);

  // (Settled as it ends, not each time the screen is drawn: its lines take turns.)
  const ended = phase === "over";
  const word = useMemo(() => (ended ? howItWent({ story, hits, early, cracked, dud, lost: before?.cracked === false }) : ""), [ended]); // eslint-disable-line react-hooks/exhaustive-deps

  if (ended)
    return (
      <Reveal
        l={l}
        still={still}
        story={story.adds ? { ...story, story: story.adds } : story}
        send={story}
        about={{ text: story.title }}
        stamp={stamps[cracked ? 0 : 1]}
        ok={cracked}
        word={word}
        points={earned}
        extra={cracked && firstOne ? (size) => <NowAPlanet size={size} /> : undefined}
        more={early ? { title: "The one you skipped", body: (size) => <Skipped q={story.steps[LAST]!} size={size} /> } : undefined}
        next={last ? "LAND" : "FLY ON"}
        onNext={onDone}
      />
    );

  const b = l.bubble;
  const bomb = phase === "last" || phase === "strike" || phase === "boom";
  const mood: OoMood = bomb ? "wow" : phase === "away" ? "oops" : right === false ? "dizzy" : right ? "wink" : "calm";
  const words = phase === "intro" || (q && !bomb && phase !== "away");
  const target = (i: number) => (
    <Target key={i} text={q!.options[i]!} room={room(i)} size={letters} grows={grows} side={sides[i]!} low={three} small={l.small} still={still} aim={ball.aims[sides[i]!]} state={picked === null ? "wait" : i === q!.right ? "right" : i === picked ? "wrong" : "off"} onPress={() => choose(i)} />
  );
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* From under the answers down, the bubble follows your finger; for the last throw, from anywhere. */}
      {phase === "last" ? (
        <View {...ball.handlers} accessible accessibilityRole="button" accessibilityLabel="Finish it" accessibilityHint="Throws the truth bomb at it" onAccessibilityTap={strike} style={StyleSheet.absoluteFill} />
      ) : (
        <View {...ball.handlers} style={{ position: "absolute", left: 0, right: 0, top: top + row.y + row.h, bottom: 0 }} />
      )}
      <Animated.View pointerEvents="none" style={[{ position: "absolute", left: orb.x - at.size / 2, top: orb.y - at.size / 2 }, parts.planet]}>
        <Whopper size={at.size} story={story} hits={hits} flash={flash} burst={phase === "boom" ? leave : null} shaking={bomb} still={still} seed={story.id.length * 7 + story.title.length + (story.first ? 3 : 0)} patched={before?.cracked} />
      </Animated.View>
      {/* (In front of the planet's ring; and up out of the way when the planet comes to the middle, larger.) */}
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: oo.x, top: oo.y, width: ooWidth(eye), transform: [{ translateY: from01(final, 0, l.small ? -14 : -30) }] }}>
        <Oo size={eye} still={still} mood={mood} look={parts.look} />
      </Animated.View>

      {/* (Its flames lick up behind the answers, not over them.) */}
      {bomb ? null : (
        <Animated.View pointerEvents="none" style={{ position: "absolute", left: b.x - b.size / 2, top: b.y - b.size / 2, width: b.size, height: b.size, opacity: dock, transform: [{ translateY: from01(dock, 60, 0) }] }}>
          <Animated.View style={[{ width: b.size, height: b.size }, ball.style]}>
            <Flames size={b.size} heat={heat} still={still} low />
          </Animated.View>
        </Animated.View>
      )}
      {words ? (
        <View key={`page${step}`} onLayout={(e: LayoutChangeEvent) => setTall(e.nativeEvent.layout.height)} style={{ position: "absolute", left: l.left + 18, width: l.cw - 36, top }} pointerEvents="box-none">
          <Turn still={still}>
            <Pane color={N.hue.rose} pad={0} solid={0.84}>
              {q ? (
                <View style={{ padding: l.small ? 14 : 18 }}>
                  <Head marks={marks} step={step} title={step < LAST ? name : offered ? "TRUTH BOMB ARMED" : "THIS ONE DECIDES"} gold={offered} loaded={loaded} />
                  <Even room={l.cw - 38 - 2 * (l.small ? 14 : 18)} size={l.small ? 18.5 : 21} lead={l.small ? 24 : 27} grows={grows} accessibilityRole="header">
                    {q.ask}
                  </Even>
                  {offered ? (
                    <Text maxFontSizeMultiplier={Math.min(1.15, grows)} accessibilityLabel={`Double or nothing. Right, and the bomb adds ${commas(SCORE.bombAll)} points. Wrong, and it’s a dud.`} style={[styles.stake, l.small ? { fontSize: 14.5, lineHeight: 19 } : null]}>
                      Double or nothing: +{commas(SCORE.bombAll)} or a dud.
                    </Text>
                  ) : null}
                </View>
              ) : (
                <ScrollView
                  style={{ maxHeight: l.next.y - at.below - 18 }}
                  contentContainerStyle={{ padding: l.small ? 15 : 19 }}
                  bounces={false}
                  indicatorStyle="white"
                >
                  <Text maxFontSizeMultiplier={1.1} style={[styles.kicker, sciFi(loaded, 1.4)]}>
                    {name}
                  </Text>
                  <Text maxFontSizeMultiplier={MAX_TEXT} accessibilityRole="header" style={[styles.title, l.small ? { fontSize: 23, lineHeight: 28 } : null]}>
                    {story.title}
                  </Text>
                  <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.intro, l.small ? { fontSize: 16, lineHeight: 22 } : null]}>
                    {unstranded(story.intro)}
                  </Text>
                  <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.rule}>
                    {before ? `${before.cracked ? "You cracked it" : "It got away"} ${before.when}. Three new questions.` : "Three questions to crack it open."}
                  </Text>
                </ScrollView>
              )}
            </Pane>
          </Turn>
          {q ? (
            <View style={{ gap: GAP, marginTop: l.small ? 13 : 17 }} onLayout={(e: LayoutChangeEvent) => setRow({ y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height })}>
              {three ? (
                <View style={{ alignSelf: "center", width: broad, flexDirection: "row" }} onLayout={(e: LayoutChangeEvent) => setOver(e.nativeEvent.layout.height)}>
                  {target(0)}
                </View>
              ) : null}
              <View style={{ flexDirection: "row", gap: GAP }}>{q.options.map((_, i) => (sides[i] ? target(i) : null))}</View>
            </View>
          ) : null}
          {q && phase === "told" ? (
            <Because still={still}>
              <Text maxFontSizeMultiplier={grows} style={[styles.because, l.small ? { fontSize: 15.5, lineHeight: 21, marginTop: 15 } : null]}>
                <Text style={{ fontWeight: "800", color: right ? WON : LOST }}>{right ? "Right. " : "Not quite. "}</Text>
                {unstranded(q.because)}
              </Text>
            </Because>
          ) : null}
        </View>
      ) : null}

      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: parts.dock }]}>
        <View style={{ position: "absolute", left: b.x - b.size / 2 - 13, top: b.y - b.size / 2 - 13, width: b.size + 26, height: b.size + 26, borderRadius: b.size, borderWidth: 2, borderColor: withAlpha(bomb ? GOLD : N.hue.sky, 0.4) }} />
        {bomb ? <Twinkles x={b.x} y={b.y} r={b.size / 2 + 27} still={still} /> : null}
        {bomb || (hint && step === 0) ? (
          <Text maxFontSizeMultiplier={1.15} style={[styles.hint, l.small ? { fontSize: 14 } : null, { top: b.y + b.size / 2 + (l.small ? 17 : 20), left: l.left, width: l.cw }, bomb ? { color: GOLD } : null]}>
            {bomb ? `Flick it up for +${commas(bombPays({ asked: marks.length, hits }))}!` : "Flick the bubble at your answer, or tap it"}
          </Text>
        ) : null}
      </Animated.View>
      {bomb ? (
        <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: b.y - b.size / 2 - (l.small ? 106 : 146), alignItems: "center", opacity: parts.dock }}>
          <BigType text="TRUTH BOMB" size={l.small ? 27 : 33} color={GOLD} />
        </Animated.View>
      ) : null}
      <Tail tail={ball.tail} x={b.x} y={b.y} size={b.size} heat={bomb ? HEAT.gold : heat} />
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: b.x - b.size / 2, top: b.y - b.size / 2, opacity: dock, transform: [{ translateY: from01(dock, 60, 0) }] }}>
        <Animated.View style={ball.style}>
          {bomb ? <Flames size={b.size} heat={HEAT.gold} still={still} /> : null}
          <Bubble size={b.size} emoji={bomb ? HOLDS.last : HOLDS.ask} color={bomb ? GOLD : SPHERE_COLORS[0]} />
        </Animated.View>
      </Animated.View>

      {picked !== null && phase === "hit" ? <Burst key={`thrown${step}`} {...spot(picked)} reach={right ? 95 : 110} color={right ? WON : "#94a3b8"} count={right ? 9 : 14} rings={1} still={still} seed={step + 5} /> : null}
      {shots ? <Beams key={`beams${shots}`} from={eyes} to={orb} color={N.accent} still={still} holdMs={200} /> : null}
      {shots ? <Hit key={`hit${shots}`} x={orb.x} y={orb.y} reach={at.size * 0.62} still={still} /> : null}
      {offered && !bomb && q ? (
        <Animated.View pointerEvents={phase === "ask" ? "box-none" : "none"} style={[StyleSheet.absoluteFill, { opacity: dock }]}>
          <Armed l={l} loaded={loaded} still={still} dud={dud} onTake={take} />
        </Animated.View>
      ) : null}
      {phase === "boom" ? (
        <>
          <Burst x={at.last.x} y={at.last.y} reach={l.small ? 210 : 270} color={SHELL} count={22} rings={1} still={still} seed={31} ms={1700} />
          <Burst x={at.last.x} y={at.last.y} reach={l.small ? 240 : 310} color={GOLD} count={40} rings={3} still={still} seed={77} ms={1500} />
        </>
      ) : null}

      {phase === "intro" ? (
        <Up l={l} still={still}>
          <GlassButton
            title="TAKE IT ON"
            color={N.hue.rose}
            onPress={() => {
              feel.tap();
              setStep(0);
              go("ask");
            }}
          />
        </Up>
      ) : null}
      {phase === "told" ? (
        <Pressable onPress={next} accessibilityRole="button" accessibilityLabel={step < LAST ? "Next question" : "Go on"} style={StyleSheet.absoluteFill}>
          <GoOn l={l} loaded={loaded} still={still} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** On a screen shorter than this (points) three answers leave no room for the iPhone's larger letters. */
const TIGHT = 600;
/** Where an answer is: straight ahead, or to the left or right. */
type Side = -1 | 0 | 1;
/** Between the answers. */
const GAP = 12;
/** How wide the one straight ahead is, as a share of the page: the longest of the three is there. */
const BROAD = 0.66;
/** How long Oo's beams burn before the planet gives (ms). */
const BEAM_MS = 310;

/** A line on how it went, with what it all paid right after it. `lost`: it had gotten away the first time. */
function howItWent({ story, hits, early, cracked, dud, lost }: { story: Boss; hits: number; early: boolean; cracked: boolean; dud: boolean; lost: boolean }): string {
  if (early) return nextOf("sure");
  if (dud) return nextOf("dud");
  if (!cracked) return nextOf("loose");
  if (hits === SCORE.bossAsks) return story.first ? nextOf(lost ? "wonBack" : "twice") : (story.won ?? nextOf("news"));
  return nextOf(hits === 1 ? "saved" : "late");
}

/** What the last question was, and its answer, for whoever threw the bomb instead: the true story leaves none of it out. */
function Skipped({ q, size }: { q: Boss["steps"][number]; size: number }) {
  const line = { fontSize: size, lineHeight: Math.round(size * 1.38) };
  return (
    <View style={{ gap: 4 }}>
      <Text maxFontSizeMultiplier={MAX_TEXT} style={[line, { color: "#ffffff", fontWeight: "700" }]}>
        {q.ask}
      </Text>
      <Text maxFontSizeMultiplier={MAX_TEXT} style={[line, { color: N.text }]}>
        <Text style={{ color: WON, fontWeight: "800" }}>{q.options[q.right]}. </Text>
        {q.because}
      </Text>
    </View>
  );
}

/** Under the first Big One ever cracked: what became of it (MySky.tsx). */
function NowAPlanet({ size }: { size: number }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginTop: 14, marginLeft: 7 }}>
      <SmallPlanet id={planetOf(dayOf(new Date())).id} size={20} />
      <Text maxFontSizeMultiplier={MAX_TEXT} style={{ flex: 1, color: mix(GOLD, "#ffffff", 0.35), fontSize: size, lineHeight: Math.round(size * 1.34), fontWeight: "700" }}>
        It’s a planet in My Sky now.
      </Text>
    </View>
  );
}

/** The dark shell of what everyone gets wrong, as it flies off. */
const SHELL = "#7c4a86";

/** Coming up along the bottom. */
function Up({ l, still, children }: { l: RoundProps<Boss>["l"]; still: boolean; children: ReactNode }) {
  const v = useArrive(still, 260, 420);
  return <Animated.View style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.next.y, opacity: v, transform: [{ translateY: from01(v, 24, 0) }] }}>{children}</Animated.View>;
}

/** That a tap anywhere goes on, once there has been time to read. */
function GoOn({ l, loaded, still }: { l: RoundProps<Boss>["l"]; loaded: boolean; still: boolean }) {
  const v = useArrive(still, 700, 500);
  return (
    <Animated.View style={{ position: "absolute", left: l.left, width: l.cw, bottom: Math.max(l.bottom, 12) + 2, opacity: v }}>
      <Text allowFontScaling={false} style={[styles.go, sciFi(loaded, 1.8)]}>
        TAP TO GO ON
      </Text>
    </Animated.View>
  );
}

/** A page of the pane turning over to the next; with Reduce Motion, it fades in. */
function Turn({ still, children }: { still: boolean; children: ReactNode }) {
  const v = useArrive(still, 0, 380);
  return <Animated.View style={{ opacity: from01(v, 0.2, 1), transform: [{ scaleX: from01(v, still ? 1 : 0.05, 1) }] }}>{children}</Animated.View>;
}

/** Why, coming up under the answers. */
function Because({ still, children }: { still: boolean; children: ReactNode }) {
  const v = useArrive(still, 60, 420);
  return <Animated.View style={{ opacity: v, transform: [{ translateY: from01(v, 14, 0) }] }}>{children}</Animated.View>;
}

/** How big the bomb is in its own dock, how far that is to the bubble's right, and how long it takes to fizzle out (points, ms). */
const ARMED = { size: 64, apart: 122, up: 24, small: { size: 54, apart: 105, up: 23 }, dudMs: 900 };

/**
 * The truth bomb, armed, in a dock of its own beside the bubble: tap it (or flick it) and it's yours to
 * throw now, instead of answering. Get that last question wrong, and the bomb goes out with a puff (`dud`).
 */
function Armed({ l, loaded, still, dud, onTake }: { l: RoundProps<Boss>["l"]; loaded: boolean; still: boolean; dud: boolean; onTake(): void }) {
  const { size, apart, up } = l.small ? ARMED.small : ARMED;
  const beat = useFloat(still, 640);
  // (Like the answers, it takes nothing meant for the screen before it: one tap too many there would give up the last question.)
  const listening = useListening(280);
  const out = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (dud) glide(out, 1, still ? 1 : ARMED.dudMs, Easing.linear).start();
  }, [dud, out, still]);
  const { x, y } = { x: l.bubble.x + apart, y: l.bubble.y - up };
  const fade = out.interpolate({ inputRange: [0, 0.18, 0.5], outputRange: [1, 1, 0], extrapolate: "clamp" });
  return (
    <>
      <Pressable
        onPress={onTake}
        disabled={!listening}
        // A flick at the planet does as well as a tap: wherever the finger's lifted, it counts.
        pressRetentionOffset={{ top: 500, left: 260, right: 160, bottom: 60 }}
        hitSlop={{ top: l.small ? 2 : 12, bottom: 30, left: 14, right: 20 }}
        accessibilityRole="button"
        accessibilityLabel={`Throw the truth bomb now instead, for a sure ${SCORE.bombNow} points`}
        style={({ pressed }) => ({ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size, transform: [{ scale: pressed ? 1.12 : 1 }] })}
      >
        <Animated.View style={{ opacity: fade, transform: [{ rotate: out.interpolate({ inputRange: [0, 0.18, 0.5], outputRange: ["0deg", "-14deg", "60deg"], extrapolate: "clamp" }) }, { translateY: out.interpolate({ inputRange: [0, 0.18, 0.5], outputRange: [0, -8, 46], extrapolate: "clamp" }) }, { scale: from01(beat, 1, 1.07) }] }}>
          <View style={{ position: "absolute", left: -8, top: -8, width: size + 16, height: size + 16, borderRadius: size, borderWidth: 1.6, borderColor: withAlpha(GOLD, 0.45) }} />
          <Bubble size={size} emoji={HOLDS.last} color={GOLD} />
        </Animated.View>
      </Pressable>
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: x - 60, width: 120, top: y + size / 2 + 11, alignItems: "center", opacity: fade }}>
        <Text allowFontScaling={false} style={[sciFi(loaded, 0.8), { color: "#ffffff", fontSize: l.small ? 10.5 : 11.5 }]}>
          OR THROW IT
        </Text>
        <Text allowFontScaling={false} style={styles.pays}>
          +{SCORE.bombNow}
        </Text>
        <Text allowFontScaling={false} style={styles.sure}>
          for sure
        </Text>
      </Animated.View>
      {dud ? null : <Twinkles x={x} y={y} r={size / 2 + 19} still={still} />}
      {dud ? (
        <>
          <Burst x={x} y={y} reach={74} color="#94a3b8" count={14} rings={1} still={still} seed={23} ms={ARMED.dudMs} />
          <Animated.View pointerEvents="none" style={{ position: "absolute", left: x - 60, width: 120, top: y - 14, alignItems: "center", opacity: out.interpolate({ inputRange: [0, 0.2, 0.3, 1], outputRange: [0, 0, 1, 1] }), transform: [{ translateY: from01(out, 6, -20) }, { rotate: "-6deg" }] }}>
            <Text allowFontScaling={false} style={[sciFi(loaded, 0.6), { color: "#dbe4f0", fontSize: 18 }]}>
              PFFT.
            </Text>
          </Animated.View>
        </>
      ) : null}
    </>
  );
}

/** What's at stake with this question, and which one it is: a light for each, gold where you hit it and violet where it threw you off. */
function Head({ marks, step, title, gold, loaded }: { marks: readonly boolean[]; step: number; title: string; gold: boolean; loaded: boolean }) {
  return (
    // (In small letters, or VoiceOver may spell it.)
    <View accessible accessibilityLabel={`${title === "THE BIG ONE" ? "The Big One" : title === "TRUTH BOMB ARMED" ? "The truth bomb is armed" : title.charAt(0) + title.slice(1).toLowerCase()}. Question ${step + 1} of ${SCORE.bossAsks}`} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
      <Text maxFontSizeMultiplier={1.1} style={[styles.kicker, sciFi(loaded, 1.4), { marginBottom: 0 }, gold ? { color: GOLD } : null]}>
        {title}
      </Text>
      <View style={{ flexDirection: "row", gap: 7 }}>
        {Array.from({ length: SCORE.bossAsks }, (_, i) => {
          const ok = marks[i];
          const color = ok === undefined ? (i === step ? "#ffffff" : N.text3) : ok ? WON : LOST;
          return <View key={i} style={{ width: 11, height: 11, borderRadius: 5.5, borderWidth: 1.6, borderColor: withAlpha(color, ok === undefined && i !== step ? 0.6 : 1), backgroundColor: ok === undefined ? "transparent" : color, boxShadow: ok === undefined ? undefined : `0px 0px 8px ${withAlpha(color, 0.8)}` }} />;
        })}
      </View>
    </View>
  );
}

/** An answer to throw at: glass, turned a little toward the middle, lit up while the bubble would hit it (`aim`). A tap on it does as well. `room`: how wide its words can be. `low`: with a row over it or under it, so no taller than it has to be. */
function Target({ text, room, size, grows, side, low, state, aim, small, still, onPress }: { text: string; room: number; size: number; grows: number; side: Side; low: boolean; state: "wait" | "right" | "wrong" | "off"; aim: Animated.AnimatedInterpolation<number>; small: boolean; still: boolean; onPress(): void }) {
  const v = useArrive(still, side > 0 ? 250 : side < 0 ? 160 : 90, 520, true);
  const color = state === "right" ? WON : state === "wrong" ? LOST : N.hue.sky;
  const lit = state === "right" || state === "wrong";
  // (One tap too many on the way here was not an answer: not before it has come all the way up, which with Reduce Motion is sooner.)
  const listening = useListening(still ? 0 : 280);
  return (
    <Animated.View style={{ flex: 1, opacity: Animated.multiply(from01(v, 0, 1), state === "off" ? 0.32 : 1), transform: [{ translateY: from01(v, 46, 0, true) }, { skewY: `${side * -2.4}deg` }, { scale: state === "wait" ? from01(aim, 1, 1.07) : 1 }] }}>
      <Pressable onPress={onPress} disabled={state !== "wait" || !listening} accessibilityRole="button" accessibilityLabel={state === "right" ? `${text}, right` : state === "wrong" ? `${text}, not right` : text} style={{ flexGrow: 1 }}>
        {({ pressed }) => (
          <>
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.target, { top: 6, bottom: -6, backgroundColor: state === "right" ? GOLD_SIDE : mix(color, "#000000", 0.7), borderColor: state === "right" ? GOLD_SIDE : withAlpha(mix(color, "#000000", 0.4), 0.9) }]} />
            <View
              style={[
                styles.target,
                styles.face,
                {
                  minHeight: low ? (small ? 50 : 60) : small ? 68 : 84,
                  borderColor: withAlpha(color, lit ? 1 : 0.8),
                  backgroundColor: state === "right" ? WON : mix("#0b1220", color, lit ? 0.34 : 0.2),
                  boxShadow: `0px 0px ${lit ? 26 : 14}px ${withAlpha(color, lit ? 0.6 : 0.25)}`,
                  transform: [{ translateY: pressed ? 4 : 0 }],
                },
              ]}
            >
              <Even room={room} size={size} lead={Math.round(size * 1.26)} grows={grows} centered style={state === "right" ? { color: INK } : null}>
                {text}
              </Even>
            </View>
            {state === "wait" ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.target, { opacity: aim, borderColor: "#ffffff", backgroundColor: withAlpha(color, 0.24), boxShadow: `0px 0px 24px ${withAlpha(color, 0.9)}` }]} /> : null}
          </>
        )}
      </Pressable>
      {lit ? (
        <View pointerEvents="none" style={[styles.mark, { backgroundColor: color }]}>
          <Text allowFontScaling={false} style={{ color: "#1c1230", fontSize: 14, fontWeight: "900" }}>
            {state === "right" ? "✓" : "✕"}
          </Text>
        </View>
      ) : null}
    </Animated.View>
  );
}

/** Where the beams hit it, as they do. */
function Hit({ x, y, reach, still }: { x: number; y: number; reach: number; still: boolean }) {
  const later = useLater();
  const [go, setGo] = useState(false);
  useEffect(() => later(() => setGo(true), still ? 0 : BEAM_MS), [later, still]);
  return go ? (
    <>
      <Burst x={x} y={y} reach={reach * 1.15} color={SHELL} count={10} rings={0} still={still} seed={41} ms={900} />
      <Burst x={x} y={y} reach={reach} color={GOLD} count={10} rings={1} still={still} seed={12} ms={700} />
    </>
  ) : null;
}

/**
 * The huge planet: a crust of what everyone gets wrong, ringed, and lit from behind like an eclipse, with
 * the truth shut up inside: a golden light, brighter with each crack. `burst` (0 to 1): the crust flying
 * off, and what was in it hanging there in its own light. `patched`: it has been cracked before.
 */
function Whopper({ size, story, hits, flash, burst, shaking, still, seed, patched }: { size: number; story: Boss; hits: number; flash: Animated.Value; burst: Animated.Value | null; shaking: boolean; still: boolean; seed: number; patched?: boolean }) {
  const cracks = useMemo(() => makeCracks(size, seed), [size, seed]);
  const shiver = useShiver(still || burst ? 0 : shaking ? 3.4 : hits * 0.9, shaking ? 40 : 900 - hits * 200);
  const skin = skinOf("big");
  const shell = burst ? { opacity: from01(burst, 1, 0), transform: [{ scale: from01(burst, 1, 1.5) }] } : null;
  const heart = Math.min(78, size * 0.4);
  return (
    <Animated.View style={{ width: size, height: size, transform: [{ translateX: shiver }] }}>
      <Animated.View style={[StyleSheet.absoluteFill, shell]}>
        <Corona size={size} still={still} />
        <Ring size={size} skin={skin} />
        <Globe size={size} skin={skin} still={still} patched={patched} edge={`, 0px 0px ${Math.round(size * 0.14)}px ${withAlpha(N.hue.rose, 0.9)}`} />
        {/* Light from inside, brighter with each crack. */}
        <View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, opacity: Math.min(1, 0.6 + hits * 0.2), backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha("#fff1b8", 0.95)} 0%, ${withAlpha("#ffc27a", 0.62)} 20%, ${withAlpha("#ff8f6b", 0)} ${46 + hits * 9}%)` }]} />
      </Animated.View>
      {burst ? <Glory v={burst} size={size} still={still} /> : null}
      <View style={{ ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" }}>
        <Animated.View style={burst ? { transform: [{ scale: from01(burst, 1, 1.24) }] } : { opacity: Math.min(1, 0.82 + hits * 0.09) }}>
          <Text allowFontScaling={false} style={[{ fontSize: heart, lineHeight: heart * 1.3 }, girth(story)]}>
            {story.emoji}
          </Text>
        </Animated.View>
      </View>
      <Animated.View style={[StyleSheet.absoluteFill, shell]}>
        {cracks.slice(0, hits).map((lines, i) => (
          <Crack key={i} lines={lines} still={still} />
        ))}
        <Ring size={size} skin={skin} near />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, opacity: flash, backgroundColor: "#ffffff", boxShadow: "0px 0px 40px #ffffff" }]} />
    </Animated.View>
  );
}

/** The light it hides, spilling out from behind it all around, slowly breathing. */
function Corona({ size, still }: { size: number; still: boolean }) {
  const breath = useFloat(still, 3100);
  const r = size * 0.98;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: size / 2 - r,
        top: size / 2 - r,
        width: r * 2,
        height: r * 2,
        borderRadius: r,
        backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha(N.hue.rose, 0.85)} 0%, ${withAlpha(N.hue.rose, 0.7)} 36%, ${withAlpha("#c026d3", 0.26)} 52%, ${withAlpha("#c026d3", 0)} 70%)`,
        opacity: from01(breath, 0.72, 1),
        transform: [{ scale: from01(breath, 0.98, 1.04) }],
      }}
    />
  );
}

/** Shaking on the spot, `by` points either way, with a rest in between; not at all at 0. */
function useShiver(by: number, rest: number): Animated.Value {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!by) {
      v.setValue(0);
      return;
    }
    const to = (n: number, ms: number) => glide(v, n, ms, Easing.linear);
    const loop = Animated.loop(Animated.sequence([to(by, 34), to(-by, 60), to(by * 0.7, 52), to(-by * 0.5, 46), to(0, 34), Animated.delay(rest)]));
    loop.start();
    return () => loop.stop();
  }, [by, rest, v]);
  return v;
}

/** What was inside, in its own golden light: a glow, and rays slowly turning. */
function Glory({ v, size, still }: { v: Animated.Value; size: number; still: boolean }) {
  const turn = useTurn(still, 15_000);
  const r = size * 1.05;
  return (
    <Animated.View style={{ position: "absolute", left: size / 2 - r, top: size / 2 - r, width: r * 2, height: r * 2, opacity: v, transform: [{ scale: from01(v, 0.5, 1) }] }}>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }]}>
        {[20, 12, 17, 11, 19, 13].map((w, i) => (
          <View key={i} style={{ position: "absolute", left: r - w / 2, top: 0, width: w, height: r * 2, transform: [{ rotate: `${i * 30}deg` }], backgroundImage: `linear-gradient(180deg, ${withAlpha(GOLD, 0)} 4%, ${withAlpha(GOLD, 0.42)} 40%, ${withAlpha(GOLD, 0.42)} 60%, ${withAlpha(GOLD, 0)} 96%)` }} />
        ))}
      </Animated.View>
      <View style={[StyleSheet.absoluteFill, { borderRadius: r, backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha("#fff7d6", 0.95)} 0%, ${withAlpha(GOLD, 0.62)} 24%, ${withAlpha(GOLD, 0)} 66%)` }]} />
    </Animated.View>
  );
}

interface CrackLine {
  x: number;
  y: number;
  long: number;
  turn: number;
  wide: number;
}

function Crack({ lines, still }: { lines: CrackLine[]; still: boolean }) {
  const v = useArrive(still, 300, 260);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: v }]}>
      {lines.map((c, i) => (
        <View key={i} style={{ position: "absolute", left: c.x - c.long / 2, top: c.y - c.wide / 2, width: c.long, height: c.wide, borderRadius: c.wide / 2, backgroundColor: "#fff7d6", boxShadow: `0px 0px 9px ${GOLD}`, transform: [{ rotate: `${c.turn}rad` }] }} />
      ))}
    </Animated.View>
  );
}

/** How far it is from a point in a circle of radius `r` (the point, from its middle) to its edge, going `turn` (radians). */
function toRim(x: number, y: number, turn: number, r: number): number {
  const along = x * Math.cos(turn) + y * Math.sin(turn);
  return Math.max(0, -along + Math.sqrt(Math.max(0, along * along + r * r - x * x - y * y)));
}

/** Three cracks, each a jagged line from near the middle out to the edge, with a branch. */
function makeCracks(size: number, seed: number): CrackLine[][] {
  const rand = seeded(seed);
  return [0, 1, 2].map((n) => {
    const lines: CrackLine[] = [];
    const walk = (x: number, y: number, a: number, left: number, wide: number, branch: boolean) => {
      let px = x;
      let py = y;
      for (let i = 0; i < left; i++) {
        const long = size * (0.09 + rand() * 0.055);
        const turn = a + (rand() - 0.5) * 1.3;
        // The last piece ends right at the sphere's edge.
        const room = toRim(px - size / 2, py - size / 2, turn, size * 0.488);
        const by = Math.min(long, room);
        const nx = px + Math.cos(turn) * by;
        const ny = py + Math.sin(turn) * by;
        lines.push({ x: (px + nx) / 2, y: (py + ny) / 2, long: by + (by < long ? 0 : wide), turn, wide: wide * (1 - (i / left) * 0.55) });
        if (by < long) break;
        if (branch && i === 1) walk(nx, ny, a + (rand() > 0.5 ? 0.9 : -0.9), 3, wide * 0.6, false);
        px = nx;
        py = ny;
      }
    };
    const a = n * 2.2 + rand() * 0.7 - 0.6;
    walk(size / 2 + Math.cos(a) * size * 0.17, size / 2 + Math.sin(a) * size * 0.17, a, 6, 3.4, true);
    walk(size / 2 + Math.cos(a + 3) * size * 0.2, size / 2 + Math.sin(a + 3) * size * 0.2, a + 3, 4, 2.6, false);
    return lines;
  });
}

const styles = StyleSheet.create({
  kicker: { color: N.hue.rose, fontSize: 11.5, marginBottom: 7 },
  title: { color: "#ffffff", fontSize: 26, lineHeight: 32, fontWeight: "800" },
  intro: { color: N.text, fontSize: 17.5, lineHeight: 25, marginTop: 8 },
  rule: { color: GOLD, fontSize: 15.5, lineHeight: 21, marginTop: 12, fontWeight: "700" },
  target: { borderRadius: 18, borderWidth: 1.5 },
  face: { flexGrow: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 11, paddingVertical: 9, backgroundImage: "linear-gradient(172deg, rgba(255, 255, 255, 0.24) 0px, rgba(255, 255, 255, 0.05) 30px, rgba(255, 255, 255, 0) 60px)" },
  mark: { position: "absolute", right: -5, top: -9, width: 25, height: 25, borderRadius: 12.5, alignItems: "center", justifyContent: "center" },
  because: { color: N.text, fontSize: 17, lineHeight: 24, marginTop: 21, textAlign: "center" },
  hint: { position: "absolute", textAlign: "center", color: N.text2, fontSize: 15, fontWeight: "600" },
  go: { color: N.text, fontSize: 14, textAlign: "center" },
  stake: { color: GOLD, fontSize: 16, lineHeight: 21, fontWeight: "800", marginTop: 7 },
  pays: { color: GOLD, fontSize: 23, lineHeight: 28, fontWeight: "800" },
  sure: { color: N.text2, fontSize: 13.5, lineHeight: 17, fontWeight: "600" },
});
