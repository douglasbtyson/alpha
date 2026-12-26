import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { mix, withAlpha } from "../../lib/glass";
import { echoed } from "../../lib/troolies/bend";
import { TILE } from "../../lib/troolies/fib";
import { twistedPoints, type Outcome } from "../../lib/troolies/game";
import { nextOf } from "../../lib/troolies/lines";
import { fitted } from "../../lib/troolies/looks";
import { TRIES, WHEELS, countText, heldOut, heldText, keptAs, leftText, lineOf, lockSize, lockSpots, nearly, reads, rightIn, standing, thickOf, triedSize, triedText, turnedBy, underOf, windows, type Standing, type Try, type Turned } from "../../lib/troolies/twisted";
import type { Twisted, Wheel } from "../../lib/troolies/types";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { GlassButton, Pane } from "./Glass";
import { useOnceLifted } from "./hand";
import { Head } from "./Head";
import { GOLD, GOLD_SIDE, INK, KIND_COLOR, LIE, LOST, N, WON, ball, burnt, glassOf } from "./look";
import { bounce, from01, glide, useArrive, useFloat, useGoOn, useLater } from "./motion";
import { Oo, ooWidth, upOf, useWorn, type OoMood } from "./Oo";
import { Poke } from "./Poke";
import { Reveal } from "./Reveal";
import { seedOfId, type RoundProps } from "./round";

/** Oo listens at the lock: when it starts, how long it stays at each wheel, a breath before the lamps, and how long after each other they come on (ms). */
const LISTEN = { start: 180, each: 240, breath: 220, lamp: 180, still: 420 };
/** How long what came of it stays up (ms): all three right, or the wrong ones turning to what's so, which they do after a moment. A touch goes on sooner. */
const SHOWN = { won: 1500, lost: 3200, turn: 1100 };
/** How long what Oo makes of the last wrong bit stays up (ms). */
const QUIP_MS = 2400;
/** How long a wheel takes to turn (ms). */
const TURN_MS = 290;

const COLOR = KIND_COLOR.twisted;

/** Turning the wheels, Oo listening at them, or it's open; or it never will be. */
type Beat = "turn" | "listen" | "won" | "lost";
interface Said {
  text: string;
  under: string;
  color: string;
}

/** What there is to say about a try that wasn't it. (After the second, there's one left.) */
function countSaid(right: number, nth: number): Said {
  const last = nth === TRIES - 1;
  if (!right) return { text: "NONE RIGHT", under: last ? "Last try. I’d turn all three." : "Well, that narrows it down.", color: LOST };
  if (right === 1) return { text: countText(right), under: last ? "Last try. One of these can stay." : "One’s right. I won’t say which.", color: COLOR };
  return { text: countText(right), under: last ? "Last try. Two of these can stay." : "Two are fine. One’s up to something.", color: COLOR };
}

/**
 * Twisted: a true story on a glass lock, with all three of its bits wrong. Each is a wheel: a tap turns
 * it, what it came with is gone for good, and two things are left on it, one of which is so: one in its
 * window, and the other one small, under it. Lock them in, and Oo listens along the wheels: the lamps on
 * the lock say how many are right, not which. What you tried stays under it. Three tries.
 */
export function TwistedRound({ story, l, still, hint, last, planet, heard, locked, onLock, gone, onAnswer, onShake, onDone }: RoundProps<Twisted>) {
  const later = useLater();
  const onceLifted = useOnceLifted();
  const { after, touched } = useGoOn();
  const { parts, wheels } = story;
  const spots = useMemo(() => lockSpots(l), [l]);
  const fits = useMemo(() => lockSize(windows(parts, wheels), spots, l.small), [parts, wheels, spots, l.small]);
  const lockTop = spots.top + Math.max(0, spots.room - fits.h) * 0.42;
  const boardTop = lockTop + fits.h + spots.gap;
  const [start] = useState(() => standing(wheels, locked));
  // (The try that settled it was kept, but it was left before that was told: it's listened to again.)
  const [tries, setTries] = useState<Standing["tries"]>(() => (start.over ? start.tries.slice(0, -1) : start.tries));
  /** How often each wheel has been turned: not once, and it shows what it came with. */
  const [turns, setTurns] = useState<readonly number[]>(() => wheels.map((_, i) => (start.tries.at(-1)?.at[i] ?? -1) + 1));
  const at = turns.map(turnedBy);
  const [beat, setBeat] = useState<Beat>("turn");
  const [ear, setEar] = useState<number | null>(null);
  const [lit, setLit] = useState(start.over ? 0 : (start.tries.at(-1)?.right ?? 0));
  const [said, setSaid] = useState<Said & { n: number }>(() => ({ n: 0, ...(tries.length ? countSaid(tries.at(-1)!.right, tries.length) : { text: "TWISTED", under: hint ? "Every bit is wrong. Turn them all." : heard ? nextOf("since").replace("{day}", heard) : nextOf("unheard"), color: COLOR }) }));
  const [done, setDone] = useState<{ ok: boolean; nth: number; out: Outcome } | null>(null);
  const [told, setTold] = useState(false);
  const [lines] = useState(() => ({ untwisted: nextOf("untwisted"), jammed: nextOf("jammed"), atOnce: nextOf("atOnce"), turnByTurn: nextOf("turnByTurn"), retold: nextOf("retold"), right: nextOf("untwistedOo"), wrong: nextOf("jammedOo") }));
  const busy = useRef(false);
  const root = useRef<ComponentRef<typeof View>>(null);
  const dials = useRef(new Map<number, ComponentRef<typeof View>>()).current;
  const xs = useRef(new Map<number, number>()).current;
  const lookX = useRef(new Animated.Value(0)).current;
  const lookY = useRef(new Animated.Value(0.8)).current;
  // In a hat Oo is a little smaller, to fit under the route.
  const { eye, down } = fitted(spots.eye, upOf(useWorn()), l.small ? 4 : 11);

  const say = (now: Said) => setSaid((was) => ({ n: was.n + 1, ...now }));
  /** Read out by VoiceOver, after whatever it's still reading. */
  const announce = (text: string) => {
    if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
  };
  const lookAt = (i: number | null, ms = 190) => {
    const x = i === null ? 0 : Math.max(-1, Math.min(1, ((xs.get(i) ?? l.cx) - l.cx) / (l.cw * 0.36)));
    glide(lookX, x, still ? 1 : ms).start();
    glide(lookY, i === null ? 0.8 : 1, still ? 1 : ms).start();
  };
  const measure = () => dials.forEach((dial, i) => root.current && dial.measureLayout(root.current, (x, _y, w) => void xs.set(i, x + w / 2), () => {}));

  /** What Oo said about the last wrong bit goes, once there's something else to say. */
  const quip = useRef(0);
  const afterQuip = (now: Said) => {
    const mine = ++quip.current;
    later(() => (quip.current === mine ? say(now) : undefined), QUIP_MS);
  };
  const turn = (i: number) => {
    if (busy.current) return;
    feel.tap();
    measure();
    lookAt(i);
    const next = turns.map((n, k) => (k === i ? n + 1 : n));
    setTurns(next);
    setLit(0);
    if (turns[i]) return;
    const { wrong, oo: was, slip } = wheels[i]!;
    // (It swears to the dull one, but on the day it can't lie.)
    const mum = Boolean(slip) && planet === "mars";
    const [text, oo] = [echoed(wrong, Boolean(slip) && !mum), mum ? nextOf("unsworn") : was];
    say({ text, under: oo, color: slip ? COLOR : LIE });
    announce(`Oo says: ${text} ${oo}`);
    if (!next.includes(0)) afterQuip({ text: "SO, HOW DID IT GO?", under: hint ? "Lock it in. I’ll say how many are right." : "Lock it in once it sounds right.", color: COLOR });
    else if (hint) afterQuip({ text: "ONE OR THE OTHER", under: "One of the two is true. Tap to switch.", color: COLOR });
    else quip.current++;
  };
  const lock = () => {
    if (busy.current || at.includes(null)) return;
    busy.current = true;
    quip.current++;
    // (Kept at once: leaving now is no way to take it back.)
    onLock(keptAs(at as Try));
    feel.grab();
    listen(at as Try);
  };
  const listen = (now: Try) => {
    setBeat("listen");
    setLit(0);
    say({ text: "SHH", under: "I’m listening for the click.", color: COLOR });
    measure();
    if (still) return later(() => count(now), LISTEN.still);
    wheels.forEach((_, i) =>
      later(() => {
        setEar(i);
        lookAt(i, 160);
        feel.tick();
      }, LISTEN.start + i * LISTEN.each),
    );
    later(() => count(now), LISTEN.start + WHEELS * LISTEN.each + LISTEN.breath);
  };
  const count = (now: Try) => {
    setEar(null);
    lookAt(null, 260);
    if (gone()) return;
    const right = rightIn(wheels, now);
    const nth = tries.length + 1;
    const ok = right === WHEELS;
    setTries([...tries, { at: now, right }]);
    setLit(right);
    for (let i = 0; i < right; i++) later(feel.tick, still ? 0 : i * LISTEN.lamp);
    if (ok || nth === TRIES) return later(() => settle(now, ok, nth), still ? 60 : right * LISTEN.lamp + 160);
    const what = countSaid(right, nth);
    say(what);
    announce(`${right ? `${right} of ${WHEELS} are right.` : "None of them is right."} ${what.under}`);
    if (!right) {
      feel.stamp();
      onShake();
    }
    setBeat("turn");
    busy.current = false;
  };
  /** Its answer card is up: nothing more happens to the lock. */
  const card = useRef(false);
  const toCard = () =>
    onceLifted(() => {
      card.current = true;
      setTold(true);
    });
  const settle = (now: Try, ok: boolean, nth: number) => {
    if (gone()) return;
    const out = onAnswer(ok, ok ? twistedPoints(nth) : 0, { x: l.cx, y: Math.min(boardTop + TRIES * spots.row + 26, l.next.y + 20) }, nth);
    setDone({ ok, nth, out });
    setBeat(ok ? "won" : "lost");
    onShake();
    announce(`${ok ? "All three are right." : "Out of tries."} ${story.say}`);
    if (ok) {
      say({ text: "CLICK!", under: "That’s how it really goes.", color: WON });
      feel.burst();
      later(() => feel.right(out.times), 200);
      return after(SHOWN.won, toCard);
    }
    say(nearly(wheels, [...tries.map((t) => keptAs(t.at)), keptAs(now)]) ? { text: "SO CLOSE", under: "You had two of them. It went like this.", color: LOST } : { text: "STILL TWISTED", under: "Here’s how it really goes.", color: LOST });
    feel.wrong();
    // The wrong ones show themselves first, and then turn to what's so.
    later(() => {
      if (card.current) return;
      setTurns((was) => was.map((n, i) => n + (now[i] === wheels[i]!.so ? 0 : 1)));
      feel.tap();
    }, still ? 700 : SHOWN.turn);
    after(SHOWN.lost, toCard);
  };
  useEffect(() => {
    const settled = start.over ? start.tries.at(-1)! : null;
    if (!settled) return;
    busy.current = true;
    later(() => listen(settled.at), still ? 300 : 1200);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (told && done) {
    const slip = done.ok ? null : heldOut(wheels, { tries });
    return (
      <Reveal
        l={l}
        still={still}
        story={story}
        stamp={done.ok ? lines.untwisted : lines.jammed}
        ok={done.ok}
        word={slip ? heldText(slip) : !done.ok ? lines.retold : done.nth === 1 ? lines.atOnce : lines.turnByTurn}
        points={done.out.points}
        about={{ text: story.say, troo: true }}
        oo={done.ok ? lines.right : lines.wrong}
        next={last ? "LAND" : "FLY ON"}
        onNext={onDone}
      />
    );
  }

  const mood: OoMood = beat === "won" ? "wow" : beat === "lost" ? "oops" : "calm";
  const tried = !at.includes(null) && tries.some((t) => t.at.every((x, i) => x === at[i]));
  const button = at.includes(null) ? leftText(at) : tried ? "TRIED THAT" : "LOCK IT IN";
  const over = beat === "won" || beat === "lost";
  return (
    <View ref={root} collapsable={false} style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View pointerEvents="box-none" style={{ position: "absolute", left: l.cx - ooWidth(eye) / 2, top: spots.ooTop + down }}>
        <Poke still={still} size={eye}>
          {(poked) => <Oo size={eye} still={still} mood={beat === "turn" ? (poked ?? mood) : mood} look={{ x: lookX, y: lookY }} />}
        </Poke>
      </View>
      <Head key={said.n} text={said.text} under={said.under} color={said.color} still={still} small={l.small} style={{ left: l.left + 14, width: l.cw - 28, top: spots.headTop, height: spots.headH }} />

      <View style={{ position: "absolute", left: l.cx - spots.width / 2, top: lockTop, width: spots.width, height: fits.h }} pointerEvents="box-none">
        <Pane color={beat === "won" ? GOLD : COLOR} pad={0} radius={22} solid={0.82} style={StyleSheet.absoluteFill} />
        {/* The whole sentence, for VoiceOver: its words by themselves are left out. */}
        <View accessible accessibilityLabel={reads(parts, wheels, at)} pointerEvents="none" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { justifyContent: "center", paddingTop: spots.over }]} pointerEvents="box-none">
          {fits.rows.map((row, i) => (
            <View key={i} pointerEvents="box-none" style={[styles.line, { height: lineOf(row, fits.size).h, paddingBottom: lineOf(row, fits.size).under, columnGap: TILE.space * fits.size }]}>
              {row.map((chunk, k) => (
                <View key={k} pointerEvents="box-none" style={styles.chunk}>
                  {chunk.map((b, j) => {
                    const nth = wheels.findIndex((w) => w.bit === b.bit);
                    return nth < 0 ? (
                      <Text key={j} accessible={false} allowFontScaling={false} style={[styles.word, { fontSize: fits.size, lineHeight: fits.size * TILE.tall }]}>
                        {b.text}
                      </Text>
                    ) : (
                      <Dial
                        key={j}
                        wheel={wheels[nth]!}
                        size={fits.size}
                        width={(b.em! + 2 * TILE.pad) * fits.size}
                        n={turns[nth]!}
                        shown={at[nth]!}
                        side={!over ? "loose" : tries.at(-1)!.at[nth] === wheels[nth]!.so ? "right" : "wrong"}
                        ear={ear === nth}
                        under={over ? "gone" : beat === "listen" ? "dim" : "there"}
                        nth={nth}
                        still={still}
                        disabled={beat !== "turn"}
                        onPress={() => turn(nth)}
                        hold={(dial) => void (dial ? dials.set(nth, dial) : dials.delete(nth))}
                      />
                    );
                  })}
                </View>
              ))}
            </View>
          ))}
        </View>
        <View pointerEvents="none" style={[styles.plate, { top: -spots.plate / 2, height: spots.plate, borderRadius: spots.plate / 2, paddingHorizontal: spots.lamp * 0.75, gap: spots.lamp * 0.6 }]}>
          {wheels.map((w, i) => (
            <Lamp key={w.bit} on={i < lit} size={spots.lamp} after={i * LISTEN.lamp} still={still} />
          ))}
        </View>
      </View>

      {Array.from({ length: TRIES }, (_, i) => (
        <Tried key={i} nth={i} text={tries[i] ? triedText(wheels, tries[i].at) : null} right={tries[i]?.right ?? 0} small={l.small} still={still} place={{ left: l.left + (l.small ? 14 : 24), width: l.cw - (l.small ? 28 : 48), top: boardTop + i * spots.row, height: spots.row }} />
      ))}

      <LockIt l={l} still={still} up={beat === "turn"} title={button} why={tried ? "You’ve tried that already. Turn one of them." : "Turn every wheel first."} ready={!at.includes(null) && !tried} onPress={lock} />
      {over ? <Pressable accessible={false} onPress={touched} style={StyleSheet.absoluteFill} /> : null}
      {done?.ok ? <Burst x={l.cx} y={lockTop + fits.h / 2} reach={220} color={GOLD} count={30} rings={3} still={still} seed={seedOfId(story.id)} ms={1100} /> : null}
    </View>
  );
}

/** LOCK IT IN: there from the start, and lit once every wheel has been turned to something that hasn't been tried. It goes while Oo listens. */
function LockIt({ l, still, up, title, why, ready, onPress }: { l: RoundProps<Twisted>["l"]; still: boolean; up: boolean; title: string; /** Why it can't be tapped yet, for VoiceOver. */ why: string; ready: boolean; onPress(): void }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    glide(v, up ? 1 : 0, still ? 1 : up ? 420 : 180, Easing.out(Easing.quad), up && !still ? 300 : 0).start();
  }, [up, still, v]);
  return (
    <Animated.View pointerEvents={up ? "auto" : "none"} style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.next.y, opacity: v, transform: [{ translateY: from01(v, 20, 0) }] }}>
      <GlassButton title={title} label="Lock it in" hint={ready ? "Tells how many of the three are right" : why} disabled={!ready || !up} onPress={onPress} />
    </Animated.View>
  );
}

/** One of the three lamps on the lock, or of the small ones on a try's line: out, or lit for a bit that's right. They come on one after the other, on both at the same time. */
function Lamp({ on, size, after, glow = 0.9, still }: { on: boolean; size: number; after: number; glow?: number; still: boolean }) {
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    (still ? glide(v, on ? 1 : 0, 1) : on ? bounce(v, 1, 4, 120, after) : glide(v, 0, 240)).start();
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={burnt(COLOR, size)}>
      <Animated.View style={[ball(GOLD, size, glow), { position: "absolute", left: -1.1, top: -1.1, opacity: v.interpolate({ inputRange: [0, 0.35], outputRange: [0, 1], extrapolate: "clamp" }), transform: [{ scale: from01(v, 0.4, 1, true) }] }]} />
    </View>
  );
}

const WHICH = ["1st try", "2nd try", "3rd try"];

/** A line for each try: which one it is until it's used, and then what was on the wheels, with a small lamp for each that was right. (Those come first: which ones they are isn't told.) */
function Tried({ nth, text, right, small, still, place }: { nth: number; text: string | null; right: number; small: boolean; still: boolean; place: { left: number; width: number; top: number; height: number } }) {
  const v = useRef(new Animated.Value(text ? 1 : 0)).current;
  useEffect(() => {
    if (text) (still ? glide(v, 1, 1) : bounce(v, 1, 7, 80, 120)).start();
  }, [text === null]); // eslint-disable-line react-hooks/exhaustive-deps
  const lamp = small ? 8 : 9.5;
  const gap = lamp * 0.5;
  const room = place.width - WHEELS * lamp - (WHEELS - 1) * gap - (small ? 8 : 12);
  const size = text ? triedSize(text, room) : 13;
  return (
    <View pointerEvents="none" accessible accessibilityLabel={text ? `${WHICH[nth]}: ${text}. ${right} of ${WHEELS} right.` : `${WHICH[nth]}: not used yet.`} style={[styles.tried, place]}>
      <View style={{ width: room }}>
        {text ? (
          <Animated.View style={{ opacity: from01(v, 0, 1), transform: [{ translateY: from01(v, -10, 0, true) }] }}>
            <Text allowFontScaling={false} numberOfLines={1} style={[styles.words, { fontSize: size, lineHeight: size * 1.4 }]}>
              {text}
            </Text>
          </Animated.View>
        ) : (
          <Text allowFontScaling={false} numberOfLines={1} style={[styles.unused, { fontSize: size, lineHeight: size * 1.4 }]}>
            {WHICH[nth]}
          </Text>
        )}
      </View>
      <View style={{ flexDirection: "row", gap, opacity: text ? 1 : 0.45 }}>
        {Array.from({ length: WHEELS }, (_, i) => (
          <Lamp key={i} on={text !== null && i < right} size={lamp} after={i * LISTEN.lamp} glow={0.5} still={still} />
        ))}
      </View>
    </View>
  );
}

/** One wheel of the lock, in its place in the sentence: a window as wide as the widest thing on it. What it came with is on it until the first turn; after that it goes round between the other two, and the one that isn't in the window is under it. At the end it's gold if it was right, violet if it wasn't. */
function Dial({ wheel, size, width, n, shown, side, ear, under, nth, still, disabled, onPress, hold }: { wheel: Wheel; size: number; width: number; /** How often it's been turned. */ n: number; shown: Turned; side: "loose" | "right" | "wrong"; /** Oo listens at it. */ ear: boolean; /** The other thing on it, under it. */ under: "there" | "dim" | "gone"; nth: number; still: boolean; disabled: boolean; onPress(): void; hold(dial: ComponentRef<typeof View> | null): void }) {
  const rise = useArrive(still, 420 + nth * 130, 460, true);
  const bob = useFloat(still, 2600 + nth * 340, nth * 400);
  const press = useRef(new Animated.Value(0)).current;
  const jolt = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const won = useRef(new Animated.Value(0)).current;
  const lost = useRef(new Animated.Value(0)).current;
  const roll = useRef(new Animated.Value(n)).current;
  const other = useRef(new Animated.Value(1)).current;
  const thick = thickOf(size);
  const h = size * TILE.tall;
  const small = underOf(size);
  useEffect(() => {
    glide(roll, n, still ? 1 : TURN_MS, Easing.out(Easing.back(1.4))).start();
  }, [n, still, roll]);
  useEffect(() => {
    glide(glow, ear ? 1 : 0, still ? 1 : ear ? 110 : 300).start();
  }, [ear, glow, still]);
  useEffect(() => {
    glide(other, under === "gone" ? 0 : under === "dim" ? 0.4 : 1, still ? 1 : 260).start();
  }, [under, still, other]);
  useEffect(() => {
    if (side === "right") glide(won, 1, still ? 1 : 240, undefined, still ? 0 : nth * 110).start();
    if (side !== "wrong") return;
    glide(lost, 1, still ? 1 : 200).start();
    if (still) return;
    jolt.setValue(1);
    bounce(jolt, 0, 3, 260).start();
  }, [side]); // eslint-disable-line react-hooks/exhaustive-deps
  const move = useMemo(
    () => ({
      transform: [
        // (Not risen yet it lies down on its shadow.)
        { translateY: Animated.add(from01(press, 0, thick - 1), Animated.add(from01(rise, thick, 0, true), bob.interpolate({ inputRange: [0, 1], outputRange: [-1.2, 1.2] }))) },
        { translateX: jolt.interpolate({ inputRange: [-1, 1], outputRange: [-9, 9] }) },
      ],
    }),
    [press, bob, jolt, rise, thick],
  );
  // Around and around: what it came with goes up and out on the first turn, and the other two follow each other from below. On their way over the edge they're squeezed, as on something round.
  const faces = useMemo(() => {
    const round = Animated.modulo(Animated.add(roll, -1), 2);
    const [flat, bent] = [1, 0.45];
    return {
      wrong: { opacity: roll.interpolate({ inputRange: [0, 0.98, 1], outputRange: [1, 1, 0], extrapolate: "clamp" }), transform: [{ translateY: roll.interpolate({ inputRange: [0, 1], outputRange: [0, -h] }) }, { scaleY: roll.interpolate({ inputRange: [0, 1], outputRange: [flat, bent] }) }] },
      first: { transform: [{ translateY: round.interpolate({ inputRange: [0, 1, 1.0001, 2], outputRange: [0, -h, h, 0] }) }, { scaleY: round.interpolate({ inputRange: [0, 1, 2], outputRange: [flat, bent, flat] }) }] },
      then: { opacity: roll.interpolate({ inputRange: [0, 0.99, 1], outputRange: [0, 0, 1], extrapolate: "clamp" }), transform: [{ translateY: round.interpolate({ inputRange: [0, 2], outputRange: [h, -h] }) }, { scaleY: round.interpolate({ inputRange: [0, 1, 2], outputRange: [bent, flat, bent] }) }] },
      rose: roll.interpolate({ inputRange: [0, 1], outputRange: [1, 0], extrapolate: "clamp" }),
      ridges: Animated.multiply(Animated.modulo(roll, 1), (-2 * h) / RIDGES),
      // Under it: the one that's coming into the window goes up into it, and the one that has left it comes out below. (Nothing there before the first turn.)
      under: [
        { opacity: Animated.multiply(other, Animated.multiply(roll.interpolate({ inputRange: [0, 1, 1.01], outputRange: [0, 0, 1], extrapolate: "clamp" }), round.interpolate({ inputRange: [0, 0.6, 1, 1.4, 2], outputRange: [0, 0, 1, 0, 0] }))), transform: [{ translateY: round.interpolate({ inputRange: [0, 1, 2], outputRange: [small.h * 0.7, 0, -small.h * 0.7] }) }] },
        { opacity: Animated.multiply(other, round.interpolate({ inputRange: [0, 0.4, 1, 1.6, 2], outputRange: [1, 0, 0, 0, 1] })), transform: [{ translateY: round.interpolate({ inputRange: [0, 1, 1.0001, 2], outputRange: [0, -small.h * 0.7, small.h * 0.7, 0] }) }] },
      ],
    };
  }, [roll, other, h, small.h]);
  const corner = { borderRadius: size * 0.34 };
  const letters = [styles.word, { fontSize: size, lineHeight: h }];
  const face = (color: string, full: number, edge: number) => [StyleSheet.absoluteFill, corner, { borderWidth: 1.5, borderColor: withAlpha(color, edge), backgroundColor: glassOf(color, full), boxShadow: `0px 0px 12px ${withAlpha(color, 0.45)}` }];
  const now = shown === null ? wheel.wrong : wheel.on[shown];
  const hint = shown === null ? "Turns it" : `Turns it to ${wheel.on[shown ? 0 : 1]}`;
  return (
    <Pressable
      ref={hold}
      onPress={onPress}
      onPressIn={() => glide(press, 1, 80).start()}
      onPressOut={() => bounce(press, 0).start()}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={shown === null ? `${now}, wrong` : now}
      accessibilityHint={disabled ? undefined : hint}
      accessibilityState={{ disabled }}
      hitSlop={{ top: 3, bottom: small.top + small.h - h, left: 4, right: 4 }}
    >
      {wheel.on.map((text, i) => (
        <Animated.View key={i} pointerEvents="none" style={[styles.under, { top: small.top }, faces.under[i]]}>
          <Text accessible={false} allowFontScaling={false} numberOfLines={1} style={[styles.or, { fontSize: small.letters, lineHeight: small.h }]}>
            or <Text style={styles.other}>{text}</Text>
          </Text>
        </Animated.View>
      ))}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, corner, { backgroundColor: side === "right" ? GOLD_SIDE : mix(side === "wrong" ? LOST : COLOR, "#000000", 0.62), transform: [{ translateY: thick }] }]} />
      <Animated.View style={[{ width, height: h }, move]}>
        <View pointerEvents="none" style={face(COLOR, 0.2, 0.75)} />
        <Animated.View pointerEvents="none" style={[face(LIE, 0.42, 0.95), { opacity: faces.rose }]} />
        <Animated.View pointerEvents="none" style={[face(LOST, 0.5, 1), { opacity: lost }]} />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, corner, { overflow: "hidden" }]}>
          {/* Darker toward its edges, as something round is. (Behind the words: over them, it made smudges of the tails of a g and a p.) */}
          <View style={[StyleSheet.absoluteFill, styles.round]} />
          <Animated.View style={[styles.face, faces.wrong]}>
            <Text accessible={false} allowFontScaling={false} numberOfLines={1} style={letters}>
              {wheel.wrong}
            </Text>
          </Animated.View>
          <Animated.View style={[styles.face, faces.first]}>
            <Text accessible={false} allowFontScaling={false} numberOfLines={1} style={letters}>
              {wheel.on[0]}
            </Text>
          </Animated.View>
          <Animated.View style={[styles.face, faces.then]}>
            <Text accessible={false} allowFontScaling={false} numberOfLines={1} style={letters}>
              {wheel.on[1]}
            </Text>
          </Animated.View>
          {/* The ridges a thumb turns it by. */}
          {[styles.left, styles.right].map((end, i) => (
            <Animated.View key={i} style={[styles.ridges, end, { transform: [{ translateY: faces.ridges }] }]}>
              {Array.from({ length: RIDGES + 3 }, (_, k) => (
                <View key={k} style={{ height: 1.5, marginBottom: h / RIDGES - 1.5, backgroundColor: withAlpha(COLOR, 0.5) }} />
              ))}
            </Animated.View>
          ))}
        </View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: won }]}>
          <View style={[StyleSheet.absoluteFill, corner, styles.gold]} />
          {/* (Not inside what has the edge: that would leave the words a little less than their height, and an iPhone then draws none.) */}
          <View style={styles.face}>
            <Text accessible={false} allowFontScaling={false} numberOfLines={1} style={[letters, { color: INK }]}>
              {wheel.on[wheel.so]}
            </Text>
          </View>
        </Animated.View>
        {/* Oo's ear on it. */}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, corner, { opacity: glow, borderWidth: 2.5, borderColor: "#ffffff", backgroundColor: withAlpha("#ffffff", 0.14), boxShadow: `0px 0px 20px ${withAlpha("#ffffff", 0.6)}` }]} />
      </Animated.View>
    </Pressable>
  );
}

/** How many ridges show at each end of a wheel. */
const RIDGES = 5;

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  chunk: { flexDirection: "row", alignItems: "center" },
  word: { color: "#ffffff", fontWeight: "800" },
  face: { position: "absolute", left: 0, right: 0, top: 0, alignItems: "center" },
  // (Wider than its wheel, so an iPhone never finds it a hair too long.)
  under: { position: "absolute", left: -16, right: -16, alignItems: "center" },
  or: { color: N.text2, fontWeight: "600" },
  other: { color: withAlpha("#ffffff", 0.86), fontWeight: "700" },
  round: { backgroundImage: "linear-gradient(180deg, rgba(4, 8, 20, 0.62) 0%, rgba(4, 8, 20, 0) 28%, rgba(255, 255, 255, 0.12) 46%, rgba(4, 8, 20, 0) 70%, rgba(4, 8, 20, 0.66) 100%)" },
  ridges: { position: "absolute", top: 1, width: 4 },
  left: { left: 1.5 },
  right: { right: 1.5 },
  gold: { backgroundColor: GOLD, borderWidth: 1.5, borderColor: mix(GOLD, "#ffffff", 0.4), backgroundImage: "linear-gradient(174deg, rgba(255, 255, 255, 0.5) 0%, rgba(255, 255, 255, 0.05) 60%)", boxShadow: `0px 0px 18px ${withAlpha(GOLD, 0.7)}` },
  plate: { position: "absolute", alignSelf: "center", flexDirection: "row", alignItems: "center", backgroundColor: "#0d1730", borderWidth: 1.5, borderColor: withAlpha(COLOR, 0.7), boxShadow: `0px 0px 10px ${withAlpha(COLOR, 0.3)}` },
  tried: { position: "absolute", flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  words: { color: "#ffffff", fontWeight: "700" },
  unused: { color: N.text2, fontWeight: "600", opacity: 0.6 },
});
