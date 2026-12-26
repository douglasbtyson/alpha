import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, PanResponder, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
import { mix, withAlpha } from "../../lib/glass";
import { openLink } from "../../lib/links";
import { mended } from "../../lib/troolies/fib";
import { LINKS, SAID, SHOT, footOf, inTwo, lineWidth, pointsBeside, printSize, shotHeight, wordWidth, wordsSize, evenWidth, type Layout } from "../../lib/troolies/layout";
import { besideOf, fitted, type LookId } from "../../lib/troolies/looks";
import { unstranded } from "../../lib/troolies/quotes";
import { commas } from "../../lib/troolies/share";
import { TRICKS, tipOf } from "../../lib/troolies/tricks";
import type { Part, Story, Trick } from "../../lib/troolies/types";
import { useSciFi } from "../../lib/fonts";
import { DEAF_MS, useListening } from "./Act";
import { BigType } from "./BigType";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { GlassButton, Pane } from "./Glass";
import { GOLD, LIE, LOST, MAX_TEXT, N, TROO, WON, ball, numerals, sciFi, useGrown } from "./look";
import { bounce, from01, glide, useArrive, useFloat, useLater, useRolling } from "./motion";
import { NewLookPlate } from "./NewLooks";
import { Oo, OoDressing, OoVoice, ooWidth, upOf, useWorn, type OoMood } from "./Oo";
import { usePhoto } from "./photos";
import { Poke } from "./Poke";
import { PrintBig } from "./RealPicture";
import { Scene } from "./Scene";
import { Stump } from "./Stump";

const NONE: readonly LookId[] = [];
/** The glass of a story you got right: night blue inside its gold edge; and of one that got you, inside its violet one. */
const GLASS = { won: "#131f3d", lost: "#1d1b3c" };
/** When a look just earned drops onto Oo, how long until the next one, and how long Oo is amazed at it (ms). */
const DRESS = { first: 1150, apart: 2100, wowMs: 1300 };
/**
 * The two beats a story is told in (ms). First the picture, filling the whole card, with just the punch
 * line across it; then, from `tell` (a little later when it got you, since there's more to take in), it
 * draws back to its place at the top, and the story comes up under it. A touch goes straight to the
 * story, and the button is there from `button`, so nobody waits for either.
 */
const BEAT = { tell: 1350, missed: 1650, moveMs: 620, button: 700, flickable: 400 };
/** After a claim of the game's own. */
const MADE_UP = "  Oo\u00a0made\u00a0that\u00a0up.";
/** When the stamp lands (ms). */
const STAMP_AT = 370;
/**
 * How big the words are (points), from roomy to snug: a story too tall for its glass, even with its
 * picture as short as it goes, steps down until it fits, so on a small iPhone, or with the iPhone's
 * larger text, it's still there whole. Only what's too tall even then scrolls.
 */
const SNUG = [
  { punch: 26, story: 17, lead: 1.42, said: 14.5, gap: 1 },
  { punch: 23.5, story: 16, lead: 1.37, said: 14, gap: 0.75 },
  { punch: 21, story: 15, lead: 1.32, said: 13.5, gap: 0.5 },
] as const;
const line = (size: number, lead: number) => ({ fontSize: size, lineHeight: Math.round(size * lead * 2) / 2 });
/** The glass's edge, which stays in sight around the picture, and how much of the card shows under the punch line while the picture fills it (points). */
const RIM = 1.5;
const FOOT = 14;
/** "Stump a friend", on the card: its letters, how much larger they may get, and what's at its sides. */
const FRIEND = { size: 14.5, grows: 1.15, pad: 12, edge: 1.2 };
/** How long the picture takes to make room for what's folded out (ms). */
const FOLD_MS = 340;
/** Flicking the glass up flies on: how far it's dragged, or how quick a shorter flick is (points, points a ms). */
const FLICK = { far: 100, let: 52, quick: 0.5, short: 16 };

/** What a story is about, as it was said, with whether it was troo, and whether the game made it up. */
export interface About {
  text: string;
  troo?: boolean;
  ours?: boolean;
  /** A Fix the Fib's sentence in its pieces: what was bent is struck out, and what's so stands next to it. */
  parts?: readonly Part[];
}

/**
 * The true story, told once a stop is answered. First of all how you did, as a stamp that comes down in
 * gold (you got it) or violet (it got you), with what it was under it. The glass turns over, and it's
 * all picture (Scene.tsx: the real photo from the page that settles it, when there is one), with what
 * was said across its top and the punch line across its foot. Then the picture draws back, and what
 * really happened comes in under it: a sentence or two. Whatever else there is to tell waits behind a
 * tap. A look the answer earned drops onto Oo's head here. "Fly on", or flicking the glass up, goes to
 * the next stop.
 */
export function Reveal({
  l,
  still,
  story,
  send = story,
  stamp,
  ok,
  you,
  truth,
  word,
  about,
  points,
  trick,
  tip,
  more,
  oo,
  party,
  plate = true,
  next,
  onNext,
  extra,
}: {
  l: Layout;
  still: boolean;
  story: Story;
  /** What a friend is stumped with, when it isn't the story as it's always told. */
  send?: Story;
  /** How it went, in a word or two; for Time Warp, the year. */
  stamp: string;
  ok: boolean;
  /** What you said, when it was wrong: "You said TROO." */
  you?: string;
  /** What it was, when that's troo or a lie. */
  truth?: { text: string; troo: boolean };
  /** A word on it. */
  word?: string;
  /** What the punch line answers: across the top of the picture, so the card makes sense to somebody you turn the phone to. */
  about?: About;
  points: number;
  trick?: Trick | null;
  /** How the trick works is there to be read: it fooled you, or it's still new to you. */
  tip?: boolean;
  /** What else the stop has to tell, for a tap on its title: in words of this size. */
  more?: { title: string; body(size: number): ReactNode };
  /** What Oo has to say about it, when it was asked. */
  oo?: string;
  /** Told to a room full of people (Table.tsx): nothing about your own looks, or for one friend. */
  party?: boolean;
  /** A gold plate says so when Oo has a new look. (A hunt says it over everything.) */
  plate?: boolean;
  next: string;
  /** (False when it isn't going anywhere yet: it can be asked again.) */
  onNext(): boolean | void;
  /** Something that shows right under the story, in words of this size. */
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
  // (With Reduce Motion the way on is there at once, right where a tap may still be landing that was meant for what was there before.)
  const listening = useListening(BEAT.button - DEAF_MS);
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

  // The second beat: 0 while the picture fills the card, 1 once the story is told under it.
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
    if (onNext() === false) now.current.gone = false;
    else feel.tap();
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
        // (Too soon, it isn't taken, and the glass comes back down.)
        if (!now.current.gone) back();
      },
      onPanResponderTerminate: back,
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // What Oo came with, and then each look this answer earned, one after another.
  const came = useWorn();
  const won = useContext(OoDressing)?.won ?? NONE;
  // Asked about it, or on a day that's about Oo, it has something to say. (Not over a look it was just given.)
  const voice = useContext(OoVoice);
  const [says] = useState(() => (won.length ? undefined : (oo ?? voice?.(ok))));
  // How far along Oo's next look is, is for those who've flown a couple of times: at first there's enough to take in.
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

  // (Words that need more lines than there's room for, with larger text say, push the glass down rather than run onto it, or under Oo's own on its edge.)
  const [headed, setHeaded] = useState(0);
  const headH = Math.max(l.small ? 88 : 114, headed + (says && l.small ? 18 : 6));
  const top = l.route + (l.small ? 10 : 18);
  const color = ok ? WON : LOST;
  const glass = ok ? GLASS.won : GLASS.lost;
  const eye = l.small ? 46 : 56;
  const fit = fitted(eye, Math.max(upOf(came), ...won.map(upOf)), l.small ? 24 : 42);
  // (What sticks out beside Oo's eyes, a helmet or a planet's rings, needs room there, too.)
  const beside = Math.max(besideOf(came), ...won.map(besideOf)) * fit.eye;
  const size = Math.min(l.small ? 42 : 54, (l.cw - 146 - beside) / wordWidth(stamp));
  const paneTop = top + headH + (l.small ? 6 : 12);
  // (Oo's own words sit on the glass's top edge, halfway in and halfway out, like the plate for a new look: clear of whatever's beside Oo, and of what hangs down under it.)
  const low = paneTop - 13 - (top + (headH - eye) / 2 + fit.down + fit.eye + 15);
  const paneW = l.cw - 36;
  const w = paneW - 2 * RIM;
  const most = l.next.y - paneTop - (l.small ? 14 : 22) - 2 * RIM;
  const [snug, setSnug] = useState(0);
  const words = SNUG[snug]!;
  const pad = l.small || snug ? 15 : 18;
  const grown = useGrown();
  const friendly = useGrown(FRIEND.grows);
  // (The points are held to the last of the words, so they're never on a line of their own; but not where the two don't go on one line, or they'd be cut in two.)
  const wentHow = word ? unstranded(word) : "";
  const held = pointsBeside(wentHow || truth?.text || you || "", `+${commas(points)}`, l.cw - 40 - (6 + beside) - (ooWidth(eye) + 2), grown);
  const foot = footOf([story.source.name], w - 2 * pad, 15.5, grown, party ? null : { letters: FRIEND.size * friendly, around: 2 * (FRIEND.pad + FRIEND.edge) });
  const mood: OoMood = amazed ? "wow" : put ? "calm" : ok ? "wink" : "oops";
  // (A long word on a narrow phone, with larger text: a little smaller, or it would be cut in two.)
  const loud = wordsSize(story.punch, (w - 2 * pad - 2) / grown, words.punch, 17);
  const joke = inTwo(story.punch, w - 2 * pad - 2, loud * grown);
  const aboutIn = about && !about.parts ? { maxWidth: evenWidth(unstranded(about.text) + (about.ours ? MADE_UP : ""), w - 2 * pad - (about.troo === undefined ? 0 : 28), words.said * grown) } : null;

  // The picture takes the room the words leave it. (They're measured while the glass is still edge-on.)
  const photo = usePhoto(story);
  const [aboutH, setAboutH] = useState(0);
  const [punchH, setPunchH] = useState(0);
  const [restH, setRestH] = useState(0);
  const [open, setOpen] = useState(false);
  const measured = punchH > 0 && restH > 0 && (aboutH > 0 || !about);
  const over = aboutH + punchH;
  // (With the words as small as they go, the picture gives a little more before it all has to scroll.)
  const smallest = snug === SNUG.length - 1;
  const fits = (unfolded: boolean) => shotHeight(w, photo?.ratio ?? null, most - restH, over, { small: l.small, open: unfolded || smallest });
  const { h: best, short } = fits(false);
  const kept = useRef(best);
  if (!open) kept.current = best;
  const shot = open ? Math.min(kept.current, fits(true).h) : best;
  const lead = useRolling(Math.max(0, shot - punchH - SHOT.fade), still || !told, FOLD_MS);
  // How tall the glass is once everything's on it; what doesn't fit scrolls.
  const card = Math.min(kept.current + restH, most);
  const tall = measured && shot + restH > most + 1 && (open || smallest);
  now.current.tall = tall;
  // (Just folded shut, it's still as tall as it was until it's measured again: nothing to judge by.)
  const folding = useRef(false);
  // (Where it all has to scroll, what they want to know about most comes before the story, in sight.)
  const ahead = useRef(false);
  if (measured && !open && !folding.current) ahead.current = tall;
  useEffect(() => {
    if (!measured || !short || open || smallest || folding.current) return;
    setSnug((n) => n + 1);
    // Measured again at the new size before it's judged again.
    setPunchH(0);
    setRestH(0);
  }, [measured, short, open, smallest]);
  const [toRead, setToRead] = useState(true);
  const [scrolled, setScrolled] = useState(false);
  // (Scrolled, what was said is gone altogether, not cut through at the glass's edge.)
  const heard = useRef(new Animated.Value(1)).current;
  useEffect(() => glide(heard, scrolled ? 0 : 1, still ? 1 : 180).start(), [scrolled]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (tall) page.current?.flashScrollIndicators?.();
  }, [tall]);
  // What was just folded out is what they want to read: it comes into view, once the picture has made room.
  useEffect(() => {
    if (open) later(() => now.current.tall && page.current?.scrollToEnd({ animated: !still }), still ? 60 : FOLD_MS + 40);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const [big, setBig] = useState(false);
  now.current.big = big;

  const shift = useMemo(
    () => ({
      stamp: { opacity: drop.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.6, 1] }), transform: [{ scale: drop.interpolate({ inputRange: [0, 1], outputRange: [3.4, 1] }) }, { rotate: "-3deg" }] },
      // It turns over to face you; with Reduce Motion, it fades in.
      pane: { opacity: flip.interpolate({ inputRange: [0, still ? 1 : 0.25], outputRange: [still ? 0 : 0.45, 1], extrapolate: "clamp" }), transform: [{ translateY: Animated.add(lift, thud.interpolate({ inputRange: [-1, 1], outputRange: [-7, 7] })) }, { scaleX: flip.interpolate({ inputRange: [0, 1], outputRange: [still ? 1 : 0.02, 1] }) }] },
      // The punch line starts at the foot of the card (which may have less room than it all takes), with the story still out of sight below it.
      rise: { transform: [{ translateY: from01(tale, Math.max(0, Math.min(restH, most - shot) - FOOT), 0) }] },
      tale: { opacity: tale.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, 0, 1] }) },
    }),
    [drop, flip, thud, lift, tale, still, restH, most, shot],
  );

  // One thing at most is folded away: what else the stop has to tell, or how the trick works.
  const how = trick ? TRICKS[trick] : null;
  const folded = more ?? (how && tip ? { title: ok ? "How it fools people" : "How it got you", body: (n: number) => <How trick={trick!} ours={about?.ours} size={n} /> } : null);

  return (
    <View style={StyleSheet.absoluteFill} {...flick.panHandlers}>
      <View pointerEvents="box-none" style={{ position: "absolute", zIndex: 1, left: l.left + 20, width: l.cw - 40, top, height: headH, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <View pointerEvents="none" onLayout={(e) => setHeaded(Math.round(e.nativeEvent.layout.height))} style={{ flexShrink: 1, marginRight: 6 + beside }}>
          <Animated.View style={[{ alignSelf: "flex-start" }, shift.stamp]}>
            <BigType text={stamp} size={size} color={color} />
          </Animated.View>
          <Animated.View style={{ marginTop: 6, opacity: rest }}>
            <Text maxFontSizeMultiplier={MAX_TEXT} accessibilityLabel={[you, truth?.text, word, points > 0 ? `${commas(points)} ${points === 1 ? "point" : "points"}.` : null, says ? `Oo says: ${says}` : null].filter(Boolean).join(" ")} style={{ color: N.text, fontSize: SAID.words, fontWeight: "700" }}>
              {you ? `${you} ` : null}
              {truth ? <Text style={{ color: truth.troo ? TROO : LIE, fontWeight: "900" }}>{truth.text} </Text> : null}
              {wentHow || null}
              {/* (In the same text as the words.) */}
              {points > 0 ? <Text style={[sciFi(loaded, 0.6), { color: GOLD, fontSize: SAID.points }]}>{`${you || truth || word ? (held ? "\u00a0\u00a0" : " ") : ""}+${numerals(points, loaded)}`}</Text> : null}
            </Text>
          </Animated.View>
        </View>
        <Animated.View style={{ width: ooWidth(eye), height: eye, marginRight: 2, alignItems: "center", paddingTop: fit.down, transform: [{ scale: flip.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }], opacity: flip }}>
          {put ? <Burst key={put} x={ooWidth(eye) / 2} y={fit.down} reach={96} color={GOLD} count={20} rings={2} still={still} seed={put + 40} ms={1100} /> : null}
          <Poke still={still} size={fit.eye} right wear={on} say={says} low={low} cue={put}>
            {(poked) => <Oo size={fit.eye} mood={poked ?? mood} still={still} wear={on} />}
          </Poke>
        </Animated.View>
      </View>
      {still ? null : <LateBurst x={l.left + 20 + (size * wordWidth(stamp)) / 2} y={top + headH * 0.42} color={color} />}

      <Animated.View style={[{ position: "absolute", left: l.left + 18, width: paneW, top: paneTop }, shift.pane]}>
        <Pane color={color} fill={glass} strong solid={0.96} pad={0}>
          <View style={{ margin: RIM, borderRadius: 20 - RIM, overflow: "hidden", backgroundColor: glass }}>
            <ScrollView
              ref={page}
              style={{ maxHeight: most }}
              indicatorStyle="white"
              // Only on the smallest iPhones, with larger text, or with everything folded out, is it taller than its glass: it scrolls then, and the arrow says so.
              scrollEnabled={tall}
              onScroll={(e) => {
                const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
                setToRead(contentOffset.y + layoutMeasurement.height < contentSize.height - 12);
                setScrolled(contentOffset.y > 6);
              }}
              scrollEventThrottle={64}
              bounces={false}
            >
              <Scene
                story={story}
                photo={photo}
                ok={ok}
                w={w}
                h={kept.current}
                whole={card}
                clear={{ from: aboutH || 10, first: card - FOOT - punchH - 10, rest: shot - punchH - 10 }}
                light={((aboutH || 10) + kept.current - punchH - 10) / 2}
                still={still}
                tale={tale}
                onOpen={() => (told ? setBig(true) : tell())}
              />
              {about ? (
                <Animated.View pointerEvents="none" onLayout={(e) => setAboutH(e.nativeEvent.layout.height)} style={[styles.about, { opacity: heard }]}>
                  <View style={[StyleSheet.absoluteFill, styles.shade]} />
                  <View style={[styles.aboutRow, { paddingHorizontal: pad, paddingTop: put || says ? 19 : 13 }]}>
                    {about.troo === undefined ? null : <TruthMark troo={about.troo} size={19} />}
                    {/* (Read out, a word that's struck through would only be in the way.) */}
                    <Text maxFontSizeMultiplier={MAX_TEXT} accessibilityLabel={about.parts && mended(about.parts)} style={[styles.aboutText, line(words.said, 1.3), aboutIn]}>
                      {about.parts ? <Mended parts={about.parts} color={color} /> : unstranded(about.text)}
                      {about.ours ? <Text style={{ color: mix(N.hue.violet, "#ffffff", 0.4), fontWeight: "800" }}>{MADE_UP}</Text> : null}
                    </Text>
                  </View>
                </Animated.View>
              ) : null}
              <View pointerEvents="none" style={{ height: lead }} />
              <Animated.View pointerEvents="box-none" style={shift.rise}>
                <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, height: SHOT.fade + punchH + 1, backgroundImage: `linear-gradient(180deg, ${withAlpha(glass, 0)} 0px, ${withAlpha(glass, 0.8)} ${SHOT.fade}px, ${withAlpha(glass, 0.95)} ${Math.round(SHOT.fade + punchH * 0.6)}px, ${glass} ${SHOT.fade + Math.round(punchH)}px)` }} />
                <View pointerEvents="none" onLayout={(e) => setPunchH(e.nativeEvent.layout.height)} style={{ marginTop: SHOT.fade, paddingHorizontal: pad, paddingBottom: 6 }}>
                  <Text maxFontSizeMultiplier={MAX_TEXT} accessibilityRole="header" style={[styles.punch, line(loud, 1.2), joke.includes("\n") ? null : { maxWidth: evenWidth(joke, w - 2 * pad, loud * grown) }]}>
                    {joke}
                  </Text>
                </View>
                <View
                  onLayout={(e) => {
                    folding.current = false;
                    setRestH(e.nativeEvent.layout.height);
                  }}
                  style={{ backgroundColor: glass, paddingHorizontal: pad, paddingBottom: pad }}
                >
                  <Animated.View style={shift.tale} pointerEvents={told ? "auto" : "none"}>
                    {ahead.current && extra ? <View style={{ marginTop: -4, marginBottom: 9 }}>{extra(words.said)}</View> : null}
                    <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.story, line(words.story, words.lead)]}>
                      {unstranded(story.story)}
                    </Text>
                    {ahead.current ? null : extra?.(words.said)}
                    {folded ? (
                      <Pressable
                        onPress={() => {
                          feel.tick();
                          folding.current = open;
                          setOpen(!open);
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ expanded: open }}
                        hitSlop={10}
                        style={({ pressed }) => ({ alignSelf: "flex-start", marginTop: 11 * words.gap, opacity: pressed ? 0.6 : 1 })}
                      >
                        <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.fold}>
                          {folded.title}
                          {open ? "\u00a0▴" : "\u00a0▾"}
                        </Text>
                      </Pressable>
                    ) : null}
                    {folded && open ? <Unfold still={still}>{folded.body(words.said)}</Unfold> : null}
                    <View style={[styles.foot, foot.stacked ? styles.stacked : null, { marginTop: 13 * words.gap }]}>
                      <Pressable onPress={() => openLink(story.source.url)} accessibilityRole="link" accessibilityLabel={`See it: ${story.source.name}`} accessibilityHint="Opens the page" hitSlop={10} style={({ pressed }) => ({ flexShrink: 1, opacity: pressed ? 0.6 : 1 })}>
                        <Text maxFontSizeMultiplier={MAX_TEXT} numberOfLines={2} style={[styles.link, { fontSize: foot.size }]}>
                          {lineWidth(`See it: ${story.source.name} ›`) * 16 > w - 2 * pad - (foot.stacked ? 0 : 156) ? "" : "See it: "}
                          {story.source.name}
                          {"\u00a0›"}
                        </Text>
                      </Pressable>
                      {party ? null : <Stump key={story.id} story={send} style={styles.friend} word={styles.friendWord} max={FRIEND.grows} />}
                    </View>
                  </Animated.View>
                </View>
              </Animated.View>
            </ScrollView>
            {/* (What has been scrolled up goes out of sight softly, not cut through a line of words, and before it's behind what sits on the glass's edge.) */}
            {tall && scrolled ? <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, height: (put && plate) || says ? 44 : 28, backgroundImage: `linear-gradient(180deg, ${glass} ${(put && plate) || says ? 48 : 12}%, ${withAlpha(glass, 0)} 100%)` }} /> : null}
          </View>
        </Pane>
        {tall && toRead ? <MoreBelow still={still} tale={tale} color={color} /> : null}
      </Animated.View>

      {put && plate ? <NewLookPlate key={on} id={on!} l={l} top={paneTop} still={still} /> : null}

      <Animated.View style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.next.y, opacity: ready, transform: [{ translateY: from01(ready, 26, 0) }] }}>
        <GlassButton title={next} onPress={() => (listening ? fly.current() : undefined)} />
      </Animated.View>
      {big && photo ? <PrintBig l={l} still={still} photo={photo} story={story} at={{ x: l.cx, y: paneTop + RIM + shot / 2, scale: w / printSize(l, photo.ratio).w, tilt: 0 }} onClose={() => setBig(false)} /> : null}
    </View>
  );
}

/** How a trick works: its name, and what to look for. */
function How({ trick, ours, size }: { trick: Trick; ours?: boolean; size: number }) {
  return (
    <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.said, line(size, 1.36)]}>
      <Text style={{ color: mix(N.hue.violet, "#ffffff", 0.4), fontWeight: "800" }}>{TRICKS[trick].name}. </Text>
      {tipOf(trick, ours)}
    </Text>
  );
}

/** What was folded away, coming in once the picture has made room for it. */
function Unfold({ still, children }: { still: boolean; children: ReactNode }) {
  const v = useArrive(still, 120, 300);
  return <Animated.View style={{ marginTop: 5, opacity: v }}>{children}</Animated.View>;
}

/** A Fix the Fib's sentence, mended: the fib struck out, and in its place, brighter than the rest, how it really goes. */
export function Mended({ parts, color }: { parts: readonly Part[]; color: string }) {
  return (
    <>
      {parts.map((p, i) =>
        p.fib === undefined ? (
          p.text
        ) : (
          <Text key={i}>
            <Text style={{ color: withAlpha(LIE, 0.9), textDecorationLine: "line-through" }}>{p.fib}</Text> <Text style={{ color: mix(color, "#ffffff", 0.25), fontWeight: "900" }}>{p.text}</Text>
          </Text>
        ),
      )}
    </>
  );
}

/** Something that was said, to read again: with the mark of what it was, the true story behind it, and whether it's the one you picked. */
export function Said({ text, troo, note, mine, size = SNUG[0].said }: { text: string; troo?: boolean; note?: string; mine?: boolean; size?: number }) {
  return (
    <View style={styles.saidRow}>
      {troo === undefined ? null : <TruthMark troo={troo} size={18} />}
      <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.said, { flex: 1 }, line(size, 1.31)]}>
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
  about: { position: "absolute", left: 0, right: 0, top: 0 },
  aboutRow: { flexDirection: "row", gap: 9, paddingBottom: 8 },
  aboutText: { flex: 1, color: "#ffffff", fontWeight: "600" },
  // Dark enough to read white on, whatever the photo.
  shade: { bottom: -24, backgroundImage: "linear-gradient(180deg, rgba(5, 8, 18, 0.86) 0%, rgba(5, 8, 18, 0.66) 58%, rgba(5, 8, 18, 0) 100%)" },
  punch: { color: "#ffffff", fontWeight: "800" },
  story: { color: N.text },
  saidRow: { flexDirection: "row", gap: 9, marginTop: 7 },
  said: { color: N.text },
  more: { position: "absolute", bottom: -9, alignSelf: "center", width: 40, height: 20, borderRadius: 10, borderWidth: 1.2, backgroundColor: "#121a33", alignItems: "center", justifyContent: "center" },
  fold: { color: mix(N.hue.violet, "#ffffff", 0.45), fontSize: 15, fontWeight: "700" },
  foot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", columnGap: LINKS.gap },
  stacked: { flexDirection: "column", alignItems: "flex-start", rowGap: 11 },
  link: { color: N.link, fontWeight: "700" },
  friend: { borderRadius: 14, borderWidth: FRIEND.edge, borderColor: withAlpha(N.accent, 0.75), backgroundColor: withAlpha(N.accent, 0.16), paddingHorizontal: FRIEND.pad, height: 32, alignItems: "center", justifyContent: "center" },
  friendWord: { color: mix(N.accent, "#ffffff", 0.6), fontSize: FRIEND.size, fontWeight: "700" },
});
