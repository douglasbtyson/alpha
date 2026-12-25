import { useEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { TILE, bent, fibSize, firstTap, laidOut, mended, type Bite } from "../../lib/troolies/fib";
import { fibPoints, type Outcome } from "../../lib/troolies/game";
import { nextOf } from "../../lib/troolies/lines";
import { fitted } from "../../lib/troolies/looks";
import type { Fib } from "../../lib/troolies/types";
import { Beams } from "./Beams";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { Pane } from "./Glass";
import { GOLD, GOLD_SIDE, INK, KIND_COLOR, LIE, N, TROO, glassOf, sciFi } from "./look";
import { bounce, from01, glide, useArrive, useFloat, useLater } from "./motion";
import { OO_SHAPE, Oo, ooWidth, upOf, useWorn, type OoMood } from "./Oo";
import { Poke } from "./Poke";
import { Reveal } from "./Reveal";
import { seedOfId, type RoundProps, type Spot } from "./round";

/** How long the fib is rose, caught, before it bursts; how long the sentence stays up once it's mended, or once the fib that got by has shown itself (ms). A touch goes on sooner. */
const SHOWN = { caught: 300, right: 1700, wrong: 2300, touch: 450 };
/** The sentence's letters, the largest that fit (points). */
const SIZES = { small: [25, 24, 23, 22, 21, 20, 19, 18, 17, 16], large: [31, 30, 29, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16] };

const COLOR = KIND_COLOR.fib;

/**
 * Fix the Fib: a true sentence on a glass screen, one bit of it bent. Its bits are raised glass tiles
 * among the words. Tap one and Oo's eyes fire at it: the bent one bursts, and the truth drops into its
 * place in gold. A true one only turns green, and then there's one more tap, for half; miss again and
 * the fib gives itself away.
 */
export function FibRound({ story, l, still, hint, last, locked, onLock, onAnswer, onShake, onDone }: RoundProps<Fib>) {
  const loaded = useSciFi();
  const later = useLater();
  const { parts } = story;
  const fib = parts.findIndex((p) => p.fib !== undefined);
  /** The first tap, once it has hit a true bit; the one Oo is firing at now; and how it came out. */
  const [missed, setMissed] = useState<number | null>(() => firstTap(parts, locked[0]));
  const [shot, setShot] = useState<{ bit: number; at: Spot } | null>(null);
  /** The fib is hit: rose for a moment, and then it bursts. */
  const [caught, setCaught] = useState(false);
  const [done, setDone] = useState<{ ok: boolean; tap: 1 | 2; at: Spot; out: Outcome } | null>(null);
  const [told, setTold] = useState(false);
  const busy = useRef(false);
  const hitAt = useRef(0);
  const root = useRef<ComponentRef<typeof View>>(null);
  const lookX = useRef(new Animated.Value(0)).current;
  const lookY = useRef(new Animated.Value(0.6)).current;
  const words = useRef(new Animated.Value(1)).current;
  const [lines] = useState(() => ({ fixed: nextOf("fixed"), mended: nextOf("mended"), first: nextOf("first"), second: nextOf("second"), unfixed: nextOf("unfixed") }));

  const full = l.small ? 44 : 54;
  const ooTop = l.route + (l.small ? 12 : 20);
  // In a hat Oo is a little smaller, to fit under the route.
  const { eye, down } = fitted(full, upOf(useWorn()), l.small ? 4 : 11);
  const ooY = ooTop + down;
  const eyes = { x: l.cx - ooWidth(eye) / 2 + eye / 2, y: ooY + eye / 2, apart: eye * OO_SHAPE.apart };
  const headTop = ooTop + full + (l.small ? 7 : 12);
  const headH = l.small ? 42 : 52;
  const pad = l.small ? 13 : 17;
  const paneW = l.cw - (l.small ? 24 : 30);
  const roomTop = headTop + headH + (l.small ? 8 : 14);
  const room = l.next.y + l.next.h - (l.small ? 8 : 18) - roomTop;
  const fits = useMemo(() => {
    const width = paneW - 2 * pad;
    const size = fibSize(parts, width, room - 2 * pad, l.small ? SIZES.small : SIZES.large);
    const [before, after] = [laidOut(parts, width, size, false), laidOut(parts, width, size, true)];
    // The glass is as tall as the longer of the two needs, so it holds still when the sentence is mended.
    return { size, before, after, h: Math.max(before.length, after.length) * TILE.lead * size + 2 * pad };
  }, [parts, paneW, pad, room, l.small]);
  // A little above the middle of its room, where the eye goes first.
  const paneTop = roomTop + Math.max(0, (room - fits.h) * 0.42);

  const tap: 1 | 2 = missed === null ? 1 : 2;
  const fire = (bit: number, tile: RefObject<ComponentRef<typeof View> | null>) => {
    if (busy.current || bit === missed) return;
    busy.current = true;
    const middle = { x: l.cx, y: paneTop + fits.h / 2 };
    if (!tile.current || !root.current) return shoot(bit, middle);
    tile.current.measureLayout(
      root.current,
      (x, y, w, h) => shoot(bit, { x: x + w / 2, y: y + h / 2 }),
      () => shoot(bit, middle),
    );
  };
  const shoot = (bit: number, at: Spot) => {
    setShot({ bit, at });
    if (!still) {
      glide(lookX, Math.max(-1, Math.min(1, (at.x - l.cx) / (l.cw * 0.36))), 150).start();
      glide(lookY, 1, 150).start();
    }
    feel.beam();
    later(() => hit(bit, at), still ? 60 : 330);
  };
  const hit = (bit: number, at: Spot) => {
    const ok = bit === fib;
    if (!ok && tap === 1) {
      // It's true, and it says so: one more tap.
      setMissed(bit);
      setShot(null);
      onLock(bit + 1);
      feel.tap();
      busy.current = false;
      if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibility("That bit’s true. One more tap.");
      if (!still) later(() => glide(lookX, 0, 500, Easing.inOut(Easing.cubic)).start(), 300);
      return;
    }
    if (!ok) return settle(false, at);
    setCaught(true);
    feel.grab();
    later(() => settle(true, at), still ? 200 : SHOWN.caught);
  };
  const settle = (ok: boolean, at: Spot) => {
    // (The points come up over the word, not on it.)
    const out = onAnswer(ok, ok ? fibPoints(tap) : 0, { x: at.x, y: at.y - fits.size * 1.5 }, tap);
    hitAt.current = Date.now();
    onShake();
    if (ok) {
      feel.burst();
      later(() => feel.right(out.times), 200);
      // The words dim for a blink as the line makes room for what's so.
      if (!still) {
        words.setValue(0.12);
        glide(words, 1, 420, Easing.out(Easing.quad), 60).start();
      }
    } else feel.wrong();
    setDone({ ok, tap, at, out });
    later(() => setTold(true), ok ? SHOWN.right : SHOWN.wrong);
  };

  if (told && done) {
    return (
      <Reveal
        l={l}
        still={still}
        story={story}
        stamp={!done.ok ? lines.unfixed : done.tap === 1 ? lines.fixed : lines.mended}
        ok={done.ok}
        word={!done.ok ? "Both of your bits were true." : done.tap === 1 ? lines.first : lines.second}
        points={done.out.points}
        about={{ text: story.say, parts }}
        next={last ? "LAND" : "FLY ON"}
        onNext={onDone}
      />
    );
  }

  const mood: OoMood = done ? (done.ok ? "wow" : "oops") : caught ? "wow" : "calm";
  const head = done ? (done.ok ? { text: "ALL TRUE NOW", under: "Good as new.", color: GOLD } : { text: "THERE’S THE FIB", under: "It was hiding right here.", color: LIE }) : missed !== null ? { text: "THAT BIT’S TRUE", under: "One more tap.", color: TROO } : { text: "FIX THE FIB", under: hint ? "It’s all true but for one bit. Tap the lie." : "One bit is a lie. Tap it.", color: COLOR };
  const shown = done?.ok ? fits.after : fits.before;
  const stateOf = (bit: number): TileState => {
    if (done?.ok) return bit === fib ? "fixed" : "rest";
    if ((done || caught) && bit === fib) return "caught";
    if (bit === missed || (done && bit === shot?.bit)) return "true";
    return done ? "rest" : shot?.bit === bit ? "shot" : "wait";
  };
  return (
    <View ref={root} collapsable={false} style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View pointerEvents="box-none" style={{ position: "absolute", left: l.cx - ooWidth(eye) / 2, top: ooY }}>
        <Poke still={still} size={eye}>
          {(poked) => <Oo size={eye} still={still} mood={done || caught ? mood : (poked ?? mood)} look={{ x: lookX, y: lookY }} />}
        </Poke>
      </View>
      <Head key={head.text} {...head} still={still} loaded={loaded} style={{ left: l.left + 16, width: l.cw - 32, top: headTop, height: headH }} small={l.small} />

      <View style={{ position: "absolute", left: l.cx - paneW / 2, top: paneTop, width: paneW, height: fits.h }} pointerEvents="box-none">
        <Pane color={COLOR} pad={0} radius={22} solid={0.8} style={StyleSheet.absoluteFill} />
        {/* The whole sentence, for VoiceOver: its words by themselves are left out. */}
        <View accessible accessibilityLabel={done?.ok ? mended(parts) : bent(parts)} pointerEvents="none" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { justifyContent: "center" }]} pointerEvents="box-none">
          {shown.map((line, i) => (
            <View key={i} pointerEvents="box-none" style={[styles.line, { height: TILE.lead * fits.size, columnGap: TILE.space * fits.size }]}>
              {line.map((chunk, k) => (
                <View key={k} pointerEvents="box-none" style={styles.chunk}>
                  {chunk.map((b, j) =>
                    b.bit === undefined ? (
                      <Animated.View key={j} style={{ opacity: words }}>
                        <Text accessible={false} allowFontScaling={false} style={[styles.word, { fontSize: fits.size, lineHeight: fits.size * TILE.tall }]}>
                          {b.text}
                        </Text>
                      </Animated.View>
                    ) : (
                      // (What's so is a tile of its own: it drops into its place.)
                      <Tile key={`${done?.ok && b.bit === fib ? "so" : "bit"}${b.bit}${b.split ?? ""}`} bite={b} whole={parts[b.bit]!.fib && !done?.ok ? parts[b.bit]!.fib! : parts[b.bit]!.text} size={fits.size} state={stateOf(b.bit)} nth={parts.slice(0, b.bit).filter((p) => p.bit).length} still={still} dim={words} late={!caught} disabled={done !== null || b.bit === missed} onPress={(tile) => fire(b.bit!, tile)} onTouch={(x) => (still ? undefined : glide(lookX, x, 160).start())} l={{ cx: l.cx, cw: l.cw }} />
                    ),
                  )}
                </View>
              ))}
            </View>
          ))}
        </View>
      </View>

      {shot ? <Beams from={eyes} to={shot.at} color={done && !done.ok ? TROO : N.accent} still={still} /> : null}
      {done ? <Pressable accessible={false} onPress={() => (Date.now() - hitAt.current > SHOWN.touch ? setTold(true) : undefined)} style={StyleSheet.absoluteFill} /> : null}
      {done ? <Burst x={done.at.x} y={done.at.y} reach={done.ok ? 200 : 74} color={done.ok ? LIE : TROO} count={done.ok ? 28 : 8} rings={done.ok ? 3 : 1} still={still} seed={seedOfId(story.id)} ms={done.ok ? 1050 : 700} /> : null}
    </View>
  );
}

/** What there is to do, or what just happened: it pops up anew each time it changes. */
function Head({ text, under, color, still, loaded, small, style }: { text: string; under: string; color: string; still: boolean; loaded: boolean; small: boolean; style: { left: number; width: number; top: number; height: number } }) {
  const v = useArrive(still, 0, 420, true);
  return (
    <Animated.View pointerEvents="none" accessibilityLiveRegion="polite" style={[styles.head, style, { opacity: from01(v, 0, 1), transform: [{ scale: from01(v, 0.86, 1, true) }] }]}>
      <Text allowFontScaling={false} accessibilityRole="header" numberOfLines={1} style={[sciFi(loaded, 1.6), { color: mix(color, "#ffffff", 0.3), fontSize: small ? 16.5 : 21 }]}>
        {text}
      </Text>
      <Text maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit style={[styles.under, { fontSize: small ? 14.5 : 16 }]}>
        {under}
      </Text>
    </Animated.View>
  );
}

type TileState = "wait" | "shot" | "true" | "caught" | "fixed" | "rest";

/** One bit of the sentence, on a raised slab of glass: it rises up out of the page when its turn comes, and sinks when it's pressed. */
function Tile({ bite, whole, size, state, nth, still, dim, late, disabled, onPress, onTouch, l }: { bite: Bite; whole: string; size: number; state: TileState; /** Which of the sentence's tiles it is, from 0. */ nth: number; still: boolean; dim: Animated.Value; /** Nobody caught it: it gives itself away a moment after your last tap. */ late: boolean; disabled: boolean; onPress(tile: RefObject<ComponentRef<typeof View> | null>): void; /** A finger comes down on it: how far to the side Oo has to look (-1 to 1). */ onTouch(x: number): void; l: { cx: number; cw: number } }) {
  const me = useRef<ComponentRef<typeof View>>(null);
  const rise = useArrive(still, state === "wait" ? 620 + nth * 130 : 0, 460, true);
  const bob = useFloat(still, 2600 + nth * 340, nth * 400);
  const press = useRef(new Animated.Value(0)).current;
  const jolt = useRef(new Animated.Value(0)).current;
  const flat = useRef(new Animated.Value(state === "rest" ? 1 : 0)).current;
  const thick = Math.max(3, Math.round(size * 0.17));
  useEffect(() => {
    if (state === "true" || state === "caught") {
      jolt.setValue(1);
      bounce(jolt, 0, 3, 260, state === "caught" && late && !still ? 380 : 0).start();
    }
    // Once it's settled, the ones it wasn't about sink back into the page.
    if (state === "rest") glide(flat, 1, still ? 1 : 360).start();
  }, [state, jolt, flat, still]); // eslint-disable-line react-hooks/exhaustive-deps
  const color = state === "true" ? TROO : state === "caught" ? LIE : state === "fixed" ? GOLD : COLOR;
  const gold = state === "fixed";
  const strong = state === "true" || state === "caught" || gold;
  const round = size * 0.4;
  const [open, shut] = [round, 3];
  const corners = { borderTopLeftRadius: bite.split === "end" ? shut : open, borderBottomLeftRadius: bite.split === "end" ? shut : open, borderTopRightRadius: bite.split === "start" ? shut : open, borderBottomRightRadius: bite.split === "start" ? shut : open };
  const style = useMemo(
    () => ({
      transform: [
        // (Not risen yet it lies down on its shadow; sunk back into the page, it's level with the words.)
        { translateY: Animated.add(from01(press, 0, thick - 1), Animated.multiply(from01(flat, 1, 0), Animated.add(from01(rise, thick, 0, true), bob.interpolate({ inputRange: [0, 1], outputRange: [-1.2, 1.2] })))) },
        { translateX: jolt.interpolate({ inputRange: [-1, 1], outputRange: [-9, 9] }) },
        { scale: gold ? from01(rise, 1.9, 1, true) : 1 },
      ],
    }),
    [press, flat, bob, jolt, rise, gold, thick],
  );
  // (A new tile, once it's mended: it comes down onto the page, bright.)
  const fade = gold ? from01(rise, 0, 1) : state === "rest" ? dim : 1;
  return (
    <Pressable
      ref={me}
      onPress={() => onPress(me)}
      onPressIn={(e) => {
        glide(press, 1, 80).start();
        onTouch(Math.max(-1, Math.min(1, (e.nativeEvent.pageX - l.cx) / (l.cw * 0.36))));
      }}
      onPressOut={() => bounce(press, 0).start()}
      disabled={disabled}
      accessible={bite.split !== "end"}
      accessibilityRole="button"
      accessibilityLabel={state === "true" ? `${whole}: true` : whole}
      accessibilityHint={disabled ? undefined : "Says this bit is the lie"}
      accessibilityState={{ disabled }}
      hitSlop={{ top: 3, bottom: 5, left: 4, right: 4 }}
    >
      <Animated.View style={{ opacity: fade }}>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.slab, corners, { opacity: from01(flat, 1, 0), backgroundColor: gold ? GOLD_SIDE : mix(color, "#000000", 0.66), borderColor: withAlpha(mix(color, "#000000", 0.4), 0.9), transform: [{ translateY: thick }] }]} />
        <Animated.View style={style}>
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              corners,
              {
                // (Only its outline is left once it's settled: the room around its words needs a reason.)
                opacity: from01(flat, 1, 0.3),
                borderWidth: 1.4,
                borderColor: gold ? mix(GOLD, "#ffffff", 0.4) : withAlpha(color, strong ? 1 : 0.85),
                backgroundColor: gold ? GOLD : glassOf(color, strong ? 0.42 : 0.3),
                backgroundImage: `linear-gradient(174deg, rgba(255, 255, 255, ${gold ? 0.5 : 0.24}) 0px, rgba(255, 255, 255, 0.05) ${Math.round(size * 0.8)}px, rgba(255, 255, 255, 0) ${Math.round(size * 1.3)}px)`,
                boxShadow: `0px 0px ${strong ? 18 : 9}px ${withAlpha(color, strong ? 0.7 : 0.32)}`,
              },
            ]}
          />
          <Text accessible={false} allowFontScaling={false} numberOfLines={1} style={[styles.word, { fontSize: size, lineHeight: size * TILE.tall, paddingHorizontal: size * TILE.pad, color: gold ? INK : "#ffffff" }]}>
            {bite.text}
          </Text>
          {(state === "true" || state === "caught") && bite.split !== "start" ? <Mark lie={state === "caught"} late={late} still={still} /> : null}
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

/** A tile's mark, on its corner: a green ✓ for a bit that's true, a rose ✕ for the fib. */
function Mark({ lie, late, still }: { lie: boolean; late: boolean; still: boolean }) {
  const v = useArrive(still, lie && late ? 380 : 0, 420, true);
  const color = lie ? LIE : TROO;
  return (
    <Animated.View pointerEvents="none" style={[styles.mark, { backgroundColor: color, boxShadow: `0px 0px 10px ${withAlpha(color, 0.8)}`, opacity: from01(v, 0, 1), transform: [{ scale: from01(v, 0.2, 1, true) }] }]}>
      <Text accessible={false} allowFontScaling={false} style={styles.sign}>
        {lie ? "✕" : "✓"}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  head: { position: "absolute", alignItems: "center", justifyContent: "center", gap: 3 },
  under: { color: N.text, fontWeight: "600", textAlign: "center" },
  line: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  chunk: { flexDirection: "row", alignItems: "center" },
  word: { color: "#ffffff", fontWeight: "800" },
  slab: { borderWidth: 1 },
  mark: { position: "absolute", right: -9, top: -9, width: 21, height: 21, borderRadius: 11, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: "#0b1220" },
  sign: { color: "#06121a", fontSize: 11.5, lineHeight: 15, fontWeight: "900" },
});
