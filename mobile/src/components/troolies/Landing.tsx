import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Pressable, Share, StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import type { DayPlanet } from "../../lib/troolies/days";
import { SCORE, finalScore, inARow, perfect, spheresLit, trickOf, verdictOn, type Run } from "../../lib/troolies/game";
import type { Layout } from "../../lib/troolies/layout";
import { lookProgress, newLooks, nextLook, toEarn } from "../../lib/troolies/looks";
import { gridOf, habits, rankOf, rowOf, streakNow, type Progress } from "../../lib/troolies/progress";
import { commas, flightText } from "../../lib/troolies/share";
import { TRICKS } from "../../lib/troolies/tricks";
import { asSentence, headlineOf, type Story, type Trick } from "../../lib/troolies/types";
import { ACT } from "./Act";
import { BigType } from "./BigType";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { GlassButton, Pane } from "./Glass";
import { Close } from "./Hud";
import { HuntPill } from "./HuntPill";
import { GOLD, LIE, LOCKED, LOST, MAX_TEXT, N, SPHERE_COLORS, WON, ball, girth, glowText, numerals, sciFi } from "./look";
import { bounce, from01, useArrive, useLater, useRolling } from "./motion";
import { Dots, NewLooks } from "./NewLooks";
import { Oo, ooWidth, upOf } from "./Oo";
import { Pilot } from "./Pilot";
import { SmallPlanet, skinOf } from "./Planet";
import { RankBar } from "./RankBar";
import { StoryRow } from "./StoryRow";
import { BottomFade, TopFade, useScrolled } from "./TopFade";

/** When each sphere still lit pays out, and how far apart (ms). */
const PAY = { first: 900, apart: 330 };

/** The next day's flight: its planet, the Big One at its end, and whether its day has begun (the last one landed past midnight). */
export interface Next {
  planet: DayPlanet;
  boss: string | null;
  today: boolean;
}

/**
 * The landing: how the flight went, and why to fly again. Oo comes down on the word over it all, and
 * takes a bow after a perfect flight. The spheres still lit pay out one by one and the score settles
 * against your best; then the pictures of what you flew past, with the ones that fooled you marked, the
 * rank, the look Oo is nearest to (with a hunt for what it takes), and every story to read again. With no
 * sphere left it's a crash. The buttons stay put along the bottom, and tomorrow's planet over them.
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
  onHunt,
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
  /** After a day's flight, the next one. */
  coming: Next | null;
  onAgain(): void;
  /** Off after one more lie of a kind; null when there's none to find. */
  onHunt(trick: Trick): (() => void) | null;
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
  // A picture tapped goes down to its story, open.
  const page = useRef<ScrollViewInstance>(null);
  const [opened, setOpened] = useState<number | null>(null);
  const at = useRef<{ list: number; first: number; tall: number[] }>({ list: 0, first: 0, tall: [] });
  const reread = (i: number) => {
    feel.tap();
    setOpened(i);
    // (Once it has opened: until then the page can be too short to go that far down.)
    later(() => {
      const { list, first, tall } = at.current;
      const y = list + first + tall.slice(0, i).reduce((n, h) => n + h, 0);
      page.current?.scrollTo({ y: Math.max(0, y - l.hud.y - l.hud.h - 8), animated: !calm });
    }, 90);
  };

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

  const share = () => void Share.share({ message: flightText(run.day, { score: total, lit, grid: gridOf(run.marks), row: rowOf(run) }, run.mode === "daily" ? streak : 0, run.marks.flatMap((m, i) => (m.ok ? [] : (run.stops[i]?.emoji ?? [])))) }).catch(() => {});
  const orb = l.small ? 46 : 56;
  const wide = l.cw - 48;
  // Oo stands on the word, with room for a hat under the iPhone's own corner of the screen.
  const pilot = l.small ? { eye: 28, room: 16 } : { eye: 40, room: 27 };
  const headY = l.hud.y + (l.small ? 46 : 64);
  const short = before.best.flight - total;
  const plate = coming ? (l.small ? COMING_H.small : COMING_H.tall) + 16 : 0;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.ScrollView
        ref={page}
        style={StyleSheet.absoluteFill}
        onScroll={scrolled.onScroll}
        scrollEventThrottle={scrolled.scrollEventThrottle}
        contentContainerStyle={{ paddingTop: headY, paddingBottom: l.h - l.next.y + 26 + plate, paddingLeft: l.left + 24, width: l.left + 24 + wide }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ alignItems: "center" }}>
          <View pointerEvents="box-none" style={{ position: "absolute", top: 5 - pilot.eye, left: 0, right: 0 }}>
            <Pilot how={flawless ? "perfect" : crashed ? "crashed" : "landed"} {...pilot} cheer={cheer || Boolean(again)} still={still} />
          </View>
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
            {numerals(score)}
          </Text>
          <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.right}>
            {`${run.stops.length - missed} of ${run.stops.length} right${row > 2 ? ` · ${row} in a row` : ""}`}
          </Text>
          <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.best, best ? { color: GOLD } : null]}>
            {before.flights === 0 ? "That’s the score to beat." : best ? "Your best flight yet!" : flawless ? "Take a bow." : short ? `${commas(short)} short of your best` : "Level with your best"}
          </Text>
          {cheer && (best || flawless || up) && !still ? <Burst x={wide / 2} y={l.small ? 150 : 190} reach={wide * 0.6} color={GOLD} count={34} rings={2} still={still} seed={total} ms={1600} /> : null}
        </View>

        <Animated.View style={{ opacity: more, transform: [{ translateY: from01(more, 30, 0) }] }} onLayout={(e) => (at.current.list = e.nativeEvent.layout.y)}>
          <View style={{ flexDirection: "row", justifyContent: "center", gap: PAST.gap, marginTop: 13 }}>
            {run.marks.map((m, i) => (run.stops[i] ? <Past key={m.id} story={run.stops[i]!} ok={m.ok} size={Math.min(PAST.size, (wide - PAST.gap * (run.marks.length - 1)) / run.marks.length)} onPress={() => reread(i)} /> : null))}
          </View>
          <View style={{ marginTop: 14 }}>
            {up ? (
              <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.up}>
                New rank: {now.name}
              </Text>
            ) : null}
            <RankBar points={progress.points} from={before.points} width={wide} still={still} delay={PAY.first + lit * PAY.apart + 500} />
          </View>
          <View style={{ marginTop: 18, gap: 16 }}>
            {looks.length ? <NewLooks looks={looks} still={still} delay={PAY.first + lit * PAY.apart + 900} onAll={onLooks} /> : <Nearest progress={progress} onHunt={onHunt} onOpen={onLooks} />}
            {weak || strong ? (
              <Pane color={N.hue.violet} pad={15} depth={18}>
                <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.cardTitle}>
                  {weak ? `Your nemesis: ${TRICKS[weak].many}` : `You eat ${TRICKS[strong!].many} for breakfast.`}
                </Text>
                <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.cardText}>
                  {weak ? TRICKS[weak].tip : "Hardly one gets past you."}
                </Text>
              </Pane>
            ) : null}
          </View>
          <Text maxFontSizeMultiplier={1.15} accessibilityRole="header" style={[sciFi(loaded, 1.2), styles.section]}>
            WHAT YOU FLEW PAST
          </Text>
          {run.marks.map((m, i) => {
            const s = run.stops[i];
            return s ? (
              <View
                key={m.id}
                onLayout={(e) => {
                  at.current.tall[i] = e.nativeEvent.layout.height;
                  if (i === 0) at.current.first = e.nativeEvent.layout.y;
                }}
              >
                <StoryRow key={opened === i ? "open" : "shut"} story={s} ok={m.ok} open={opened === i} />
              </View>
            ) : null;
          })}
          <GlassButton title="BACK TO THE START" quiet color={N.hue.sky} onPress={onHome} style={{ marginTop: 22 }} />
        </Animated.View>
      </Animated.ScrollView>
      <TopFade l={l} y={scrolled.y} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: here }]}>
        <BottomFade l={l} over={plate} />
      </Animated.View>
      {coming ? (
        <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left + 24, width: wide, top: l.next.y - plate, opacity: more, transform: [{ translateY: from01(more, 30, 0) }] }}>
          <Coming {...coming} streak={streak} small={l.small} />
        </Animated.View>
      ) : null}
      <View style={{ position: "absolute", left: l.left + 24, width: wide, top: l.next.y, flexDirection: "row", gap: 12 }}>
        <GlassButton title="SHARE" color={GOLD} quiet onPress={share} style={{ flex: 1 }} />
        <GlassButton
          title="NEW FLIGHT"
          hint="Stories you haven't seen"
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

/** The pictures of what was flown past: how big at most, and how far apart (points). */
const PAST = { size: 37, gap: 7 };

/** One story flown past, as its picture: in gold if you got it, in violet with a ✕ if it got you. Tap it for its story. */
function Past({ story, ok, size, onPress }: { story: Story; ok: boolean; size: number; onPress(): void }) {
  const color = ok ? WON : LOST;
  return (
    <Pressable onPress={onPress} hitSlop={{ top: 8, bottom: 8, left: PAST.gap / 2, right: PAST.gap / 2 }} accessibilityRole="button" accessibilityLabel={`${asSentence(headlineOf(story))} ${ok ? "You got it." : "It fooled you."}`} accessibilityHint="Shows its story again" style={({ pressed }) => [{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", borderWidth: ok ? 1.2 : 1.8, borderColor: withAlpha(color, ok ? 0.7 : 1), backgroundColor: mix("#0b1220", color, ok ? 0.1 : 0.32), transform: [{ scale: pressed ? 0.92 : 1 }] }]}>
      <Text allowFontScaling={false} style={[{ fontSize: size * 0.5, lineHeight: size * 0.66, textAlign: "center" }, girth(story)]}>
        {story.emoji}
      </Text>
      {ok ? null : (
        <View pointerEvents="none" style={[styles.got, { backgroundColor: LOST }]}>
          <Text allowFontScaling={false} style={styles.gotMark}>
            ✕
          </Text>
        </View>
      )}
    </Pressable>
  );
}

/** The look Oo is nearest to, only its shape until it's yours, what it still takes, and a hunt for that. */
function Nearest({ progress, onHunt, onOpen }: { progress: Progress; onHunt(trick: Trick): (() => void) | null; onOpen(): void }) {
  const loaded = useSciFi();
  const near = nextLook(progress);
  const trick = near?.look.trick;
  // (Which lie it is, is settled once.)
  const go = useMemo(() => (trick ? onHunt(trick) : null), [trick]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!near) return null;
  const { look, left } = near;
  const eye = 25;
  const color = left === 1 ? GOLD : N.hue.sky;
  const { have, goal } = lookProgress(look, progress);
  return (
    <Pane color={color} pad={0} depth={18}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 17, paddingRight: 15 }}>
        <Pressable
          onPress={() => {
            feel.tap();
            onOpen();
          }}
          accessibilityRole="button"
          accessibilityLabel={`Oo’s next look. ${toEarn(look, progress)}`}
          accessibilityHint="Opens all of Oo’s looks"
          style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 17, paddingTop: 11 + upOf(look.id) * eye * 0.5, paddingBottom: 13, opacity: pressed ? 0.7 : 1 })}
        >
          <View style={{ width: ooWidth(eye) }}>
            <Oo size={eye} still wear={look.id} thick={false} color={LOCKED.oo} ink={LOCKED.ink} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Text maxFontSizeMultiplier={1.1} style={[sciFi(loaded, 1.2), { color, fontSize: 11.5 }]}>
                {left === 1 ? "ONE TO GO" : "NEXT LOOK"}
              </Text>
              {goal > 1 ? <Dots have={have} goal={goal} size={6.5} color={color} /> : null}
            </View>
            <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.cardTitle, { marginTop: 4 }]}>
              {toEarn(look, progress)}
            </Text>
          </View>
        </Pressable>
        {go && trick ? <HuntPill trick={trick} color={color} onPress={go} /> : null}
      </View>
    </Pane>
  );
}

/** How tall the plate about tomorrow is, on a small iPhone and on the others. */
const COMING_H = { small: 54, tall: 75 };

/** What tomorrow brings, on a plate that stays put over the buttons: its planet, the Big One at the end and what pays more there. It's what brings you back, so it's never scrolled out of sight. */
function Coming({ planet, boss, today, streak, small }: Next & { streak: number; small: boolean }) {
  const loaded = useSciFi();
  const color = skinOf(planet.id).ring;
  return (
    <View accessible accessibilityLabel={`${today ? "Today" : "Tomorrow"} is ${planet.name}. ${boss ? `The Big One: ${boss}.` : ""} ${planet.rule} It would be day ${streak + 1} in a row.`}>
      <Pane color={color} pad={0} depth={12} solid={0.94} radius={17}>
        <View style={{ height: small ? COMING_H.small : COMING_H.tall, flexDirection: "row", alignItems: "center", gap: 19, paddingLeft: 19, paddingRight: 13 }}>
          <SmallPlanet id={planet.id} size={small ? 30 : 38} />
          <View style={{ flex: 1 }}>
            <Text allowFontScaling={false} numberOfLines={1} style={[sciFi(loaded, 0.9), { color, fontSize: 11.5 }]}>
              {today ? "TODAY" : "TOMORROW"} IS {planet.name}
            </Text>
            <Text maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.next}>
              {boss ?? planet.rule}
            </Text>
            {small || !boss ? null : (
              <Text maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.nextRule}>
                {planet.rule}
              </Text>
            )}
          </View>
        </View>
      </Pane>
      {/* How many days in a row it would make. */}
      <View style={[styles.day, { borderColor: color }]}>
        <Text allowFontScaling={false} style={[sciFi(loaded, 0.6), { color, fontSize: 10.5 }]}>
          DAY {streak + 1}
        </Text>
      </View>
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
  next: { color: "#ffffff", fontSize: 16, lineHeight: 21, fontWeight: "800", marginTop: 2 },
  nextRule: { color: N.text2, fontSize: 13.5, lineHeight: 18, fontWeight: "600" },
  day: { position: "absolute", right: 14, top: -10, paddingHorizontal: 9, height: 21, borderRadius: 10.5, borderWidth: 1.2, backgroundColor: "#12101f", justifyContent: "center" },
  section: { color: N.text2, fontSize: 12.5, marginTop: 26, marginBottom: 2 },
  got: { position: "absolute", right: -4, top: -5, width: 16, height: 16, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  gotMark: { color: "#1a1030", fontSize: 9.5, lineHeight: 13, fontWeight: "900" },
});
