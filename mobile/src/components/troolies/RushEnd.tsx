import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Share, StyleSheet, Text, View, type HostInstance, type ScrollViewInstance } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { straight, tellingOf } from "../../lib/troolies/deck";
import { wildest, type RushRun } from "../../lib/troolies/game";
import type { Layout } from "../../lib/troolies/layout";
import { fitted, type LookId } from "../../lib/troolies/looks";
import { commas, rushText } from "../../lib/troolies/share";
import type { Claim } from "../../lib/troolies/types";
import { useListening } from "./Act";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { GlassButton } from "./Glass";
import { Close } from "./Hud";
import { GOLD, MAX_TEXT, N, glowText, numerals, sciFi } from "./look";
import { useLater, useRolling } from "./motion";
import { NewLooks } from "./NewLooks";
import { Oo, upOf } from "./Oo";
import { StoryRow } from "./StoryRow";
import { TopFade, useBringUp, useScrolled } from "./TopFade";

/**
 * Once a Rush is over: the score, what it earned Oo, a dare to send, and its jokes, big: the ones that
 * got past you, and the wildest of those that didn't.
 */
export function RushEnd({ l, still, run, claims, best, came, won, onAgain, onLooks, onHome }: { l: Layout; still: boolean; run: RushRun; /** As they were dealt. */ claims: readonly Claim[]; best: number; /** What Oo had on for it, and the looks it earned. */ came: LookId | null; won: LookId[]; onAgain(): void; onLooks(): void; onHome(): void }) {
  const loaded = useSciFi();
  const later = useLater();
  const scrolled = useScrolled();
  const frame = useRef<HostInstance>(null);
  const page = useRef<ScrollViewInstance>(null);
  const bringUp = useBringUp({ frame, page, at: scrolled.at, top: l.hud.y + l.hud.h + 8, bottom: l.h - Math.max(l.bottom, 14), calm: still });
  const [go, setGo] = useState(still);
  const score = useRolling(go ? run.score : 0, still, 900);
  const record = run.score > best && run.score > 0;
  const latest = won[won.length - 1] ?? null;
  const [on, setOn] = useState(came);
  useEffect(() => {
    later(() => setGo(true), 420);
    later(() => {
      if (latest) setOn(latest);
      if (record || latest) feel.win();
      else feel.grab();
    }, 1300);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const { eye, down } = fitted(l.small ? 48 : 60, Math.max(upOf(came), upOf(latest)), l.small ? 34 : 56);
  const wide = l.cw - 48;
  // (One tap too many, in the rush of it, isn't for these buttons: they come up right under a swiping thumb.)
  const listening = useListening(1000);
  // (Missed ones are shown as they were told; the ones to tell people, the way the story goes. Both with the punch line they had a moment ago.)
  const told = useMemo(() => new Map(claims.map((c) => [tellingOf(c), c])), [claims]);
  const missed = run.missed.flatMap((id) => told.get(id) ?? []);
  const caught = run.answered.flatMap((a) => (a.ok ? (told.get(a.id) ?? []) : [])).map(straight);
  const tell = useMemo(() => wildest(caught), [run]); // eslint-disable-line react-hooks/exhaustive-deps
  const dare = () => {
    feel.tap();
    // Something true to warm up on, if there was one: nothing false goes out under a dare.
    const warmUp = wildest(caught.filter((c) => c.troo), 1)[0] ?? null;
    void Share.share({ message: rushText(run.right, warmUp) }).catch(() => {});
  };
  const heading = (text: string) => (
    <Text maxFontSizeMultiplier={1.15} accessibilityRole="header" style={[sciFi(loaded, 1.2), { color: N.text2, fontSize: 12.5, marginTop: 28, marginBottom: 2 }]}>
      {text}
    </Text>
  );
  return (
    <View ref={frame} collapsable={false} style={StyleSheet.absoluteFill} pointerEvents={listening ? "box-none" : "none"}>
      <Animated.ScrollView ref={page} style={StyleSheet.absoluteFill} onScroll={scrolled.onScroll} scrollEventThrottle={scrolled.scrollEventThrottle} contentContainerStyle={{ paddingTop: l.hud.y + (l.small ? 40 : 62), paddingBottom: Math.max(l.bottom, 14) + 26, paddingLeft: l.left + 24, width: l.left + 24 + wide }} showsVerticalScrollIndicator={false}>
        <View style={{ alignItems: "center" }}>
          <View style={{ paddingTop: down }}>
            <Oo size={eye} still={still} mood={record && !latest ? "wink" : "wow"} wear={on} />
          </View>
          <Text allowFontScaling={false} accessibilityLabel={`${run.score} points`} style={[sciFi(loaded, 1), { color: "#ffffff", fontSize: l.small ? 50 : 62, lineHeight: l.small ? 62 : 76 }, glowText(N.hue.sky, 20, 0.8, { top: 14 })]}>
            {numerals(score, loaded)}
          </Text>
          <Text maxFontSizeMultiplier={MAX_TEXT} style={{ color: "#ffffff", fontSize: 18, lineHeight: 24, fontWeight: "800", textAlign: "center" }}>
            {run.right} right{run.longest > 2 ? `, ${run.longest} in a row` : ""}
          </Text>
          {record || best ? (
            <Text maxFontSizeMultiplier={MAX_TEXT} style={{ color: record ? GOLD : N.text2, fontSize: 16, lineHeight: 22, fontWeight: "700", marginTop: 3 }}>
              {record ? "Your best yet!" : run.score === best ? "Level with your best" : best - run.score <= best * 0.2 ? `${commas(best - run.score)} short of your best` : `Best: ${commas(best)}`}
            </Text>
          ) : null}
          {record && go ? <Burst x={wide / 2} y={130} reach={wide * 0.6} color={GOLD} count={34} rings={2} still={still} seed={run.score} ms={1600} /> : null}
        </View>
        {won.length ? (
          <View style={{ marginTop: 20 }}>
            <NewLooks looks={won} worn still={still} delay={1300} onAll={onLooks} />
          </View>
        ) : null}
        <View style={{ marginTop: 24, gap: 12 }}>
          <GlassButton
            title="RUSH AGAIN"
            color={N.hue.sky}
            onPress={() => {
              feel.tap();
              onAgain();
            }}
          />
          {run.right >= 3 ? <GlassButton title="DARE A FRIEND" quiet color={GOLD} onPress={dare} /> : null}
        </View>
        {missed.length ? (
          <>
            {heading("GOT PAST YOU")}
            {missed.map((s) => (
              <StoryRow key={s.id} story={s} ok={false} joke onOpen={bringUp} />
            ))}
          </>
        ) : null}
        {tell.length ? (
          <>
            {heading("TOO GOOD TO KEEP TO YOURSELF")}
            {tell.map((s) => (
              <StoryRow key={s.id} story={s} ok joke onOpen={bringUp} />
            ))}
          </>
        ) : null}
        <GlassButton title="FLY HOME" quiet color={N.hue.sky} onPress={onHome} style={{ marginTop: 26 }} />
      </Animated.ScrollView>
      <TopFade l={l} y={scrolled.y} />
      <Close l={l} label="Back to the start" onPress={onHome} />
    </View>
  );
}
