import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Pressable, Share, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { SCORE, finalScore, inARow, perfect, spheresLit, trickOf, verdictOn, type Run } from "../../lib/troolies/game";
import type { Layout } from "../../lib/troolies/layout";
import { lookProgress, newLooks, nextLook, toEarn } from "../../lib/troolies/looks";
import { gridOf, habits, rankOf, streakNow, type Progress } from "../../lib/troolies/progress";
import { commas, flightText } from "../../lib/troolies/share";
import { TRICKS, trickInLine } from "../../lib/troolies/tricks";
import type { Trick } from "../../lib/troolies/types";
import { ACT } from "./Act";
import { BigType } from "./BigType";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { GlassButton, Pane } from "./Glass";
import { Close } from "./Hud";
import { GOLD, LIE, LOCKED, LOST, MAX_TEXT, N, SPHERE_COLORS, ball, glowText, sciFi } from "./look";
import { bounce, from01, useArrive, useLater, useRolling } from "./motion";
import { Dots, NewLooks } from "./NewLooks";
import { Oo, ooWidth, upOf } from "./Oo";
import { RankBar } from "./RankBar";
import { StoryRow } from "./StoryRow";
import { BottomFade, TopFade, useScrolled } from "./TopFade";

/** When each sphere still lit pays out, and how far apart (ms). */
const PAY = { first: 900, apart: 330 };

/**
 * The landing: how the flight went, and why to fly again. The spheres still lit pay out one by one and
 * the score settles against your best; then the rank fills, with the look Oo is nearest to and
 * the next flight's Big One under it, and every story flown past to read again. With no sphere left it's a
 * crash. The buttons stay put along the bottom.
 */
export function Landing({
  l,
  still: calm,
  run,
  before,
  progress,
  again,
  coming,
  onAgain,
  onLooks,
  onHome,
}: {
  l: Layout;
  still: boolean;
  run: Run;
  before: Progress;
  progress: Progress;
  /** Looked at again later: everything's there at once. */
  again?: boolean;
  /** After a day's flight, the Big One of the next one: tomorrow's, or today's if this one landed past midnight. */
  coming: { title: string; today: boolean } | null;
  onAgain(): void;
  onLooks(): void;
  onHome(): void;
}) {
  const loaded = useSciFi();
  const still = calm || Boolean(again);
  const later = useLater();
  const scrolled = useScrolled();
  const lit = spheresLit(run);
  const total = finalScore(run);
  const [paid, setPaid] = useState(still ? lit : 0);
  const score = useRolling(run.score + paid * SCORE.sphere, still, 420);
  const missed = run.marks.filter((m) => !m.ok).length;
  const row = inARow(run.marks);
  const flawless = perfect(run);
  const crashed = lit === 0;
  const best = total > before.best.flight && before.flights > 0;
  const was = rankOf(before.points);
  const now = rankOf(progress.points);
  const up = was.name !== now.name;
  const [cheer, setCheer] = useState(false);
  const more = useArrive(still, PAY.first + lit * PAY.apart + 200, 600);
  // (The dark behind the buttons waits until the page has flown in, or its edges would show.)
  const here = useArrive(still, ACT.inMs, 300);
  const streak = streakNow(progress, run.day);
  const { weak, strong } = useMemo(() => {
    const justNow = run.marks.flatMap((m, i) => (m.ok ? [] : (trickOf(run.stops[i]!) ?? []))) as Trick[];
    return habits(progress, justNow);
  }, [progress, run]);
  const looks = useMemo(() => newLooks(before, progress), []); // eslint-disable-line react-hooks/exhaustive-deps
  const seen = useRef(false);

  useEffect(() => {
    if (seen.current) return;
    seen.current = true;
    if (!still)
      for (let i = 0; i < lit; i++)
        later(() => {
          setPaid(i + 1);
          feel.right(i + 1);
        }, PAY.first + i * PAY.apart);
    if (!again)
      later(
        () => {
          setCheer(true);
          if (crashed) feel.wrong();
          else feel.win();
        },
        still || crashed ? 200 : PAY.first + lit * PAY.apart + 260,
      );
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const share = () => void Share.share({ message: flightText(run.day, { score: total, lit, grid: gridOf(run.marks) }, run.mode === "daily" ? streak : 0) }).catch(() => {});
  const orb = l.small ? 46 : 56;
  const wide = l.cw - 48;
  const headY = l.hud.y + (l.small ? 34 : 48);
  const short = before.best.flight - total;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.ScrollView
        style={StyleSheet.absoluteFill}
        onScroll={scrolled.onScroll}
        scrollEventThrottle={scrolled.scrollEventThrottle}
        contentContainerStyle={{ paddingTop: headY, paddingBottom: l.h - l.next.y + 26, paddingLeft: l.left + 24, width: l.left + 24 + wide }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ alignItems: "center" }}>
          <Down crashed={crashed} still={still}>
            <BigType text={flawless ? "PERFECT" : crashed ? "CRASH-LANDED" : "LANDED"} size={crashed ? (l.small ? 27 : 30) : l.small ? 38 : 46} color={flawless ? GOLD : crashed ? LOST : N.accent} />
          </Down>
          {crashed && cheer && !still ? <Burst x={wide / 2} y={34} reach={150} color="#94a3b8" count={24} rings={1} still={still} seed={9} ms={1300} /> : null}
          <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.verdict, crashed ? { marginTop: 14 } : null]}>
            {verdictOn(run)}
          </Text>
          <View accessible accessibilityLabel={`${lit} of 3 spheres still lit, ${SCORE.sphere} points each.`} style={{ flexDirection: "row", gap: 26, marginTop: l.small ? 14 : 20 }}>
            {run.lit.map((on, i) => {
              const nth = run.lit.slice(0, i + 1).filter(Boolean).length;
              return (
                <View key={i} style={{ width: orb, alignItems: "center" }}>
                  <View style={on ? ball(SPHERE_COLORS[i]!, orb, 0.55) : [{ width: orb, height: orb, borderRadius: orb / 2, borderWidth: 1.4, borderColor: withAlpha(SPHERE_COLORS[i]!, 0.4), backgroundColor: withAlpha(mix(SPHERE_COLORS[i]!, "#000000", 0.82), 0.7) }]} />
                  {on && paid >= nth ? <PaidOut key="p" color={SPHERE_COLORS[i]!} orb={orb} still={still} /> : null}
                  <Text allowFontScaling={false} style={[sciFi(loaded, 0.3), { color: GOLD, fontSize: 13, marginTop: 7, opacity: on && paid >= nth ? 1 : 0 }]}>
                    +{SCORE.sphere}
                  </Text>
                </View>
              );
            })}
          </View>
          <Text allowFontScaling={false} accessibilityLabel={`${total} points`} style={[sciFi(loaded, 1), { color: "#ffffff", fontSize: l.small ? 42 : 52, lineHeight: l.small ? 52 : 64 }, glowText(GOLD, 18, 0.65, { top: crashed ? -14 : 2 })]}>
            {commas(score)}
          </Text>
          <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.right}>
            {`${run.stops.length - missed} of ${run.stops.length} right${row > 2 ? ` · ${row} in a row` : ""}`}
          </Text>
          <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.best, best ? { color: GOLD } : null]}>
            {before.flights === 0 ? "That’s the score to beat." : best ? "Your best flight yet!" : short ? `${commas(short)} short of your best` : "Level with your best"}
          </Text>
          {cheer && (best || flawless || up) && !still ? <Burst x={wide / 2} y={l.small ? 150 : 190} reach={wide * 0.6} color={GOLD} count={34} rings={2} still={still} seed={total} ms={1600} /> : null}
        </View>

        <Animated.View style={{ opacity: more, transform: [{ translateY: from01(more, 30, 0) }] }}>
          <Text allowFontScaling={false} accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: 21, letterSpacing: 3, textAlign: "center", marginTop: 10 }}>
            {gridOf(run.marks)}
          </Text>
          <View style={{ marginTop: 14 }}>
            {up ? (
              <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.up}>
                New rank: {now.name}
              </Text>
            ) : null}
            <RankBar points={progress.points} from={before.points} width={wide} still={still} delay={PAY.first + lit * PAY.apart + 500} />
          </View>
          <View style={{ marginTop: 18, gap: 16 }}>
            {looks.length ? <NewLooks looks={looks} still={still} delay={PAY.first + lit * PAY.apart + 900} onAll={onLooks} /> : <Nearest progress={progress} onOpen={onLooks} />}
            {coming ? <Coming {...coming} streak={streak} /> : null}
            {weak || strong ? (
              <Pane color={N.hue.violet} pad={15} depth={18}>
                <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.cardTitle}>
                  {weak ? `What gets past you: ${trickInLine(weak)}` : `Hard to fool you with: ${trickInLine(strong!)}`}
                </Text>
                <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.cardText}>
                  {weak ? TRICKS[weak].tip : "You see that one coming."}
                </Text>
              </Pane>
            ) : null}
          </View>
          <Text maxFontSizeMultiplier={1.15} accessibilityRole="header" style={[sciFi(loaded, 1.2), styles.section]}>
            WHAT YOU FLEW PAST
          </Text>
          {run.marks.map((m, i) => {
            const s = run.stops[i];
            return s ? <StoryRow key={m.id} story={s} ok={m.ok} /> : null;
          })}
          <GlassButton title="BACK TO THE START" quiet color={N.hue.sky} onPress={onHome} style={{ marginTop: 22 }} />
        </Animated.View>
      </Animated.ScrollView>
      <TopFade l={l} y={scrolled.y} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: here }]}>
        <BottomFade l={l} />
      </Animated.View>
      <View style={{ position: "absolute", left: l.left + 24, width: wide, top: l.next.y, flexDirection: "row", gap: 12 }}>
        <GlassButton title="SHARE" color={GOLD} quiet onPress={share} style={{ flex: 1 }} />
        <GlassButton
          title="FLY AGAIN"
          hint="Eight more stops"
          onPress={() => {
            feel.tap();
            onAgain();
          }}
          style={{ flex: 1.25 }}
        />
      </View>
      <Close l={l} label="Back to the start" onPress={onHome} />
    </View>
  );
}

/** The word over it all, coming down: a crash hits hard, and stays crooked. */
function Down({ crashed, still, children }: { crashed: boolean; still: boolean; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (!still) bounce(v, 1, crashed ? 3 : 7, crashed ? 120 : 60).start();
  }, [v, crashed, still]);
  return <Animated.View style={{ opacity: from01(v, 0, 1), transform: [{ translateY: from01(v, crashed ? -120 : -34, 0, true) }, { rotate: crashed ? v.interpolate({ inputRange: [0, 1], outputRange: ["16deg", "-4deg"] }) : "0deg" }] }}>{children}</Animated.View>;
}

/** The look Oo is nearest to, only its shape until it's yours, and what it still takes. */
function Nearest({ progress, onOpen }: { progress: Progress; onOpen(): void }) {
  const loaded = useSciFi();
  const near = nextLook(progress);
  if (!near) return null;
  const { look, left } = near;
  const eye = 25;
  const { have, goal } = lookProgress(look, progress);
  return (
    <Pressable
      onPress={() => {
        feel.tap();
        onOpen();
      }}
      accessibilityRole="button"
      accessibilityLabel={`Oo’s next look. ${toEarn(look, progress)}`}
      accessibilityHint="Opens all of Oo’s looks"
    >
      <Pane color={left === 1 ? GOLD : N.hue.sky} pad={0} depth={18}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 17, paddingHorizontal: 17, paddingTop: 11 + upOf(look.id) * eye * 0.5, paddingBottom: 13 }}>
          <View style={{ width: ooWidth(eye) }}>
            <Oo size={eye} still wear={look.id} thick={false} color={LOCKED.oo} ink={LOCKED.ink} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <Text maxFontSizeMultiplier={1.1} style={[sciFi(loaded, 1.2), { color: left === 1 ? GOLD : N.hue.sky, fontSize: 11.5 }]}>
                {left === 1 ? "ONE TO GO" : "NEXT LOOK"}
              </Text>
              {goal > 1 ? <Dots have={have} goal={goal} size={6.5} color={left === 1 ? GOLD : N.hue.sky} /> : null}
            </View>
            <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.cardTitle, { marginTop: 4 }]}>
              {toEarn(look, progress)}
            </Text>
          </View>
        </View>
      </Pane>
    </Pressable>
  );
}

/** What waits at the end of the next flight: a dark planet, and its name. */
function Coming({ title, today, streak }: { title: string; today: boolean; streak: number }) {
  const loaded = useSciFi();
  const size = 52;
  return (
    <View accessible accessibilityLabel={`${today ? "Today" : "Tomorrow"}’s Big One: ${title}. ${streak > 1 ? `Fly it to make it ${streak + 1} days in a row.` : ""}`}>
      <Pane color={N.hue.rose} pad={0} depth={18}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 17, padding: 15 }}>
          <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
            <View style={{ position: "absolute", left: -size * 0.2, top: -size * 0.2, width: size * 1.4, height: size * 1.4, borderRadius: size, borderWidth: 1.6, borderColor: withAlpha(N.hue.violet, 0.75), transform: [{ rotate: "-20deg" }, { scaleY: 0.3 }] }} />
            <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: "#140a1d", backgroundImage: "radial-gradient(circle at 30% 24%, #7c4a86 0%, #3b1d4a 36%, #170b22 72%, #0a0511 100%)", boxShadow: `0px 0px 16px ${withAlpha(LIE, 0.5)}`, alignItems: "center", justifyContent: "center" }}>
              <Text allowFontScaling={false} style={[sciFi(loaded, 0), { color: withAlpha("#ffffff", 0.75), fontSize: 21 }]}>
                ?
              </Text>
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text maxFontSizeMultiplier={1.1} style={[sciFi(loaded, 1.2), { color: N.hue.rose, fontSize: 11.5 }]}>
              {today ? "TODAY’S BIG ONE" : "TOMORROW’S BIG ONE"}
            </Text>
            <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.cardTitle, { marginTop: 4 }]}>
              {title}
            </Text>
            <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.cardText}>
              {streak > 1 ? `Fly it and that’s ${streak + 1} days in a row.` : "Fly it to start a streak."}
            </Text>
          </View>
        </View>
      </Pane>
    </View>
  );
}

/** A sphere paying out: it swells for a moment and sparks. */
function PaidOut({ color, orb, still }: { color: string; orb: number; still: boolean }) {
  return <Burst x={orb / 2} y={orb / 2} reach={orb * 1.3} color={color} count={9} rings={1} still={still} seed={orb} ms={700} />;
}

const styles = StyleSheet.create({
  verdict: { color: N.text, fontSize: 17, lineHeight: 23, fontWeight: "600", textAlign: "center", marginTop: 8 },
  right: { color: N.text, fontSize: 16, lineHeight: 21, fontWeight: "700" },
  best: { color: N.text2, fontSize: 15, lineHeight: 21, fontWeight: "600", marginTop: 1 },
  up: { color: GOLD, fontSize: 17, fontWeight: "800", marginBottom: 9 },
  cardTitle: { color: "#ffffff", fontSize: 16.5, lineHeight: 21.5, fontWeight: "800" },
  cardText: { color: N.text2, fontSize: 15, lineHeight: 20.5, marginTop: 3 },
  section: { color: N.text2, fontSize: 12.5, marginTop: 26, marginBottom: 2 },
});
