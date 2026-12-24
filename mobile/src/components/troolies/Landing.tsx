import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { SCORE, finalScore, perfect, spheresLit, verdictOn, type Run } from "../../lib/troolies/game";
import type { Layout } from "../../lib/troolies/layout";
import { newLooks } from "../../lib/troolies/looks";
import { gridOf, habits, rankOf, streakNow, type Progress } from "../../lib/troolies/progress";
import { commas, flightText } from "../../lib/troolies/share";
import { TRICKS, trickInLine } from "../../lib/troolies/tricks";
import { BigType } from "./BigType";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { GlassButton, Pane } from "./Glass";
import { Close } from "./Hud";
import { GOLD, MAX_TEXT, N, SPHERE_COLORS, ball, glowText, sciFi } from "./look";
import { from01, useArrive, useLater, useRolling } from "./motion";
import { NewLooks } from "./NewLooks";
import { RankBar } from "./RankBar";
import { StoryRow } from "./StoryRow";

/** When each sphere still lit pays out, and how far apart (ms). */
const PAY = { first: 900, apart: 330 };

/**
 * The landing: how the flight went. The spheres still lit pay out one by one, the score settles, the
 * rank fills, and every story flown past is there to read again.
 */
export function Landing({ l, still: calm, run, before, progress, again, onAgain, onLooks, onHome }: { l: Layout; still: boolean; run: Run; before: Progress; progress: Progress; /** Looked at again later: everything's there at once. */ again?: boolean; onAgain(): void; onLooks(): void; onHome(): void }) {
  const loaded = useSciFi();
  const still = calm || Boolean(again);
  const later = useLater();
  const lit = spheresLit(run);
  const total = finalScore(run);
  const [paid, setPaid] = useState(still ? lit : 0);
  const score = useRolling(run.score + paid * SCORE.sphere, still, 420);
  const missed = run.marks.filter((m) => !m.ok).length;
  const flawless = perfect(run);
  const best = total > before.best.flight && before.flights > 0;
  const was = rankOf(before.points);
  const now = rankOf(progress.points);
  const up = was.name !== now.name;
  const [cheer, setCheer] = useState(false);
  const more = useArrive(still, PAY.first + lit * PAY.apart + 200, 600);
  const streak = streakNow(progress, run.day);
  const { weak, strong } = useMemo(() => habits(progress), [progress]);
  const looks = useMemo(() => newLooks(before, progress), []); // eslint-disable-line react-hooks/exhaustive-deps
  const seen = useRef(false);

  useEffect(() => {
    if (seen.current) return;
    seen.current = true;
    if (!still) for (let i = 0; i < lit; i++) later(() => {
      setPaid(i + 1);
      feel.right(i + 1);
    }, PAY.first + i * PAY.apart);
    if (!again) later(() => {
      setCheer(true);
      feel.win();
    }, still ? 200 : PAY.first + lit * PAY.apart + 260);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const share = () => void Share.share({ message: flightText(run.day, { score: total, lit, grid: gridOf(run.marks) }, run.mode === "daily" ? streak : 0) }).catch(() => {});
  const orb = l.small ? 46 : 56;
  const wide = l.cw - 48;
  const headY = l.hud.y + (l.small ? 34 : 48);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <ScrollView style={StyleSheet.absoluteFill} contentContainerStyle={{ paddingTop: headY, paddingBottom: Math.max(l.bottom, 14) + 26, paddingLeft: l.left + 24, width: l.left + 24 + wide }} showsVerticalScrollIndicator={false}>
        <View style={{ alignItems: "center" }}>
          <BigType text={flawless ? "PERFECT" : "LANDED"} size={l.small ? 38 : 46} color={flawless ? GOLD : N.accent} />
          <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.verdict}>
            {verdictOn(run)}
          </Text>
          <View accessible accessibilityLabel={`${lit} of 3 spheres still lit, ${SCORE.sphere} points each.`} style={{ flexDirection: "row", gap: 26, marginTop: l.small ? 16 : 24 }}>
            {run.lit.map((on, i) => {
              const nth = run.lit.slice(0, i + 1).filter(Boolean).length;
              return (
                <View key={i} style={{ width: orb, alignItems: "center" }}>
                  <View style={on ? ball(SPHERE_COLORS[i]!, orb, 0.55) : [{ width: orb, height: orb, borderRadius: orb / 2, borderWidth: 1.4, borderColor: withAlpha(SPHERE_COLORS[i]!, 0.4), backgroundColor: withAlpha(mix(SPHERE_COLORS[i]!, "#000000", 0.82), 0.7) }]} />
                  {on && paid >= nth ? <PaidOut key="p" color={SPHERE_COLORS[i]!} orb={orb} still={still} /> : null}
                  <Text allowFontScaling={false} style={[sciFi(loaded, 0.3), { color: GOLD, fontSize: 13, marginTop: 8, opacity: on && paid >= nth ? 1 : 0 }]}>
                    +{SCORE.sphere}
                  </Text>
                </View>
              );
            })}
          </View>
          <Text allowFontScaling={false} accessibilityLabel={`${total} points`} style={[sciFi(loaded, 1), { color: "#ffffff", fontSize: l.small ? 42 : 52, lineHeight: l.small ? 52 : 64 }, glowText(GOLD, 18, 0.65, { top: 4 })]}>
            {commas(score)}
          </Text>
          <Text maxFontSizeMultiplier={MAX_TEXT} style={{ color: best ? GOLD : N.text2, fontSize: 15, fontWeight: "700" }}>
            {best ? "Your best flight yet" : `${run.stops.length - missed} of ${run.stops.length} right${run.longest > 2 ? ` · ${run.longest} in a row` : ""}`}
          </Text>
          {cheer && (best || flawless || up) && !still ? <Burst x={wide / 2} y={l.small ? 150 : 190} reach={wide * 0.6} color={GOLD} count={34} rings={2} still={still} seed={total} ms={1600} /> : null}
        </View>

        <Animated.View style={{ opacity: more, transform: [{ translateY: from01(more, 30, 0) }] }}>
          <Text allowFontScaling={false} accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: 21, letterSpacing: 3, textAlign: "center", marginTop: 14 }}>
            {gridOf(run.marks)}
          </Text>
          <View style={{ marginTop: 18 }}>
            {up ? (
              <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.up}>
                New rank: {now.name}
              </Text>
            ) : null}
            <RankBar points={progress.points} from={before.points} width={wide} still={still} delay={PAY.first + lit * PAY.apart + 500} />
          </View>
          {looks.length ? (
            <View style={{ marginTop: 20 }}>
              <NewLooks looks={looks} still={still} delay={PAY.first + lit * PAY.apart + 900} onAll={onLooks} />
            </View>
          ) : null}
          <View style={{ flexDirection: "row", gap: 12, marginTop: 22 }}>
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
          {run.mode === "daily" ? (
            <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.streak}>
              {streak > 1 ? `${streak} days in a row. Tomorrow makes ${streak + 1}.` : "Day 1 of a streak. A new flight leaves tomorrow."}
            </Text>
          ) : null}
          {weak || strong ? (
            <Pane color={N.hue.violet} pad={16} depth={20} style={{ marginTop: 18 }}>
              <Text maxFontSizeMultiplier={MAX_TEXT} style={{ color: "#ffffff", fontSize: 16.5, lineHeight: 22, fontWeight: "800" }}>
                {weak ? `What gets past you: ${trickInLine(weak)}` : `You always catch: ${trickInLine(strong!)}`}
              </Text>
              <Text maxFontSizeMultiplier={MAX_TEXT} style={{ color: N.text2, fontSize: 15, lineHeight: 21, marginTop: 4 }}>
                {weak ? TRICKS[weak].tip : "That trick doesn't work on you anymore."}
              </Text>
            </Pane>
          ) : null}
          <Text maxFontSizeMultiplier={1.15} accessibilityRole="header" style={[sciFi(loaded, 1.2), styles.section]}>
            WHAT YOU FLEW PAST
          </Text>
          {run.marks.map((m, i) => {
            const s = run.stops[i];
            return s ? <StoryRow key={m.id} story={s} ok={m.ok} /> : null;
          })}
          <GlassButton title="BACK TO THE START" quiet color={N.hue.sky} onPress={onHome} style={{ marginTop: 22 }} />
        </Animated.View>
      </ScrollView>
      <Close l={l} label="Back to the start" onPress={onHome} />
    </View>
  );
}

/** A sphere paying out: it swells for a moment and sparks. */
function PaidOut({ color, orb, still }: { color: string; orb: number; still: boolean }) {
  return <Burst x={orb / 2} y={orb / 2} reach={orb * 1.3} color={color} count={9} rings={1} still={still} seed={orb} ms={700} />;
}

const styles = StyleSheet.create({
  verdict: { color: N.text, fontSize: 17, lineHeight: 23, fontWeight: "600", textAlign: "center", marginTop: 8 },
  up: { color: GOLD, fontSize: 17, fontWeight: "800", marginBottom: 9 },
  streak: { color: N.text2, fontSize: 15, lineHeight: 21, textAlign: "center", marginTop: 16, fontWeight: "600" },
  section: { color: N.text2, fontSize: 12.5, marginTop: 26, marginBottom: 2 },
});
