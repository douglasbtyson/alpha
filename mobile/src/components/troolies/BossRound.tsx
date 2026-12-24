import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { seeded } from "../../lib/stars";
import { SCORE } from "../../lib/troolies/game";
import { fitted } from "../../lib/troolies/looks";
import type { Boss } from "../../lib/troolies/types";
import { Beams } from "./Beams";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { GlassButton, Pane } from "./Glass";
import { GOLD, LIE, MAX_TEXT, N, TROO, sciFi } from "./look";
import { bounce, from01, glide, useArrive, useFloat, useLater, useTurn } from "./motion";
import { OO_SHAPE, Oo, ooWidth, upOf, useWorn, type OoMood } from "./Oo";
import { Reveal } from "./Reveal";
import type { RoundProps } from "./round";

/**
 * The Big One: the flight's last stop, a famous story nearly everyone has wrong, as a huge dark sphere.
 * Three questions about it: each right answer has Oo's eyes crack it open a little more, and two are
 * enough to blow it apart. If it gets away, its true story is still told.
 */
export function BossRound({ story, l, still, last, part, onAnswer, onExtra, onShake, onDone }: RoundProps<Boss>) {
  const loaded = useSciFi();
  const later = useLater();
  // Left partway, it goes on with the next question, with the hits it had.
  const [step, setStep] = useState(part ? part.asked : -1);
  const [chosen, setChosen] = useState<0 | 1 | null>(null);
  const [hits, setHits] = useState(part?.hits ?? 0);
  const [earned, setEarned] = useState(part?.points ?? 0);
  const [shots, setShots] = useState(0);
  const [end, setEnd] = useState<"boom" | "away" | null>(null);
  const [told, setTold] = useState(false);
  const jolt = useRef(new Animated.Value(0)).current;
  const flare = useRef(new Animated.Value(0)).current;
  const leave = useRef(new Animated.Value(0)).current;
  const float = useFloat(still, 3600);

  const size = l.small ? 118 : 158;
  const top = l.route + (l.small ? 12 : 22);
  const orb = { x: l.cx + (l.small ? 38 : 44), y: top + size / 2 };
  const { eye, down } = fitted(l.small ? 40 : 50, upOf(useWorn()), l.small ? 46 : 70);
  const oo = { x: l.left + 22, y: orb.y - (eye + down) / 2 + 6 + down };
  const eyes = { x: oo.x + eye / 2, y: oo.y + eye / 2, apart: eye * OO_SHAPE.apart };
  const q = story.steps[step];
  const right = chosen !== null && q ? chosen === q.right : null;
  const paneTop = top + size + (l.small ? 8 : 16);
  const look = useRef({ x: new Animated.Value(1), y: new Animated.Value(0) }).current;
  const page = useRef<ScrollViewInstance>(null);

  const choose = (i: 0 | 1) => {
    if (chosen !== null || !q) return;
    setChosen(i);
    const ok = i === q.right;
    const o = onAnswer(ok, ok ? SCORE.boss : 0, orb);
    setEarned((n) => n + o.points);
    if (ok) {
      setHits((n) => n + 1);
      setShots((n) => n + 1);
      feel.beam();
      later(
        () => {
          feel.right(o.times);
          onShake();
          if (still) return;
          jolt.setValue(1);
          bounce(jolt, 0, 3, 200).start();
        },
        still ? 0 : 310,
      );
    } else {
      feel.wrong();
      onShake();
      if (!still) {
        flare.setValue(0);
        glide(flare, 1, 800).start();
      }
    }
  };

  const next = () => {
    feel.tap();
    if (step < 2) {
      setChosen(null);
      setStep(step + 1);
      return;
    }
    const boom = hits >= SCORE.bossEnough;
    setEnd(boom ? "boom" : "away");
    if (boom) {
      setShots((n) => n + 1);
      feel.beam();
      later(
        () => {
          feel.burst();
          onShake();
          if (hits === SCORE.bossAsks) {
            onExtra(SCORE.bossAll, orb);
            setEarned((n) => n + SCORE.bossAll);
          }
          glide(leave, 1, still ? 1 : 120).start();
          later(() => feel.win(), 260);
        },
        still ? 0 : 320,
      );
    } else glide(leave, 1, still ? 1 : 1300, Easing.in(Easing.cubic)).start();
    later(() => setTold(true), still ? 300 : boom ? 1650 : 1300);
  };

  const body = useMemo(
    () => ({
      opacity: end === "boom" ? from01(leave, 1, 0) : end === "away" ? leave.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] }) : 1,
      transform: [
        { translateX: jolt.interpolate({ inputRange: [-1, 1], outputRange: [-16, 16] }) },
        { translateY: Animated.add(float.interpolate({ inputRange: [0, 1], outputRange: [-5, 5] }), end === "away" ? from01(leave, 0, -l.h * 0.45) : 0) },
        { scale: end === "boom" ? from01(leave, 1, 1.35) : end === "away" ? from01(leave, 1, 0.12) : 1 },
      ],
    }),
    [end, leave, jolt, float, l.h],
  );

  if (told) {
    const won = hits >= SCORE.bossEnough;
    return (
      <Reveal
        l={l}
        still={still}
        story={story}
        stamp={won ? { text: "BUSTED", color: GOLD } : { text: "GOT AWAY", color: N.hue.violet }}
        ok={won}
        word={hits === 3 ? "All three. It never had a chance." : won ? `${hits} of 3. That did it.` : "It got away. Its true story didn't."}
        points={earned}
        next={last ? "LAND" : "FLY ON"}
        onNext={onDone}
      />
    );
  }
  const mood: OoMood = end === "boom" ? "wow" : right === false ? "oops" : right ? "wink" : "calm";
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View pointerEvents="none" style={{ position: "absolute", left: oo.x, top: oo.y, width: ooWidth(eye) }}>
        <Oo size={eye} still={still} mood={mood} look={look} />
      </View>
      <Animated.View pointerEvents="none" style={[{ position: "absolute", left: orb.x - size / 2, top: orb.y - size / 2 }, body]}>
        <Whopper size={size} emoji={story.emoji} hits={hits} still={still} seed={story.id.length * 7 + story.title.length} />
      </Animated.View>
      {right === false && !still ? (
        <Animated.View pointerEvents="none" style={{ position: "absolute", left: orb.x - size, top: orb.y - size, width: size * 2, height: size * 2, borderRadius: size, borderWidth: 3, borderColor: LIE, opacity: from01(flare, 0.9, 0), transform: [{ scale: from01(flare, 0.4, 1.5) }] }} />
      ) : null}
      {shots ? <Beams key={shots} from={eyes} to={orb} color={N.accent} still={still} holdMs={end === "boom" ? 420 : 220} /> : null}
      {shots ? <DelayedBurst key={`b${shots}`} x={orb.x} y={orb.y} big={end === "boom"} still={still} /> : null}

      {end ? null : (
        <View style={{ position: "absolute", left: l.left + 18, width: l.cw - 36, top: paneTop }} pointerEvents="box-none">
          <Turn key={step} still={still}>
            <Pane color={right === null ? N.hue.rose : right ? TROO : LIE} pad={0} solid={0.84}>
              <ScrollView
                ref={page}
                style={{ maxHeight: l.next.y - paneTop - (step < 0 || chosen !== null ? 18 : -30) }}
                contentContainerStyle={{ padding: l.small ? 15 : 19 }}
                bounces={false}
                indicatorStyle="white"
                // With the iPhone's larger text it can be taller than its glass: the answer still comes into view.
                onContentSizeChange={() => (chosen !== null ? page.current?.scrollToEnd({ animated: !still }) : page.current?.flashScrollIndicators?.())}
              >
                <Text maxFontSizeMultiplier={1.1} style={[styles.kicker, sciFi(loaded, 1.4)]}>
                  {step < 0 ? "THE BIG ONE" : `THE BIG ONE   ${step + 1} OF 3`}
                </Text>
                {q ? (
                  <>
                    <Text maxFontSizeMultiplier={MAX_TEXT} accessibilityRole="header" style={[styles.ask, l.small ? { fontSize: 18.5, lineHeight: 24 } : null]}>
                      {q.ask}
                    </Text>
                    {q.options.map((o, i) => (
                      <Option key={i} text={o} small={l.small} state={chosen === null ? "wait" : i === q.right ? "right" : i === chosen ? "wrong" : "off"} onPress={() => choose(i as 0 | 1)} />
                    ))}
                    {chosen !== null ? (
                      <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.because, l.small ? { fontSize: 15.5, lineHeight: 21 } : null]}>
                        <Text style={{ fontWeight: "800", color: right ? TROO : LIE }}>{right ? "Yes. " : "Not quite. "}</Text>
                        {q.because}
                      </Text>
                    ) : null}
                  </>
                ) : (
                  <>
                    <Text maxFontSizeMultiplier={MAX_TEXT} accessibilityRole="header" style={[styles.title, l.small ? { fontSize: 23, lineHeight: 28 } : null]}>
                      {story.title}
                    </Text>
                    <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.intro, l.small ? { fontSize: 16, lineHeight: 22 } : null]}>
                      {story.intro}
                    </Text>
                    <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.rule}>
                      Get two of three right to blow it apart.
                    </Text>
                  </>
                )}
              </ScrollView>
            </Pane>
          </Turn>
        </View>
      )}
      {!end && (step < 0 || chosen !== null) ? (
        <Next key={`n${step}`} l={l} still={still} title={step < 0 ? "TAKE IT ON" : step < 2 ? "NEXT QUESTION" : hits >= 2 ? "FINISH IT" : "FINISH"} onPress={next} />
      ) : null}
    </View>
  );
}

function Next({ l, still, title, onPress }: { l: RoundProps<Boss>["l"]; still: boolean; title: string; onPress(): void }) {
  const v = useArrive(still, 260, 420);
  return (
    <Animated.View style={{ position: "absolute", left: l.left + 40, width: l.cw - 80, top: l.next.y, opacity: v, transform: [{ translateY: from01(v, 24, 0) }] }}>
      <GlassButton title={title} color={N.hue.rose} onPress={onPress} />
    </Animated.View>
  );
}

/** A page of the pane turning over to the next. */
function Turn({ still, children }: { still: boolean; children: React.ReactNode }) {
  const v = useArrive(still, 0, 380);
  return <Animated.View style={{ opacity: from01(v, 0.2, 1), transform: [{ scaleX: from01(v, 0.05, 1) }] }}>{children}</Animated.View>;
}

function Option({ text, state, small, onPress }: { text: string; state: "wait" | "right" | "wrong" | "off"; small: boolean; onPress(): void }) {
  const color = state === "right" ? TROO : state === "wrong" ? LIE : N.hue.sky;
  return (
    <Pressable onPress={onPress} disabled={state !== "wait"} accessibilityRole="button" accessibilityLabel={state === "right" ? `${text}, right` : state === "wrong" ? `${text}, not right` : text} style={{ marginTop: small ? 9 : 12, opacity: state === "off" ? 0.42 : 1 }}>
      {({ pressed }) => (
        <View
          style={[
            styles.option,
            {
              minHeight: small ? 46 : 52,
              borderColor: withAlpha(color, state === "wait" ? 0.75 : 1),
              backgroundColor: mix("#0b1220", color, state === "wait" ? (pressed ? 0.34 : 0.17) : 0.3),
              boxShadow: `0px ${pressed ? 1 : 4}px 0px ${mix(color, "#000000", 0.62)}, 0px 0px 14px ${withAlpha(color, state === "wait" ? 0.16 : 0.5)}`,
              transform: [{ translateY: pressed ? 3 : 0 }],
            },
          ]}
        >
          <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.optionText, small ? { fontSize: 16 } : null]}>
            {text}
          </Text>
          {state === "right" || state === "wrong" ? <Text style={{ color, fontSize: 18, fontWeight: "900" }}>{state === "right" ? "✓" : "✕"}</Text> : null}
        </View>
      )}
    </Pressable>
  );
}

function DelayedBurst({ x, y, big, still }: { x: number; y: number; big: boolean; still: boolean }) {
  const later = useLater();
  const [go, setGo] = useState(false);
  useEffect(() => later(() => setGo(true), still ? 0 : 310), [later, still]);
  return go ? <Burst x={x} y={y} reach={big ? 290 : 90} color={GOLD} count={big ? 44 : 9} rings={big ? 3 : 1} still={still} seed={big ? 77 : 12} ms={big ? 1500 : 620} /> : null;
}

/** The huge dark sphere: a planet of a lie, lit from one side, its story's picture in it, cracking open with light as it's hit. */
function Whopper({ size, emoji, hits, still, seed }: { size: number; emoji: string; hits: number; still: boolean; seed: number }) {
  const turn = useTurn(still, 14_000);
  const cracks = useMemo(() => makeCracks(size, seed), [size, seed]);
  const ring = (tilt: string, squeeze: number, color: string, back: boolean) => (
    <View pointerEvents="none" style={{ position: "absolute", left: -size * 0.24, top: -size * 0.24, width: size * 1.48, height: size * 1.48, transform: [{ rotate: tilt }, { scaleY: squeeze }] }}>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: back ? ["0deg", "360deg"] : ["360deg", "0deg"] }) }] }]}>
        <View style={[StyleSheet.absoluteFill, { borderRadius: size, borderWidth: 2, borderColor: "transparent", borderTopColor: withAlpha(color, 0.9), borderLeftColor: withAlpha(color, 0.35) }]} />
      </Animated.View>
    </View>
  );
  return (
    <View style={{ width: size, height: size }}>
      {ring("-24deg", 0.34, N.hue.rose, true)}
      <View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, backgroundColor: "#140a1d", backgroundImage: "radial-gradient(circle at 30% 24%, #7c4a86 0%, #3b1d4a 34%, #170b22 68%, #0a0511 100%)", boxShadow: `0px 0px ${Math.round(size * 0.3)}px ${withAlpha(LIE, 0.5)}, inset 0px 0px ${Math.round(size * 0.16)}px ${withAlpha("#000000", 0.7)}` }]} />
      {/* Light from inside, brighter with each crack. */}
      <View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, opacity: hits * 0.3, backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha(GOLD, 0.9)} 0%, ${withAlpha(GOLD, 0)} 62%)` }]} />
      <View style={{ ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" }}>
        <Text allowFontScaling={false} style={{ fontSize: size * 0.4, lineHeight: size * 0.52, opacity: 0.95 }}>
          {emoji}
        </Text>
      </View>
      {cracks.slice(0, hits).map((lines, i) => (
        <Crack key={i} lines={lines} still={still} />
      ))}
      {ring("18deg", 0.3, N.hue.violet, false)}
    </View>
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
        const nx = px + Math.cos(turn) * long;
        const ny = py + Math.sin(turn) * long;
        // Not past the sphere's edge.
        if (Math.hypot(nx - size / 2, ny - size / 2) > size * 0.47) break;
        lines.push({ x: (px + nx) / 2, y: (py + ny) / 2, long: long + wide, turn, wide: wide * (1 - (i / left) * 0.55) });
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
  rule: { color: N.text2, fontSize: 15, lineHeight: 21, marginTop: 12 },
  ask: { color: "#ffffff", fontSize: 21, lineHeight: 27, fontWeight: "800" },
  option: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 9 },
  optionText: { flex: 1, color: "#ffffff", fontSize: 17, fontWeight: "700" },
  because: { color: N.text, fontSize: 16.5, lineHeight: 23, marginTop: 15 },
});
