import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Pressable, ScrollView, Share, StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
import { mix, withAlpha } from "../../lib/glass";
import { openLink } from "../../lib/links";
import type { Layout } from "../../lib/troolies/layout";
import { fitted, lookFor, type LookId } from "../../lib/troolies/looks";
import { commas, storyText } from "../../lib/troolies/share";
import { TRICKS } from "../../lib/troolies/tricks";
import type { Story, Trick } from "../../lib/troolies/types";
import { useSciFi } from "../../lib/fonts";
import { BigType } from "./BigType";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { GlassButton, Pane } from "./Glass";
import { GOLD, LIE, MAX_TEXT, N, sciFi } from "./look";
import { bounce, from01, glide, useArrive, useLater } from "./motion";
import { NewLookPlate, TowardLook } from "./NewLooks";
import { Oo, OoDressing, ooWidth, upOf, useWorn, type OoMood } from "./Oo";

const NONE: readonly LookId[] = [];
/** When a look just earned drops onto Oo, how long until the next one, and how long Oo is amazed at it (ms). */
const DRESS = { first: 1150, apart: 2100, wowMs: 1300 };

/**
 * The true story, told once a stop is answered: a stamp comes down (TROO, LIE, or the year), Oo
 * reacts, and the glass turns over to what really happened, in a line or two, how it fools people, and
 * the page that settles it. A look the answer earned drops onto Oo's head here. "Fly on" goes to the
 * next stop.
 */
export function Reveal({
  l,
  still,
  story,
  stamp,
  ok,
  word,
  points,
  times = 1,
  said,
  struck,
  trick,
  next,
  onNext,
  extra,
}: {
  l: Layout;
  still: boolean;
  story: Story;
  stamp: { text: string; color: string };
  ok: boolean;
  /** A warm word on how it went. */
  word: string;
  points: number;
  times?: number;
  /** What was said, over the true story; crossed out when it was the lie. */
  said?: string;
  struck?: boolean;
  trick?: Trick | null;
  next: string;
  onNext(): void;
  extra?: ReactNode;
}) {
  const loaded = useSciFi();
  const later = useLater();
  const drop = useRef(new Animated.Value(0)).current;
  const thud = useRef(new Animated.Value(0)).current;
  const page = useRef<ScrollViewInstance>(null);
  const flip = useArrive(still, still ? 0 : 60, 420);
  const rest = useArrive(still, still ? 0 : 620, 520);
  useEffect(() => {
    if (still) {
      drop.setValue(1);
      return;
    }
    glide(drop, 1, 300, Easing.in(Easing.cubic), 160).start();
    later(() => {
      feel.stamp();
      thud.setValue(1);
      bounce(thud, 0, 4, 240).start();
    }, 450);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // What Oo came with, and then each look this answer earned, one after another.
  const came = useWorn();
  const won = useContext(OoDressing)?.won ?? NONE;
  const [put, setPut] = useState(0);
  const [amazed, setAmazed] = useState(false);
  const on = put ? won[put - 1]! : came;
  useEffect(() => {
    won.forEach((_id, i) =>
      later(() => {
        setPut(i + 1);
        setAmazed(true);
        feel.win();
        later(() => setAmazed(false), DRESS.wowMs);
      }, (still ? 500 : DRESS.first) + i * DRESS.apart),
    );
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const headH = l.small ? 92 : 124;
  const top = l.route + (l.small ? 10 : 18);
  const size = Math.min(l.small ? 48 : 60, (l.cw - 150) / (stamp.text.length * 0.78 + 0.4));
  const eye = l.small ? 46 : 56;
  const fit = fitted(eye, Math.max(upOf(came), ...won.map(upOf)), l.small ? 24 : 42);
  const paneTop = top + headH + (l.small ? 6 : 12);
  const mood: OoMood = amazed ? "wow" : put ? "calm" : ok ? "wink" : "oops";
  const shift = useMemo(
    () => ({
      stamp: { opacity: drop.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.6, 1] }), transform: [{ scale: drop.interpolate({ inputRange: [0, 1], outputRange: [3.4, 1] }) }, { rotate: "-3deg" }] },
      pane: { opacity: from01(flip, 0, 1), transform: [{ translateY: thud.interpolate({ inputRange: [-1, 1], outputRange: [-7, 7] }) }, { scaleX: flip.interpolate({ inputRange: [0, 1], outputRange: [0.02, 1] }) }] },
    }),
    [drop, flip, thud],
  );

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View pointerEvents="none" style={{ position: "absolute", left: l.left + 20, width: l.cw - 40, top, height: headH, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <View style={{ flexShrink: 1 }}>
          <Animated.View style={[{ alignSelf: "flex-start" }, shift.stamp]}>
            <BigType text={stamp.text} size={size} color={stamp.color} label={stamp.text === "TROO" ? "True" : stamp.text === "LIE" ? "A lie" : stamp.text} />
          </Animated.View>
          <Animated.View style={{ marginTop: 6, opacity: rest, flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: 8 }}>
            <Text maxFontSizeMultiplier={MAX_TEXT} style={{ color: N.text, fontSize: 15, fontWeight: "700" }}>
              {word}
            </Text>
            {points > 0 ? (
              <Text maxFontSizeMultiplier={MAX_TEXT} style={[sciFi(loaded, 0.6), { color: GOLD, fontSize: 14 }]}>
                +{commas(points)}
                {times > 1 ? `  ×${times}` : ""}
              </Text>
            ) : null}
          </Animated.View>
        </View>
        <Animated.View style={{ width: ooWidth(eye), height: eye, marginRight: 2, alignItems: "center", paddingTop: fit.down, transform: [{ scale: flip.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }], opacity: flip }}>
          {put ? <Burst key={put} x={ooWidth(eye) / 2} y={fit.down} reach={96} color={GOLD} count={20} rings={2} still={still} seed={put + 40} ms={1100} /> : null}
          <Oo size={fit.eye} mood={mood} still={still} wear={on} />
        </Animated.View>
      </View>
      {still ? null : <LateBurst x={l.left + 20 + size * stamp.text.length * 0.42} y={top + headH * 0.42} color={stamp.color} />}

      <Animated.View style={[{ position: "absolute", left: l.left + 18, width: l.cw - 36, top: paneTop, maxHeight: l.next.y - (top + headH) - (l.small ? 16 : 30) }, shift.pane]}>
        <Pane color={stamp.color} strong solid={0.86} pad={0} style={{ flexShrink: 1 }}>
          <ScrollView
            ref={page}
            style={{ maxHeight: l.next.y - (top + headH) - (l.small ? 18 : 32) }}
            contentContainerStyle={{ padding: l.small ? 16 : 20 }}
            indicatorStyle="white"
            // With the iPhone's larger text it can be taller than its glass: its bar shows for a moment to say so.
            onContentSizeChange={() => page.current?.flashScrollIndicators?.()}
            bounces={false}
          >
            {said ? (
              <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.said, struck ? { textDecorationLine: "line-through", textDecorationColor: withAlpha(LIE, 0.9) } : null]}>
                {said}
              </Text>
            ) : null}
            <Text maxFontSizeMultiplier={MAX_TEXT} accessibilityRole="header" style={[styles.punch, l.small ? { fontSize: 21, lineHeight: 26 } : null]}>
              {story.punch}
            </Text>
            <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.story, l.small ? { fontSize: 16, lineHeight: 22.5 } : null]}>
              {story.story}
            </Text>
            {extra}
            {trick ? (
              <View style={styles.trick}>
                <View style={styles.how}>
                  <View style={[styles.badge, { borderColor: withAlpha(N.hue.violet, 0.8), backgroundColor: withAlpha(N.hue.violet, 0.2) }]}>
                    <Text maxFontSizeMultiplier={1.15} style={[sciFi(loaded, 0.8), { color: mix(N.hue.violet, "#ffffff", 0.45), fontSize: 11 }]}>
                      {TRICKS[trick].name.toUpperCase()}
                    </Text>
                  </View>
                  <TowardLook trick={trick} caught={ok} still={still} soon={won.indexOf(lookFor(trick).id) >= put} />
                </View>
                <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.tip}>
                  {TRICKS[trick].tip}
                </Text>
              </View>
            ) : null}
            <View style={styles.foot}>
              <Pressable onPress={() => openLink(story.source.url)} accessibilityRole="link" accessibilityHint="Opens the page" hitSlop={10} style={({ pressed }) => ({ flexShrink: 1, opacity: pressed ? 0.6 : 1 })}>
                <Text maxFontSizeMultiplier={MAX_TEXT} numberOfLines={1} style={styles.link}>
                  {story.source.name} ›
                </Text>
              </Pressable>
              <Pressable onPress={() => void Share.share({ message: storyText(story) }).catch(() => {})} accessibilityRole="button" accessibilityLabel="Tell a friend this story" hitSlop={10} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
                <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.tell}>
                  Tell a friend
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </Pane>
      </Animated.View>

      {put ? <NewLookPlate key={on} id={on!} l={l} top={paneTop} still={still} /> : null}

      <Animated.View style={{ position: "absolute", left: l.left + 40, width: l.cw - 80, top: l.next.y, opacity: rest, transform: [{ translateY: from01(rest, 26, 0) }] }}>
        <GlassButton
          title={next}
          onPress={() => {
            feel.tap();
            onNext();
          }}
        />
      </Animated.View>
    </View>
  );
}

/** The dust the stamp kicks up as it lands. */
function LateBurst({ x, y, color }: { x: number; y: number; color: string }) {
  const later = useLater();
  const [go, setGo] = useState(false);
  useEffect(() => later(() => setGo(true), 445), [later]);
  return go ? <Burst x={x} y={y} reach={110} color={color} count={12} rings={1} still={false} seed={8} ms={760} /> : null;
}

const styles = StyleSheet.create({
  said: { color: N.text3, fontSize: 15, lineHeight: 20.5, marginBottom: 9 },
  punch: { color: "#ffffff", fontSize: 23.5, lineHeight: 29, fontWeight: "800" },
  story: { color: N.text, fontSize: 17, lineHeight: 24.5, marginTop: 8 },
  trick: { marginTop: 15, paddingTop: 13, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: withAlpha("#ffffff", 0.22) },
  how: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 7 },
  badge: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4 },
  tip: { color: N.text2, fontSize: 15, lineHeight: 21 },
  foot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 15, columnGap: 16 },
  link: { color: N.link, fontSize: 15, fontWeight: "600" },
  tell: { color: N.text2, fontSize: 15, fontWeight: "600" },
});
