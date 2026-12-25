import { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { withAlpha } from "../../lib/glass";
import { LOST, MAX_TEXT, N, WON } from "./look";
import { from01, glide, useArrive } from "./motion";

/** What the dials of Time Warp and Ballpark share: a ruler sliding under a needle, with a lit stretch around it for how near counts. */

/**
 * Where a dial is, for a finger to move and for it to glide by itself: `v` is what everything on it is
 * drawn from, `at` the place it's at now, and `onPlace` is told each new one. It's on the phone's
 * animation thread from the start, so a first drag is as smooth as any. The phone also tells of places
 * a little late: while a finger is moving it those are passed over, or it would tick twice at a mark.
 */
export function useDial(first: number, onPlace: (place: number) => void) {
  const v = useRef(new Animated.Value(first)).current;
  const at = useRef(first);
  const held = useRef(false);
  const tell = useRef(onPlace);
  tell.current = onPlace;
  useEffect(() => {
    const id = v.addListener(({ value }) => {
      if (held.current) return;
      at.current = value;
      tell.current(value);
    });
    glide(v, at.current, 1).start();
    return () => v.removeListener(id);
  }, [v]);
  return {
    v,
    at,
    /** Moves it under a finger; `letGo` when the finger lifts. */
    drag: (place: number) => {
      held.current = true;
      at.current = place;
      v.setValue(place);
      tell.current(place);
    },
    letGo: () => void (held.current = false),
  };
}

/** How tall a ruler is, and where its needle and its lit stretch are (points). */
export const RULER = { height: 74, needle: 14, lit: 16 } as const;

/** How big the arrows at a ruler's ends are, and how far from its edges (points). */
export const NUDGE = { size: 40, edge: 10 } as const;

/** One step back or forward, at a ruler's ends. */
export function Nudge({ side, label, onPress }: { side: "left" | "right"; label: string; onPress(): void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={8} style={({ pressed }) => [styles.nudge, side === "left" ? { left: NUDGE.edge } : { right: NUDGE.edge }, { opacity: pressed ? 0.55 : 1 }]}>
      <Text allowFontScaling={false} style={styles.nudgeMark}>
        {side === "left" ? "‹" : "›"}
      </Text>
    </Pressable>
  );
}

/** How far off you were, and whether that counts, once the dial has run on to the answer. */
export function Verdict({ text, good, still }: { text: string; good: boolean; still: boolean }) {
  const come = useArrive(still, 120, 260);
  return (
    <Animated.View accessibilityLiveRegion="polite" style={[styles.pill, { borderColor: withAlpha(good ? WON : LOST, 0.7), opacity: come, transform: [{ translateY: from01(come, 10, 0) }] }]}>
      <Text maxFontSizeMultiplier={1.15} style={[styles.verdict, { color: good ? "#fff1b8" : "#e4d5ff" }]}>
        {text}
      </Text>
    </Animated.View>
  );
}

/** The stretch that counts as a hit, `half` points either side of the needle. */
export function Lit({ half, tint }: { half: number; tint: string }) {
  return <View style={[styles.lit, { width: half * 2, borderColor: withAlpha(tint, 0.75), backgroundColor: withAlpha(tint, 0.2) }]} />;
}

/** The needle, in the middle of a ruler `width` points wide. */
export function Needle({ width }: { width: number }) {
  return <View style={{ position: "absolute", left: width / 2 - 1.5, top: RULER.needle, width: 3, height: 34, borderRadius: 1.5, backgroundColor: "#ffffff", boxShadow: "0px 0px 10px rgba(255, 255, 255, 0.85)" }} />;
}

/** The faint band a ruler lies on. */
export function Band() {
  return <View style={[StyleSheet.absoluteFill, { top: RULER.lit, backgroundImage: `linear-gradient(90deg, ${withAlpha(N.accent, 0)} 0%, ${withAlpha(N.accent, 0.13)} 50%, ${withAlpha(N.accent, 0)} 100%)` }]} />;
}

/** What a dial asks, on its glass at the top: big enough to read at arm's length. */
export const askStyles = StyleSheet.create({
  kicker: { fontSize: 11, marginBottom: 6 },
  say: { flex: 1, color: "#ffffff", fontSize: 20, lineHeight: 25.5, fontWeight: "800" },
  hint: { position: "absolute", textAlign: "center", color: N.text2, fontSize: 15, fontWeight: "600" },
});
export const HINT_TEXT = Math.min(1.15, MAX_TEXT);

const styles = StyleSheet.create({
  pill: { marginTop: 8, borderRadius: 18, borderWidth: 1.4, paddingHorizontal: 16, paddingVertical: 5, backgroundColor: withAlpha("#0b1220", 0.88) },
  verdict: { textAlign: "center", fontSize: 17, lineHeight: 24, fontWeight: "800" },
  lit: { position: "absolute", left: 0, top: RULER.lit, height: 34, borderRadius: 9, borderWidth: 1.4 },
  nudge: { position: "absolute", top: 18, width: NUDGE.size, height: NUDGE.size, borderRadius: NUDGE.size / 2, alignItems: "center", justifyContent: "center", borderWidth: 1.2, borderColor: withAlpha(N.accent, 0.6), backgroundColor: withAlpha("#0b1220", 0.85) },
  nudgeMark: { color: N.accent, fontSize: 25, lineHeight: 28, fontWeight: "700", marginTop: -2 },
});
