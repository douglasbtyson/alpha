import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, PanResponder, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
import { mix, withAlpha } from "../../lib/glass";
import { openLink } from "../../lib/links";
import { PRINT, printSize, printSpot, wordWidth, type Layout } from "../../lib/troolies/layout";
import { fitted, lookFor, type LookId } from "../../lib/troolies/looks";
import { commas } from "../../lib/troolies/share";
import { currentProgress } from "../../lib/troolies/store";
import { TRICKS } from "../../lib/troolies/tricks";
import type { Story, Trick } from "../../lib/troolies/types";
import { useSciFi } from "../../lib/fonts";
import { BigType } from "./BigType";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { GlassButton, Pane } from "./Glass";
import { GOLD, LIE, LOST, MAX_TEXT, N, TROO, WON, ball, girth, sciFi } from "./look";
import { bounce, from01, glide, useArrive, useFloat, useLater } from "./motion";
import { NewLookPlate, TowardLook } from "./NewLooks";
import { Oo, OoDressing, ooWidth, upOf, useWorn, type OoMood } from "./Oo";
import { usePhoto } from "./photos";
import { Poke } from "./Poke";
import { Print, PrintBig, TILT, type PrintAt } from "./RealPicture";
import { Stump } from "./Stump";

const NONE: readonly LookId[] = [];
/** The glass of a story you got right: night blue inside its gold edge. */
const WON_GLASS = "#131f3d";
/** When a look just earned drops onto Oo, how long until the next one, and how long Oo is amazed at it (ms). */
const DRESS = { first: 1150, apart: 2100, wowMs: 1300 };
/**
 * The two beats a story is told in (ms). First just the punch line, big, with its picture bouncing in
 * under it at `picture`; then, from `tell` (a little later when it got you, since there's more to take
 * in), the picture hops up into the corner and the story comes in under the line. A touch goes straight
 * to the story, and the button is there from `button`, so nobody waits for either.
 */
const BEAT = { picture: 360, tell: 1150, missed: 1450, moveMs: 430, button: 700, flickable: 400 };
/** When the stamp lands (ms). */
const STAMP_AT = 370;
/**
 * How big the words are (points), from roomy to snug: a story too tall for its glass steps down until it
 * fits, so on a small iPhone, or with the iPhone's larger text, it's still there whole. Only what's too
 * tall even then scrolls. `under` and `tight` are the punch line and the story when the lie they answer
 * is told over them.
 */
const SNUG = [
  { punch: 26, under: 23, story: 17, tight: 16, lead: 1.42, said: 14.5, gap: 1 },
  { punch: 23, under: 21, story: 16, tight: 15.5, lead: 1.37, said: 14, gap: 0.75 },
  { punch: 21, under: 20, story: 15, tight: 14.5, lead: 1.32, said: 13.5, gap: 0.5 },
] as const;
const line = (size: number, lead: number) => ({ fontSize: size, lineHeight: Math.round(size * lead * 2) / 2 });
/** Flicking the glass up flies on: how far it's dragged, or how quick a shorter flick is (points, points a ms). */
const FLICK = { far: 100, let: 52, quick: 0.5, short: 16 };

/**
 * The true story, told once a stop is answered. First of all how you did, as a stamp that comes down in
 * gold (you got it) or violet (it got you), with what it was under it. The glass turns over to the punch
 * line and a big picture; then the picture hops into the corner and what really happened comes in, with
 * what was said to read again, how it fools people, and the page that settles it, whose photo comes
 * out from under the glass (RealPicture.tsx). A look the answer earned drops onto Oo's head here.
 * "Fly on", or flicking the glass up, goes to the next stop.
 */
export function Reveal({
  l,
  still,
  story,
  stamp,
  ok,
  you,
  truth,
  word,
  setup,
  sure,
  points,
  said,
  trick,
  tip,
  ours,
  turned,
  oo,
  party,
  next,
  onNext,
  extra,
}: {
  l: Layout;
  still: boolean;
  story: Story;
  /** How it went, in a word or two; for Time Warp, the year. */
  stamp: string;
  ok: boolean;
  /** What you said, when it was wrong: "You said TROO." */
  you?: string;
  /** What it was, when that's troo or a lie. */
  truth?: { text: string; troo: boolean };
  /** A word on it. */
  word?: string;
  points: number;
  /** What the punch line answers, over it: the lie, when it was one of several things said and it got you; and how a story goes, when it was told the other way around. */
  setup?: string;
  /** What `setup` was, when it wasn't a lie: it really is troo. */
  sure?: boolean;
  /** What was said, to read again under the story: when it got you, or when the stamp and the story don't say it. */
  said?: string;
  trick?: Trick | null;
  /** How the trick works is told too: it fooled you, or it's still new to you. */
  tip?: boolean;
  /** The lie was the game's own invention: the badge owns up to it, in place of a trick's name. */
  ours?: boolean;
  /** You had met this one, and it came back told the other way around: the badge says so. */
  turned?: boolean;
  /** What Oo has to say about it. */
  oo?: string;
  /** Told to a room full of people (Table.tsx): nothing about your own looks, or for one friend. */
  party?: boolean;
  next: string;
  /** (False when it isn't going anywhere yet: it can be asked again.) */
  onNext(): boolean | void;
  /** What else the stop has to tell, under the story, in words of this size. */
  extra?(size: number): ReactNode;
}) {
  const loaded = useSciFi();
  const later = useLater();
  const drop = useRef(new Animated.Value(0)).current;
  const thud = useRef(new Animated.Value(0)).current;
  const page = useRef<ScrollViewInstance>(null);
  const flip = useArrive(still, 0, 380);
  const rest = useArrive(still, still ? 0 : 620, 520);
  const ready = useArrive(still, still ? 0 : BEAT.button, 360);
  useEffect(() => {
    if (still) {
      drop.setValue(1);
      return;
    }
    glide(drop, 1, 280, Easing.in(Easing.cubic), STAMP_AT - 280).start();
    later(() => {
      feel.stamp();
      thud.setValue(1);
      bounce(thud, 0, 4, 240).start();
    }, STAMP_AT);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The second beat: 0 while there's only the punch line and the picture, 1 once the story is told.
  const tale = useRef(new Animated.Value(still ? 1 : 0)).current;
  const [told, setTold] = useState(still);
  const now = useRef({ told: still, tall: false, open: still, gone: false, big: false });
  const tell = () => {
    if (now.current.told) return;
    now.current.told = true;
    setTold(true);
    glide(tale, 1, BEAT.moveMs, Easing.inOut(Easing.cubic)).start();
  };
  useEffect(() => {
    if (still) return;
    later(tell, ok ? BEAT.tell : BEAT.missed);
    later(() => (now.current.open = true), BEAT.flickable);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Flicked up, the glass comes along a little and then flies on. It sets off as soon as it has gone far
  // enough, so a lift the phone never reports can't leave it hanging.
  const lift = useRef(new Animated.Value(0)).current;
  const fly = useRef(() => {});
  fly.current = () => {
    if (now.current.gone) return;
    now.current.gone = true;
    feel.tap();
    if (onNext() === false) now.current.gone = false;
  };
  const flick = useMemo(() => {
    const free = () => now.current.open && !now.current.tall && !now.current.gone && !now.current.big;
    const back = () => bounce(lift, 0, 7, 110).start();
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !now.current.told,
      onMoveShouldSetPanResponder: (_e, g) => free() && g.dy < -9 && -g.dy > Math.abs(g.dx) * 1.3,
      onPanResponderGrant: () => tell(),
      onPanResponderMove: (_e, g) => {
        if (!free()) return;
        lift.setValue(Math.max(-64, Math.min(0, g.dy * 0.55)));
        if (g.dy < -FLICK.far) fly.current();
      },
      onPanResponderRelease: (_e, g) => {
        if (free() && ((g.dy < -FLICK.let && g.vy < 0.1) || (g.dy < -FLICK.short && g.vy < -FLICK.quick))) fly.current();
        else back();
      },
      onPanResponderTerminate: back,
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // What Oo came with, and then each look this answer earned, one after another.
  const came = useWorn();
  const won = useContext(OoDressing)?.won ?? NONE;
  // How far along Oo's next look is, is for those who've flown a couple of times: at first there's enough to take in.
  const [collecting] = useState(() => currentProgress().flights >= 2);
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

  const headH = l.small ? 88 : 114;
  const top = l.route + (l.small ? 10 : 18);
  const color = ok ? WON : LOST;
  const size = Math.min(l.small ? 42 : 54, (l.cw - 146) / wordWidth(stamp));
  const eye = l.small ? 46 : 56;
  const fit = fitted(eye, Math.max(upOf(came), ...won.map(upOf)), l.small ? 24 : 42);
  const paneTop = top + headH + (l.small ? 6 : 12);
  const paneW = l.cw - 36;
  const most = l.next.y - (top + headH) - (l.small ? 18 : 32);
  const [snug, setSnug] = useState(0);
  const words = SNUG[snug]!;
  const pad = l.small || snug ? 16 : 20;
  const mood: OoMood = amazed ? "wow" : put ? "calm" : ok ? "wink" : "oops";
  const shift = useMemo(
    () => ({
      stamp: { opacity: drop.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.6, 1] }), transform: [{ scale: drop.interpolate({ inputRange: [0, 1], outputRange: [3.4, 1] }) }, { rotate: "-3deg" }] },
      // It turns over to face you; with Reduce Motion, it fades in.
      pane: { opacity: flip.interpolate({ inputRange: [0, still ? 1 : 0.25], outputRange: [still ? 0 : 0.45, 1], extrapolate: "clamp" }), transform: [{ translateY: Animated.add(lift, thud.interpolate({ inputRange: [-1, 1], outputRange: [-7, 7] })) }, { scaleX: flip.interpolate({ inputRange: [0, 1], outputRange: [still ? 1 : 0.02, 1] }) }] },
      tale: { opacity: tale.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 0, 1] }), transform: [{ translateY: from01(tale, 14, 0) }] },
    }),
    [drop, flip, thud, lift, tale, still],
  );

  // The glass and the punch line, measured, to know where the picture goes.
  const [glassH, setGlassH] = useState(0);
  const [punchEnd, setPunchEnd] = useState(0);
  const [viewH, setViewH] = useState(0);
  const [pageH, setPageH] = useState(0);
  const [toRead, setToRead] = useState(true);
  const over = viewH > 0 && pageH > viewH + 1;
  const tall = over && snug === SNUG.length - 1;
  now.current.tall = tall;
  useEffect(() => {
    if (!over || tall) return;
    setSnug((n) => n + 1);
    // Measured again at the new size before it's judged again.
    setPageH(0);
  }, [over, tall]);

  // The photo from the story's page, once it's here and the story is told: under the glass if there's room, or on its corner.
  const photo = usePhoto(story);
  const [big, setBig] = useState(false);
  now.current.big = big;
  // (The one at rest goes away a moment after the big one is over it, so there's no gap between them.)
  const [covered, setCovered] = useState(false);
  const look = () => {
    setBig(true);
    setCovered(false);
    later(() => setCovered(true), 100);
  };
  const under = photo && glassH ? printSpot(l, photo.ratio, paneTop + glassH + GLASS_EDGE) : null;
  const at: PrintAt | null = !photo || !told || !glassH ? null : under ? { x: l.cx, ...under, tilt: TILT.under } : { x: l.left + 18 + paneW - PRINT.corner / 2 + 9, y: paneTop + 28, scale: PRINT.corner / printSize(l, photo.ratio).w, tilt: TILT.corner };
  const print = photo && at ? <Print l={l} still={still} photo={photo} story={story} at={at} slot={under ? paneTop + glassH + GLASS_EDGE - PRINT.tuck : null} lift={lift} away={big && covered} onOpen={look} /> : null;

  return (
    <View style={StyleSheet.absoluteFill} {...flick.panHandlers}>
      <View pointerEvents="box-none" style={{ position: "absolute", zIndex: 1, left: l.left + 20, width: l.cw - 40, top, height: headH, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <View pointerEvents="none" style={{ flexShrink: 1 }}>
          <Animated.View style={[{ alignSelf: "flex-start" }, shift.stamp]}>
            <BigType text={stamp} size={size} color={color} />
          </Animated.View>
          <Animated.View style={{ marginTop: 6, opacity: rest }}>
            <Text maxFontSizeMultiplier={MAX_TEXT} style={{ color: N.text, fontSize: 15.5, fontWeight: "700" }}>
              {you ? `${you} ` : null}
              {truth ? <Text style={{ color: truth.troo ? TROO : LIE, fontWeight: "900" }}>{truth.text} </Text> : null}
              {word}
              {/* (In the same text as the words, so it goes on their last line when there's room.) */}
              {points > 0 ? <Text style={[sciFi(loaded, 0.6), { color: GOLD, fontSize: 14 }]}>{`${you || truth || word ? "  " : ""}+${commas(points)}`}</Text> : null}
            </Text>
          </Animated.View>
        </View>
        <Animated.View style={{ width: ooWidth(eye), height: eye, marginRight: 2, alignItems: "center", paddingTop: fit.down, transform: [{ scale: flip.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }], opacity: flip }}>
          {put ? <Burst key={put} x={ooWidth(eye) / 2} y={fit.down} reach={96} color={GOLD} count={20} rings={2} still={still} seed={put + 40} ms={1100} /> : null}
          <Poke still={still} size={fit.eye} right wear={on} say={won.length ? undefined : oo}>
            {(poked) => <Oo size={fit.eye} mood={poked ?? mood} still={still} wear={on} />}
          </Poke>
        </Animated.View>
      </View>
      {still ? null : <LateBurst x={l.left + 20 + (size * wordWidth(stamp)) / 2} y={top + headH * 0.42} color={color} />}
      {under ? print : null}

      <Animated.View style={[{ position: "absolute", left: l.left + 18, width: paneW, top: paneTop, maxHeight: most + 2 }, shift.pane]} onLayout={(e) => setGlassH(e.nativeEvent.layout.height)}>
        <Pane color={color} fill={ok ? WON_GLASS : undefined} strong solid={0.88} pad={0} style={{ flexShrink: 1 }}>
          <ScrollView
            ref={page}
            style={{ maxHeight: most }}
            contentContainerStyle={{ padding: pad }}
            indicatorStyle="white"
            // Only on the smallest iPhones, or with larger text, is it still taller than its glass: it scrolls then, and the arrow says so.
            scrollEnabled={tall}
            onScroll={(e) => setToRead(e.nativeEvent.contentOffset.y + e.nativeEvent.layoutMeasurement.height < e.nativeEvent.contentSize.height - 12)}
            scrollEventThrottle={64}
            onLayout={(e) => setViewH(e.nativeEvent.layout.height)}
            onContentSizeChange={(_w, h) => {
              setPageH(h);
              page.current?.flashScrollIndicators?.();
            }}
            bounces={false}
          >
            {setup ? (
              <View style={styles.setup}>
                <TruthMark troo={Boolean(sure)} size={18} />
                <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.setupText, line(words.said, 1.31)]}>
                  {setup}
                </Text>
              </View>
            ) : null}
            <Text maxFontSizeMultiplier={MAX_TEXT} accessibilityRole="header" onLayout={(e) => setPunchEnd(e.nativeEvent.layout.y + e.nativeEvent.layout.height)} style={[styles.punch, line(setup ? words.under : words.punch, 1.21)]}>
              {story.punch}
            </Text>
            <Animated.View style={shift.tale} pointerEvents={told ? "auto" : "none"}>
              <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.story, line(setup ? words.tight : words.story, words.lead), { marginTop: 8 * words.gap }]}>
                {story.story}
              </Text>
              {said ? <Said text={said} troo={truth?.troo} size={words.said} /> : null}
              {extra?.(words.said)}
              {trick || turned || ours ? (
                <View style={{ marginTop: 13 * words.gap }}>
                  <View style={styles.how}>
                    <View style={[styles.badge, { borderColor: withAlpha(N.hue.violet, 0.8), backgroundColor: withAlpha(N.hue.violet, 0.2) }]}>
                      <Text maxFontSizeMultiplier={1.15} style={[sciFi(loaded, 0.8), { color: mix(N.hue.violet, "#ffffff", 0.45), fontSize: 11 }]}>
                        {turned ? "Oo FLIPPED IT" : ours || !trick ? "Oo MADE IT UP" : TRICKS[trick].name.toUpperCase()}
                      </Text>
                    </View>
                    {trick && !party && (collecting || won.length) ? <TowardLook trick={trick} caught={ok} still={still} soon={won.indexOf(lookFor(trick).id) >= put} /> : null}
                  </View>
                  {tip && trick ? (
                    <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.tip, line(words.said, 1.34)]}>
                      {TRICKS[trick].tip}
                    </Text>
                  ) : null}
                </View>
              ) : null}
              <View style={[styles.foot, { marginTop: 13 * words.gap }]}>
                <Pressable onPress={() => openLink(story.source.url)} accessibilityRole="link" accessibilityLabel={`See it: ${story.source.name}`} accessibilityHint="Opens the page" hitSlop={10} style={({ pressed }) => ({ flexShrink: 1, opacity: pressed ? 0.6 : 1 })}>
                  <Text maxFontSizeMultiplier={MAX_TEXT} numberOfLines={2} style={styles.link}>
                    {story.source.name.length > 13 ? "" : "See it: "}
                    {story.source.name}
                    {"\u00a0›"}
                  </Text>
                </Pressable>
                {party ? null : <Stump key={story.id} story={story} style={styles.friend} word={styles.friendWord} max={1.15} />}
              </View>
            </Animated.View>
          </ScrollView>
        </Pane>
        {tall && toRead ? <MoreBelow still={still} tale={tale} color={color} /> : null}
        {glassH && punchEnd ? <Picture story={story} tale={tale} still={still} color={color} w={paneW} h={glassH} from={punchEnd} pad={pad} small={l.small} gone={Boolean(at) && !under} /> : null}
      </Animated.View>
      {under ? null : print}

      {put ? <NewLookPlate key={on} id={on!} l={l} top={paneTop} still={still} /> : null}

      <Animated.View style={{ position: "absolute", left: l.left + 40, width: l.cw - 80, top: l.next.y, opacity: ready, transform: [{ translateY: from01(ready, 26, 0) }] }}>
        <GlassButton title={next} onPress={() => fly.current()} />
      </Animated.View>
      {big && photo && at ? <PrintBig l={l} still={still} photo={photo} story={story} at={at} onClose={() => setBig(false)} /> : null}
    </View>
  );
}

/** How far the glass's thickness shows below it (points). */
const GLASS_EDGE = 7;

/** How big a story's picture is under its punch line, and once it has hopped into the corner (points). */
const PICTURE = { big: 92, bigSmall: 76, sticker: 42 };

/** The story's picture: it bounces in under the punch line with a burst, then hops up into the glass's top right corner as the story comes in. `gone`: the real one has taken that corner. */
function Picture({ story, tale, still, color, w, h, from, pad, small, gone }: { story: Story; tale: Animated.Value; still: boolean; color: string; w: number; h: number; /** Where the punch line ends. */ from: number; pad: number; small: boolean; gone: boolean }) {
  const later = useLater();
  const pop = useRef(new Animated.Value(still ? 1 : 0)).current;
  const float = useFloat(still, 1700);
  const [burst, setBurst] = useState(false);
  useEffect(() => {
    if (still) return;
    later(() => {
      setBurst(true);
      bounce(pop, 1, 4.2, 120).start();
    }, BEAT.picture);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (gone) glide(pop, 0, 220, Easing.in(Easing.quad), still ? 0 : 420).start();
  }, [gone, pop, still]);
  const big = Math.min(small ? PICTURE.bigSmall : PICTURE.big, h - from - 26);
  const y = Math.min((from + h) / 2, from + 28 + big / 2 + 34);
  const corner = { x: w - pad - PICTURE.sticker / 2 + 5, y: pad + PICTURE.sticker / 2 - 4 };
  return (
    <>
      {burst ? <Burst x={w / 2} y={y} reach={big * 1.45} color={color} count={14} rings={1} still={still} seed={story.emoji.codePointAt(0)! % 90} ms={820} /> : null}
      <Animated.View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: -big / 2,
          top: -big / 2,
          width: big,
          height: big,
          alignItems: "center",
          justifyContent: "center",
          opacity: pop.interpolate({ inputRange: [0, 0.25], outputRange: [0, 1], extrapolate: "clamp" }),
          transform: [
            { translateX: from01(tale, w / 2, corner.x) },
            { translateY: tale.interpolate({ inputRange: [0, 0.35, 1], outputRange: [y, y - 20, corner.y] }) },
            { rotate: tale.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "11deg"] }) },
            { rotate: float.interpolate({ inputRange: [0, 1], outputRange: ["-5deg", "5deg"] }) },
            { scale: Animated.multiply(pop, from01(tale, 1, PICTURE.sticker / big)) },
          ],
        }}
      >
        <Text allowFontScaling={false} style={[{ fontSize: big * 0.84, lineHeight: big, textAlign: "center" }, girth(story)]}>
          {story.emoji}
        </Text>
      </Animated.View>
    </>
  );
}

/** Something that was said, to read again: with the mark of what it was, the true story behind it, and whether it's the one you picked. */
export function Said({ text, troo, note, mine, size = SNUG[0].said }: { text: string; troo?: boolean; note?: string; mine?: boolean; size?: number }) {
  return (
    <View style={styles.saidRow}>
      {troo === undefined ? null : <TruthMark troo={troo} size={18} />}
      <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.said, line(size, 1.31)]}>
        {text}
        {mine ? <Text style={{ color: LOST, fontWeight: "900", fontSize: 12.5 }}>{"  YOUR PICK"}</Text> : null}
        {note ? <Text style={{ color: N.text2 }}>{`  ${note}`}</Text> : null}
      </Text>
    </View>
  );
}

/** A small arrow nodding on the glass's bottom edge while there's more of the story below it. */
function MoreBelow({ still, tale, color }: { still: boolean; tale: Animated.Value; color: string }) {
  const nod = useFloat(still, 620);
  return (
    <Animated.View pointerEvents="none" style={[styles.more, { borderColor: withAlpha(color, 0.8), opacity: tale, transform: [{ translateY: from01(nod, -2, 2) }] }]}>
      <Text allowFontScaling={false} style={{ color: "#ffffff", fontSize: 13, lineHeight: 18 }}>
        ▾
      </Text>
    </Animated.View>
  );
}

/** What a claim was, as a small sphere: green with a ✓ for troo, rose with a ✕ for a lie, like the portals. */
export function TruthMark({ troo, size = 22 }: { troo: boolean; size?: number }) {
  return (
    <View accessible accessibilityLabel={troo ? "Troo:" : "A lie:"} style={ball(troo ? TROO : LIE, size, 0.4)}>
      <Text allowFontScaling={false} style={{ ...StyleSheet.absoluteFill, textAlign: "center", color: "#06121a", fontSize: size * 0.58, lineHeight: size, fontWeight: "900" }}>
        {troo ? "✓" : "✕"}
      </Text>
    </View>
  );
}

/** The dust the stamp kicks up as it lands. */
function LateBurst({ x, y, color }: { x: number; y: number; color: string }) {
  const later = useLater();
  const [go, setGo] = useState(false);
  useEffect(() => later(() => setGo(true), STAMP_AT - 5), [later]);
  return go ? <Burst x={x} y={y} reach={110} color={color} count={12} rings={1} still={false} seed={8} ms={760} /> : null;
}

const styles = StyleSheet.create({
  // Room at its right for the picture once it's in the corner.
  punch: { color: "#ffffff", fontWeight: "800", marginRight: PICTURE.sticker + 6 },
  story: { color: N.text },
  saidRow: { flexDirection: "row", gap: 9, marginTop: 7 },
  setup: { flexDirection: "row", gap: 9, marginBottom: 8, marginRight: PICTURE.sticker + 6 },
  setupText: { flex: 1, color: N.text2 },
  said: { flex: 1, color: N.text },
  more: { position: "absolute", bottom: -9, alignSelf: "center", width: 40, height: 20, borderRadius: 10, borderWidth: 1.2, backgroundColor: "#121a33", alignItems: "center", justifyContent: "center" },
  how: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", rowGap: 14 },
  badge: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4 },
  tip: { color: N.text2, marginTop: 6 },
  foot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", columnGap: 14 },
  link: { color: N.link, fontSize: 15.5, fontWeight: "700" },
  friend: { borderRadius: 14, borderWidth: 1.2, borderColor: withAlpha(N.accent, 0.75), backgroundColor: withAlpha(N.accent, 0.16), paddingHorizontal: 12, height: 32, alignItems: "center", justifyContent: "center" },
  friendWord: { color: mix(N.accent, "#ffffff", 0.6), fontSize: 14.5, fontWeight: "700" },
});
