import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { mix, withAlpha } from "../../lib/glass";
import type { PlanetId } from "../../lib/troolies/days";
import { lineSize } from "../../lib/troolies/layout";
import { nextOf } from "../../lib/troolies/lines";
import { useListening } from "./Act";
import { feel } from "./feel";
import { N, OO, OO_INK } from "./look";
import { from01, glide, useArrive } from "./motion";

/** When Oo offers to help, how long it thinks once it's asked, how long after its words a bluff gives itself away, for how long its eyes are off, and how long until the next time (ms). */
export const WHISPER = { offer: 1100, thinks: 620, tell: 640, awayMs: 560, again: [2600, 3300, 2300] };
/** How tall its bubble is, and the room there is for its words at Oo's left on the narrowest iPhone (points). */
export const WHISPER_H = 46;
const TIGHT_ROOM = 94;

/** A tip of Oo's: whether it says that the claim is troo, whether it's having you on, and what it swears by where that says which day it is. */
export interface Told {
  troo: boolean;
  bluff: boolean;
  oath: string | null;
}

/** What Oo swears by where there's more to it, on its day or on a free flight there: on Mars it can't lie, and on Venus it does nothing else. Anywhere else, whatever comes to mind. */
export const oathOn = (planet: PlanetId | null, free: boolean): string | null => (planet === "mars" ? `I can’t lie ${free ? "here" : "today"}.` : planet === "venus" ? `Would I lie? ${free ? "Here" : "Today"}?` : null);

/** What Oo says about a tip once the claim is answered: whether it was a bluff, and whether you got it right. Another line each time, so it's asked for once. */
export function oosWord(tip: Told, ok: boolean, planet: PlanetId | null = null): string {
  if (tip.bluff && planet === "venus") return ok ? "You’re onto me." : "On this planet? I only lie.";
  return nextOf(tip.bluff ? (ok ? "called" : "bluffed") : ok ? "honest" : "ignored");
}

/**
 * Oo's eyes while it whispers, to be added to where it's looking anyway. An honest tip is told looking
 * straight at you. A bluff can't hold your eye: now and then they dart over to the portal where the truth
 * is (`truth`: -1 LIE, 1 TROO). With Reduce Motion they just stay there.
 */
export function useShifty({ on, bluff, truth, still }: { on: boolean; bluff: boolean; truth: -1 | 1; still: boolean }) {
  const dart = useRef(new Animated.Value(0)).current;
  const level = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    glide(level, on ? 1 : 0, still ? 1 : 220).start();
    if (!on || !bluff) {
      glide(dart, 0, still ? 1 : 120).start();
      return;
    }
    if (still) {
      dart.setValue(truth);
      return;
    }
    let n = 0;
    let timer: ReturnType<typeof setTimeout>;
    const away = () => {
      Animated.sequence([glide(dart, truth, 100), Animated.delay(WHISPER.awayMs), glide(dart, 0, 130)]).start();
      timer = setTimeout(away, WHISPER.again[n++ % WHISPER.again.length]!);
    };
    timer = setTimeout(away, WHISPER.tell);
    return () => clearTimeout(timer);
  }, [on, bluff, truth, still, dart, level]);
  return useMemo(() => ({ x: dart, y: Animated.add(from01(level, 0, -0.45), dart.interpolate({ inputRange: [-1, 0, 1], outputRange: [-0.8, 0, -0.8] })) }), [dart, level]);
}

/** Where Oo's bubble ends and starts, in the box it's in. */
interface At {
  right: number;
  top: number;
}

/** `tight`: on the narrowest iPhone, where its words are a little smaller to stay on the screen. */
interface Shown {
  tight: boolean;
  still: boolean;
}

/** Something Oo says, in a little speech bubble at its left: two short lines, the second quieter. `faint`: it isn't pressing. `loud`: it's in your way, so it's nothing like its everyday bubble: dark letters on Oo's own color, as large as this much room takes (points). `room`: as much as its everyday words may take, where they're longer than usual. */
function Speech({ still, tight, says, under, after = 0, faint = false, loud, room = tight ? TIGHT_ROOM : undefined }: Shown & { says: string; under: string; after?: number; faint?: boolean; loud?: number; room?: number }) {
  const come = useArrive(still, after, 420, true);
  const edge = loud ? mix(OO, "#ffffff", 0.45) : withAlpha(OO, faint ? 0.55 : 0.9);
  const fill = loud ? { backgroundColor: OO } : null;
  return (
    <Animated.View
      style={[styles.speech, { opacity: come.interpolate({ inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: "clamp" }), transform: [{ translateX: from01(come, 46, 0) }, { translateY: from01(come, 14, 0) }, { scale: from01(come, 0.4, 1) }] }]}
    >
      <View style={[styles.tail, { borderColor: edge }, fill]} />
      <View style={[styles.bubble, { borderColor: edge }, fill, faint ? null : styles.lit, tight ? { paddingHorizontal: 8 } : null]}>
        <Text allowFontScaling={false} numberOfLines={1} style={[styles.says, loud ? { color: OO_INK, fontWeight: "900", fontSize: lineSize(says, loud, 18, 11.5), lineHeight: 22 } : room ? { fontSize: lineSize(says, room, 14.5, 10.5) } : null]}>
          {says}
        </Text>
        <Text allowFontScaling={false} numberOfLines={1} style={[styles.under, tight ? { fontSize: 11 } : null, loud ? { color: OO_INK, fontWeight: "700" } : null]}>
          {under}
        </Text>
      </View>
    </Animated.View>
  );
}

/** Oo offering to help with a Troo or Lie: tap it and it whispers. (Oo itself is for poking.) `asked`: it's thinking. `star`: there's a gold star in hand, which can't go on an answer that Oo helped with. `honest`: it can't lie, and says so (`room`: how much there is at its left for the words, points). */
export function AskMe({ at, asked, star, honest, room, onAsk, ...shown }: Shown & { at: At; asked: boolean; star: boolean; honest: boolean; room: number; onAsk(): void }) {
  // (Not before it can be seen: a tap that asks can't be taken back.)
  const seen = useListening(WHISPER.offer);
  return (
    <Pressable onPress={onAsk} disabled={asked || !seen} hitSlop={8} accessibilityRole="button" accessibilityLabel="Ask Oo" accessibilityHint={`Oo whispers which one it is, for half the points${star ? ", and your gold star can't go on this one" : ""}. ${honest ? "It can't lie" : "It may be bluffing"}`} style={[styles.at, at]}>
      <Speech {...shown} after={asked ? 0 : WHISPER.offer} says={asked ? "Hmm…" : honest ? "Can’t lie. Ask me." : "Ask me"} under={asked ? "Let me think." : star ? (shown.tight ? "½ points, no star" : "Half points, no star") : "Half the points"} faint={!asked} room={honest ? room : undefined} />
    </Pressable>
  );
}

/** The very first time: who this is. */
export const Hello = ({ at, ...shown }: Shown & { at: At }) => (
  <View pointerEvents="none" style={[styles.at, at]}>
    <Speech {...shown} after={WHISPER.offer} says="Hi. I’m Oo." under="I’ll be watching." faint />
  </View>
);

/** What Oo whispers, once it has been asked. */
export function Whisper({ at, tip, ...shown }: Shown & { at: At; tip: Told }) {
  const [oath] = useState(() => tip.oath ?? nextOf("oath"));
  useEffect(() => {
    feel.hop();
    // What eyes can tell, said in words.
    if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibility(`Oo whispers: psst, it's ${tip.troo ? "troo" : "a lie"}. ${tip.bluff ? "It looks away as it says so." : "It looks you in the eye."}`);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View pointerEvents="none" style={[styles.at, at]}>
      <Speech {...shown} says={`Psst. It’s ${tip.troo ? "troo" : "a lie"}.`} under={oath} />
    </View>
  );
}

/** "You sure?", as Oo stops your answer (`said`) at the portal: it looks you in the eye, whether you're right or not. `star`: there's a gold star on it. `room`: how much there is at Oo's left for its words (points). */
export function Sure({ at, said, star, room, ...shown }: Shown & { at: At; said: "LIE" | "TROO"; star: boolean; room: number }) {
  const [asks] = useState(() => nextOf(star ? "doubtStar" : "doubt"));
  useEffect(() => {
    if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibility(`Oo asks: ${asks} You said ${said.toLowerCase()}. Answer again.${star ? " Your star stays on." : ""}`);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View pointerEvents="none" style={[styles.at, at]}>
      <Speech {...shown} says={asks} under={`You said ${said}.`} loud={room} />
    </View>
  );
}

const styles = StyleSheet.create({
  at: { position: "absolute", zIndex: 3 },
  speech: { height: WHISPER_H },
  bubble: { height: WHISPER_H, borderRadius: 15, borderWidth: 1.4, backgroundColor: "#0a1826", paddingHorizontal: 11, justifyContent: "center", alignItems: "center", boxShadow: `0px 3px 8px ${withAlpha("#000000", 0.5)}` },
  lit: { boxShadow: `0px 0px 14px ${withAlpha(OO, 0.35)}, 0px 3px 8px ${withAlpha("#000000", 0.5)}` },
  tail: { position: "absolute", right: -5, bottom: 11, width: 12, height: 12, borderRadius: 2.5, borderWidth: 1.4, backgroundColor: "#0a1826", transform: [{ rotate: "45deg" }] },
  says: { color: "#ffffff", fontSize: 14.5, lineHeight: 19, fontWeight: "800" },
  under: { color: N.text2, fontSize: 12, lineHeight: 15.5, fontWeight: "600" },
});
