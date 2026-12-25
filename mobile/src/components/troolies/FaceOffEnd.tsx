import { useRef } from "react";
import { Animated, StyleSheet, Text, View, type HostInstance, type ScrollViewInstance } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix } from "../../lib/glass";
import { across, winnerOf, type Duel } from "../../lib/troolies/faceoff";
import type { Layout } from "../../lib/troolies/layout";
import { useListening } from "./Act";
import { feel } from "./feel";
import { GlassButton } from "./Glass";
import { Close } from "./Hud";
import { N, SIDES, SIDE_NAMES, sciFi, zeros } from "./look";
import { useWantPhotos } from "./photos";
import { StoryRow } from "./StoryRow";
import { TopFade, useBringUp, useScrolled } from "./TopFade";

/** Once somebody has had enough of a Face-Off: what you slapped at, to read in peace, whichever of you has the phone now. */
export function Fought({ l, still, duel, onAgain, onHome }: { l: Layout; still: boolean; duel: Duel; onAgain(): void; onHome(): void }) {
  const loaded = useSciFi();
  const scrolled = useScrolled();
  const frame = useRef<HostInstance>(null);
  const page = useRef<ScrollViewInstance>(null);
  const bringUp = useBringUp({ frame, page, at: scrolled.at, top: l.hud.y + l.hud.h + 8, bottom: l.h - Math.max(l.bottom, 14), calm: still });
  const listening = useListening(200);
  const winner = winnerOf(duel);
  const score = winner === null || winner === undefined ? `${duel.lights[0]} ALL` : `${SIDE_NAMES[winner].toUpperCase()} WINS, ${duel.lights[winner]} TO ${duel.lights[across(winner)]}`;
  const wide = l.cw - 48;
  useWantPhotos(duel.bouts.map((b) => b.claim));
  return (
    <View ref={frame} collapsable={false} style={StyleSheet.absoluteFill} pointerEvents={listening ? "box-none" : "none"}>
      <Animated.ScrollView ref={page} style={StyleSheet.absoluteFill} onScroll={scrolled.onScroll} scrollEventThrottle={scrolled.scrollEventThrottle} contentContainerStyle={{ paddingTop: l.hud.y + l.hud.h + 16, paddingBottom: Math.max(l.bottom, 14) + 26, paddingLeft: l.left + 24, width: l.left + 24 + wide }} showsVerticalScrollIndicator={false}>
        <Text allowFontScaling={false} accessibilityRole="header" style={[sciFi(loaded, 1.2), { color: winner === null || winner === undefined ? "#ffffff" : mix(SIDES[winner], "#ffffff", 0.25), fontSize: 19, textAlign: "center" }]}>
          {zeros(score, loaded)}
        </Text>
        <Text maxFontSizeMultiplier={1.15} style={{ color: N.text2, fontSize: 15.5, fontWeight: "600", textAlign: "center", marginTop: 4, marginBottom: 14 }}>
          Every one of them, with the true story.
        </Text>
        {duel.bouts.map((b) => (
          <StoryRow key={b.claim.id} story={b.claim} ok={null} light={b.light === null ? null : { color: SIDES[b.light], name: SIDE_NAMES[b.light] }} joke onOpen={bringUp} />
        ))}
        <View style={{ marginTop: 26, gap: 12 }}>
          <GlassButton
            title="FACE-OFF AGAIN"
            color={N.hue.sky}
            onPress={() => {
              feel.tap();
              onAgain();
            }}
          />
          <GlassButton title="FLY HOME" quiet color={N.hue.sky} onPress={onHome} />
        </View>
      </Animated.ScrollView>
      <TopFade l={l} y={scrolled.y} />
      <Close l={l} label="Back to the start" onPress={onHome} />
    </View>
  );
}
