import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Pressable, StyleSheet, Text, View, type HostInstance, type StyleProp, type ViewStyle } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { useSettings } from "../../lib/settings";
import { seeded } from "../../lib/stars";
import { useColors } from "../../lib/theme";
import { cameFrom, cardGrew, openTroolies } from "../../lib/troolies/panel";
import { streakNow } from "../../lib/troolies/progress";
import { lastSnag, onSnag } from "../../lib/troolies/snag";
import { useProgress } from "../../lib/troolies/store";
import { useToday } from "../../lib/troolies/useToday";
import { weekToTell } from "../../lib/troolies/week";
import { commas } from "../../lib/troolies/share";
import { feel } from "./feel";
import { GOLD, MAX_TEXT, N, SPHERE_COLORS, ball, sciFi } from "./look";
import { upOf, useWorn } from "./Oo";
import { Title, ooDown, titleWidth } from "./Title";

/** How thick the card is, and the line around it. */
const THICK = 7;
const EDGE = 1.5;

const STARS = (() => {
  const rand = seeded(23);
  return Array.from({ length: 34 }, () => ({ x: rand(), y: rand(), size: 1 + rand() * 1.4, alpha: 0.35 + rand() * 0.6 }));
})();

/**
 * The way into Troolies, at the bottom of Settings (the owner asked for this in December 2026: "for
 * now"): a window onto the game's night sky, with its name in raised lettering, Oo's eyes following
 * you, and the three spheres. A tap anywhere on it flies you in.
 */
export function TrooliesCard({ style }: { style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const loaded = useSciFi();
  const { reduceMotion } = useSettings();
  const progress = useProgress();
  const [w, setW] = useState(0);
  const card = useRef<HostInstance>(null);
  const today = useToday();
  const done = progress.days[today];
  const streak = streakNow(progress, today);
  const week = useMemo(() => weekToTell(progress, today) !== null, [progress, today]);
  // It closed by itself because something in it failed: that, and what to pass on (lib/troolies/snag.ts).
  const snag = useSyncExternalStore(onSnag, lastSnag, lastSnag);
  const line = snag ? "Something broke. Your stars didn’t." : week ? "Your week is in!" : done ? `Flown today: ${commas(done.score)} points` : streak ? `Day ${streak + 1} of your streak is ready` : "The truth is weirder.";
  const size = w ? Math.min(46, (w - 36) / (titleWidth(100) / 100)) : 0;
  // Room over Oo for its hat.
  const over = Math.max(20, 9 + upOf(useWorn()) * size * 0.94 - ooDown(size));
  const was = useRef(over);
  useEffect(() => {
    if (over !== was.current) cardGrew(over - was.current);
    was.current = over;
  }, [over]);
  const stars = useMemo(() => STARS.map((s, i) => <View key={i} style={{ position: "absolute", left: `${s.x * 100}%`, top: `${s.y * 100}%`, width: s.size, height: s.size, borderRadius: 2, backgroundColor: withAlpha("#ffffff", s.alpha) }} />), []);
  return (
    <View style={style}>
      <Pressable
        onPress={() => {
          feel.hop();
          openTroolies();
          // Where it is, for the way back into it.
          card.current?.measureInWindow((x, y, cw, ch) => cameFrom({ card: { x, y, w: cw, h: ch - THICK }, name: { y: y + EDGE + over, size } }));
        }}
        accessibilityRole="button"
        accessibilityLabel={`Play Troolies, a game about what's true. ${line}`}
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
      >
        {({ pressed }) => (
          <View ref={card} collapsable={false} style={styles.wrap}>
            {/* Its thickness, showing under it. */}
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.face, { top: THICK, backgroundColor: mix(N.accent, "#000000", 0.66), borderWidth: 1, borderColor: withAlpha(mix(N.accent, "#000000", 0.3), 0.9) }]} />
            <View style={[styles.face, styles.sky, { paddingTop: over, transform: [{ translateY: pressed ? 5 : 0 }] }]}>
              {stars}
              {size ? <Title size={size} still={reduceMotion} arrive={false} /> : <View style={{ height: 60 }} />}
              <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.line, week && !snag ? { color: GOLD } : null]}>
                {line}
              </Text>
              <View style={styles.play}>
                <View style={ball(SPHERE_COLORS[0], 13, 0.5)} />
                <View style={ball(SPHERE_COLORS[1], 13, 0.5)} />
                <View style={ball(SPHERE_COLORS[2], 13, 0.5)} />
                <Text allowFontScaling={false} style={[sciFi(loaded, 2), styles.word]}>
                  {done ? "PLAY MORE" : "PLAY"} ›
                </Text>
              </View>
            </View>
          </View>
        )}
      </Pressable>
      {snag ? (
        <Text selectable style={[styles.snag, { color: c.text2 }]}>
          To get it fixed, send Claude this: “{snag}”
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingBottom: THICK },
  face: { borderRadius: 18 },
  sky: {
    overflow: "hidden",
    alignItems: "center",
    paddingBottom: 16,
    borderWidth: EDGE,
    borderColor: withAlpha(N.accent, 0.9),
    backgroundColor: "#060a15",
    backgroundImage: `radial-gradient(circle at 12% 0%, ${withAlpha("#1d4ed8", 0.65)} 0%, ${withAlpha("#1d4ed8", 0)} 62%), radial-gradient(circle at 96% 100%, ${withAlpha("#7c3aed", 0.55)} 0%, ${withAlpha("#7c3aed", 0)} 60%)`,
    boxShadow: `0px 0px 20px ${withAlpha(N.accent, 0.38)}`,
  },
  snag: { fontSize: 14, lineHeight: 20, marginTop: 10 },
  line: { color: N.text2, fontSize: 16, fontWeight: "600", marginTop: 14, paddingHorizontal: 14, textAlign: "center" },
  play: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14 },
  word: { color: N.accent, fontSize: 15.5, marginLeft: 6 },
});
