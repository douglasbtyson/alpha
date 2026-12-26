import { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { withAlpha } from "../../lib/glass";
import { HELD, carriedOn, goneAfter, heldMs } from "../../lib/troolies/dial";
import { wordWidth, type Layout } from "../../lib/troolies/layout";
import { BigType } from "./BigType";
import { LOST, MAX_TEXT, N, WON, sciFi } from "./look";
import { from01, glide, useArrive } from "./motion";

/** What the dials of Time Warp and Ballpark share: a ruler sliding under a needle, with a lit stretch around it for how near counts, and two shots, with only which way it is called out after a first one that's out. */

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
  /** While an arrow is held down: which way it runs, since when, and how long the whole dial is. */
  const ran = useRef<{ by: 1 | -1; since: number; long: number } | null>(null);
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
    /** An arrow held down: it runs on by itself toward `end`, at a walk and then faster, on a dial `long` from end to end. */
    runOn: (by: 1 | -1, end: number, long: number) => {
      const left = Math.abs(end - at.current);
      const ms = heldMs(left, long);
      ran.current = { by, since: Date.now(), long };
      glide(v, end, ms, (p) => (left ? goneAfter(p * ms, long) / left : p)).start();
    },
    /** The finger lifts off the arrow: where the dial comes to rest, a little further on. */
    restAt: () => {
      const r = ran.current;
      ran.current = null;
      return r ? at.current + r.by * carriedOn(Date.now() - r.since, r.long) : at.current;
    },
  };
}

/** How tall a ruler is, and where its needle and its lit stretch are (points). */
export const RULER = { height: 74, needle: 14, lit: 16 } as const;

/** How big the arrows at a ruler's ends are, and how far from its edges (points). */
export const NUDGE = { size: 40, edge: 10 } as const;

/** One step back or forward, at a ruler's ends; held down, the dial runs on that way (`onHold`) until the finger lifts (`onRest`). */
export function Nudge({ side, label, onPress, onHold, onRest }: { side: "left" | "right"; label: string; onPress(): void; onHold(): void; onRest(): void }) {
  const held = useRef(false);
  return (
    <Pressable
      onPress={onPress}
      delayLongPress={HELD.after}
      onLongPress={() => {
        held.current = true;
        onHold();
      }}
      onPressOut={() => {
        if (held.current) onRest();
        held.current = false;
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [styles.nudge, side === "left" ? { left: NUDGE.edge } : { right: NUDGE.edge }, { opacity: pressed ? 0.55 : 1 }]}
    >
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

/** How long a call stays (ms), and LOCK IN waits: it's over the year, or the swarm. */
export const callMs = (still: boolean): number => (still ? 1750 : 1250);

/** HIGHER! or LOWER!, LATER! or EARLIER!, coming down around `y` after a first shot that's out, with a few words under it. */
export function Called({ word, line, l, y, color, still }: { word: string; line: string; l: Layout; y: number; color: string; still: boolean }) {
  const come = useArrive(still, 0, 0, true);
  const go = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    glide(go, 0, 260, Easing.in(Easing.quad), callMs(still) - 260).start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const size = Math.min(l.small ? 44 : 56, (l.cw - 30) / wordWidth(word));
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: y - size * 0.95, alignItems: "center", opacity: Animated.multiply(come.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: "clamp" }), go), transform: [{ scale: from01(come, 2.2, 1, true) }, { rotate: "-4deg" }] }}>
      <BigType text={word} size={size} color={color} silent />
      <View style={[styles.line, { borderColor: withAlpha(color, 0.6) }]}>
        <Text maxFontSizeMultiplier={1.15} style={styles.lineText}>
          {line}
        </Text>
      </View>
    </Animated.View>
  );
}

/** The mark of a shot on a ruler, `x` points along it: the one that settles it, or a first one that was out. */
export function Flag({ x, color, text }: { x: number; color: string; text: string }) {
  const loaded = useSciFi();
  return (
    <View style={{ position: "absolute", left: x - 40, top: 0, width: 80, alignItems: "center" }}>
      <Text allowFontScaling={false} style={[sciFi(loaded, 0.6), { color, fontSize: 11 }]}>
        {text}
      </Text>
      <View style={{ width: 2, height: 30, borderRadius: 1, backgroundColor: color, marginTop: 3 }} />
    </View>
  );
}

/** What a first shot ruled out, in the dark: all of a ruler `long` points long up to `x`, or from there on, and past the end of it. */
export function Shut({ x, before, long, width }: { x: number; before: boolean; long: number; width: number }) {
  return <View style={[styles.shut, before ? { left: -width, width: width + x } : { left: x, width: long - x + width }]} />;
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
  hint: { position: "absolute", textAlign: "center", color: N.text2, fontSize: 15, fontWeight: "600" },
});
export const HINT_TEXT = Math.min(1.15, MAX_TEXT);
/** The question's letters, and the room it has beside its emoji. */
export const askedIn = (l: Layout) => (l.small ? { room: l.cw - 38 - 28 - 12 - 30 * 1.27, size: 18, lead: 23 } : { room: l.cw - 38 - 34 - 12 - 36 * 1.27, size: 20, lead: 25.5 });

const styles = StyleSheet.create({
  pill: { marginTop: 8, borderRadius: 18, borderWidth: 1.4, paddingHorizontal: 16, paddingVertical: 5, backgroundColor: withAlpha("#0b1220", 0.88) },
  verdict: { textAlign: "center", fontSize: 17, lineHeight: 24, fontWeight: "800" },
  lit: { position: "absolute", left: 0, top: RULER.lit, height: 34, borderRadius: 9, borderWidth: 1.4 },
  line: { marginTop: 4, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 4, backgroundColor: withAlpha("#0b1220", 0.86), borderWidth: 1.2 },
  lineText: { color: "#ffffff", fontSize: 16, fontWeight: "800" },
  shut: { position: "absolute", top: RULER.lit, height: 34, backgroundColor: withAlpha("#050914", 0.78), borderRadius: 6 },
  nudge: { position: "absolute", top: 18, width: NUDGE.size, height: NUDGE.size, borderRadius: NUDGE.size / 2, alignItems: "center", justifyContent: "center", borderWidth: 1.2, borderColor: withAlpha(N.accent, 0.6), backgroundColor: withAlpha("#0b1220", 0.85) },
  nudgeMark: { color: N.accent, fontSize: 25, lineHeight: 28, fontWeight: "700", marginTop: -2 },
});
