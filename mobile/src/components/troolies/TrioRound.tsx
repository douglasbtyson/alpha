import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { withAlpha } from "../../lib/glass";
import { SCORE, quickness, type Outcome } from "../../lib/troolies/game";
import { trioTops } from "../../lib/troolies/layout";
import { fitted } from "../../lib/troolies/looks";
import type { Trio } from "../../lib/troolies/types";
import { Beams } from "./Beams";
import { Bubble } from "./Bubble";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { Pane } from "./Glass";
import { CAPSULE_COLORS, GOLD, LIE, MAX_TEXT, N, TROO, ball, sciFi } from "./look";
import { bounce, from01, glide, useArrive, useFloat, useLater } from "./motion";
import { OO_SHAPE, Oo, ooWidth, upOf, useWorn, type OoMood } from "./Oo";
import { Reveal } from "./Reveal";
import { seedOfId, wordOn, type RoundProps } from "./round";

/**
 * Pop the Lie: one story in three glass capsules, each with a sphere of its own. Two are troo,
 * one is a lie. Tap the lie and Oo's eyes fire: it bursts, and the two truths light up. Tap a truth
 * and the beams glance off it, and the lie gives itself away.
 */
export function TrioRound({ story, l, still, hint, last, onAnswer, onShake, onDone }: RoundProps<Trio>) {
  const loaded = useSciFi();
  const later = useLater();
  const [shot, setShot] = useState<number | null>(null);
  const [hit, setHit] = useState(false);
  const [told, setTold] = useState(false);
  const [out, setOut] = useState<Outcome | null>(null);
  const lookX = useRef(new Animated.Value(0)).current;
  const lookY = useRef(new Animated.Value(0.5)).current;
  const shownAt = useRef(Date.now() + 700);
  const lie = Math.max(0, story.says.findIndex((s) => s.lie));
  const ok = shot === lie;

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
  const tops = trioTops(l, headTop + headH, h);
  const orbSize = l.small ? 34 : 40;
  const orbX = l.left + 18 + 18 + orbSize / 2;
  const eyes = { x: l.cx - ooWidth(eye) / 2 + eye / 2, y: ooY + eye / 2, apart: eye * OO_SHAPE.apart };

  const fire = (i: number) => {
    if (shot !== null) return;
    setShot(i);
    const right = i === lie;
    const quick = quickness(Date.now() - shownAt.current, 150);
    const at = { x: orbX, y: tops[i]! + h / 2 };
    if (!still) {
      glide(lookX, -0.7, 150).start();
      glide(lookY, 1, 150).start();
    }
    feel.beam();
    later(
      () => {
        const o = onAnswer(right, right ? SCORE.trio + Math.round((SCORE.trioQuick * quick) / 10) * 10 : 0, at);
        setOut(o);
        setHit(true);
        if (right) {
          feel.burst();
          onShake();
          later(() => feel.right(o.times), 160);
        } else {
          feel.wrong();
          onShake();
        }
        later(() => setTold(true), right ? 1250 : 1700);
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
        stamp={{ text: "LIE", color: LIE }}
        ok={ok}
        word={wordOn(ok, false, seedOfId(story.id))}
        points={out.points}
        times={out.times}
        said={story.says[lie]!.text}
        struck
        trick={story.trick}
        next={last ? "LAND" : "FLY ON"}
        onNext={onDone}
      />
    );
  }
  const mood: OoMood = hit ? (ok ? "wow" : "oops") : "calm";
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View pointerEvents="none" style={{ position: "absolute", left: l.cx - ooWidth(eye) / 2, top: ooY }}>
        <Oo size={eye} still={still} mood={mood} look={{ x: lookX, y: lookY }} />
      </View>
      <View pointerEvents="none" style={{ position: "absolute", left: l.left + 20, width: l.cw - 40, top: headTop, height: headH, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12 }}>
        <Bubble size={headH - 4} emoji={story.emoji} color={N.hue.violet} />
        <View style={{ flexShrink: 1 }}>
          {story.fresh ? (
            <Text maxFontSizeMultiplier={1.1} style={[styles.week, sciFi(loaded, 1.2)]}>
              THIS WEEK
            </Text>
          ) : null}
          <Text maxFontSizeMultiplier={1.15} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={[styles.title, { fontSize: titleSize }]}>
            {story.title}
          </Text>
          <Text maxFontSizeMultiplier={1.15} numberOfLines={1} adjustsFontSizeToFit style={[styles.how, sciFi(loaded, 0.7)]}>
            TWO ARE TROO. {hint ? "TAP THE LIE." : "POP THE LIE."}
          </Text>
        </View>
      </View>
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
      {hit && shot !== null ? <Burst x={orbX + (ok ? l.cw * 0.28 : 0)} y={tops[shot]! + h / 2} reach={ok ? 210 : 80} color={ok ? LIE : TROO} count={ok ? 30 : 8} rings={ok ? 3 : 1} still={still} seed={seedOfId(story.id)} ms={ok ? 1100 : 700} /> : null}
    </View>
  );
}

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
  const style = useMemo(
    () => ({
      opacity: Animated.multiply(arrive.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1], extrapolate: "clamp" }), state === "popped" ? from01(end, 1, 0) : 1),
      transform: [
        { translateY: Animated.add(from01(arrive, 70, 0, true), bob.interpolate({ inputRange: [0, 1], outputRange: [-3, 3] })) },
        { translateX: jolt.interpolate({ inputRange: [-1, 1], outputRange: [-13, 13] }) },
        { scale: Animated.multiply(from01(press, 1, 0.965), state === "troo" ? from01(end, 1, 1.02) : state === "popped" ? from01(end, 1, 1.12) : 1) },
      ],
    }),
    [arrive, bob, jolt, press, end, state],
  );
  const tag = settled && state !== "popped" ? (lie ? "LIE" : "TROO") : null;
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => glide(press, 1, 90).start()}
      onPressOut={() => bounce(press, 0).start()}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityHint="Says this one is the lie"
      style={{ position: "absolute", left, top, width, height }}
    >
      <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
        <Pane color={tint} pad={0} depth={22} strong={settled} style={StyleSheet.absoluteFill} />
        <View style={[styles.row, { paddingHorizontal: 18 }]}>
          <View style={{ width: orb, height: orb }}>
            <View style={ball(tint, orb)} />
            {settled ? (
              <Text allowFontScaling={false} style={[styles.mark, { fontSize: orb * 0.56, lineHeight: orb }]}>
                {lie ? "✕" : "✓"}
              </Text>
            ) : null}
          </View>
          <Text maxFontSizeMultiplier={1.15} numberOfLines={4} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.say, small ? { fontSize: 16, lineHeight: 21 } : null]}>
            {text}
          </Text>
        </View>
        {tag ? (
          <Animated.View style={[styles.tag, { backgroundColor: "#0b1220", borderColor: tint, opacity: end, transform: [{ scale: from01(end, 1.8, 1) }] }]}>
            <Text allowFontScaling={false} style={[sciFi(loaded, 1), { color: tint, fontSize: 11 }]}>
              {tag}
            </Text>
          </Animated.View>
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  week: { color: GOLD, fontSize: 10.5, marginBottom: 2 },
  title: { color: "#ffffff", fontWeight: "800" },
  how: { color: withAlpha(N.accent, 0.95), fontSize: 11.5, marginTop: 4 },
  row: { ...StyleSheet.absoluteFill, flexDirection: "row", alignItems: "center", gap: 14 },
  say: { flex: 1, color: "#ffffff", fontSize: 17.5, lineHeight: 23, fontWeight: "700" },
  mark: { ...StyleSheet.absoluteFill, textAlign: "center", color: "#06121a", fontWeight: "900" },
  tag: { position: "absolute", right: 14, top: -10, borderWidth: 1.4, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 3 },
});
