import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { feel } from "./feel";
import { OO, glowText } from "./look";
import { from01, glide, useLater } from "./motion";
import type { OoMood } from "./Oo";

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
export function Poke({ still, size, right, children }: { still: boolean; /** Oo's eyes' height. */ size: number; /** It's at the screen's right edge: its words end there too. */ right?: boolean; children: (mood: OoMood | null) => ReactNode }) {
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
      {said ? <Words key={said.n} text={said.text} still={still} up={size * 0.5} right={right} /> : null}
    </Pressable>
  );
}

/** What it said, floating up and away. */
function Words({ text, still, up, right }: { text: string; still: boolean; up: number; right?: boolean }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    glide(t, 1, 1250, Easing.out(Easing.quad)).start();
  }, [t]);
  return (
    <View pointerEvents="none" style={[styles.words, right ? { right: 0, alignItems: "flex-end" } : null]}>
      <Animated.View style={{ opacity: t.interpolate({ inputRange: [0, 0.12, 0.72, 1], outputRange: [0, 1, 1, 0] }), transform: still ? [] : [{ translateY: from01(t, 0, -up) }, { scale: t.interpolate({ inputRange: [0, 0.14, 1], outputRange: [0.5, 1.08, 1] }) }] }}>
        <Text allowFontScaling={false} numberOfLines={1} style={[styles.text, glowText("#000000", 6, 0.9, { down: 1 })]}>
          {text}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  words: { position: "absolute", top: -20, width: 260, alignItems: "center" },
  text: { color: OO, fontSize: 15, lineHeight: 20, fontWeight: "800" },
});
