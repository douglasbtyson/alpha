import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { withAlpha } from "../../lib/glass";
import { ANTICS, REST, lengthOf, type Antic, type Pose } from "../../lib/troolies/antics";
import type { LookId } from "../../lib/troolies/looks";
import { feel } from "./feel";
import { OO } from "./look";
import { bounce, from01, glide, useLater } from "./motion";
import { upOf, useWorn, type OoMood } from "./Oo";

/** What Oo says when it's poked, one after another, and how it takes it. With something on, it has an act of its own for that (antics.ts), in place of the first of them and the fourth. */
const SAYS: readonly [string, OoMood][] = [
  ["Boop.", "wow"],
  ["Hey!", "oops"],
  ["That tickles.", "wink"],
  ["I’m working here.", "calm"],
  ["Okay, now I’m dizzy.", "dizzy"],
  ["Do I poke you?", "oops"],
];
const ACTS = [0, 3];
/** About one that isn't earned yet, only its shape. */
const NOT_YET = "Not mine yet.";
/** When an act that nobody poked for starts (ms): the look has to land on its head first. */
const LANDED = 420;

/** When Oo speaks up by itself, and how long that stays (ms): there's the stamp and the punch line to read first. */
const PIPE = { up: 900, stays: 8000 };

/** Plays an act on Oo: five values, each to its next pose and then back to rest, all on the phone's animation thread. */
function useAct(size: number, still: boolean) {
  const v = useRef({ x: new Animated.Value(0), y: new Animated.Value(0), turn: new Animated.Value(0), wide: new Animated.Value(1), tall: new Animated.Value(1) }).current;
  const style = useMemo(
    () => ({
      transform: [
        { translateX: from01(v.x, 0, size, true) },
        // (Its feet stay on the ground, however tall it gets.)
        { translateY: Animated.add(from01(v.y, 0, size, true), from01(v.tall, size / 2, 0, true)) },
        { rotate: v.turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) },
        { scaleX: v.wide },
        { scaleY: v.tall },
      ],
    }),
    [v, size],
  );
  const act = ({ does, even }: Pick<Antic, "does" | "even">) => {
    if (still) return;
    const ease = even ? Easing.linear : Easing.inOut(Easing.quad);
    for (const k of Object.keys(REST) as (keyof Pose)[]) {
      v[k].stopAnimation();
      v[k].setValue(REST[k]);
      const last = does[does.length - 1]![1][k] ?? REST[k];
      // (All the way around is back where it was.)
      const home = k === "turn" ? Math.round(last) : REST[k];
      Animated.sequence([...does.map(([ms, to]) => glide(v[k], to[k] ?? REST[k], ms, ease)), ...(last === home ? [] : [bounce(v[k], home, 4, 110)])]).start();
    }
  };
  return { style, act };
}

/** Oo doing the act of what it has on by itself, `after` ms from now, once: where a tap is for something else. */
export function Acting({ id, size, still, after, children }: { id: LookId; size: number; still: boolean; after: number; children: ReactNode }) {
  const { style, act } = useAct(size, still);
  const later = useLater();
  useEffect(() => later(() => act(ANTICS[id]), after), []); // eslint-disable-line react-hooks/exhaustive-deps
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** Oo can be poked, anywhere it is: it does something silly with what it has on, winks or gets dizzy, and says something. `children` draws it in the mood it's in (null: its own). `say`: something it has to say by itself, soon after it's there; that comes up under it. */
export function Poke({ still, size, right, wear, say, low = 0, rise = 0.5, cue = 0, locked, children }: { still: boolean; /** Oo's eyes' height. */ size: number; /** It's at the screen's right edge: its words end there too. */ right?: boolean; /** What it has on, if that isn't what it's wearing everywhere: its words start over it. */ wear?: LookId | null; say?: string; /** How much lower that comes up, clear of the words beside it. */ low?: number; /** How far up its words float when it's poked, in shares of an eye's height. */ rise?: number; /** Another number: its act, without a poke and without a word. */ cue?: number; /** What it has on isn't earned yet. */ locked?: boolean; children: (mood: OoMood | null) => ReactNode }) {
  const worn = useWorn();
  const on = wear === undefined ? worn : wear;
  const antic = on && !locked ? ANTICS[on] : null;
  // (On the answer card there's the score right above it: over a tall look they start a little lower.)
  const over = Math.max(0, upOf(on) * size - (right ? 14 : 0));
  const later = useLater();
  const { style, act } = useAct(size, still);
  const n = useRef(0);
  const acts = useRef(0);
  const [said, setSaid] = useState<{ n: number; text: string; ms: number; itself?: boolean } | null>(null);
  const [face, setFace] = useState<{ n: number; mood: OoMood } | null>(null);
  useEffect(() => {
    if (!say) return;
    return later(() => {
      const mine = ++n.current;
      setSaid({ n: mine, text: say, ms: PIPE.stays, itself: true });
      later(() => setSaid((s) => (s?.n === mine ? null : s)), PIPE.stays);
    }, PIPE.up);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // (With no words: only its face. What it's saying by itself just then stays up.)
  const react = (mood: OoMood, ms: number, text?: string) => {
    const mine = ++n.current;
    const over = <T extends { n: number }>(s: T | null) => (s?.n === mine ? null : s);
    setFace({ n: mine, mood });
    if (text) setSaid({ n: mine, text, ms });
    later(() => {
      setFace(over);
      setSaid(over);
    }, mood === "dizzy" ? 1900 : ms + 50);
  };
  const perform = (a: Antic, quiet = false) => {
    if (a.flies) feel.hop();
    else if (!quiet) feel.tap();
    act(a);
    react(a.mood, Math.max(1250, lengthOf(a) + 350), quiet ? undefined : a.says[acts.current++ % 2]);
  };
  const pokes = useRef(0);
  const poke = () => {
    const at = pokes.current++ % SAYS.length;
    if (antic && ACTS.includes(at)) return perform(antic);
    feel.tap();
    if (locked) return react("oops", 1250, NOT_YET);
    const [text, mood] = SAYS[at]!;
    if (at === 0) act(BOOP);
    react(mood, 1250, text);
  };
  useEffect(() => {
    if (!cue || !antic) return;
    let gone = false;
    later(() => (gone ? null : perform(antic, true)), LANDED);
    return () => {
      gone = true;
    };
  }, [cue]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Pressable onPress={poke} hitSlop={6} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ alignItems: "center" }}>
      <Animated.View style={style}>{children(face?.mood ?? null)}</Animated.View>
      {said ? <Words key={said.n} text={said.text} ms={said.ms} still={still} top={said.itself ? size + 15 + low : -28 - over} up={said.itself ? 0 : size * rise} right={right} /> : null}
    </Pressable>
  );
}

/** Pressed in, and back, with nothing on. */
const BOOP: Pick<Antic, "does"> = { does: [[90, { wide: 1.14, tall: 0.82 }]] };

/** What it said, in a little bubble that floats up and away. */
function Words({ text, ms, still, top, up, right }: { text: string; ms: number; still: boolean; /** Where they start, and how far up they float. */ top: number; up: number; right?: boolean }) {
  const t = useRef(new Animated.Value(0)).current;
  const seen = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const out = Math.min(600, ms * 0.36);
    glide(t, 1, Math.min(ms, 1250), Easing.out(Easing.quad)).start();
    Animated.sequence([glide(seen, 1, 110), Animated.delay(ms - 110 - out), glide(seen, 0, out)]).start();
  }, [t, seen, ms]);
  return (
    <View pointerEvents="none" style={[styles.words, { top, alignItems: right ? "flex-end" : "center" }, right ? { right: -2 } : null]}>
      <Animated.View style={[styles.bubble, { opacity: seen, transform: still ? [] : [{ translateY: from01(t, 0, -up) }, { scale: t.interpolate({ inputRange: [0, 0.14, 1], outputRange: [0.5, 1.08, 1] }) }] }]}>
        <Text allowFontScaling={false} numberOfLines={1} style={styles.text}>
          {text}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  words: { position: "absolute", width: 290 },
  bubble: { height: 26, borderRadius: 13, borderWidth: 1.2, borderColor: withAlpha(OO, 0.7), backgroundColor: withAlpha("#0a1424", 0.94), paddingHorizontal: 11, justifyContent: "center" },
  text: { color: OO, fontSize: 14.5, lineHeight: 19, fontWeight: "800" },
});
