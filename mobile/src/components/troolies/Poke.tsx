import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { withAlpha } from "../../lib/glass";
import type { LookId } from "../../lib/troolies/looks";
import { feel } from "./feel";
import { OO } from "./look";
import { from01, glide, useLater } from "./motion";
import { upOf, useWorn, type OoMood } from "./Oo";

/** What Oo says when it's poked, one after another, and how it takes it. */
const SAYS: readonly [string, OoMood][] = [
  ["Boop.", "wow"],
  ["Hey!", "oops"],
  ["That tickles.", "wink"],
  ["I’m working here.", "calm"],
  ["Okay, now I’m dizzy.", "dizzy"],
  ["You do know there’s a question?", "oops"],
  ["Fine. Once more.", "wink"],
];

/** When Oo speaks up by itself, and how long that stays (ms): there's the stamp and the punch line to read first. */
const PIPE = { up: 900, stays: 8000 };

/** Oo can be poked, anywhere it is: it jumps, winks or gets dizzy, and says something. `children` draws it in the mood it's in (null: its own). `say`: something it has to say by itself, soon after it's there; that comes up under it. */
export function Poke({ still, size, right, wear, say, low = 0, children }: { still: boolean; /** Oo's eyes' height. */ size: number; /** It's at the screen's right edge: its words end there too. */ right?: boolean; /** What it has on, if that isn't what it's wearing everywhere: its words start over it. */ wear?: LookId | null; say?: string; /** How much lower that comes up, clear of the words beside it. */ low?: number; children: (mood: OoMood | null) => ReactNode }) {
  const worn = useWorn();
  // (On the answer card there's the score right above it: over a tall look they start a little lower.)
  const over = Math.max(0, upOf(wear === undefined ? worn : wear) * size - (right ? 14 : 0));
  const later = useLater();
  const n = useRef(0);
  const [said, setSaid] = useState<{ n: number; text: string; mood: OoMood | null; ms: number } | null>(null);
  useEffect(() => {
    if (!say) return;
    return later(() => {
      const mine = ++n.current;
      setSaid({ n: mine, text: say, mood: null, ms: PIPE.stays });
      later(() => setSaid((s) => (s?.n === mine ? null : s)), PIPE.stays);
    }, PIPE.up);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const poke = () => {
    const [text, mood] = SAYS[n.current % SAYS.length]!;
    const mine = ++n.current;
    feel.tap();
    setSaid({ n: mine, text, mood, ms: 1250 });
    later(() => setSaid((s) => (s?.n === mine ? null : s)), mood === "dizzy" ? 1900 : 1300);
  };
  return (
    <Pressable onPress={poke} hitSlop={6} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ alignItems: "center" }}>
      {children(said?.mood ?? null)}
      {said ? <Words key={said.n} text={said.text} ms={said.ms} still={still} top={said.mood ? -28 - over : size + 15 + low} up={said.mood ? size * 0.5 : 0} right={right} /> : null}
    </Pressable>
  );
}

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
