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

/** Oo can be poked, anywhere it is: it jumps, winks or gets dizzy, and says something. `children` draws it in the mood it's in (null: its own). */
export function Poke({ still, size, right, wear, children }: { still: boolean; /** Oo's eyes' height. */ size: number; /** It's at the screen's right edge: its words end there too. */ right?: boolean; /** What it has on, if that isn't what it's wearing everywhere: its words start over it. */ wear?: LookId | null; children: (mood: OoMood | null) => ReactNode }) {
  const worn = useWorn();
  // (On the answer card there's the score right above it: over a tall look they start a little lower.)
  const over = Math.max(0, upOf(wear === undefined ? worn : wear) * size - (right ? 14 : 0));
  const later = useLater();
  const n = useRef(0);
  const [said, setSaid] = useState<{ n: number; text: string; mood: OoMood } | null>(null);
  const poke = () => {
    const [text, mood] = SAYS[n.current % SAYS.length]!;
    const mine = ++n.current;
    feel.tap();
    setSaid({ n: mine, text, mood });
    later(() => setSaid((s) => (s?.n === mine ? null : s)), mood === "dizzy" ? 1900 : 1300);
  };
  return (
    <Pressable onPress={poke} hitSlop={6} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ alignItems: "center" }}>
      {children(said?.mood ?? null)}
      {said ? <Words key={said.n} text={said.text} still={still} over={over} up={size * 0.5} right={right} /> : null}
    </Pressable>
  );
}

/** What it said, in a little bubble that floats up and away. */
function Words({ text, still, over, up, right }: { text: string; still: boolean; /** Where they start, over its eyes, and how far up they float. */ over: number; up: number; right?: boolean }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    glide(t, 1, 1250, Easing.out(Easing.quad)).start();
  }, [t]);
  return (
    <View pointerEvents="none" style={[styles.words, { top: -28 - over, alignItems: right ? "flex-end" : "center" }, right ? { right: -2 } : null]}>
      <Animated.View style={[styles.bubble, { opacity: t.interpolate({ inputRange: [0, 0.12, 0.72, 1], outputRange: [0, 1, 1, 0] }), transform: still ? [] : [{ translateY: from01(t, 0, -up) }, { scale: t.interpolate({ inputRange: [0, 0.14, 1], outputRange: [0.5, 1.08, 1] }) }] }]}>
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
