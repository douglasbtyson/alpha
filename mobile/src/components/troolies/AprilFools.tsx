import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { inTwo, LIGHTER, type Layout } from "../../lib/troolies/layout";
import { FOOLS, OWNED_UP, foolsSay } from "../../lib/troolies/special";
import { BigType } from "./BigType";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { useMoveOn } from "./hand";
import { GOLD, LOST, MAX_TEXT, N, SPHERE_COLORS, burnt, numerals, sciFi, useGrown } from "./look";
import { from01, useArrive, useLater } from "./motion";
import { Down, Pilot, landingAt } from "./Pilot";

const tell = (text: string) => {
  if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
};

/**
 * April 1: the day's flight comes down in a crash with nothing right at all, and then the game owns up,
 * and the real landing follows (`onDone`). It looks like the landing it stands in for, to the point. A tap
 * moves it along.
 */
export function AprilFools({ l, still, stops, onDone }: { l: Layout; still: boolean; stops: number; onDone(): void }) {
  const loaded = useSciFi();
  const later = useLater();
  const moveOn = useMoveOn();
  const [owned, setOwned] = useState(false);
  const over = useRef(false);
  const done = () => {
    if (over.current) return;
    over.current = true;
    onDone();
  };
  const own = () => {
    setOwned(true);
    feel.win();
    tell(`April Fools! ${OWNED_UP}`);
    moveOn(done, FOOLS.ownMs);
  };
  const ownUp = useRef(false);
  const on = () => {
    if (ownUp.current) return done();
    ownUp.current = true;
    own();
  };
  useEffect(() => {
    later(() => feel.wrong(), still ? 0 : 260);
    tell(foolsSay(stops));
    later(() => (ownUp.current ? undefined : on()), FOOLS.readMs);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const { headY, pilot, orb, wide } = landingAt(l);
  const says = inTwo(owned ? OWNED_UP : foolsSay(stops), wide, 17 * LIGHTER * useGrown());
  const line = useArrive(still, 0, 300);
  return (
    <Pressable onPress={on} accessibilityRole="button" accessibilityLabel={owned ? `April Fools! ${OWNED_UP}` : foolsSay(stops)} style={[StyleSheet.absoluteFill, { paddingTop: headY, paddingLeft: l.left + 24, paddingRight: l.w - l.left - 24 - wide }]}>
      <View style={{ alignItems: "center" }}>
        <View pointerEvents="none" style={{ position: "absolute", top: 5 - pilot.eye, left: 0, right: 0 }}>
          <Pilot key={owned ? "own" : "crash"} how={owned ? "landed" : "crashed"} {...pilot} cheer={owned} still={still} />
        </View>
        <Down key={owned ? "fools" : "crash"} crashed={!owned} still={still}>
          <BigType text={owned ? "APRIL FOOLS" : "CRASH-LANDED"} size={l.small ? 27 : 30} color={owned ? GOLD : LOST} />
        </Down>
        {still ? null : <Burst key={owned ? "sparks" : "dust"} x={wide / 2} y={34} reach={150} color={owned ? GOLD : "#94a3b8"} count={24} rings={1} still={still} seed={9} ms={1300} />}
        <Animated.View style={{ opacity: from01(line, 0, 1) }}>
          <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.says}>
            {says}
          </Text>
        </Animated.View>
        <View style={{ flexDirection: "row", gap: 26, marginTop: l.small ? 14 : 20, opacity: owned ? 0 : 1 }}>
          {SPHERE_COLORS.map((color) => (
            <View key={color} style={burnt(color, orb)} />
          ))}
        </View>
        <Text allowFontScaling={false} style={[sciFi(loaded, 1), { color: "#ffffff", fontSize: l.small ? 42 : 52, lineHeight: l.small ? 52 : 64, opacity: owned ? 0 : 1 }]}>
          {numerals(0, loaded)}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  says: { color: N.text, fontSize: 17, lineHeight: 23, fontWeight: "600", textAlign: "center", marginTop: 14 },
});
