import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { SLIPS, bentAt, echoed, foldedUnder, howItWorks, lieSize, slipOf, toldSoFar, unheard, widest } from "../../lib/troolies/bend";
import { TILE, bent as said, fibSize, laidOut } from "../../lib/troolies/fib";
import { fibPoints, type Outcome } from "../../lib/troolies/game";
import { capsSize, lineSize, wordWidth } from "../../lib/troolies/layout";
import { nextOf } from "../../lib/troolies/lines";
import { fitted } from "../../lib/troolies/looks";
import { asYours } from "../../lib/troolies/share";
import type { Bend, Part } from "../../lib/troolies/types";
import { BigType } from "./BigType";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { GlassButton, Pane } from "./Glass";
import { useOnceLifted } from "./hand";
import { GOLD, GOLD_SIDE, INK, KIND_COLOR, LIE, LOST, MAX_TEXT, N, WON, glassOf, sciFi, zeros } from "./look";
import { Head } from "./Head";
import { bounce, from01, glide, useArrive, useFloat, useLater } from "./motion";
import { Oo, ooWidth, upOf, useWorn, type OoMood } from "./Oo";
import { Poke } from "./Poke";
import { Reveal } from "./Reveal";
import { seedOfId, type RoundProps, type Spot } from "./round";

/** Oo reads what it's told: when it starts, how long each bit takes it, how long it dwells on the bent one, and a breath before it says anything (ms). */
const READ = { start: 300, each: 430, dwell: 1000, breath: 220, still: 700 };
/** How long what came of it stays up (ms): Oo's comeback, the lie that would have worked, one it bought. A touch goes on sooner. */
const SHOWN = { caught: 2900, works: 2400, bought: 2800, touch: 450 };
/** While you're at it, Oo looks away, and now and then it peeks (ms). */
const PEEK = { every: 3900, ms: 420 };
/** The sentence's letters, the largest that fit (points). */
const SIZES = { small: [25, 24, 23, 22, 21, 20, 19, 18, 17, 16], large: [31, 30, 29, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16] };

const COLOR = KIND_COLOR.bend;

/** Bending a bit, Oo reading it, its comeback, the one that would have worked, or it bought it. */
type Beat = "bend" | "read" | "caught" | "works" | "bought";

/**
 * Your Turn to Lie: a sentence on a glass screen, every word of it true, with three bits on raised
 * tiles. Tap one and it turns over: on its other side is a lie. Tell it to Oo, who has been looking the
 * other way, and its eyes go along the sentence, and stop where it's bent. The odd part of a story it
 * never forgets: it says the lie back, has something to say about it, and there's one more try, for
 * half. The dull one goes right past it: it swears it was there.
 */
export function BendRound({ story, l, still, hint, last, locked, onLock, gone, onAnswer, onShake, onDone }: RoundProps<Bend>) {
  const later = useLater();
  const onceLifted = useOnceLifted();
  const { parts } = story;
  const works = slipOf(parts);
  const [start] = useState(() => toldSoFar(parts, locked));
  /** The bit that's bent now; the first lie Oo caught; what's going on; which bit it's reading; and how it came out. */
  const [bent, setBent] = useState<number | null>(start.telling);
  const [caught, setCaught] = useState<number | null>(start.caught);
  const [beat, setBeat] = useState<Beat>(start.telling === null ? "bend" : "read");
  const [reading, setReading] = useState<number | null>(null);
  const [done, setDone] = useState<{ ok: boolean; nth: 1 | 2; at: Spot; out: Outcome } | null>(null);
  const [told, setTold] = useState(false);
  const busy = useRef(false);
  const root = useRef<ComponentRef<typeof View>>(null);
  const tiles = useRef(new Map<number, ComponentRef<typeof View>>()).current;
  const spots = useRef(new Map<number, Spot>()).current;
  const lookX = useRef(new Animated.Value(AWAY.x)).current;
  const lookY = useRef(new Animated.Value(AWAY.y)).current;
  const [lines] = useState(() => ({ sold: nextOf("sold"), resold: nextOf("resold"), busted: nextOf("busted"), duped: nextOf("duped"), smug: nextOf("smug") }));

  const full = l.small ? 44 : 54;
  const ooTop = l.route + (l.small ? 12 : 40);
  // In a hat Oo is a little smaller, to fit under the route.
  const { eye, down } = fitted(full, upOf(useWorn()), l.small ? 4 : 11);
  const headTop = ooTop + full + (l.small ? 7 : 12);
  const headH = l.small ? 56 : 74;
  const pad = l.small ? 13 : 17;
  const paneW = l.cw - (l.small ? 24 : 30);
  const roomTop = headTop + headH + (l.small ? 8 : 14);
  const room = l.next.y - (l.small ? 10 : 18) - roomTop;
  // Over the glass there's always room for a line that says how it went.
  const over = l.small ? 24 : 32;
  const fits = useMemo(() => {
    const width = paneW - 2 * pad;
    const sides = widest(parts);
    const size = fibSize(sides, width, room - over - 2 * pad, l.small ? SIZES.small : SIZES.large);
    const rows = laidOut(sides, width, size, true);
    return { size, rows, h: rows.length * TILE.lead * size + 2 * pad };
  }, [parts, paneW, pad, room, over, l.small]);
  const paneTop = roomTop + Math.max(over, (room - fits.h) * 0.42);
  const middle = { x: l.cx, y: paneTop + fits.h / 2 };

  /** Looking the other way, with a peek now and then. */
  const peeking = useRef<Animated.CompositeAnimation | null>(null);
  const lookAway = () => {
    if (still) {
      lookX.setValue(AWAY.x);
      lookY.setValue(AWAY.y);
      return;
    }
    const to = (x: number, y: number, ms: number, delay = 0) => Animated.parallel([glide(lookX, x, ms, Easing.inOut(Easing.cubic), delay), glide(lookY, y, ms, Easing.inOut(Easing.cubic), delay)]);
    const peek = Animated.sequence([to(0.1, 1, 170, PEEK.every), to(AWAY.x, AWAY.y, 260, PEEK.ms)]);
    peeking.current = Animated.sequence([to(AWAY.x, AWAY.y, 420), Animated.loop(peek)]);
    peeking.current.start();
  };
  const lookAt = (x: number, ms = 190) => {
    peeking.current?.stop();
    peeking.current = null;
    if (still) {
      lookX.setValue(0);
      lookY.setValue(1);
      return;
    }
    glide(lookX, Math.max(-1, Math.min(1, (x - l.cx) / (l.cw * 0.36))), ms).start();
    glide(lookY, 1, ms).start();
  };
  useEffect(() => {
    // Left while Oo was still listening: it's told again, and can't be taken back.
    if (start.telling !== null) {
      busy.current = true;
      later(() => tell(start.telling!, true), still ? 300 : 1300);
    } else lookAway();
    return () => peeking.current?.stop();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Goes on after `ms`, or at a touch before then. */
  const goOn = useRef<{ then: () => void; at: number } | null>(null);
  const after = (ms: number, then: () => void) => {
    const mine = { then, at: Date.now() };
    goOn.current = mine;
    later(() => goOn.current === mine && skip(), ms);
  };
  const skip = () => {
    const now = goOn.current;
    goOn.current = null;
    now?.then();
  };
  /** Read out by VoiceOver, after whatever it's still reading. */
  const announce = (text: string) => {
    if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
  };

  const turn = (bit: number) => {
    if (busy.current || bit === caught) return;
    feel.tap();
    setBent(bent === bit ? null : bit);
  };
  const tell = (bit: number | null, again = false) => {
    if (bit === null || (busy.current && !again)) return;
    busy.current = true;
    if (!again) {
      // (Kept at once: leaving now is no way to take it back.)
      onLock(bit + 1);
      feel.grab();
    }
    setBeat("read");
    tiles.forEach((tile, i) => root.current && tile.measureLayout(root.current, (x, y, w, h) => void spots.set(i, { x: x + w / 2, y: y + h / 2 }), () => {}));
    lookAt(l.cx - l.cw * 0.3, 260);
    if (still) return later(() => heard(bit), READ.still);
    let at = READ.start;
    for (const i of parts.flatMap((p, n) => (p.bit ? [n] : []))) {
      later(() => {
        setReading(i);
        lookAt((spots.get(i) ?? middle).x);
        feel.tick();
      }, at);
      at += i === bit ? READ.dwell : READ.each;
      // It never gets past one it catches.
      if (i === bit && bit !== works) break;
    }
    later(() => heard(bit), at + (bit === works ? READ.breath : 0));
  };
  const heard = (bit: number) => {
    if (gone()) return;
    const ok = bit === works;
    const nth = caught === null ? 1 : 2;
    const { fib, oo } = parts[bit]!;
    const at = spots.get(bit) ?? middle;
    setReading(null);
    setBeat(ok ? "bought" : "caught");
    onShake();
    announce(`Oo says: ${echoed(fib!, ok)} ${oo} ${ok ? "It bought it!" : nth === 1 ? "One more try." : ""}`);
    if (!ok && nth === 1) {
      feel.stamp();
      return after(SHOWN.caught, () =>
        onceLifted(() => {
          // (Kept once more: it has been heard, and that tile is spent.)
          onLock(bit + 1);
          setCaught(bit);
          setBent(null);
          setBeat("bend");
          busy.current = false;
          lookAway();
        }),
      );
    }
    // (The points come up under the glass, where they cover neither the sentence nor what Oo says.)
    const out = onAnswer(ok, ok ? fibPoints(nth) : 0, { x: still ? l.cx : at.x, y: paneTop + fits.h + (still ? 36 : 60) }, nth);
    setDone({ ok, nth, at, out });
    if (ok) {
      feel.burst();
      later(() => feel.right(out.times), 200);
      return after(SHOWN.bought, () => onceLifted(() => setTold(true)));
    }
    feel.wrong();
    after(SHOWN.caught, () => {
      setCaught(bit);
      setBent(works);
      setBeat("works");
      feel.tick();
      announce(`${parts[works]!.fib} would have worked. ${SLIPS[parts[works]!.slip!].nobody}`);
      after(SHOWN.works, () => onceLifted(() => setTold(true)));
    });
  };

  const slip = parts[works]!.slip!;
  if (told && done) {
    // (When it caught two of them, the third is the one that works.)
    const untold = done.ok ? unheard(parts, [works, caught]) : [parts[works]!];
    return (
      <Reveal
        l={l}
        still={still}
        story={story}
        send={done.ok ? asYours(story, works) : story}
        stamp={!done.ok ? lines.busted : done.nth === 1 ? lines.sold : lines.resold}
        ok={done.ok}
        word={done.ok ? SLIPS[slip].nobody : "Oo caught both of your lies."}
        points={done.out.points}
        about={done.ok ? { text: story.say, parts: bentAt(parts, works) } : { text: story.say, troo: true }}
        oo={done.ok ? lines.duped : lines.smug}
        more={{
          title: foldedUnder(untold, done.ok),
          body: (size) => (
            <View style={{ gap: 6 }}>
              {untold.map((p) => (
                <Text key={p.fib} maxFontSizeMultiplier={MAX_TEXT} style={{ color: "#ffffff", fontWeight: "600", fontSize: size, lineHeight: size * 1.36 }}>
                  <Text style={{ color: mix(p.slip ? WON : LOST, "#ffffff", 0.35), fontWeight: "900" }}>{echoed(p.fib!, Boolean(p.slip))} </Text>
                  {p.oo}
                </Text>
              ))}
              <Text maxFontSizeMultiplier={MAX_TEXT} style={{ color: N.text2, fontSize: size, lineHeight: size * 1.36 }}>
                {done.ok ? null : `${SLIPS[slip].nobody} `}
                {howItWorks(slip)}
              </Text>
            </View>
          ),
        }}
        next={last ? "LAND" : "FLY ON"}
        onNext={onDone}
      />
    );
  }

  const speaks = (beat === "caught" || beat === "bought") && bent !== null ? parts[bent]! : null;
  const mood: OoMood = beat === "bought" ? "wow" : beat === "caught" ? "wink" : beat === "works" ? "oops" : "calm";
  const sideOf = (i: number): Side => {
    if (i === bent) return beat === "bend" || beat === "read" ? "bent" : beat;
    return i === caught || (done && beat !== "caught") || (done && i !== bent) ? "rest" : "so";
  };
  const head =
    beat === "works"
      ? { text: "THE ONE THAT WORKS", under: SLIPS[slip].nobody, color: LIE }
      : beat === "read"
        ? { text: "SHH. OO’S READING.", under: "Act natural.", color: COLOR }
      : caught !== null
        ? { text: "ONE MORE TRY", under: "It never forgets the odd part.", color: COLOR }
        : { text: "YOUR TURN TO LIE", under: !hint ? "Slip one lie past Oo." : bent === null ? "It’s all true. Tap a bit and fool Oo." : "Think Oo will buy that?", color: COLOR };
  const place = { left: l.left + 16, width: l.cw - 32, top: headTop, height: headH };
  const words = speaks && echoed(speaks.fib!, beat === "bought");
  return (
    <View ref={root} collapsable={false} style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View pointerEvents="box-none" style={{ position: "absolute", left: l.cx - ooWidth(eye) / 2, top: ooTop + down }}>
        <Poke still={still} size={eye}>
          {(poked) => <Oo size={eye} still={still} mood={beat === "bend" ? (poked ?? mood) : mood} look={{ x: lookX, y: lookY }} />}
        </Poke>
      </View>
      {speaks && words ? <Says key={words} echo={words} text={speaks.oo!} color={beat === "bought" ? WON : LOST} still={still} small={l.small} place={place} /> : <Head key={head.text} {...head} still={still} style={place} small={l.small} />}
      {speaks ? <Went ok={beat === "bought"} l={l} top={headTop + headH} height={paneTop - headTop - headH} still={still} /> : null}

      <View style={{ position: "absolute", left: l.cx - paneW / 2, top: paneTop, width: paneW, height: fits.h }} pointerEvents="box-none">
        <Pane color={COLOR} pad={0} radius={22} solid={0.8} style={StyleSheet.absoluteFill} />
        {/* The whole sentence, for VoiceOver: its words by themselves are left out. */}
        <View accessible accessibilityLabel={said(bentAt(parts, bent))} pointerEvents="none" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { justifyContent: "center" }]} pointerEvents="box-none">
          {fits.rows.map((row, i) => (
            <View key={i} pointerEvents="box-none" style={[styles.line, { height: TILE.lead * fits.size, columnGap: TILE.space * fits.size }]}>
              {row.map((chunk, k) => (
                <View key={k} pointerEvents="box-none" style={styles.chunk}>
                  {chunk.map((b, j) =>
                    b.bit === undefined ? (
                      <Text key={j} accessible={false} allowFontScaling={false} style={[styles.word, { fontSize: fits.size, lineHeight: fits.size * TILE.tall }]}>
                        {b.text}
                      </Text>
                    ) : (
                      <Tile
                        key={j}
                        part={parts[b.bit]!}
                        size={fits.size}
                        side={sideOf(b.bit)}
                        lit={reading === b.bit}
                        nth={parts.slice(0, b.bit).filter((p) => p.bit).length}
                        still={still}
                        disabled={beat !== "bend" || b.bit === caught}
                        onPress={() => turn(b.bit!)}
                        hold={(tile) => void (tile ? tiles.set(b.bit!, tile) : tiles.delete(b.bit!))}
                      />
                    ),
                  )}
                </View>
              ))}
            </View>
          ))}
        </View>
      </View>

      <Tell l={l} still={still} up={beat === "bend"} ready={bent !== null} onPress={() => tell(bent)} />
      {beat === "caught" || beat === "works" || beat === "bought" ? <Pressable accessible={false} onPress={() => (goOn.current && Date.now() - goOn.current.at > SHOWN.touch ? skip() : undefined)} style={StyleSheet.absoluteFill} /> : null}
      {done && beat !== "works" ? <Burst x={done.at.x} y={done.at.y} reach={done.ok ? 200 : 74} color={done.ok ? GOLD : LOST} count={done.ok ? 28 : 8} rings={done.ok ? 3 : 1} still={still} seed={seedOfId(story.id)} ms={done.ok ? 1050 : 700} /> : null}
    </View>
  );
}

/** Where Oo looks while it isn't looking. */
const AWAY = { x: 0.85, y: -0.75 };

/** TELL OO: there from the start, and lit once there's a lie to tell. It goes while Oo listens. */
function Tell({ l, still, up, ready, onPress }: { l: RoundProps<Bend>["l"]; still: boolean; up: boolean; ready: boolean; onPress(): void }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    glide(v, up ? 1 : 0, still ? 1 : up ? 420 : 180, Easing.out(Easing.quad), up && !still ? 500 : 0).start();
  }, [up, still, v]);
  return (
    <Animated.View pointerEvents={up ? "auto" : "none"} style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.next.y, opacity: v, transform: [{ translateY: from01(v, 20, 0) }] }}>
      <GlassButton title="TELL OO" label="Tell Oo" hint={ready ? "Tells Oo the sentence as it reads now" : "Bend a bit of the sentence first"} disabled={!ready || !up} onPress={onPress} />
    </Animated.View>
  );
}

/** How it went, in so many words, between what Oo says and the glass: a straight face can be hard to read. */
function Went({ ok, l, top, height, still }: { ok: boolean; l: RoundProps<Bend>["l"]; top: number; height: number; still: boolean }) {
  const v = useArrive(still, still ? 0 : 700, 420, true);
  const text = ok ? "OO BOUGHT IT" : "OO’S NOT BUYING IT";
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", left: l.left, width: l.cw, top, height, alignItems: "center", justifyContent: "center", opacity: v.interpolate({ inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: "clamp" }), transform: [{ scale: from01(v, 0.6, 1, true) }] }}>
      <BigType text={text} size={capsSize(text, l.cw - 60, l.small ? 17 : 22, 1.1)} color={ok ? GOLD : LOST} silent />
    </Animated.View>
  );
}

/** What Oo says to a lie, in a bubble of its own right under it: the lie said back, big, and what it makes of it. */
function Says({ echo, text, color, still, small, place }: { echo: string; text: string; color: string; still: boolean; small: boolean; place: { left: number; width: number; top: number; height: number } }) {
  const loaded = useSciFi();
  const v = useArrive(still, 0, 420, true);
  const next = useArrive(still, still ? 0 : 520, 260);
  const room = place.width - 2 * (small ? 14 : 18);
  const size = Math.min(small ? 21 : 27, room / wordWidth(echo));
  const tint = mix(color, "#ffffff", 0.3);
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.says, place, { opacity: from01(v, 0, 1), transform: [{ scale: from01(v, 0.7, 1, true) }] }]}>
      <View style={[styles.tail, { borderColor: withAlpha(color, 0.75) }]} />
      <View style={[styles.bubble, { borderColor: withAlpha(color, 0.75), paddingHorizontal: small ? 14 : 18, height: place.height }]}>
        <Text allowFontScaling={false} numberOfLines={1} style={[sciFi(loaded, 1), { color: tint, fontSize: size, lineHeight: size * 1.27 }]}>
          {zeros(echo, loaded)}
        </Text>
        <Animated.View style={{ opacity: next }}>
          <Text allowFontScaling={false} numberOfLines={1} style={[styles.line2, { fontSize: lineSize(text, room, small ? 15.5 : 18.5, 12) }]}>
            {text}
          </Text>
        </Animated.View>
      </View>
      {/* (Over the bubble's own edge, where the tail comes out of it.) */}
      <View style={styles.joint} />
    </Animated.View>
  );
}

type Side = "so" | "bent" | "caught" | "works" | "bought" | "rest";

/** One bit of the sentence, on a raised slab of glass with something on both of its sides: what's so, and a lie. It turns over in its place; nothing around it moves. */
function Tile({ part, size, side, lit, nth, still, disabled, onPress, hold }: { part: Part; size: number; side: Side; /** Oo is reading it. */ lit: boolean; /** Which of the sentence's tiles it is, from 0. */ nth: number; still: boolean; disabled: boolean; onPress(): void; hold(tile: ComponentRef<typeof View> | null): void }) {
  const over = side !== "so" && side !== "rest";
  const rise = useArrive(still, 620 + nth * 130, 460, true);
  const bob = useFloat(still, 2600 + nth * 340, nth * 400);
  const press = useRef(new Animated.Value(0)).current;
  const jolt = useRef(new Animated.Value(0)).current;
  const flat = useRef(new Animated.Value(side === "rest" ? 1 : 0)).current;
  const turned = useRef(new Animated.Value(over ? 1 : 0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const thick = Math.max(3, Math.round(size * 0.17));
  useEffect(() => {
    glide(turned, over ? 1 : 0, still ? 1 : 300, Easing.inOut(Easing.quad)).start();
  }, [over, still, turned]);
  useEffect(() => {
    if (side === "caught" && !still) {
      jolt.setValue(1);
      bounce(jolt, 0, 3, 260).start();
    }
    // Once it's settled, or caught, it sinks back into the page.
    glide(flat, side === "rest" ? 1 : 0, still ? 1 : 360, undefined, side === "rest" && !still ? 220 : 0).start();
  }, [side, jolt, flat, still]);
  useEffect(() => {
    glide(glow, lit ? 1 : 0, still ? 1 : lit ? 120 : 320).start();
  }, [lit, glow, still]);
  const style = useMemo(
    () => ({
      transform: [
        // (Not risen yet it lies down on its shadow; sunk back into the page, it's level with the words.)
        { translateY: Animated.add(from01(press, 0, thick - 1), Animated.multiply(from01(flat, 1, 0), Animated.add(from01(rise, thick, 0, true), bob.interpolate({ inputRange: [0, 1], outputRange: [-1.2, 1.2] })))) },
        { translateX: jolt.interpolate({ inputRange: [-1, 1], outputRange: [-9, 9] }) },
      ],
    }),
    [press, flat, bob, jolt, rise, thick],
  );
  // It turns over like a card on a spindle, edge-on halfway: one side goes as the other comes.
  const sides = useMemo(
    () => ({
      so: { opacity: turned.interpolate({ inputRange: [0, 0.5, 0.51, 1], outputRange: [1, 1, 0, 0] }), transform: [{ scaleY: turned.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.04, 0.04] }) }] },
      lie: { opacity: turned.interpolate({ inputRange: [0, 0.49, 0.5, 1], outputRange: [0, 0, 1, 1] }), transform: [{ scaleY: turned.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.04, 0.04, 1] }) }] },
    }),
    [turned],
  );
  const gold = side === "bought";
  const back = side === "caught" ? LOST : gold ? GOLD : LIE;
  const corner = { borderRadius: size * 0.4 };
  const letters = [styles.word, { fontSize: size, lineHeight: size * TILE.tall, paddingHorizontal: size * TILE.pad }];
  const lies = { fontSize: size * lieSize(part) };
  const face = (color: string, strong: boolean, golden = false) => [
    StyleSheet.absoluteFill,
    corner,
    {
      // (Only its outline is left once it's settled: the room around its words needs a reason.)
      opacity: from01(flat, 1, 0.3),
      borderWidth: 1.4,
      borderColor: golden ? mix(GOLD, "#ffffff", 0.4) : withAlpha(color, strong ? 1 : 0.85),
      backgroundColor: golden ? GOLD : glassOf(color, strong ? 0.42 : 0.24),
      backgroundImage: `linear-gradient(174deg, rgba(255, 255, 255, ${golden ? 0.5 : 0.24}) 0px, rgba(255, 255, 255, 0.05) ${Math.round(size * 0.8)}px, rgba(255, 255, 255, 0) ${Math.round(size * 1.3)}px)`,
      boxShadow: `0px 0px ${strong ? 18 : 9}px ${withAlpha(color, strong ? 0.7 : 0.32)}`,
    },
  ];
  const now = over ? part.fib! : part.text;
  return (
    <Pressable
      ref={hold}
      onPress={onPress}
      onPressIn={() => glide(press, 1, 80).start()}
      onPressOut={() => bounce(press, 0).start()}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={side === "bent" ? `${now}, bent` : now}
      accessibilityHint={disabled ? undefined : over ? `Puts back ${part.text}` : `Bends it into ${part.fib}`}
      accessibilityState={{ disabled }}
      hitSlop={{ top: 3, bottom: 5, left: 4, right: 4 }}
    >
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.slab, corner, { opacity: from01(flat, 1, 0), backgroundColor: gold ? GOLD_SIDE : mix(over ? back : COLOR, "#000000", 0.66), borderColor: withAlpha(mix(over ? back : COLOR, "#000000", 0.4), 0.9), transform: [{ translateY: thick }] }]} />
      <Animated.View style={style}>
        {/* Its size: as wide as the wider of its two sides. */}
        <View style={styles.size}>
          <Text accessible={false} allowFontScaling={false} numberOfLines={1} style={letters}>
            {part.text}
          </Text>
          <Text accessible={false} allowFontScaling={false} numberOfLines={1} style={[letters, lies, { height: 0 }]}>
            {part.fib}
          </Text>
        </View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.middle, sides.so]}>
          <Animated.View style={face(COLOR, false)} />
          <Text accessible={false} allowFontScaling={false} numberOfLines={1} style={letters}>
            {part.text}
          </Text>
        </Animated.View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.middle, sides.lie]}>
          <Animated.View style={face(back, true, gold)} />
          <Text accessible={false} allowFontScaling={false} numberOfLines={1} style={[letters, lies, gold ? { color: INK } : null]}>
            {part.fib}
          </Text>
        </Animated.View>
        {/* Oo's eyes on it. */}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, corner, { opacity: glow, borderWidth: 2.5, borderColor: "#ffffff", backgroundColor: withAlpha("#ffffff", 0.14), boxShadow: `0px 0px 20px ${withAlpha("#ffffff", 0.6)}` }]} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  chunk: { flexDirection: "row", alignItems: "center" },
  word: { color: "#ffffff", fontWeight: "800" },
  slab: { borderWidth: 1 },
  size: { alignItems: "center", opacity: 0 },
  middle: { alignItems: "center", justifyContent: "center" },
  says: { position: "absolute", alignItems: "center" },
  bubble: { maxWidth: "100%", borderRadius: 20, borderWidth: 1.6, backgroundColor: "#0c1526", alignItems: "center", justifyContent: "center", gap: 1 },
  tail: { position: "absolute", top: -6, width: 13, height: 13, borderWidth: 1.6, backgroundColor: "#0c1526", transform: [{ rotate: "45deg" }] },
  joint: { position: "absolute", top: 1.6, width: 20, height: 7, backgroundColor: "#0c1526" },
  line2: { color: "#ffffff", fontWeight: "800", textAlign: "center" },
});
