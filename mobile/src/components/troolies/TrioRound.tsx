import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix } from "../../lib/glass";
import { SCORE, type Outcome } from "../../lib/troolies/game";
import { lineWidth, linesAt, trioTops } from "../../lib/troolies/layout";
import { nextOf } from "../../lib/troolies/lines";
import { fitted } from "../../lib/troolies/looks";
import { unstranded } from "../../lib/troolies/quotes";
import type { Trio } from "../../lib/troolies/types";
import { Beams } from "./Beams";
import { Bubble } from "./Bubble";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { Pane } from "./Glass";
import { useMoveOn } from "./hand";
import { CAPSULE_COLORS, GOLD, LIE, LOST, N, TROO, ball, sciFi } from "./look";
import { bounce, from01, glide, useArrive, useFloat, useLater } from "./motion";
import { OO_SHAPE, Oo, ooWidth, upOf, useWorn, type OoMood } from "./Oo";
import { Poke } from "./Poke";
import { Reveal, Said } from "./Reveal";
import { seedOfId, type RoundProps, type Spot } from "./round";

/** How long the three stay up once their marks are on (ms): longer when it got you, with more to take in. A touch goes on sooner. */
const MARKED = { right: 1250, wrong: 2700, touch: 450 };
/** How far a capsule is dragged before that picks it, like a tap (points). */
const TOSS = 26;

/**
 * Pop the Lie: one story in three glass capsules, each with a sphere of its own. Two are troo,
 * one is a lie. Tap (or flick) the lie and Oo's eyes fire: it bursts, and the two truths light up. Pick
 * a truth and the beams glance off it, and the lie gives itself away. `hunt`: it's a line-up (Hunt.tsx),
 * three stories that have nothing to do with each other: what pictures it, where the lie's own emoji would
 * give it away, and what the button under its story says.
 */
export function TrioRound({
  story,
  tag = null,
  l,
  still,
  hint,
  last,
  hunt,
  onAnswer,
  onShake,
  onDone,
}: Pick<RoundProps<Trio>, "story" | "l" | "still" | "hint" | "last" | "onShake" | "onDone"> & Partial<Pick<RoundProps<Trio>, "tag">> & {
  hunt?: { next: string };
  onAnswer(ok: boolean, worth: number, at: Spot): Pick<Outcome, "points" | "times">;
}) {
  const loaded = useSciFi();
  const later = useLater();
  const moveOn = useMoveOn();
  const [shot, setShot] = useState<number | null>(null);
  const [hit, setHit] = useState(false);
  const [told, setTold] = useState(false);
  const hitAt = useRef(0);
  const [out, setOut] = useState<Pick<Outcome, "points" | "times"> | null>(null);
  const lookX = useRef(new Animated.Value(0)).current;
  const lookY = useRef(new Animated.Value(0.5)).current;
  const lie = Math.max(0, story.says.findIndex((s) => s.lie));
  const ok = shot === lie;
  /** The true one you popped, if you did. */
  const mine = shot !== null && !ok ? story.says[shot]! : null;

  const full = l.small ? 44 : 54;
  const ooTop = l.route + (l.small ? 12 : 20);
  const headTop = ooTop + full + (l.small ? 8 : 12);
  // In a hat Oo is a little smaller, to fit under the route.
  const { eye, down } = fitted(full, upOf(useWorn()), l.small ? 4 : 11);
  const ooY = ooTop + down;
  const headH = l.small ? 50 : 58;
  // A long title is set smaller, to stay on its one line.
  const titleSize = Math.min(l.small ? 20 : 23, (l.cw - 40 - headH - 8) / (story.title.length * 0.56));
  const h = l.small ? 86 : l.h > 800 ? 108 : 100;
  const setupTop = headTop + headH + (l.small ? 5 : 9);
  const tops = trioTops(l, story.setup ? setupTop + 22 : headTop + headH, h);
  const orbSize = l.small ? 34 : 40;
  const orbX = l.left + 18 + 18 + orbSize / 2;
  const eyes = { x: l.cx - ooWidth(eye) / 2 + eye / 2, y: ooY + eye / 2, apart: eye * OO_SHAPE.apart };

  const [lines] = useState(() => ({ popped: nextOf("popped"), missed: nextOf("missed"), caught: nextOf("caught") }));
  const fire = (i: number) => {
    if (shot !== null) return;
    setShot(i);
    const right = i === lie;
    // (Where its words were: from there the points go up along the right, clear of the ones on the cards over it.)
    const at = { x: l.cx + l.cw * 0.2, y: tops[i]! + h / 2 };
    if (!still) {
      glide(lookX, -0.7, 150).start();
      glide(lookY, 1, 150).start();
    }
    feel.beam();
    later(
      () => {
        const o = onAnswer(right, right ? SCORE.trio : 0, at);
        setOut(o);
        setHit(true);
        hitAt.current = Date.now();
        if (right) {
          feel.burst();
          onShake();
          later(() => feel.right(o.times), 160);
        } else {
          feel.wrong();
          onShake();
        }
        moveOn(() => setTold(true), right ? MARKED.right : MARKED.wrong);
      },
      still ? 60 : 330,
    );
  };

  if (told && out) {
    return (
      <Reveal
        l={l}
        still={still}
        story={story}
        stamp={ok ? lines.popped : lines.missed}
        ok={ok}
        you={ok ? undefined : "You popped a true one."}
        word={ok ? lines.caught : undefined}
        points={out.points}
        about={{ text: story.says[lie]!.text, troo: false, ours: story.ours }}
        trick={story.trick}
        plate={!hunt}
        next={hunt ? hunt.next : last ? "LAND" : "FLY ON"}
        onNext={onDone}
        // (Popped a true one: that one is what they want to know about.)
        extra={mine ? (size) => <Mine text={mine.text} note={mine.note} size={size} /> : undefined}
        more={{ title: mine ? "The other one" : "The other two", body: (size) => <Truths story={story} but={mine ? shot : null} size={size} /> }}
      />
    );
  }
  const mood: OoMood = hit ? (ok ? "wow" : "oops") : "calm";
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View pointerEvents="box-none" style={{ position: "absolute", left: l.cx - ooWidth(eye) / 2, top: ooY }}>
        <Poke still={still} size={eye}>
          {(poked) => <Oo size={eye} still={still} mood={hit ? mood : (poked ?? mood)} look={{ x: lookX, y: lookY }} />}
        </Poke>
      </View>
      <View pointerEvents="none" style={{ position: "absolute", left: l.left + 20, width: l.cw - 40, top: headTop, height: headH, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12 }}>
        <Bubble size={headH - 4} emoji={story.sign ?? story.emoji} color={N.hue.violet} />
        <View style={{ flexShrink: 1 }}>
          <Text maxFontSizeMultiplier={1.15} numberOfLines={1} adjustsFontSizeToFit style={[styles.how, sciFi(loaded, 0.7)]}>
            {story.sign ? "THE OTHER TWO ARE TROO" : `TWO ARE TROO. ${hint ? "TAP" : "POP"} THE LIE.`}
          </Text>
          <Text maxFontSizeMultiplier={1.15} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={[styles.title, { fontSize: titleSize }]}>
            {story.title}
          </Text>
          {(story.fresh || tag) && !hunt ? (
            <Text maxFontSizeMultiplier={1.1} style={[styles.week, sciFi(loaded, 1.2)]}>
              {story.fresh ? "THIS WEEK" : tag}
            </Text>
          ) : null}
        </View>
      </View>
      {story.setup ? (
        <Text maxFontSizeMultiplier={1.15} numberOfLines={1} adjustsFontSizeToFit pointerEvents="none" style={[styles.setup, { left: l.left + 16, width: l.cw - 32, top: setupTop, fontSize: Math.min(16, (l.cw - 34) / lineWidth(story.setup)) }]}>
          {story.setup}
        </Text>
      ) : null}
      {story.says.map((s, i) => (
        <Capsule
          key={i}
          i={i}
          text={s.text}
          color={CAPSULE_COLORS[i % 3]!}
          top={tops[i]!}
          left={l.left + 18}
          width={l.cw - 36}
          height={h}
          orb={orbSize}
          still={still}
          small={l.small}
          state={!hit ? (shot === i ? "shot" : "wait") : i === lie ? (ok ? "popped" : "caught") : i === shot ? "held" : "troo"}
          disabled={shot !== null}
          onPress={() => fire(i)}
        />
      ))}
      {shot !== null ? <Beams from={eyes} to={{ x: orbX, y: tops[shot]! + h / 2 }} color={hit && !ok ? TROO : N.accent} still={still} /> : null}
      {hit ? <Pressable accessible={false} onPress={() => (Date.now() - hitAt.current > MARKED.touch ? setTold(true) : undefined)} style={StyleSheet.absoluteFill} /> : null}
      {hit && shot !== null ? <Burst x={orbX + (ok ? l.cw * 0.28 : 0)} y={tops[shot]! + h / 2} reach={ok ? 210 : 80} color={ok ? LIE : TROO} count={ok ? 30 : 8} rings={ok ? 3 : 1} still={still} seed={seedOfId(story.id)} ms={ok ? 1100 : 700} /> : null}
    </View>
  );
}

/** The two true statements, under the story of the lie, each with the story behind it. `but`: without this one, which has been told. */
export function Truths({ story, but, size }: { story: Trio; but?: number | null; size?: number }) {
  return (
    <View style={{ marginTop: 3 }}>
      {story.says.map((s, i) => (s.lie || i === but ? null : <Said key={i} troo text={s.text} note={s.note} size={size} />))}
    </View>
  );
}

/** The true one you popped, with the story behind it. */
const Mine = ({ text, note, size }: { text: string; note?: string; size: number }) => (
  <View style={{ marginTop: 6 }}>
    <Said troo text={text} note={note} mine size={size} />
  </View>
);

type CapsuleState = "wait" | "shot" | "popped" | "caught" | "held" | "troo";

/** One of the three statements, in glass, its sphere on the left. */
function Capsule({ i, text, color, top, left, width, height, orb, still, small, state, disabled, onPress }: { i: number; text: string; color: string; top: number; left: number; width: number; height: number; orb: number; still: boolean; small: boolean; state: CapsuleState; disabled: boolean; onPress(): void }) {
  const loaded = useSciFi();
  const arrive = useArrive(still, 380 + i * 130, 640, true);
  const bob = useFloat(still, 2900 + i * 420, i * 500);
  const press = useRef(new Animated.Value(0)).current;
  const jolt = useRef(new Animated.Value(0)).current;
  const end = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (state === "popped") glide(end, 1, still ? 1 : 130).start();
    if (state === "troo") glide(end, 1, still ? 1 : 420, Easing.out(Easing.cubic), still ? 0 : 260).start();
    if (state === "held" || state === "caught") {
      jolt.setValue(1);
      bounce(jolt, 0, 3, 260, state === "caught" && !still ? 420 : 0).start();
      glide(end, 1, still ? 1 : 300, Easing.out(Easing.cubic), state === "caught" && !still ? 420 : 0).start();
    }
  }, [state, end, jolt, still]);
  const lie = state === "caught" || state === "popped";
  const settled = state !== "wait" && state !== "shot";
  const tint = settled ? (lie ? LIE : TROO) : color;
  // The one you picked by mistake: its sphere says it was troo, but its glass is the color of a miss, never a win's.
  const glass = state === "held" ? LOST : tint;
  const live = useRef({ onPress, disabled });
  live.current = { onPress, disabled };
  const toss = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => !live.current.disabled && Math.max(Math.abs(g.dx), Math.abs(g.dy)) > TOSS,
        onPanResponderGrant: () => live.current.onPress(),
      }),
    [],
  );
  const style = useMemo(
    () => ({
      opacity: Animated.multiply(arrive.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1], extrapolate: "clamp" }), state === "popped" ? from01(end, 1, 0) : 1),
      transform: [
        { translateY: Animated.add(from01(arrive, 70, 0, true), bob.interpolate({ inputRange: [0, 1], outputRange: [-3, 3] })) },
        { translateX: jolt.interpolate({ inputRange: [-1, 1], outputRange: [-13, 13] }) },
        { scale: Animated.multiply(from01(press, 1, 0.965), state === "troo" ? from01(end, 1, 1.02) : state === "caught" ? from01(end, 1, 1.035) : state === "popped" ? from01(end, 1, 1.12) : 1) },
      ],
    }),
    [arrive, bob, jolt, press, end, state],
  );
  // (A long one on a small iPhone stays at its own size, whatever yours is for text: four lines are all that fit.)
  const grows = small && linesAt(text, width - 36 - orb - 14, 16 * 1.15) > 3 ? 1 : 1.15;
  const tag = settled && state !== "popped" ? (lie ? "THE LIE" : state === "held" ? "YOUR PICK" : "TROO") : null;
  return (
    <View {...toss.panHandlers} style={{ position: "absolute", left, top, width, height }}>
    <Pressable
      onPress={onPress}
      onPressIn={() => glide(press, 1, 90).start()}
      onPressOut={() => bounce(press, 0).start()}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityHint="Says this one is the lie"
      style={StyleSheet.absoluteFill}
    >
      <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
        <Pane color={glass} pad={0} depth={22} strong={settled} style={StyleSheet.absoluteFill} />
        <View style={[styles.row, { paddingHorizontal: 18 }]}>
          <View style={{ width: orb, height: orb }}>
            <View style={ball(tint, orb)} />
            {settled ? (
              <Text allowFontScaling={false} style={[styles.mark, { fontSize: orb * 0.56, lineHeight: orb }]}>
                {lie ? "✕" : "✓"}
              </Text>
            ) : null}
          </View>
          <Text maxFontSizeMultiplier={grows} numberOfLines={4} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.say, small ? { fontSize: 16, lineHeight: 21 } : null]}>
            {unstranded(text)}
          </Text>
        </View>
        {tag ? (
          <Animated.View style={[styles.tag, { backgroundColor: mix("#0b1220", glass, 0.18), borderColor: glass, opacity: end, transform: [{ scale: from01(end, 1.8, 1) }] }]}>
            <Text allowFontScaling={false} style={[sciFi(loaded, 1), { color: mix(glass, "#ffffff", 0.3), fontSize: 12 }]}>
              {tag}
            </Text>
          </Animated.View>
        ) : null}
      </Animated.View>
    </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  week: { color: GOLD, fontSize: 10.5, marginTop: 3 },
  title: { color: "#ffffff", fontWeight: "800" },
  setup: { position: "absolute", color: N.text, lineHeight: 22, fontWeight: "600", textAlign: "center" },
  how: { color: mix(N.hue.violet, "#ffffff", 0.3), fontSize: 11.5, marginBottom: 3 },
  row: { ...StyleSheet.absoluteFill, flexDirection: "row", alignItems: "center", gap: 14 },
  say: { flex: 1, color: "#ffffff", fontSize: 17.5, lineHeight: 23, fontWeight: "700" },
  mark: { ...StyleSheet.absoluteFill, textAlign: "center", color: "#06121a", fontWeight: "900" },
  tag: { position: "absolute", right: 14, top: -10, borderWidth: 1.4, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 3 },
});
