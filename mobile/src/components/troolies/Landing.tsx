import { useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { Animated, Easing, Pressable, Share, StyleSheet, Text, View, type HostInstance, type ScrollViewInstance } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { dayNamed, planetOf } from "../../lib/troolies/days";
import { FIGURES, drewOn, saidOf, starsIn, type Drew } from "../../lib/troolies/figures";
import { punched } from "../../lib/troolies/flight";
import { SCORE, finalScore, inARow, perfect, spheresLit, type Run } from "../../lib/troolies/game";
import { landingLine, nthOf } from "../../lib/troolies/landings";
import { LIGHTER, inTwo, wordWidth, type Layout } from "../../lib/troolies/layout";
import { lookProgress, newLooks, nextLook, toEarn } from "../../lib/troolies/looks";
import { rankOf, streakNow, type Progress } from "../../lib/troolies/progress";
import { commas, flightText } from "../../lib/troolies/share";
import { isFoolsDay } from "../../lib/troolies/special";
import { TOPICS } from "../../lib/troolies/tricks";
import type { Story, Topic, Trick } from "../../lib/troolies/types";
import { IN_A_ROW, bestOn, perfectRun } from "../../lib/troolies/week";
import { ACT } from "./Act";
import { AprilFools } from "./AprilFools";
import { BigType } from "./BigType";
import { Burst } from "./Burst";
import { COMING_H, Coming, type Next } from "./Coming";
import { CLOUD, Drawing } from "./Drawing";
import { feel } from "./feel";
import { GlassButton, Pane } from "./Glass";
import { Close } from "./Hud";
import { HuntPill } from "./HuntPill";
import { GOLD, LOCKED, LOST, MAX_TEXT, N, SPHERE_COLORS, WON, ball, burnt, girth, glowText, numerals, sciFi, useGrown } from "./look";
import { from01, glide, useArrive, useLater, useRolling } from "./motion";
import { Dots, NewLooks } from "./NewLooks";
import { Oo, ooWidth, upOf } from "./Oo";
import { Down, Pilot, landingAt } from "./Pilot";
import { RankBar } from "./RankBar";
import { GotYou, StoryRow } from "./StoryRow";
import { Stunt } from "./Stunt";
import { BottomFade, MoreBelow, TopFade, slowly, useBringUp, useScrolled } from "./TopFade";

/** When each sphere still lit pays out, and how far apart (ms). */
const PAY = { first: 900, apart: 330 };

/** From which flight on the landing also tells what Oo could wear next: the first two have enough new in them. */
const MORE_FROM = 3;
/** How near your best a flight comes (as a share of it) for the landing to say so: further off, it's only rubbing it in. */
const CLOSE = 0.12;

/** The landing, and on April 1 a joke in front of it, unless the flight really did crash. */
export function Landing(props: ComponentProps<typeof Landed>) {
  const { l, still, run, again } = props;
  const [fooling, setFooling] = useState(() => run.mode === "daily" && !again && isFoolsDay(run.day) && spheresLit(run) > 0);
  return fooling ? <AprilFools l={l} still={still} stops={run.stops.length} onDone={() => setFooling(false)} /> : <Landed {...props} />;
}

/**
 * The landing: how the flight went, and why to fly again. Oo comes down on the word over it all, and
 * takes a bow after a perfect flight. The lights still on pay out one by one and the score settles,
 * with the one thing most worth saying about it under it; then the pictures of what you flew past, with
 * the ones that fooled you marked, what Oo has new to wear, or how much further a picture in My Sky has
 * come, your rank, the look Oo is nearest to (with a hunt for what it takes), and every story to read again. With no light left it's a crash. The buttons
 * stay put along the bottom, and after a day's flight tomorrow's planet over them: that one ends at home,
 * where tomorrow's is waiting, and a free one can go straight on to another.
 */
function Landed({
  l,
  still: calm,
  run,
  before,
  progress,
  again,
  coming,
  stories,
  onAgain,
  onHunt,
  onLooks,
  onSky,
  onHome,
  onWeek,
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
  /** All there are: the stars in My Sky. */
  stories: readonly Story[];
  onAgain(): void;
  /** Off after one more lie of a kind; null when there's none to find. */
  onHunt(trick: Trick): (() => void) | null;
  onLooks(): void;
  /** To My Sky, with this corner of it in front. */
  onSky(topic: Topic): void;
  onHome(): void;
  /** Saturday's flight has landed: on to what kind of flier you were this week. */
  onWeek: (() => void) | null;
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
  // Which of your flights this was. (Looked at again, near enough.)
  const nth = again ? progress.flights : before.flights + 1;
  const crashed = lit === 0;
  // Your best, of all your flights, and on this day's planet: there's more to win on some than on others.
  const best = total > before.best.flight && before.flights > 0;
  const there = run.mode === "daily" ? bestOn(before.days, run.day) : 0;
  const unbroken = run.mode === "daily" && flawless ? perfectRun(before.days, run.day) + 1 : 0;
  const day = dayNamed(planetOf(run.day));
  const record = best || (there > 0 && total > there);
  const was = rankOf(before.points);
  const now = rankOf(progress.points);
  const up = was.name !== now.name;
  const [cheer, setCheer] = useState(false);
  const more = useArrive(still, PAY.first + lit * PAY.apart + 200, 600);
  // (The dark behind the buttons waits until the page has flown in, or its edges would show.)
  const here = useArrive(still, ACT.inMs, 300);
  const streak = streakNow(progress, run.day);
  const looks = useMemo(() => newLooks(before, progress), []); // eslint-disable-line react-hooks/exhaustive-deps
  const drew = useMemo(() => (looks.length ? null : drewOn(stories, progress.met, run.marks, run.day)), []); // eslint-disable-line react-hooks/exhaustive-deps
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

  const share = () => void Share.share({ message: flightText(run) }).catch(() => {});
  const { headY, pilot, orb, wide } = landingAt(l);
  const grown = useGrown();
  const mark = there || before.best.flight;
  const short = mark - total;
  const yours = there ? `your best ${day}` : "your best";
  // Under the score, the one thing most worth saying, if there is one.
  const said = up
    ? { text: `New rank: ${now.name}!`, gold: true }
    : before.flights === 0
      ? { text: "That’s the score to beat.", gold: false }
      : unbroken >= IN_A_ROW
        ? { text: `${unbroken} perfect flights in a row!`, gold: true }
        : record
          ? { text: best ? "Your best flight yet!" : `Your best ${day} yet!`, gold: true }
          : flawless && !again
            ? { text: before.perfects ? `Your ${nthOf(before.perfects + 1)} perfect flight.` : "Your first perfect flight!", gold: true }
            : short === 0
              ? { text: `Level with ${yours}.`, gold: false }
              : short <= mark * CLOSE
                ? { text: `So close: ${commas(short)} short of ${yours}.`, gold: false }
                : null;
  const more3 = nth >= MORE_FROM;
  const plate = coming ? (l.small ? COMING_H.small : COMING_H.tall) + 16 : 0;
  const frame = useRef<HostInstance>(null);
  const bringUp = useBringUp({ frame, page, at: scrolled.at, top: l.hud.y + l.hud.h + 8, bottom: l.next.y - plate - 14 - slowly(l), calm });
  return (
    <View ref={frame} collapsable={false} style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.ScrollView
        ref={page}
        style={StyleSheet.absoluteFill}
        onScroll={scrolled.onScroll}
        scrollEventThrottle={scrolled.scrollEventThrottle}
        contentContainerStyle={{ paddingTop: headY, paddingBottom: l.h - l.next.y + 26 + plate + slowly(l), paddingLeft: l.left + 24, width: l.left + 24 + wide }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ alignItems: "center" }}>
          <View pointerEvents="box-none" style={{ position: "absolute", top: 5 - pilot.eye, left: 0, right: 0 }}>
            <Pilot how={flawless ? "perfect" : crashed ? "crashed" : "landed"} {...pilot} cheer={cheer || Boolean(again)} still={still} />
          </View>
          <Down crashed={crashed} still={still}>
            <BigType text={flawless ? "PERFECT" : crashed ? "CRASH-LANDED" : "LANDED"} size={crashed ? Math.min(l.small ? 27 : 30, wide / wordWidth("CRASH-LANDED")) : l.small ? 38 : 46} color={flawless ? GOLD : crashed ? LOST : N.accent} />
          </Down>
          {crashed && cheer && !still ? <Burst x={wide / 2} y={34} reach={150} color="#94a3b8" count={24} rings={1} still={still} seed={9} ms={1300} /> : null}
          <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.verdict, crashed ? { marginTop: 14 } : null]}>
            {inTwo(landingLine(run, nth), wide, styles.verdict.fontSize * LIGHTER * grown)}
          </Text>
          <View accessible accessibilityLabel={`${lit} of 3 lights still on, ${SCORE.sphere} points each.`} style={{ flexDirection: "row", gap: 26, marginTop: l.small ? 14 : 20 }}>
            {run.lit.map((on, i) => {
              const nth = run.lit.slice(0, i + 1).filter(Boolean).length;
              return (
                <View key={i} style={{ width: orb, alignItems: "center" }}>
                  <View style={on ? ball(SPHERE_COLORS[i]!, orb, 0.55) : burnt(SPHERE_COLORS[i]!, orb)} />
                  {on && paid >= nth ? <PaidOut color={SPHERE_COLORS[i]!} orb={orb} still={still} /> : null}
                </View>
              );
            })}
          </View>
          <Text allowFontScaling={false} accessibilityLabel={`${total} points`} style={[sciFi(loaded, 1), { color: "#ffffff", fontSize: l.small ? 42 : 52, lineHeight: l.small ? 52 : 64 }, glowText(GOLD, 18, 0.65, { top: crashed ? -14 : 2 })]}>
            {numerals(score, loaded)}
          </Text>
          <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.right}>
            {`${run.stops.length - missed} of ${run.stops.length} right${row > 2 ? `\u00a0· ${row} in a row` : ""}`}
          </Text>
          {said ? (
            <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.best, said.gold ? { color: GOLD } : null]}>
              {said.text}
            </Text>
          ) : null}
          {cheer && (record || flawless || up) && !still ? <Burst x={wide / 2} y={l.small ? 150 : 190} reach={wide * 0.6} color={GOLD} count={34} rings={2} still={still} seed={total} ms={1600} /> : null}
        </View>

        <Animated.View style={{ opacity: more, transform: [{ translateY: from01(more, 30, 0) }] }} onLayout={(e) => (at.current.list = e.nativeEvent.layout.y)}>
          {/* (VoiceOver has them once, in the rows below, where their stories are.) */}
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", justifyContent: "center", gap: PAST.gap, marginTop: 13 }}>
            {run.marks.map((m, i) => (run.stops[i] ? <Past key={m.id} story={run.stops[i]!} ok={m.ok} size={Math.min(PAST.size, (wide - PAST.gap * (run.marks.length - 1)) / run.marks.length)} onPress={() => reread(i)} /> : null))}
          </View>
          <View style={{ marginTop: 18, gap: 18 }}>
            {looks.length ? <NewLooks looks={looks} first={!before.looks.length} still={still} delay={PAY.first + lit * PAY.apart + 900} onAll={onLooks} /> : null}
            {drew ? <Drawn {...drew} still={still} delay={PAY.first + lit * PAY.apart + 900} onOpen={() => onSky(drew.topic)} /> : null}
            <RankBar points={progress.points} from={before.points} width={wide} still={still} delay={PAY.first + lit * PAY.apart + 500} />
          </View>
          <Text maxFontSizeMultiplier={1.15} accessibilityRole="header" style={[sciFi(loaded, 1.2), styles.section]}>
            WHAT YOU FLEW PAST
          </Text>
          {run.marks.map((m, i) => {
            const s = run.stops[i] && punched(run.stops[i], progress.met, run.day);
            return s ? (
              <View
                key={m.id}
                onLayout={(e) => {
                  at.current.tall[i] = e.nativeEvent.layout.height;
                  if (i === 0) at.current.first = e.nativeEvent.layout.y;
                }}
              >
                <StoryRow key={opened === i ? "open" : "shut"} story={s} ok={m.ok} points={m.points} open={opened === i} onOpen={bringUp} />
              </View>
            ) : null;
          })}
          {/* (After the stories: over them, it was one thing more among all there is to see here at once.) */}
          {more3 && !looks.length ? (
            <View style={{ marginTop: 26 }}>
              <Nearest progress={progress} onHunt={onHunt} onOpen={onLooks} />
            </View>
          ) : null}
        </Animated.View>
      </Animated.ScrollView>
      <TopFade l={l} y={scrolled.y} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: here }]}>
        {/* (All the way dark a little over the card there: half of a heading behind its tag looked like a mistake.) */}
        <BottomFade l={l} over={plate ? plate + 16 : 0} />
      </Animated.View>
      {coming ? (
        <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left + 24, width: wide, top: l.next.y - plate, opacity: more, transform: [{ translateY: from01(more, 30, 0) }] }}>
          <Coming {...coming} streak={streak} small={l.small} width={wide} />
        </Animated.View>
      ) : null}
      <MoreBelow l={l} x={plate ? l.left + 24 + wide * 0.24 : l.cx} y={scrolled.y} here={more} over={plate} still={calm} />
      <View style={{ position: "absolute", left: l.left + 24, width: wide, top: l.next.y, flexDirection: "row", gap: 12 }}>
        <GlassButton title="SHARE" color={GOLD} quiet onPress={share} style={{ flex: 1 }} />
        {run.mode === "daily" ? (
          <GlassButton title={onWeek ? "YOUR WEEK" : "FLY HOME"} main={onWeek !== null} color={onWeek ? GOLD : undefined} hint={onWeek ? "What kind of flier you were" : undefined} onPress={onWeek ?? onHome} style={{ flex: 1.25 }} />
        ) : (
          <GlassButton
            title="FLY AGAIN"
            hint="Another free flight"
            onPress={() => {
              feel.tap();
              onAgain();
            }}
            style={{ flex: 1.25 }}
          />
        )}
      </View>
      <Close l={l} label="Back to the start" onPress={onHome} />
    </View>
  );
}

/** The pictures of what was flown past: how big at most, and how far apart (points). */
const PAST = { size: 37, gap: 7 };

/** One story flown past, as its picture: in gold if you got it, in violet with a ✕ if it got you. Tap it for its story. */
function Past({ story, ok, size, onPress }: { story: Story; ok: boolean; size: number; onPress(): void }) {
  const color = ok ? WON : LOST;
  return (
    <Pressable onPress={onPress} hitSlop={{ top: 8, bottom: 8, left: PAST.gap / 2, right: PAST.gap / 2 }} style={({ pressed }) => [{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", borderWidth: ok ? 1.2 : 1.8, borderColor: withAlpha(color, ok ? 0.7 : 1), backgroundColor: mix("#0b1220", color, ok ? 0.1 : 0.32), transform: [{ scale: pressed ? 0.92 : 1 }] }]}>
      <Text allowFontScaling={false} style={[{ fontSize: size * 0.5, lineHeight: size * 0.66, textAlign: "center" }, girth(story)]}>
        {story.emoji}
      </Text>
      {ok ? null : (
        <GotYou style={{ right: -4, top: -5 }} />
      )}
    </Pressable>
  );
}

/** A picture from My Sky on the landing: how far it reaches from its middle (points), and how long the new part takes to be drawn (ms). */
const DRAWN = { unit: 35, ms: 1300 };

/** A picture in My Sky that got somewhere on this flight: the new part is drawn as you watch, and then it comes alive for a moment. Tap it to see it up there. */
function Drawn({ topic, was, now, all, still, delay, onOpen }: Drew & { still: boolean; delay: number; onOpen(): void }) {
  const loaded = useSciFi();
  const pen = useRef(still ? null : new Animated.Value(0)).current;
  useEffect(() => {
    if (pen) glide(pen, 1, DRAWN.ms, Easing.inOut(Easing.quad), delay).start();
  }, [pen]); // eslint-disable-line react-hooks/exhaustive-deps
  const whole = now >= all;
  const color = whole ? GOLD : mix(CLOUD[topic], "#ffffff", 0.25);
  const said = saidOf(FIGURES[topic], now, all);
  const { unit } = DRAWN;
  const stars = starsIn(topic, all);
  const dot = Math.max(1.4, Math.min(2.4, stars.apart * unit * 0.42));
  // Finished: it gets a burst of its own once the last line is in.
  const [done, setDone] = useState(false);
  const later = useLater();
  useEffect(() => {
    if (whole && !still) later(() => setDone(true), delay + DRAWN.ms);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Pressable
      onPress={() => {
        feel.tap();
        onOpen();
      }}
      accessibilityRole="button"
      accessibilityLabel={`My Sky. ${said} ${now} of ${all} stories about ${TOPICS[topic].name} uncovered.`}
      accessibilityHint="Opens My Sky"
      style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}
    >
      <Pane color={color} pad={0} depth={18}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16, paddingLeft: 14, paddingRight: 15, paddingVertical: 9 }}>
          <View style={{ width: unit * 2, height: unit * 2 }}>
            <Stunt topic={topic} unit={unit} cue={1} after={delay + DRAWN.ms + (whole ? 700 : 250)} still={still} reach={0.45} quiet>
              <Drawing topic={topic} share={now / all} was={was / all} x={unit} y={unit} unit={unit} pen={pen} />
              {stars.at.slice(0, now).map(([x, y], i) => {
                const size = i < was ? dot : dot + 1.6;
                return <View key={i} style={{ position: "absolute", left: unit + x * unit - size / 2, top: unit - y * unit - size / 2, width: size, height: size, borderRadius: size / 2, backgroundColor: i < was ? withAlpha("#dbe4ff", 0.75) : "#ffffff" }} />;
              })}
            </Stunt>
            {done ? <Burst x={unit} y={unit} reach={unit * 2} color={GOLD} count={16} rings={1} still={still} seed={all} ms={900} /> : null}
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
              <Text maxFontSizeMultiplier={1.1} style={[sciFi(loaded, 1.2), { color, fontSize: 11.5 }]}>
                MY SKY
              </Text>
              <Text maxFontSizeMultiplier={1.15} style={{ color: N.link, fontSize: 14, fontWeight: "600" }}>
                See it ›
              </Text>
            </View>
            <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.cardTitle, { marginTop: 4 }]}>
              {said}
            </Text>
            <Text maxFontSizeMultiplier={MAX_TEXT} style={{ color: N.text2, fontSize: 14, lineHeight: 19, marginTop: 3 }}>
              {TOPICS[topic].sky}: {now} of {all} uncovered
            </Text>
          </View>
        </View>
      </Pane>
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
            <Text maxFontSizeMultiplier={1.1} style={[sciFi(loaded, 1.2), { color, fontSize: 11.5 }]}>
              {left === 1 ? "ONE TO GO" : "NEXT LOOK"}
            </Text>
            <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.cardTitle, { marginTop: 4 }]}>
              {toEarn(look, progress)}
            </Text>
            {goal > 1 ? (
              <View style={{ marginTop: 7 }}>
                <Dots have={have} goal={goal} size={6.5} color={color} />
              </View>
            ) : null}
          </View>
        </Pressable>
        {go && trick ? <HuntPill trick={trick} color={color} onPress={go} /> : null}
      </View>
    </Pane>
  );
}

/** A sphere paying out: it swells for a moment and sparks. */
function PaidOut({ color, orb, still }: { color: string; orb: number; still: boolean }) {
  const v = useArrive(still, 0, 380, true);
  return (
    <>
      <Burst x={orb / 2} y={orb / 2} reach={orb * 1.3} color={color} count={9} rings={1} still={still} seed={orb} ms={700} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", opacity: from01(v, 0, 1), transform: [{ scale: from01(v, 0.3, 1, true) }] }]}>
        <Text allowFontScaling={false} accessible={false} style={[{ color: "#ffffff", fontSize: orb * 0.27, lineHeight: orb * 0.36, fontWeight: "900", letterSpacing: -0.2 }, glowText(mix(color, "#000000", 0.7), 4, 0.95)]}>
          +{SCORE.sphere}
        </Text>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  verdict: { color: N.text, fontSize: 17, lineHeight: 23, fontWeight: "600", textAlign: "center", marginTop: 8 },
  right: { color: N.text, fontSize: 16, lineHeight: 21, fontWeight: "700" },
  best: { textAlign: "center", color: N.text2, fontSize: 15, lineHeight: 21, fontWeight: "600", marginTop: 1 },
  cardTitle: { color: "#ffffff", fontSize: 16.5, lineHeight: 21.5, fontWeight: "800" },
  section: { color: N.text2, fontSize: 12.5, marginTop: 26, marginBottom: 2 },
});
