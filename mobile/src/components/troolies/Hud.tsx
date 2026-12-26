import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { coming, multiplier, onTheBomb, type Run } from "../../lib/troolies/game";
import { noteSize, type Layout } from "../../lib/troolies/layout";
import { commas } from "../../lib/troolies/share";
import { Burst } from "./Burst";
import { GoldStar } from "./GoldStar";
import { GOLD, KIND_COLOR, LOST, N, SPHERE_COLORS, WON, ball, sciFi, zeros } from "./look";
import { bounce, from01, glide, useRolling, useTurn } from "./motion";
import { Oo, ooWidth } from "./Oo";

/** The size of the three spheres in the top row. */
const ORB = 21;

/** A line said in place of the route for a moment: what just happened to the spheres. `n`: which one, so each comes in anew. */
export interface Note {
  n: number;
  text: string;
  good: boolean;
}

/** The ✕ at the top left: a small glass button. */
export function Close({ l, label, back, onPress }: { l: Layout; label: string; /** Only a page back, not out of the round. */ back?: boolean; onPress(): void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={12}
      style={({ pressed }) => [styles.close, { left: l.left + 14, top: l.hud.y + 4, opacity: pressed ? 0.6 : 1 }]}
    >
      <Text allowFontScaling={false} style={[styles.x, back ? styles.back : null]}>
        {back ? "‹" : "✕"}
      </Text>
    </Pressable>
  );
}

/**
 * The top of the screen during a flight: the way out on the left, the three lights in the middle
 * (one goes out for each miss, and comes back on after three in a row, growing with each), the score and what the next
 * right answer is multiplied by on the right, and under them the route, with Oo flying along it from
 * stop to stop. `answered`: the stop it's at has been.
 */
export function Hud({ l, run, answered, note, held, still, onClose }: { l: Layout; run: Run; answered: boolean; note: Note | null; /** The light a near miss has just made flicker, and which near miss it was. */ held: { n: number; i: number } | null; still: boolean; onClose(): void }) {
  const lit = run.lit.filter(Boolean).length;
  const next = coming(run);
  // While something's being said there, the route makes way.
  const talk = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    glide(talk, note ? 1 : 0, 340).start();
  }, [note, talk]);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Close l={l} label="Leave this flight" onPress={onClose} />
      <View
        pointerEvents="none"
        accessible
        accessibilityLabel={`${lit} of 3 lights on. ${run.score} points.${run.streak > 1 ? ` ${run.streak} in a row.` : ""}`}
        style={{ position: "absolute", left: l.left, width: l.cw, top: l.hud.y, height: l.hud.h }}
      >
        <View style={styles.spheres}>
          {run.lit.map((on, i) => (
            <Orb key={i} color={SPHERE_COLORS[i]!} on={on} share={next?.which === i ? next.share : 0} flicker={held?.i === i ? held.n : 0} still={still} />
          ))}
        </View>
        <Score score={run.score} times={multiplier(run.streak + 1)} next={answered} over={(answered && run.at === run.stops.length - 1) || onTheBomb(run)} still={still} />
      </View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: talk.interpolate({ inputRange: [0, 0.4], outputRange: [1, 0], extrapolate: "clamp" }) }]}>
        <Route l={l} run={run} still={still} />
      </Animated.View>
      {note ? <Said key={note.n} l={l} note={note} talk={talk} /> : null}
    </View>
  );
}

/** The score at the top right (once there is one; in the iPhone's own figures, since the raised lettering's sevens and zeros are hard to read this small), and under it what the next right answer is multiplied by: it jumps as it goes up, and a miss breaks it to pieces. */
export function Score({ score, times, next, over, gold, said, still, ms }: { score: number; times: number; /** What's here has been answered: it's what comes next that pays so much. */ next?: boolean; /** Nothing comes next, or what does is the same however long the streak. */ over?: boolean; /** It's a new best already (Rush.tsx). */ gold?: boolean; /** Under it for a moment, in place of what the next one pays. */ said?: string; still: boolean; ms?: number }) {
  const loaded = useSciFi();
  const shown = useRolling(score, still, ms);
  const pulse = useRef(new Animated.Value(0)).current;
  const up = useRef(new Animated.Value(0)).current;
  const was = useRef({ score, times, said, over });
  const [broke, setBroke] = useState<{ n: number; times: number } | null>(null);
  useEffect(() => {
    const before = was.current;
    was.current = { score, times, said, over };
    if (still) return;
    if (score !== before.score) {
      pulse.setValue(1);
      bounce(pulse, 0, 5, 90).start();
    }
    if (times > before.times || (said && !before.said)) {
      up.setValue(1);
      bounce(up, 0, 3.4, 70, 160).start();
    } else if (times < before.times && !before.over) setBroke((b) => ({ n: (b?.n ?? 0) + 1, times: before.times }));
  }, [score, times, said, over, still, pulse, up]);
  return (
    <View style={styles.score}>
      <Animated.View style={{ alignItems: "flex-end", transform: [{ scale: from01(pulse, 1, 1.22, true) }] }}>
        <Text allowFontScaling={false} numberOfLines={1} style={[styles.points, { opacity: shown > 0 ? 1 : 0 }, gold ? { color: GOLD } : null]}>
          {commas(shown)}
        </Text>
      </Animated.View>
      {/* (Not there at all when it says nothing, so the score is level with the ✕ and the spheres.) */}
      <Animated.View style={{ alignItems: "flex-end", display: said || (times > 1 && !over) ? "flex" : "none", transform: [{ translateX: from01(up, 0, -16, true) }, { scale: from01(up, 1, 1.35, true) }] }}>
        <Text allowFontScaling={false} accessibilityLabel={said ?? (next ? `Next one, times ${times}` : `Times ${times} points`)} style={[sciFi(loaded, 0.5), { color: GOLD, fontSize: 11, marginTop: 1 }]}>
          {said ?? zeros(next ? `NEXT ONE ×${times}` : `×${times} POINTS`, loaded)}
        </Text>
      </Animated.View>
      {broke ? <Pieces key={broke.n} text={`×${broke.times} POINTS`} /> : null}
    </View>
  );
}

/** What the note says, where the route is (or was: the words come once it has gone). */
function Said({ l, note, talk }: { l: Layout; note: Note; talk: Animated.Value }) {
  return (
    <Animated.View pointerEvents="none" accessibilityLiveRegion="polite" style={{ position: "absolute", left: l.left + 10, width: l.cw - 20, top: l.route - 11, opacity: talk.interpolate({ inputRange: [0.4, 1], outputRange: [0, 1], extrapolate: "clamp" }), transform: [{ translateY: from01(talk, 8, 0) }] }}>
      <Text maxFontSizeMultiplier={1.15} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.note, { color: note.good ? GOLD : "#ffffff", fontSize: noteSize(note.text, l.cw - 24) }]}>
        {note.text}
      </Text>
    </Animated.View>
  );
}

/** Which bit of the words each piece shows (from, how much, as shares of their width), and where it falls: across, and how far around it turns (degrees). */
const PIECES: readonly [number, number, number, number][] = [
  [0, 0.3, -16, -46],
  [0.3, 0.38, -2, 24],
  [0.68, 0.32, 13, 58],
];

/** Words breaking into pieces that tumble down and fade, right where they stood. */
function Pieces({ text }: { text: string }) {
  const loaded = useSciFi();
  const t = useRef(new Animated.Value(0)).current;
  const [w, setW] = useState(0);
  useEffect(() => {
    glide(t, 1, 1050, Easing.linear).start();
  }, [t]);
  const words = (
    <Text allowFontScaling={false} numberOfLines={1} style={[sciFi(loaded, 0.5), { color: GOLD, fontSize: 11 }]}>
      {text}
    </Text>
  );
  return (
    // (Wider than any words here: the score over it may be narrower than they are, and an iPhone would cut them to that.)
    <View pointerEvents="none" style={{ position: "absolute", right: 0, bottom: 3, width: 120, height: 14, alignItems: "flex-end" }}>
      <View style={{ opacity: 0 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {words}
      </View>
      {w
        ? PIECES.map(([from, share, dx, spin]) => (
            <Animated.View
              key={from}
              style={{
                position: "absolute",
                left: 120 - w + from * w,
                top: 0,
                width: share * w,
                height: 14,
                overflow: "hidden",
                opacity: t.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1, 0] }),
                // Up a little first, then down, faster and faster.
                transform: [
                  { translateX: from01(t, 0, dx) },
                  { translateY: t.interpolate({ inputRange: [0, 0.15, 0.4, 0.7, 1], outputRange: [0, -5, 8, 44, 104] }) },
                  { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${spin}deg`] }) },
                ],
              }}
            >
              <View style={{ position: "absolute", left: -from * w, top: 0, width: w + 4 }}>{words}</View>
            </Animated.View>
          ))
        : null}
    </View>
  );
}

/** How a light flickers before it holds: how bright, and for how long (ms). */
const FLICKER: readonly [number, number][] = [[0.1, 90], [0.8, 70], [0.05, 130], [0.6, 90], [0.15, 260], [0.9, 80], [0.35, 110], [1, 420]];

/** How big a light is that's on its way back, as a share of a lit one: with next to nothing of it there, and just before it's lit. */
const EMBER = [0.3, 0.72] as const;

/** One of the three spheres: lit, or a dark ring where it was, with an ember in it that grows with every right answer (`share`, 0 to 1) until it's lit again. It bursts as it goes out, swells as it's lit, and after a near miss it flickers and holds (`flicker`: another number each time). */
export function Orb({ color, on, share = 0, flicker = 0, still }: { color: string; on: boolean; share?: number; flicker?: number; still: boolean }) {
  const ember = useRef(new Animated.Value(share)).current;
  useEffect(() => {
    if (still || !share) glide(ember, share, still ? 1 : 260).start();
    else bounce(ember, share, 3.4, 60, 260).start();
  }, [share, ember, still]);
  const spark = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!flicker || still) return;
    const run = Animated.sequence(FLICKER.map(([to, ms], i) => glide(spark, to, ms, Easing.linear, i ? 0 : 240)));
    run.start();
    return () => {
      run.stop();
      spark.setValue(1);
    };
  }, [flicker, spark, still]);
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  const jolt = useRef(new Animated.Value(0)).current;
  const first = useRef(true);
  // How often it has gone out or come back: odd while it's out. (One that was out from the start hasn't just gone out, so it doesn't burst.)
  const dark = useRef(!on).current;
  const turns = useRef(on ? 0 : 1);
  if (on === (turns.current % 2 === 1)) turns.current++;
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (on) {
      bounce(v, 1, 4, 70, still ? 0 : 200).start();
      return;
    }
    if (!still) {
      jolt.setValue(1);
      bounce(jolt, 0, 3, 260).start();
    }
    glide(v, 0, still ? 1 : 380, Easing.in(Easing.quad)).start();
  }, [on, v, jolt, still]);
  return (
    <View style={{ width: ORB, height: ORB }}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: ORB / 2, borderWidth: 1.2, borderColor: withAlpha(color, 0.4), backgroundColor: withAlpha(mix(color, "#000000", 0.8), 0.7) }]} />
      <Animated.View style={{ position: "absolute", left: 0, top: 0, opacity: ember.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 0.85, 0.95], extrapolate: "clamp" }), transform: [{ scale: ember.interpolate({ inputRange: [0, 1], outputRange: [...EMBER] }) }] }}>
        <View style={ball(color, ORB, 0.5)} />
      </Animated.View>
      <Animated.View style={{ opacity: v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: "clamp" }), transform: [{ translateX: from01(jolt, 0, 6, true) }, { scale: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.2, 1.3, 1] }) }] }}>
        <Animated.View style={[ball(color, ORB, 0.7), { opacity: spark }]} />
      </Animated.View>
      {turns.current % 2 === 1 && !(dark && turns.current === 1) ? <Burst key={turns.current} x={ORB / 2} y={ORB / 2} reach={46} color={color} count={10} rings={1} still={still} seed={turns.current + 4} ms={720} /> : null}
    </View>
  );
}

/** The route under the top row: a dot for each stop, done ones colored by how they went, a gold star where yours was right, and Oo at the one you're at. */
function Route({ l, run, still }: { l: Layout; run: Run; still: boolean }) {
  const n = run.stops.length;
  const wide = Math.min(l.cw - 120, 250);
  const step = n > 1 ? wide / (n - 1) : 0;
  const at = Math.min(run.at, n - 1);
  const go = useRef(new Animated.Value(at)).current;
  const glow = useTurn(still, 1800);
  useEffect(() => {
    glide(go, at, still ? 1 : 900, Easing.inOut(Easing.cubic)).start();
  }, [at, go, still]);
  const eye = 13;
  const left = l.cx - wide / 2;
  return (
    <View pointerEvents="none" accessible accessibilityLabel={`Stop ${Math.min(run.at + 1, n)} of ${n}`} style={{ position: "absolute", left, top: l.route - 7, width: wide, height: 14 }}>
      <View style={{ position: "absolute", left: 0, right: 0, top: 6.3, height: 1.2, backgroundColor: withAlpha("#ffffff", 0.16) }} />
      <Animated.View style={{ position: "absolute", left: 0, top: 6, width: wide, height: 1.8, borderRadius: 1, backgroundColor: withAlpha(N.accent, 0.8), transform: [{ translateX: go.interpolate({ inputRange: [0, n - 1 || 1], outputRange: [-wide / 2, 0] }) }, { scaleX: go.interpolate({ inputRange: [0, n - 1 || 1], outputRange: [0.0001, 1] }) }] }} />
      {run.stops.map((s, i) => {
        const mark = run.marks[i];
        if (run.starred.includes(i) && mark?.ok !== false) {
          return (
            <View key={s.id} style={{ position: "absolute", left: i * step - 7, top: 0 }}>
              <GoldStar size={14} />
            </View>
          );
        }
        const size = s.kind === "boss" ? 11 : 7;
        const color = mark ? (mark.ok ? WON : LOST) : KIND_COLOR[s.kind];
        return <View key={s.id} style={{ position: "absolute", left: i * step - size / 2, top: 7 - size / 2, width: size, height: size, borderRadius: size / 2, backgroundColor: mark ? color : mix("#0a101c", color, 0.4), borderWidth: 1, borderColor: color }} />;
      })}
      <Animated.View style={{ position: "absolute", left: -ooWidth(eye) / 2, top: 7 - eye / 2, transform: [{ translateX: go.interpolate({ inputRange: [0, n - 1 || 1], outputRange: [0, wide] }) }] }}>
        <Animated.View style={{ position: "absolute", left: ooWidth(eye) / 2 - 13, top: eye / 2 - 13, width: 26, height: 26, borderRadius: 13, backgroundColor: withAlpha(N.accent, 0.35), opacity: glow.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.15, 0.7, 0.15] }) }} />
        <Oo size={eye} still thick={false} wear={null} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  close: { position: "absolute", width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", borderWidth: 1.2, borderColor: withAlpha("#ffffff", 0.4), backgroundColor: withAlpha("#0b1220", 0.6) },
  x: { color: N.text, fontSize: 15, fontWeight: "800" },
  back: { fontSize: 25, lineHeight: 28, marginTop: -4, marginLeft: -2 },
  note: { textAlign: "center", lineHeight: 21, fontWeight: "800" },
  spheres: { ...StyleSheet.absoluteFill, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 13 },
  points: { color: "#ffffff", fontSize: 21, lineHeight: 24, fontWeight: "800", letterSpacing: 0.3, fontVariant: ["tabular-nums"] },
  score: { position: "absolute", right: 18, top: 0, bottom: 0, justifyContent: "center", alignItems: "flex-end" },
});
