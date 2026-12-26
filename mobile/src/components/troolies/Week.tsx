import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Platform, Pressable, Share, StyleSheet, Text, View, type HostInstance, type ScrollViewInstance, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { dayNamed, planetOf } from "../../lib/troolies/days";
import { dayInText, type Met } from "../../lib/troolies/flight";
import { inTwo, wordWidth, wordsSize, type Layout } from "../../lib/troolies/layout";
import { fitted } from "../../lib/troolies/looks";
import { unstranded } from "../../lib/troolies/quotes";
import { commas } from "../../lib/troolies/share";
import { TRICKS } from "../../lib/troolies/tricks";
import type { Claim, Trick } from "../../lib/troolies/types";
import { FLIERS, calledAs, evenParts, lineUp, weekText, type Told } from "../../lib/troolies/week";
import { DEAF_MS } from "./Act";
import { BigType } from "./BigType";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { GlassButton, Pane } from "./Glass";
import { Close } from "./Hud";
import { HuntPill } from "./HuntPill";
import { GOLD, LOST, MAX_TEXT, N, OO, sciFi, useGrown } from "./look";
import { bounce, from01, useArrive, useLater } from "./motion";
import { OO_SHAPE, Oo, hangOf, ooWidth, upOf, useWorn, type OoMood } from "./Oo";
import { SmallPlanet } from "./Planet";
import { Selves } from "./Selves";
import { StoryRow } from "./StoryRow";
import { Pop } from "./TableBits";
import { BottomFade, TopFade, slowly, useBringUp, useScrolled } from "./TopFade";
import { WhichOne, lineOf } from "./WhichOne";

/** How it's told (ms): when the first of the seven planets lights up, how long from one to the next, the breath held before you're told what you were, and when what Oo says and the rest come after that. */
const TELL = { from: 700, each: 150, breath: 1000, says: 750, rest: 1500 };
/** How far the heading's second line reaches below the ✕'s dark (points). */
const HEAD_MORE = 12;

/**
 * Your week, over (week.ts): its seven planets light up one by one, the ones you flew, each with its
 * score; then you say which of three kinds of flier was you (WhichOne.tsx); and down comes the one you
 * were, with Oo dressed for it. Then what Oo has to say about that, how many you got right, the kind of lie that got you most, with a chance to get
 * even, and the one story of the week to tell at dinner. A tap tells it all at once. `story`: that
 * one, and how it went. `back`: back from getting even, with this many caught, and nothing left to tell.
 */
export function Week({
  l,
  still: calm,
  told,
  story,
  back,
  met,
  onTold,
  onHunt,
  onHome,
}: {
  l: Layout;
  still: boolean;
  told: Told;
  story: Claim | null;
  back?: number;
  met: Record<string, Met | undefined>;
  onTold(): void;
  /** Off after one more lie of a kind; null when there's none to find. */
  onHunt(trick: Trick): (() => void) | null;
  onHome(): void;
}) {
  const again = back !== undefined;
  const still = calm || again;
  const loaded = useSciFi();
  const later = useLater();
  const scrolled = useScrolled();
  const s = l.small;
  const { tally, id, days, best, trick, was, all } = told;
  const [three] = useState(() => (again ? [] : lineUp(told)));
  /** Whether you still have to say which one was you. */
  const ask = three.length > 0;
  const [picked, setPicked] = useState(false);
  const pickedAt = useRef(0);
  /** Oo's eyes while you're picking: down on the three under it. */
  const lookX = useRef(new Animated.Value(0)).current;
  const lookY = useRef(new Animated.Value(0.8)).current;
  const { name, wears, says } = FLIERS[id];
  const flew = days.filter((d) => d.score !== null);
  // How far it has been told: how many of the days, the name, what Oo says, and all the rest.
  const [lit, setLit] = useState(still ? days.length : 0);
  const [step, setStep] = useState(still && !ask ? 3 : 0);
  const [mood, setMood] = useState<OoMood>("calm");
  const at = useRef(again ? 3 : 0);
  /** On to a step, unless it's already past it (it was tapped through). */
  const upTo = (n: number) => {
    if (at.current >= n) return;
    const from = at.current;
    at.current = n;
    setLit(days.length);
    setStep(n);
    if (from > 0) return;
    feel.win();
    onTold();
    setMood("wow");
    later(() => setMood("wink"), 1100);
    if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibility(`This week you were ${calledAs(id)}. ${says(tally)}`);
  };
  /** Out with it: the name, what Oo says, and the rest. */
  const tell = (in_: number) => {
    later(() => upTo(1), in_);
    later(() => upTo(2), in_ + TELL.says);
    later(() => upTo(3), in_ + TELL.rest);
  };
  useEffect(() => {
    if (still) {
      if (!ask) later(() => upTo(3), 300);
      return;
    }
    days.forEach((d, i) =>
      later(() => {
        if (at.current) return;
        // (They may all be lit already: a tap did that.)
        setLit((n) => Math.max(n, i + 1));
        if (d.score !== null) feel.tick();
      }, TELL.from + i * TELL.each),
    );
    if (!ask) tell(TELL.from + days.length * TELL.each + TELL.breath);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const wide = l.cw - 48;
  const grown = useGrown();
  const [first, ...words] = name;
  const size = Math.min(s ? 38 : Math.min(54, l.page.h * 0.0565), ...words.map((w) => (wide - 6) / wordWidth(w.toUpperCase())));
  const wearing = useWorn();
  const worn = again ? wears : wearing;
  const on = step ? wears : worn;
  // Oo stands on the name, with room over it for the hat it's about to get, and under it for what hangs down.
  const room = s ? 18 : 30;
  const fit = fitted(s ? 36 : 50, Math.max(upOf(worn), upOf(wears)), room);
  const hang = Math.max(hangOf(worn), hangOf(wears)) * fit.eye;
  const small = Math.min(s ? 27 : 32, (l.cw - 28) / days.length / 1.56);
  const row = lineOf(wide, s, l.page.h);

  const frame = useRef<HostInstance>(null);
  const page = useRef<ScrollViewInstance>(null);
  const bringUp = useBringUp({ frame, page, at: scrolled.at, top: l.hud.y + l.hud.h + HEAD_MORE + 8, bottom: l.next.y - 14 - slowly(l), calm: still });
  const share = () => void Share.share({ message: weekText(told) }).catch(() => {});
  const right = tally.right.join(" of ");
  const bestDay = days.find((d) => d.score === best);
  const m = story && met[story.id];
  return (
    <View ref={frame} collapsable={false} style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.ScrollView
        ref={page}
        style={StyleSheet.absoluteFill}
        scrollEnabled={step > 2}
        onScroll={scrolled.onScroll}
        scrollEventThrottle={scrolled.scrollEventThrottle}
        contentContainerStyle={{ paddingTop: l.hud.y + l.hud.h + (s ? 10 : 20), paddingBottom: l.h - l.next.y + 26 + slowly(l), paddingLeft: l.left + 24, width: l.left + 24 + wide }}
        showsVerticalScrollIndicator={false}
      >
        <View accessible accessibilityLabel={`You flew ${flew.length} of its 7 days.${bestDay ? ` Your best flight: ${commas(best)} points, on ${dayNamed(planetOf(bestDay.day))}.` : ""}`} style={{ flexDirection: "row", justifyContent: "space-between", marginHorizontal: -12 }}>
          {days.map((d, i) => (
            <Day key={d.day} {...d} on={i < lit} best={d.score === best} size={small} wide={(wide + 24) / days.length} still={still} />
          ))}
        </View>
        <View pointerEvents="none" style={{ alignItems: "center", marginTop: room + (s ? 4 : 8), paddingTop: fit.down }}>
          <Oo size={fit.eye} still={calm} mood={mood} wear={on} look={ask && !step ? { x: lookX, y: lookY } : undefined} />
        </View>
        {/* (The room for it is there from the start, so nothing jumps as it comes down. And a little under Oo, for a nose that honks.) */}
        <View style={{ alignItems: "center", marginTop: hang + (s ? 3 : 5), height: ask && !step ? row.top + row.h : (s ? 18 : 23) + words.length * size * 1.2 + 6 }}>
          {step ? (
            <Pop still={still}>
              <View accessible accessibilityRole="header" accessibilityLabel={`This week you were ${calledAs(id)}`} style={{ alignItems: "center" }}>
                <Text allowFontScaling={false} style={[sciFi(loaded, 1), { color: "#ffffff", fontSize: s ? 13.5 : 16, lineHeight: s ? 18 : 23 }]}>
                  {first}
                </Text>
                {words.map((w) => (
                  <BigType key={w} text={w} size={size} color={GOLD} silent style={{ marginTop: -size * 0.6 - 0.02 * size }} />
                ))}
              </View>
            </Pop>
          ) : ask ? (
            lit >= days.length ? (
              <WhichOne
                told={told}
                ids={three}
                line={row}
                width={wide}
                small={s}
                still={still}
                eyes={{ x: (wide - ooWidth(fit.eye) + fit.eye) / 2, y: -hang - (s ? 3 : 5) - fit.eye / 2, apart: fit.eye * OO_SHAPE.apart }}
                lookX={lookX}
                onPick={() => {
                  pickedAt.current = Date.now();
                  setPicked(true);
                }}
                onDone={() => (still ? upTo(3) : tell(0))}
              />
            ) : null
          ) : (
            <Drum still={still} on={lit >= days.length} text={s ? "SO, YOU WERE…" : "THIS WEEK, YOU WERE…"} />
          )}
          {step && !again ? <Burst x={wide / 2} y={size * 0.9} reach={wide * 0.62} color={GOLD} count={36} rings={3} still={still} seed={tally.right[1] * 7 + tally.right[0]} ms={1500} /> : null}
        </View>
        {step > 1 ? (
          <Rise still={still}>
            <View style={{ marginTop: s ? 8 : 14 }}>
              <Pane color={OO} fill="#0a1826" solid={0.96} pad={0} depth={12} radius={18}>
                <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.says, s ? { fontSize: 17, lineHeight: 22.5, paddingVertical: 10 } : null]}>
                  {inTwo(says(tally), wide - 2 * styles.says.paddingHorizontal - 3, (s ? 17 : styles.says.fontSize) * grown)}
                </Text>
              </Pane>
              {/* (Over the glass, whose edge opens where it points up at Oo.) */}
              <View pointerEvents="none" style={styles.tail}>
                <View style={styles.point} />
              </View>
            </View>
          </Rise>
        ) : null}
        {step > 2 ? (
          <Rise still={still}>
            <View style={{ alignItems: "center", marginTop: s ? 13 : 20 }}>
              <Line style={styles.right} parts={was?.better ? [`${right} right.`, "Better than last week!"] : [`${right} right`]} />
              {/* (Not the first time: one by itself is no row.) */}
              {all.length > 1 ? (
                <View style={{ marginTop: s ? 9 : 14 }}>
                  <Selves ids={all} width={wide} />
                </View>
              ) : null}
            </View>
            {trick ? <GotYou trick={trick} back={back} onHunt={onHunt} width={wide} grown={grown} style={{ marginTop: s ? 14 : 18 }} /> : null}
            {story ? (
              <>
                <Text maxFontSizeMultiplier={1.15} accessibilityRole="header" style={[sciFi(loaded, 1.2), styles.section, s ? { marginTop: 18 } : null]}>
                  TELL THIS ONE AT DINNER
                </Text>
                <StoryRow story={story} ok={m?.n ? m.ok > 0 : null} joke onOpen={bringUp} />
              </>
            ) : null}
          </Rise>
        ) : null}
      </Animated.ScrollView>
      <TopFade l={l} y={scrolled.y} more={HEAD_MORE} />
      <View pointerEvents="none" style={{ position: "absolute", left: l.left + 60, width: l.cw - 120, top: l.hud.y, height: l.hud.h, alignItems: "center", justifyContent: "center" }}>
        <Text accessibilityRole="header" allowFontScaling={false} style={[sciFi(loaded, 2), { color: "#ffffff", fontSize: 17 }]}>
          YOUR WEEK
        </Text>
        <Text maxFontSizeMultiplier={1.15} style={{ color: N.text2, fontSize: 13.5, marginTop: 2 }}>
          {`${dayInText(days[0]!.day)} to ${dayInText(days[days.length - 1]!.day)}`}
        </Text>
      </View>
      {/* A tap anywhere hurries it along: before you've said which one was you, it only lights up what's left of the week, and the second tap of two on the one you picked isn't one. (It's always here, and lets touches through when there's nothing to hurry: take away what a finger is resting on, and an iPhone loses the next tap.) */}
      <View collapsable={false} pointerEvents={step > 2 || (ask && !step && lit >= days.length && !picked) ? "none" : "auto"} style={StyleSheet.absoluteFill}>
        <Pressable
          onPress={() => {
            if (ask && !picked) setLit(days.length);
            else if (Date.now() - pickedAt.current > DEAF_MS) upTo(3);
          }}
          accessible={false}
          style={StyleSheet.absoluteFill}
        />
      </View>
      {step > 2 ? (
        <Rise still={still} style={StyleSheet.absoluteFill}>
          <BottomFade l={l} />
          <View style={{ position: "absolute", left: l.left + 24, width: wide, top: l.next.y, flexDirection: "row", gap: 12 }}>
            <GlassButton title="SHARE" color={GOLD} quiet onPress={share} style={{ flex: 1 }} />
            <GlassButton title="FLY HOME" onPress={onHome} style={{ flex: 1.25 }} />
          </View>
        </Rise>
      ) : null}
      <Close l={l} label="Back to the start" onPress={onHome} />
    </View>
  );
}

/** One of the seven days: a dark spot, where its planet lights up if you flew it, with its score, the best one's in gold. */
function Day({ planet, score, on, best, size, wide, still }: Told["days"][number] & { on: boolean; best: boolean; size: number; wide: number; still: boolean }) {
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (on && !still) bounce(v, 1, 5, 120).start();
  }, [on, still, v]);
  const flew = score !== null;
  return (
    <View style={{ width: wide, alignItems: "center" }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.2, borderColor: withAlpha("#94a3b8", 0.4), backgroundColor: withAlpha("#0b1220", 0.6) }}>
        {flew ? (
          <Animated.View style={{ position: "absolute", left: -1.2, top: -1.2, opacity: from01(v, 0, 1), transform: [{ scale: from01(v, 0.3, 1, true) }] }}>
            <SmallPlanet id={planet} size={size} />
          </Animated.View>
        ) : null}
      </View>
      <Animated.Text allowFontScaling={false} numberOfLines={1} style={{ color: best ? GOLD : N.text2, fontSize: 12, lineHeight: 16, fontWeight: best ? "900" : "700", marginTop: 8, opacity: from01(v, 0, 1) }}>
        {flew ? commas(score) : ""}
      </Animated.Text>
    </View>
  );
}

/** What's beside the words of how it got you (points): the sign, the button, and all that's around them. */
const BESIDE = { sign: 34, pill: 107, around: 55 };

/** The kind of lie that got you the most, and a chance to get even: hunts for ones like it, until you've caught as many (`back`, so far). The button goes under the words where they'd get too small next to it. */
function GotYou({ trick, back = 0, onHunt, width, grown, style }: { trick: NonNullable<Told["trick"]>; back?: number; onHunt(trick: Trick): (() => void) | null; width: number; grown: number; style: StyleProp<ViewStyle> }) {
  const { id, times } = trick;
  const even = back >= times;
  // (Which lie it is, is settled once.)
  const go = useMemo(() => (even ? null : onHunt(id)), [id, even]); // eslint-disable-line react-hooks/exhaustive-deps
  const parts = evenParts(trick, back).map(unstranded);
  const sizeIn = (room: number) => Math.min(...parts.map((x) => wordsSize(x, room / grown, styles.got.fontSize, 0)));
  const room = width - BESIDE.sign - BESIDE.around;
  const beside = sizeIn(room - (go ? BESIDE.pill : 0));
  const under = beside < 13.5;
  const size = under ? sizeIn(room) : beside;
  const pill = go ? <HuntPill trick={id} color={GOLD} even onPress={go} /> : null;
  return (
    <Pane color={even ? GOLD : LOST} pad={0} depth={14} style={style}>
      <View style={styles.gotYou}>
        <Text allowFontScaling={false} accessible={false} style={styles.sign}>
          {TRICKS[id].sign}
        </Text>
        <Line parts={parts} style={[styles.got, { fontSize: size, lineHeight: size * 1.31 }]} row={styles.gotRow} />
        {under ? null : pill}
      </View>
      {under && pill ? <View style={styles.pillUnder}>{pill}</View> : null}
    </Pane>
  );
}

/** What's said while the breath is held. */
function Drum({ on, text, still }: { on: boolean; text: string; still: boolean }) {
  const loaded = useSciFi();
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (on && !still) bounce(v, 1, 9, 50).start();
  }, [on, still, v]);
  return (
    <Animated.Text allowFontScaling={false} style={[sciFi(loaded, 1), { color: N.text, fontSize: 15.5, lineHeight: 22, marginTop: 12, opacity: v }]}>
      {text}
    </Animated.Text>
  );
}

/** A line (in the middle, unless `row` says otherwise) that breaks between its parts, on a narrow screen, and not inside one. */
const Line = ({ parts, style, row }: { parts: string[]; style: StyleProp<TextStyle>; row?: StyleProp<ViewStyle> }) => (
  <View accessible accessibilityLabel={parts.join(" ")} style={[styles.line, row]}>
    {parts.map((x) => (
      <Text key={x} maxFontSizeMultiplier={MAX_TEXT} style={style}>
        {x}
      </Text>
    ))}
  </View>
);

/** Something more, coming up from below. */
function Rise({ still, style, children }: { still: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const v = useArrive(still, 0, 560);
  return (
    <Animated.View pointerEvents="box-none" style={[style, { opacity: v, transform: [{ translateY: from01(v, 22, 0) }] }]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  says: { color: "#ffffff", fontSize: 19, lineHeight: 25, fontWeight: "800", textAlign: "center", paddingHorizontal: 18, paddingVertical: 14 },
  tail: { position: "absolute", alignSelf: "center", top: -10.5, width: 30, height: 12.2, overflow: "hidden", alignItems: "center" },
  point: { marginTop: 3.6, width: 18, height: 18, borderTopLeftRadius: 3, borderTopWidth: 1.5, borderLeftWidth: 1.5, borderColor: withAlpha(OO, 0.85), backgroundColor: mix("#0a1826", "#ffffff", 0.16), transform: [{ rotate: "45deg" }] },
  line: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", columnGap: 5 },
  right: { color: "#ffffff", fontSize: 17.5, lineHeight: 24, fontWeight: "800", textAlign: "center" },
  gotYou: { flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 15, paddingRight: 13, paddingVertical: 11 },
  sign: { fontSize: 25, lineHeight: 32 },
  gotRow: { flex: 1, justifyContent: "flex-start" },
  got: { color: "#ffffff", fontSize: 16, lineHeight: 21, fontWeight: "700" },
  pillUnder: { alignItems: "flex-end", paddingRight: 13, paddingBottom: 13, marginTop: -2 },
  section: { color: N.text2, fontSize: 12.5, marginTop: 26, marginBottom: 2 },
});
