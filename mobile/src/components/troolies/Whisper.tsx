import { useEffect, useMemo, useRef } from "react";
import { AccessibilityInfo, Animated, Platform, StyleSheet, Text, View } from "react-native";
import { withAlpha } from "../../lib/glass";
import type { PlanetId } from "../../lib/troolies/days";
import { feel } from "./feel";
import { N, OO } from "./look";
import { bounce, from01, glide } from "./motion";

/** When Oo leans in with a tip, how long after its words a bluff gives itself away, for how long its eyes are off, and how long until the next time (ms). */
export const WHISPER = { after: 1900, tell: 640, awayMs: 560, again: [2600, 3300, 2300] };
/** How tall its bubble is (points). */
export const WHISPER_H = 46;

/** A tip of Oo's: whether it says that the claim is troo, whether it's having you on, and what it swears by: on Mars it can't lie and on Venus it does nothing else, and it lets you know which day it is. */
export interface Told {
  troo: boolean;
  bluff: boolean;
  oath: string;
}

/** What Oo swears by, on a planet, on its day or on a free flight there. */
export const oathOn = (planet: PlanetId | null, free: boolean): string => (planet === "mars" ? `I can’t lie ${free ? "here" : "today"}.` : planet === "venus" ? `Would I lie? ${free ? "Here" : "Today"}?` : "Would I lie to you?");

/** What Oo says about a tip once the claim is answered: whether it was a bluff, and whether you got it right. How to tell a bluff is only ever let slip here. */
export function oosWord(tip: Told, ok: boolean, planet: PlanetId | null = null): string {
  if (tip.bluff && planet === "venus") return ok ? "You’re onto me." : "On this planet? I only lie.";
  if (tip.bluff) return ok ? "How did you know? My eyes?" : "Never trust shifty eyes.";
  return ok ? "See? I can be honest." : `I told you it was ${tip.troo ? "troo" : "a lie"}!`;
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

/** Oo's tip, in a little speech bubble at its left. `right`, `top`: where it ends and starts, in the box it's in. */
export function Whisper({ tip, right, top, still }: { tip: Told; right: number; top: number; still: boolean }) {
  const come = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    feel.hop();
    if (still) glide(come, 1, 160).start();
    else bounce(come, 1, 6, 120).start();
    // What eyes can tell, said in words.
    if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibility(`Oo whispers: psst, it's ${tip.troo ? "troo" : "a lie"}. ${tip.bluff ? "It looks away as it says so." : "It looks you in the eye."}`);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.at, { right, top, opacity: come.interpolate({ inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: "clamp" }), transform: [{ translateX: from01(come, 46, 0) }, { translateY: from01(come, 14, 0) }, { scale: from01(come, 0.4, 1) }] }]}
    >
      <View style={styles.tail} />
      <View style={styles.bubble}>
        <Text allowFontScaling={false} numberOfLines={1} style={styles.tip}>
          Psst. It’s {tip.troo ? "troo" : "a lie"}.
        </Text>
        <Text allowFontScaling={false} numberOfLines={1} style={styles.oath}>
          {tip.oath}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  at: { position: "absolute", height: WHISPER_H, zIndex: 3 },
  bubble: { height: WHISPER_H, borderRadius: 15, borderWidth: 1.4, borderColor: withAlpha(OO, 0.85), backgroundColor: "#0a1826", paddingHorizontal: 11, justifyContent: "center", alignItems: "center", boxShadow: `0px 0px 14px ${withAlpha(OO, 0.35)}, 0px 3px 8px ${withAlpha("#000000", 0.5)}` },
  tail: { position: "absolute", right: -5, bottom: 11, width: 12, height: 12, borderRadius: 2.5, borderWidth: 1.4, borderColor: withAlpha(OO, 0.85), backgroundColor: "#0a1826", transform: [{ rotate: "45deg" }] },
  tip: { color: "#ffffff", fontSize: 14.5, lineHeight: 19, fontWeight: "800" },
  oath: { color: N.text2, fontSize: 12, lineHeight: 15.5, fontWeight: "600" },
});
