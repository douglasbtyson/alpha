import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { mix, withAlpha } from "../../lib/glass";
import { openLink } from "../../lib/links";
import { capital, gapOf, sidesOf } from "../../lib/troolies/eggs";
import { SCORE, type Outcome } from "../../lib/troolies/game";
import { linesAt, sizeIn } from "../../lib/troolies/layout";
import { nextOf } from "../../lib/troolies/lines";
import { unstranded } from "../../lib/troolies/quotes";
import { fitted } from "../../lib/troolies/looks";
import type { Eggs, Thing } from "../../lib/troolies/types";
import { Burst } from "./Burst";
import { EGG, Egg, SHAKE, type EggState } from "./Egg";
import { feel } from "./feel";
import { Pane } from "./Glass";
import { Head } from "./Head";
import { EGG_COLORS, KIND_COLOR, LOST, MAX_TEXT, N, WON } from "./look";
import { bounce, from01, glide, useArrive, useFloat, useLater } from "./motion";
import { Oo, ooWidth, upOf, useWorn, type OoMood } from "./Oo";
import { Poke } from "./Poke";
import { Reveal } from "./Reveal";
import { seedOfId, type RoundProps } from "./round";

/** A thing's name on its egg's plate: its last word never alone on a line. */
const named = (name: string) => unstranded(capital(name));

/** How long both stay hatched before the story's told, and from when a touch goes on sooner (ms). With Reduce Motion nothing shakes, and it's quicker. */
const SHOWN = { ms: 1500, touch: 450, stillAt: 380, stillNext: 520 };
/** The names' letters, the largest that fit both plates (points). */
const SIZES = { small: [16.5, 16, 15.5, 15, 14.5, 14, 13.5, 13], large: [19, 18.5, 18, 17.5, 17, 16.5, 16, 15.5, 15, 14.5] };
const LEAD = 1.27;

/**
 * Chicken or Egg: two things, each in a glass egg on a plate with its name. Tap the one that came
 * first. Both start to shake, harder and harder, with Oo's eyes going from one to the other, and the
 * older one hatches first, whichever you picked; then the other, and the years on their shells say how
 * far apart they were.
 */
export function EggRound({ story, l, still, hint, last, locked, onLock, gone, onAnswer, onShake, onDone }: RoundProps<Eggs>) {
  const later = useLater();
  const sides = useMemo(() => sidesOf(story), [story]);
  const older = sides[0] === story.first ? 0 : 1;
  // (Left while they were shaking, it goes on from the one that was picked.)
  const [left] = useState(() => (locked[0] === 1 || locked[0] === 2 ? locked[0] - 1 : null));
  const [pick, setPick] = useState<number | null>(left);
  const picked = useRef(left !== null);
  /** How it came out, once the older one is out of its shell; and whether both are. */
  const [out, setOut] = useState<Outcome | null>(null);
  const [both, setBoth] = useState(false);
  const [told, setTold] = useState(false);
  const bothAt = useRef(0);
  const lookX = useRef(new Animated.Value(0)).current;
  const lookY = useRef(new Animated.Value(0.7)).current;
  const [lines] = useState(() => ({ right: nextOf("hatched"), wrong: nextOf("scrambled") }));
  const ok = pick === older;
  const gap = gapOf(story);

  const full = l.small ? 44 : 54;
  const ooTop = l.route + (l.small ? 12 : 20);
  const { eye, down } = fitted(full, upOf(useWorn()), l.small ? 4 : 11);
  const headTop = ooTop + full + (l.small ? 7 : 12);
  const headH = l.small ? 42 : 52;
  const fit = useMemo(() => {
    const between = l.small ? 12 : 16;
    const wide = (l.cw - (l.small ? 28 : 36) - between) / 2;
    const top = headTop + headH + (l.small ? 4 : 10);
    const room = l.next.y + l.next.h - (l.small ? 12 : 20) - top;
    const pad = l.small ? 9 : 11;
    const names = sides.map((s) => named(s.name));
    const size = Math.min(...names.map((s) => sizeIn(s, wide - 2 * pad - 2, (l.small ? 4 : 4.2) * 18 * LEAD, l.small ? SIZES.small : SIZES.large, LEAD)));
    const plate = Math.max(...names.map((s) => linesAt(s, wide - 2 * pad - 2, size))) * size * LEAD + 2 * pad;
    // (Over each egg there's room for what's in it to jump up into.)
    const up = 0.2;
    const w = Math.min(wide * 0.94, 184, (room - plate - 10) / (EGG.tall * (1 + up)));
    const h = w * EGG.tall;
    const from = top + Math.max(0, room - h * (1 + up) - plate - 10) * 0.42 + h * up;
    return { between, wide, pad, size, plate, w, h, eggTop: from, plateTop: from + h + 10, x: [l.cx - between / 2 - wide / 2, l.cx + between / 2 + wide / 2] as const };
  }, [l, sides, headTop, headH]);

  const glance = (side: number, ms: number) => (still ? undefined : glide(lookX, side ? 0.9 : -0.9, ms, Easing.out(Easing.quad)).start());
  const choose = (side: number) => {
    if (picked.current) return;
    picked.current = true;
    setPick(side);
    onLock(side + 1);
    feel.grab();
    shake(side);
  };
  const shake = (side: number) => {
    if (!still)
      SHAKE.beats.forEach((at, i) => {
        if (at >= SHAKE.at) return;
        later(() => {
          feel.tick();
          glance((side + i) % 2, 110);
        }, at);
      });
    const first = still ? SHOWN.stillAt : SHAKE.at;
    later(() => {
      if (gone()) return;
      const right = side === older;
      const o = onAnswer(right, right ? SCORE.eggs : 0, { x: fit.x[older]!, y: fit.eggTop - fit.h * 0.1 });
      setOut(o);
      glance(older, 90);
      feel.burst();
      onShake();
      later(() => (right ? feel.right(o.times) : feel.wrong()), 160);
    }, first);
    later(() => {
      setBoth(true);
      bothAt.current = Date.now();
      glance(1 - older, 200);
      feel.hop();
    }, first + (still ? SHOWN.stillNext : SHAKE.next));
    later(() => setTold(true), first + (still ? SHOWN.stillNext : SHAKE.next) + SHOWN.ms);
  };
  useEffect(() => {
    if (left !== null) later(() => shake(left), still ? 1 : 700);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (told && out) {
    return (
      <Reveal
        l={l}
        still={still}
        story={story}
        stamp={ok ? lines.right : lines.wrong}
        ok={ok}
        word={ok ? (gap === 1 ? "By a single year!" : `By ${gap} years.`) : gap === 1 ? "One year too late." : `${gap} years too late.`}
        points={out.points}
        about={{ text: story.say }}
        more={{ title: "The two of them", body: (size) => <Both story={story} size={size} /> }}
        next={last ? "LAND" : "FLY ON"}
        onNext={onDone}
      />
    );
  }

  const mood: OoMood = out ? (ok ? "wow" : "oops") : pick !== null ? "wow" : "calm";
  const head = !out
    ? pick === null
      ? { text: "WHICH CAME FIRST?", under: hint ? "Tap one. The older one hatches first." : "Tap the older one.", color: KIND_COLOR.eggs }
      : { text: "WAIT FOR IT…", under: "The older one hatches first.", color: KIND_COLOR.eggs }
    : { text: !both ? (ok ? "YOURS WAS FIRST" : "THE OTHER ONE!") : gap === 1 ? "ONE YEAR APART" : `${gap} YEARS APART`, under: ok ? "You called it." : "Yours came later.", color: ok ? WON : LOST };
  const stateOf = (i: number): EggState => (pick === null ? "whole" : i === older ? (out ? "hatched" : "shaking") : both ? "hatched" : "shaking");
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View pointerEvents="box-none" style={{ position: "absolute", left: l.cx - ooWidth(eye) / 2, top: ooTop + down }}>
        <Poke still={still} size={eye}>
          {(poked) => <Oo size={eye} still={still} mood={pick === null ? (poked ?? mood) : mood} look={{ x: lookX, y: lookY }} />}
        </Poke>
      </View>
      <Head key={head.text} {...head} still={still} style={{ left: l.left + 12, width: l.cw - 24, top: headTop, height: headH }} small={l.small} />

      {sides.map((thing, i) => (
        <Perch
          key={i}
          thing={thing}
          nth={i}
          fit={fit}
          still={still}
          state={stateOf(i)}
          tint={i === older ? (ok ? WON : LOST) : "#ffffff"}
          mine={pick === i ? (out ? (ok ? WON : LOST) : "#ffffff") : null}
          rest={pick !== null && pick !== i}
          disabled={pick !== null}
          onLook={() => glance(i, 180)}
          onPress={() => choose(i)}
        />
      ))}

      {out ? <Burst x={fit.x[older]!} y={fit.eggTop + fit.w * EGG.wide * 0.8} reach={fit.w * 1.15} color={EGG_COLORS[older]!} count={24} rings={2} still={still} seed={seedOfId(story.id)} ms={1000} /> : null}
      {both ? <Burst x={fit.x[1 - older]!} y={fit.eggTop + fit.w * EGG.wide * 0.8} reach={fit.w * 0.8} color={EGG_COLORS[1 - older]!} count={12} rings={1} still={still} seed={seedOfId(story.id) + 1} ms={800} /> : null}
      {both ? <Pressable accessible={false} onPress={() => (Date.now() - bothAt.current > SHOWN.touch ? setTold(true) : undefined)} style={StyleSheet.absoluteFill} /> : null}
    </View>
  );
}

interface Fit {
  wide: number;
  pad: number;
  size: number;
  plate: number;
  w: number;
  h: number;
  eggTop: number;
  plateTop: number;
  x: readonly [number, number];
}

/** One of the two: its egg, floating a little over a light on the plate that has its name. All of it is the button. */
function Perch({ thing, nth, fit, still, state, tint, mine, rest, disabled, onLook, onPress }: { thing: Thing; nth: number; fit: Fit; still: boolean; state: EggState; tint: string; /** It's the one you picked: the color of its edge. */ mine: string | null; /** The other one was picked. */ rest: boolean; disabled: boolean; /** A finger comes down on it. */ onLook(): void; onPress(): void }) {
  const color = EGG_COLORS[nth]!;
  const come = useArrive(still, 260 + nth * 170, 620, true);
  const float = useFloat(still, 2500 + nth * 300, 900 + nth * 500);
  const press = useRef(new Animated.Value(0)).current;
  const lit = useRef(new Animated.Value(mine ? 1 : 0)).current;
  useEffect(() => {
    if (mine) glide(lit, 1, still ? 1 : 180).start();
  }, [mine, lit, still]);
  const { w, h, wide, plateTop, eggTop, plate, pad, size } = fit;
  const gap = plateTop - eggTop - h;
  return (
    <Animated.View style={{ position: "absolute", left: fit.x[nth]! - wide / 2, top: eggTop, width: wide, opacity: from01(come, 0, 1), transform: [{ translateY: from01(come, 46, 0, true) }, { scale: from01(press, 1, 0.965) }] }}>
      <Pressable
        onPress={onPress}
        onPressIn={() => {
          glide(press, 1, 80).start();
          onLook();
        }}
        onPressOut={() => bounce(press, 0).start()}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={state === "hatched" ? `${capital(thing.name)}: ${thing.year}` : capital(thing.name)}
        accessibilityHint={disabled ? undefined : "Says this one came first"}
        accessibilityState={{ disabled }}
      >
        <View style={{ height: h + gap, alignItems: "center" }}>
          <Animated.View style={{ transform: [{ translateY: state === "whole" ? from01(float, -3, 3) : 0 }] }}>
            <Egg w={w} emoji={thing.emoji} color={color} year={thing.year} tint={tint} state={state} side={nth ? 1 : -1} nth={nth} still={still} />
          </Animated.View>
        </View>
        <View style={{ height: plate }}>
          {/* The light it stands in: brighter under the one you picked. */}
          <Foot w={wide * 0.86} color={color} opacity={from01(lit, 0.75, 1)} />
          <Pane color={mine ?? color} strong={mine !== null} pad={0} radius={16} depth={16} solid={0.82} style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, { justifyContent: "center", paddingHorizontal: pad, opacity: rest && state === "shaking" ? 0.75 : 1 }]}>
            <Text allowFontScaling={false} style={{ color: "#ffffff", fontSize: size, lineHeight: size * LEAD, fontWeight: "800", textAlign: "center" }}>
              {named(thing.name)}
            </Text>
          </View>
          {mine ? (
            <Animated.View pointerEvents="none" style={[styles.tag, { backgroundColor: mix("#0b1220", mine, 0.16), borderColor: mine, opacity: lit, transform: [{ scale: from01(lit, 0.6, 1) }] }]}>
              <Text allowFontScaling={false} style={{ color: mine, fontSize: 11, lineHeight: 14, fontWeight: "900", letterSpacing: 0.6 }}>
                YOUR PICK
              </Text>
            </Animated.View>
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}

/** A pool of light, as wide as `w`: a round glow, squeezed flat. */
function Foot({ w, color, opacity }: { w: number; color: string; opacity: Animated.AnimatedInterpolation<number> }) {
  return <Animated.View pointerEvents="none" style={{ position: "absolute", alignSelf: "center", top: -w / 2 - 4, width: w, height: w, opacity, transform: [{ scaleY: 0.24 }], backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha(color, 0.85)} 0%, ${withAlpha(color, 0.36)} 34%, ${withAlpha(color, 0)} 70%)` }} />;
}

/** The two once more, the older one first: each with its year and the page that settles it. */
export function Both({ story, size }: { story: Eggs; size: number }) {
  return (
    <View style={{ gap: 9 }}>
      {[story.first, story.then].map((t) => (
        <View key={t.name} style={{ flexDirection: "row", gap: 10 }}>
          <Text maxFontSizeMultiplier={MAX_TEXT} style={{ color: "#ffffff", fontSize: size, lineHeight: size * 1.35, fontWeight: "900", fontVariant: ["tabular-nums"] }}>
            {t.year}
          </Text>
          <Text maxFontSizeMultiplier={MAX_TEXT} style={{ flex: 1, color: N.text, fontSize: size, lineHeight: size * 1.35, fontWeight: "600" }}>
            {capital(t.name)}
            {"  "}
            <Text onPress={() => openLink(t.source.url)} accessibilityRole="link" style={{ color: N.link }}>
              {`${t.source.name.replace(/ /g, "\u00a0")}\u00a0›`}
            </Text>
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tag: { position: "absolute", alignSelf: "center", bottom: -15, borderWidth: 1.3, borderRadius: 9, paddingHorizontal: 8, paddingVertical: 2 },
});
