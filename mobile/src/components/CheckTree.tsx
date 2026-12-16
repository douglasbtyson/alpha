import { alertMark } from "../lib/alerts";
import { useFocusEffect, useNavigation, useRoute } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, LayoutAnimation, PanResponder, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type HostInstance, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AskChat } from "./AskChat";
import { Clamp } from "./Clamp";
import { HqStandIn } from "./HqList";
import { Orbs } from "./Orbs";
import { ProductsScreen, TrendingScreen } from "./Finds";
import { RefocusPanel } from "./Refocus";
import { StarField } from "./StarField";
import { goToMyScoops } from "./TopBar";
import { TravelLayer, slideOnceOpen, useTravel } from "./Travel";
import { FOLD_MS, KID_CLOSE_MS, Tree3D, type Head3D, type Kid3D } from "./Tree3D";
import type { Client } from "../lib/api";
import { openStack, placeBelow } from "../lib/backForward";
import { withAlpha } from "../lib/glass";
import { heldEnd } from "../lib/hold";
import { keepLayout, keptLayout } from "../lib/scoopCache";
import { createSky } from "../lib/stars";
import { useColors } from "../lib/theme";
import { scorePaint } from "../lib/scoreColor";
import { SWIPE, TRAVEL, arrived, attachPoint, canLeave, hqLook, keepScoopLook, onSetOff, pendingTrip, rowPoint, setOff, swipeTakes, tripGoesTo, type Box, type Leave, type Side, type Trip } from "../lib/travel";
import { whoosh } from "../lib/sound";
import { tap } from "../lib/tap";
import type { Alternatives, Brief, BriefLink, BriefProduct, BriefSource, BriefTopItem, LiveStep, TreeKid } from "../lib/tree";

export type TreeHead = Head3D;

/** The glass screens' padding. */
const SCREEN_X = 12;
const SCREEN_PAD = 11;
const BUBBLE = 34;
/** The column under a child screen's icon. */
const RAIL_W = BUBBLE;

const noBranch = () => {};

interface Props {
  head: TreeHead;
  /** The review's one-screen briefing (synopsis, key issues, reviews, bottom line, sources); while it runs, as far as it's written. */
  brief: Brief;
  reduceMotion: boolean;
  onOpenUrl(url: string): void;
  /** Kept at the bottom of the screen, over the starry sky, e.g. Feedback / Input. */
  footer?: ReactNode;
  /** False: sideways drags don't turn the tree (a review that's still running). */
  steerable?: boolean;
  /** Tapping what was reviewed, with no child screen open. */
  onHead?(): void;
  /** The child screens under the review's screen, in order (none while it runs). */
  kids?: TreeKid[];
  /** What the alternatives' child screen holds: Similar Products or Trending Posts. */
  alternatives?: Alternatives | null;
  /**
   * What Ask AI needs: the review, the server, and three suggested questions; for a post or product
   * review, Refocus too: the other focuses it offers, and what to do once the refocused review starts.
   */
  ask?: { reportId: string; client: Client | null; questions: string[]; refocus?: { foci: string[]; onStarted(newId: string): void } | null } | null;
  /**
   * Where Similar Products and Trending Posts are looked up (after the review; see lib/finds.ts).
   * Without it, the screen shows the report's own alternatives.
   */
  finds?: { reportId: string; client: Client | null } | null;
  /** The review's id, so its screen is joined to HQ by an arm, and moves along it (lib/travel.ts). */
  hqId?: string | null;
  /** Which side of HQ it sits on: 1, a product review, to the right; -1, a post review (or nothing to verify), to the left. */
  hqSide?: Side;
  /**
   * False while the review is still loading, opened from HQ: its headline (from HQ's row) shows
   * folded, and unfolds into its briefing once the review is here.
   */
  ready?: boolean;
}

/** How long the page takes to scroll back up to its top (ms), before folding to its headline and setting off for HQ. */
const SCROLL_UP_MS = 640;
/** How long the page's measure is waited for before a move to HQ sets off without it (ms). */
const MEASURE_WAIT_MS = 250;
/** Opened along the arm, how long its headline shows before unfolding, so it's really on screen first (ms). */
const UNFOLD_AFTER_MS = 60;

/**
 * A review in 3D: what was reviewed at the top, with its briefing on its own glass screen under its
 * title, in a starry sky that turns with it. While the review runs, the briefing grows on that same
 * screen as the report is written, with the latest steps under it; once it's done, its child screens
 * hang under it: Ask AI, and Similar Products or Trending Posts. Tap one and the briefing folds away,
 * leaving the title, while the child's screen grows out of it with what it holds. While a drag turns
 * the tree, the page doesn't scroll.
 */
export function CheckTree({
  head,
  brief,
  reduceMotion,
  onOpenUrl,
  footer,
  steerable = true,
  onHead,
  kids = [],
  alternatives = null,
  ask = null,
  finds = null,
  hqId = null,
  hqSide = 1,
  ready = true,
}: Props) {
  const c = useColors();
  const { width, height: pageH } = useWindowDimensions();
  const widthNow = useRef(width);
  widthNow.current = width;
  const insets = useSafeAreaInsets();
  const [steering, setSteering] = useState(false);
  // The open child screen (Ask AI or the alternatives), or null for the briefing.
  const [kid, setKid] = useState<string | null>(null);
  // The starry sky turns with the tree, like the whole universe turning around it.
  const sky = useMemo(createSky, []);
  const scroll = useRef<ScrollViewInstance>(null);

  const kidColor = (id: TreeKid["id"]) => (id === "ask" ? c.hue.violet : c.hue.sky);
  const kids3D: Kid3D[] = kids.map((k) => ({ id: k.id, title: k.title, color: kidColor(k.id) }));
  const shownKid = kids.find((k) => k.id === kid) ?? null;
  const closeKid = () => {
    whoosh();
    setKid(null);
  };
  // Closing a child screen (its ✕, or a tap on the review's own screen) goes back up to the review,
  // the page scrolling up while the child's screen shrinks away and the briefing unfolds (the owner
  // asked for this in December 2026).
  // While Trending Posts or Similar Products is open, the title bar's left still says HQ (the owner
  // asked for this in December 2026, in place of a yellow back arrow there): it folds the review up,
  // closing that screen, on the way to HQ (`leave`).
  const lastKid = useRef<string | null>(kid);
  useEffect(() => {
    if (lastKid.current && !kid) scroll.current?.scrollTo({ y: 0, animated: !reduceMotion });
    lastKid.current = kid;
  }, [kid, reduceMotion]);
  // The input box sits at the bottom of Ask AI's screen: once the keyboard is up, bring it into view.
  const toInput = useCallback(() => {
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 350);
  }, []);

  // ---- Moving to and from HQ, which lives on the left, along the arm (lib/travel.ts) ----
  // Leaving for HQ, this page plays the whole move: the review's screen folds up into its headline,
  // the way it folds for Similar Products or Trending Posts, then the view travels on a slant along
  // the level arm to HQ's stand-in, both screens whole, without stopping. Coming from HQ, it
  // opens as just its headline, as HQ drew it arriving, and then unfolds.
  const route = useRoute();
  const navigation = useNavigation();
  // The main screen (which shows the running or most recent review) is where a move that names no review goes.
  const main = route.name === "index";
  const motion = Boolean(hqId) && !reduceMotion;
  const travel = useTravel("scoop");
  const { start, play, end, p: travelP } = travel;
  // Opened along the arm (`via`), it opened with no slide of its own; it gets its slide back once open.
  const viaArm = typeof (route.params as { via?: unknown } | undefined)?.via === "string";
  const firstFocus = useRef(true);
  const stopSlide = useRef<(() => void) | null>(null);
  // Just the headline while moving (the owner asked for this in December 2026). "now": folded at
  // once, with no animation (opened along the arm, or out of sight underneath).
  const [collapsed, setCollapsed] = useState<boolean | "now">(() => (motion && tripGoesTo(pendingTrip(), hqId, main) ? "now" : false));
  const readyNow = useRef(ready);
  readyNow.current = ready;
  const unfoldWhenReady = useRef(false);
  /** Unfolds the headline into the briefing, once the review is here. */
  const unfold = useCallback(() => {
    if (readyNow.current) setCollapsed(false);
    else unfoldWhenReady.current = true;
  }, []);
  useEffect(() => {
    if (ready && unfoldWhenReady.current) {
      unfoldWhenReady.current = false;
      setCollapsed(false);
    }
  }, [ready]);
  // Feedback / Input folds away with the briefing and comes back with it, so the review travels as
  // just its headline, with nothing under it (the owner asked for this in December 2026).
  const footShown = useRef(new Animated.Value(collapsed ? 0 : 1)).current;
  useEffect(() => {
    const goal = collapsed ? 0 : 1;
    footShown.stopAnimation();
    if (collapsed === "now" || reduceMotion) footShown.setValue(goal);
    else Animated.timing(footShown, { toValue: goal, duration: FOLD_MS, useNativeDriver: true }).start();
  }, [collapsed, reduceMotion, footShown]);
  const kidNow = useRef(kid);
  kidNow.current = kid;
  const page = useRef<HostInstance>(null);
  const pageBox = useRef<Box | null>(null);
  const scrolled = useRef(0);
  // Laid out as it was last time it was seen, so it's right from its first frame (it's measured again anyway).
  const [seenLayout] = useState(() => keptLayout(hqId));
  const unfoldTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leaving = useRef(false);
  const instance = useRef(`scoop-${Math.random().toString(36).slice(2)}`).current;
  const measurePage = useCallback((then?: (box: Box | null) => void) => {
    const v = page.current;
    if (!v) return then?.(pageBox.current);
    v.measureInWindow((_x, y, _w, h) => {
      if (h > 0) pageBox.current = { top: y, h };
      then?.(pageBox.current);
    });
  }, []);
  /** Notes how this screen looks, for a move to it from HQ that finds it as it was left. */
  const keepLook = useCallback(() => {
    if (!hqId) return;
    keepScoopLook(main ? "main" : hqId, { id: hqId, box: pageBox.current, side: hqSide });
  }, [hqId, main, hqSide]);
  /** Folded to its headline at once, at the top of its page, out of sight: how a move along the arm shows it. */
  const foldNow = useCallback(() => {
    if (unfoldTimer.current) clearTimeout(unfoldTimer.current);
    unfoldTimer.current = null;
    unfoldWhenReady.current = false;
    scroll.current?.scrollTo({ y: 0, animated: false });
    setKid(null);
    setCollapsed("now");
  }, []);

  /** The move from this screen to HQ: to its own row there (or the row of `id`), with its page in `box`. */
  const tripToHq = useCallback(
    (id: string | null, fresh: boolean, box: Box): Trip => {
      const look = hqLook();
      // HQ opens fresh (scrolled to the top), or is returned to as it was left.
      const hqScroll = fresh ? 0 : look.scroll;
      const hqBox = look.box ?? box;
      const target = id ?? hqId ?? null;
      // Its own row's end on its side of HQ (a product review's right end, a post review's left end).
      const row =
        rowPoint(look, target, hqScroll, width, hqBox, hqSide) ??
        rowPoint(look, look.rows[0]?.id ?? null, hqScroll, width, hqBox, hqSide) ?? {
          x: hqSide === 1 ? width - TRAVEL.rowInset : TRAVEL.rowInset,
          y: hqBox.top + TRAVEL.firstRow,
        };
      return { to: "hq", id: target, side: hqSide, row, rowH: look.rowH, attach: attachPoint(box, width, hqSide), hq: hqBox, scoop: box, hqScroll, at: Date.now() };
    },
    [hqId, hqSide, width],
  );

  /**
   * Leaving for HQ: the review's screen folds up into its headline (closing any child's screen, the
   * page scrolling back up to its top), then the view travels all the way to HQ's stand-in. Resolves
   * once it's there, for the caller to change screens.
   */
  const leave = useCallback<Leave>(
    (to) =>
      new Promise<Trip | null>((resolve) => {
        leaving.current = true;
        // The review minimizes back into its row: a whoosh (the owner asked for it in December 2026).
        whoosh();
        if (unfoldTimer.current) clearTimeout(unfoldTimer.current);
        unfoldTimer.current = null;
        const up = scrolled.current > 1;
        if (up) scroll.current?.scrollTo({ y: 0, animated: true });
        const hadKid = kidNow.current !== null;
        setKid(null);
        setCollapsed(true);
        // Under way once the fold (or the child's screen closing) is partly done, and the page is back at its top.
        const wait = Math.max((hadKid ? KID_CLOSE_MS : FOLD_MS) * TRAVEL.foldLead, up ? SCROLL_UP_MS : 0);
        setTimeout(() => {
          if (up) scroll.current?.scrollTo({ y: 0, animated: false });
          // (Once only: if the page's measure is slow to answer, the move sets off from where the page last was.)
          let gone = false;
          const go = (measured: Box | null) => {
            if (gone) return;
            gone = true;
            const box = measured ?? pageBox.current ?? { top: 0, h: 0 };
            const trip = tripToHq(to.id, Boolean(to.fresh), box);
            keepLook();
            // This screen closes without a slide of its own: the move is the animation.
            stopSlide.current?.();
            navigation.setOptions({ animation: "none" });
            start(trip, box, 1);
            setOff(trip);
            void play(0).then(() => {
              leaving.current = false;
              resolve(trip);
            });
          };
          measurePage(go);
          setTimeout(() => go(null), MEASURE_WAIT_MS);
        }, wait);
      }),
    [measurePage, tripToHq, keepLook, navigation, start, play],
  );

  // ---- Swiping away to HQ (the owner asked for this in December 2026; `SWIPE` in lib/travel.ts) ----
  // The iPhone's own swipe back slid this screen off over HQ, the two overlapping on the way, so
  // it's off (CheckView.tsx, _layout.tsx). Instead, a swipe across the page sets off the move to HQ
  // along the arm, the same one the spheres and the yellow arrows set off: from either side edge as
  // soon as it goes across; from the middle of the page, where a drag turns the tree, once it has
  // gone a way across, or at once when it's quick (`swipeTakes`). The move then plays by itself,
  // whatever the finger does next. Until mid-December 2026 it followed the finger instead, folding
  // the review as the drag began and waiting for the finger to lift: on the iPhone that could leave
  // the review folded to its headline with nothing responding (the owner reported this freeze), since
  // everything after the fold hung on touch events that didn't always come. Now nothing does: the
  // swipe only has to be recognized, once, and the page never takes the touch from the tree.
  const motionNow = useRef(motion);
  motionNow.current = motion;
  // Somewhere in the middle until a finger comes down.
  const touchedAt = useRef(Number.NaN);
  // One move for each touch.
  const swiped = useRef(false);
  const [swipePan] = useState(() =>
    PanResponder.create({
      // Only watched, before the tree (which turns on a sideways drag) and the page (which scrolls) see it; never taken.
      // Where the finger came down is noted as it does (a drag's own starting point isn't known until the drag is taken).
      onStartShouldSetPanResponderCapture: (e) => {
        touchedAt.current = e.nativeEvent.pageX;
        swiped.current = false;
        return false;
      },
      onMoveShouldSetPanResponderCapture: (_e, g) => {
        if (!motionNow.current || swiped.current || leaving.current) return false;
        if (swipeTakes(touchedAt.current, g.dx, g.dy, g.vx, widthNow.current) === null) return false;
        swiped.current = true;
        tap(null);
        void goToMyScoops();
        return false;
      },
    }),
  );

  // Coming back to this screen: from HQ along the arm, if that's how it was reached (it unfolds),
  // else as it was left. While it's on top, it can leave for HQ along the arm (the title bar's My
  // HQ and the yellow back arrow ask it to).
  useFocusEffect(
    useCallback(() => {
      if (!hqId) return;
      if (restTimer.current) clearTimeout(restTimer.current);
      restTimer.current = null;
      leaving.current = false;
      end();
      const t = motion ? pendingTrip() : null;
      if (t && tripGoesTo(t, hqId, main)) {
        // Here: its headline, as HQ drew it arriving, unfolds into its briefing.
        arrived(t);
        unfoldTimer.current = setTimeout(() => {
          unfoldTimer.current = null;
          unfold();
        }, UNFOLD_AFTER_MS);
      } else setCollapsed(false);
      // It slides as usual from now on (a swipe back to HQ), even if it came in with no slide of its
      // own: once it has finished opening, if it has only just been opened along the arm.
      const opening = firstFocus.current && viaArm;
      firstFocus.current = false;
      if (opening) stopSlide.current = slideOnceOpen(navigation, "default");
      else navigation.setOptions({ animation: "default" });
      const stop = motion ? canLeave("scoop", instance, leave) : undefined;
      return () => {
        stopSlide.current?.();
        stopSlide.current = null;
        stop?.();
        if (unfoldTimer.current) clearTimeout(unfoldTimer.current);
        unfoldTimer.current = null;
        keepLook();
        // Gone to HQ along the arm, or anywhere: back at rest once out of sight, for a swipe back
        // to it (folded to its headline, it unfolds when it's back).
        restTimer.current = setTimeout(() => {
          if (!leaving.current) end();
        }, 400);
      };
    }, [hqId, motion, main, end, navigation, instance, leave, keepLook, unfold, viaArm]),
  );
  // A move to this screen set off while it's underneath (from HQ, by the yellow arrows): it gets
  // ready out of sight, folded to its headline at the top of its page, as HQ draws it arriving.
  useEffect(() => {
    if (!motion) return;
    return onSetOff((t) => {
      if (tripGoesTo(t, hqId, main)) foldNow();
    });
  }, [motion, hqId, main, foldNow]);
  useEffect(
    () => () => {
      if (restTimer.current) clearTimeout(restTimer.current);
      if (unfoldTimer.current) clearTimeout(unfoldTimer.current);
    },
    [],
  );

  // Similar Products has no line under its title (the owner asked for this in December 2026).
  // Similar Products and Trending Posts have no line under their title (the owner asked for this in December 2026).
  const badge = (k: TreeKid) => (k.id === "ask" ? (ask?.refocus ? "Ask troonooz, or correct what this review is about" : "Ask troonooz about this review") : undefined);

  const scene = travel.scene;
  // A finished post or product review is a popup over its page.
  const popup = Boolean(hqId) && Boolean(head.glassFill);
  return (
    <View ref={page} style={styles.flex} onLayout={() => measurePage()} {...swipePan.panHandlers}>
      <StarField reduceMotion={reduceMotion} sky={sky} />
      {/* Its page (the list on Posts or Products) stays behind the open review, pulled back and dimmed, as the list stays behind an
          open story on HQ's feed (the owner asked for review popups to match in December 2026). */}
      <TravelLayer
        travel={travel}
        width={width}
        behind={popup ? { top: 0, h: hqLook().box?.h ?? pageH } : null}
        other={scene ? <HqStandIn scroll={scene.trip.hqScroll} height={scene.trip.hq.h} /> : popup ? <HqStandIn scroll={hqLook().scroll} height={hqLook().box?.h ?? pageH} /> : null}
      >
      <ScrollView
        ref={scroll}
        style={styles.flex}
        contentContainerStyle={styles.content}
        scrollEnabled={!steering}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        onScroll={(e) => {
          scrolled.current = e.nativeEvent.contentOffset.y;
        }}
        // Pulled well past its top or its bottom and let go: back to HQ, along the arm (a swipe in any direction leaves).
        onScrollEndDrag={(e) => {
          const n = e.nativeEvent;
          if (motion && !leaving.current && heldEnd(n.contentOffset.y, n.contentSize.height, n.layoutMeasurement.height, SWIPE.pull)) void goToMyScoops();
        }}
        scrollEventThrottle={16}
      >
        <Tree3D
          head={head}
          onHead={onHead}
          branches={[]}
          selected={null}
          onSelect={noBranch}
          reduceMotion={reduceMotion}
          width={width}
          // While a child screen is open, the briefing folds away, leaving the title.
          inside={<BriefView brief={brief} onOpenUrl={onOpenUrl} reduceMotion={reduceMotion} />}
          kids={kids3D}
          kid={kid}
          onKid={setKid}
          kidDetail={
            shownKid ? (
              <KidScreen key={shownKid.id} kid={shownKid} color={kidColor(shownKid.id)} badge={badge(shownKid)} onClose={closeKid}>
                {shownKid.id === "ask" ? (
                  ask ? (
                    <>
                      <AskChat reportId={ask.reportId} client={ask.client} questions={ask.questions} onOpenUrl={onOpenUrl} onFocusInput={toInput} />
                      {/* Under Ask AI, on posts and products: Correct the focus of this review (the owner asked for it in December 2026). */}
                      {ask.refocus ? (
                        <RefocusPanel
                          reportId={ask.reportId}
                          client={ask.client}
                          foci={ask.refocus.foci}
                          reduceMotion={reduceMotion}
                          onStarted={ask.refocus.onStarted}
                          onFocusInput={toInput}
                        />
                      ) : null}
                    </>
                  ) : null
                ) : alternatives ? (
                  finds && alternatives.kind === "products" ? (
                    <ProductsScreen
                      reportId={finds.reportId}
                      client={finds.client}
                      color={kidColor("alternatives")}
                      reduceMotion={reduceMotion}
                      scoopedPicture={head.thumbnail}
                      onOpenUrl={onOpenUrl}
                      fallback={<AltList alternatives={alternatives} color={kidColor("alternatives")} onOpenUrl={onOpenUrl} />}
                    />
                  ) : finds ? (
                    <TrendingScreen
                      reportId={finds.reportId}
                      client={finds.client}
                      reduceMotion={reduceMotion}
                      onOpenUrl={onOpenUrl}
                      fallback={<AltList alternatives={alternatives} color={kidColor("alternatives")} onOpenUrl={onOpenUrl} />}
                    />
                  ) : (
                    <AltList alternatives={alternatives} color={kidColor("alternatives")} onOpenUrl={onOpenUrl} />
                  )
                ) : null}
              </KidScreen>
            ) : undefined
          }
          onSteering={setSteering}
          steerable={steerable}
          onTurn={sky.set}
          hq={hqId ? { id: hqId, side: hqSide } : null}
          collapsed={collapsed}
          initialLayout={seenLayout}
          onLayoutKnown={(layout) => {
            // Not while it's a loading review's headline: its briefing isn't there yet.
            if (hqId && ready) keepLayout(hqId, layout);
          }}
        />
        {/* A ✕ on the popup's top right corner, as on a story's: it minimizes the review back into its row. */}
        {popup ? (
          <Animated.View pointerEvents={collapsed ? "none" : "box-none"} style={[styles.closeAt, { opacity: footShown }]}>
            <Pressable
              onPress={() => {
                tap(null);
                void goToMyScoops();
              }}
              accessibilityRole="button"
              accessibilityLabel="Close this review"
              hitSlop={10}
              style={({ pressed }) => [styles.closeBtn, { borderColor: withAlpha(c.text, 0.35), backgroundColor: withAlpha(c.isDark ? "#0a101c" : "#ffffff", 0.92), opacity: pressed ? 0.6 : 1 }]}
            >
              <Text style={[styles.closeText, { color: c.text2 }]}>✕</Text>
            </Pressable>
          </Animated.View>
        ) : null}
      </ScrollView>
      {footer ? (
        <Animated.View pointerEvents={collapsed ? "none" : "box-none"} style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 10), opacity: footShown }]}>
          {footer}
        </Animated.View>
      ) : null}
      </TravelLayer>
    </View>
  );
}

/**
 * A child screen's contents, once it has grown out of its child: its name (tap to close it, like
 * tapping the child again), then what it holds.
 */
function KidScreen({ kid, color, badge, onClose, children }: { kid: TreeKid; color: string; badge?: string; onClose(): void; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={styles.kidScreen}>
      <Pressable
        onPress={onClose}
        style={[styles.header, styles.kidHeader]}
        accessibilityRole="button"
        accessibilityState={{ expanded: true }}
        accessibilityLabel={`${kid.title}${badge ? `, ${badge}` : ""}`}
        accessibilityHint="Closes this screen"
      >
        <View style={styles.railCol}>
          <View style={[styles.bubble, styles.lifted, { borderColor: color, backgroundColor: c.surface2 }]}>
            <Text style={styles.icon}>{kid.icon}</Text>
          </View>
        </View>
        <View style={[styles.flex, styles.headLabel]}>
          <Text style={[styles.topicTitle, { color: c.text }]}>{kid.title}</Text>
          {badge ? <Text style={[styles.small, { color }]}>{badge}</Text> : null}
        </View>
        <Text style={[styles.close, { color: c.text3 }]}>✕</Text>
      </Pressable>
      <View style={[styles.between, { backgroundColor: c.border }]} />
      {children}
    </View>
  );
}

/** Words joined by no-break spaces, so a short name stays on one line. */
function unbroken(name: string): string {
  return name.trim().replace(/\s+/g, "\u00a0");
}

/**
 * The site that backs a finding, as a small light-blue link after it (like "scamraven"), with
 * nothing behind it (the owner asked for this in December 2026): tap to open the page. Its words
 * are joined by no-break spaces, so it never splits across lines.
 */
function SiteChip({ link, onOpenUrl }: { link: BriefLink | undefined; onOpenUrl(url: string): void }) {
  const c = useColors();
  if (!link) return null;
  return (
    <>
      {"  "}
      <Text onPress={() => onOpenUrl(link.url)} accessibilityRole="link" accessibilityLabel={`Source: ${link.name}`} style={[styles.chip, { color: c.link }]}>
        {unbroken(link.name)}
      </Text>
    </>
  );
}

/**
 * The report's own alternatives (shown when the look-up in Finds.tsx finds nothing, or on a server
 * from before it): Similar Products (trustworthy places to buy, or better products), each its name
 * in bold, why it's the better choice, and its site; or Trending Posts, a short feed of articles and
 * posts from reliable sources, each its headline, who published it and what it adds, and its site.
 * Sites are small light-blue links; tapping an item opens its page.
 */
function AltList({ alternatives, color, onOpenUrl }: { alternatives: Alternatives; color: string; onOpenUrl(url: string): void }) {
  const c = useColors();
  if (!alternatives.items.length) {
    return <Text style={[styles.briefText, styles.altEmpty, { color: c.text2 }]}>{alternatives.empty}</Text>;
  }
  const feed = alternatives.kind === "posts";
  return (
    <View style={[styles.altList, feed ? styles.feed : null]}>
      {alternatives.items.map((a, i) => {
        const row = (
          <>
            {feed ? null : <View style={[styles.issueDot, { backgroundColor: color }]} />}
            <View style={styles.flex}>
              {/* A post: its headline, then its site, in two lines at most, as in Trending Posts. */}
              {feed ? (
                <Clamp
                  parts={[{ text: a.name }]}
                  tail={a.link ? <Text style={{ color: c.link }}>{` — ${a.link.name}`}</Text> : undefined}
                  lines={2}
                  open={false}
                  plainMore
                  style={[styles.feedTitle, { color: c.text }]}
                />
              ) : (
                <Text style={[styles.altName, { color: c.text }]}>{a.name}</Text>
              )}
              {a.why || (a.link && !feed) ? (
                <Text style={[styles.briefText, { color: c.text2 }]}>
                  {a.why}
                  {feed ? null : <SiteChip link={a.link} onOpenUrl={onOpenUrl} />}
                </Text>
              ) : null}
            </View>
          </>
        );
        const sep = feed && i ? <View style={[styles.feedRule, { backgroundColor: c.border }]} /> : null;
        return (
          <View key={a.id}>
            {sep}
            {a.link ? (
              <Pressable
                onPress={() => onOpenUrl(a.link!.url)}
                style={({ pressed }) => [styles.alt, pressed ? styles.pressed : null]}
                accessibilityRole="link"
                accessibilityLabel={`${a.name}. ${a.why}`}
                accessibilityHint={`Opens ${a.link.name}`}
              >
                {row}
              </Pressable>
            ) : (
              <View style={styles.alt} accessible accessibilityLabel={`${a.name}. ${a.why}`}>
                {row}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

/**
 * How many lines each part of the briefing shows before it's tapped, so the whole briefing fits on
 * one phone screen. The synopsis, just before the key issues, always shows in full (the owner asked
 * for this in December 2026).
 */
const BRIEF_LINES = { issue: 2, reviews: 2, bottom: 3 };

/**
 * A review's briefing, on its own screen under its title, its one score, and its dateline, made to
 * fit on one phone screen: the verdict's headline, a brief synopsis (always in full), the key issues
 * (each with the site that backs it, as a small light-blue link), what people say, and the bottom
 * line. The longer parts show a few lines ending in a light-blue "…"; tap one to read all of it.
 * Under it: how the review was done, and the sources, folded away until "Sources" is tapped, each
 * linking straight to its page. While the review runs, the parts appear as they're written, with the
 * latest steps under them.
 */
export function BriefView({ brief, onOpenUrl, reduceMotion }: { brief: Brief; onOpenUrl(url: string): void; reduceMotion: boolean }) {
  const c = useColors();
  // The parts tapped open to read in full, and whether the sources show.
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const [sources, setSources] = useState(false);
  const animate = () => {
    if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.create(360, "easeInEaseOut", "opacity"));
    tap();
  };
  const toggle = (id: string) => {
    animate();
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const heading = (title: string, from?: string) => (
    <Text style={[styles.partTitle, { color: c.text3 }]} numberOfLines={1} accessibilityRole="header">
      {title}
      {from ? <Text style={styles.partFrom}>{`  ·  ${from}`}</Text> : null}
    </Text>
  );
  const r = brief.reviews;
  const text = [styles.briefText, { color: c.text }];
  return (
    <View>
      <View style={styles.brief}>
        {brief.headline ? <Text style={[styles.briefHeadline, { color: c.text }]}>{brief.headline}</Text> : null}
        {/* What changes everything, right under the headline: a false claim, an untrustworthy seller (the owner asked for these near the top in December 2026). */}
        {brief.alerts?.length ? (
          <View style={styles.alerts}>
            {brief.alerts.map((a, i) => (
              <Text key={i} style={text} accessibilityLabel={`${a.label}: ${a.text}${a.since ? `, ${a.since}` : ""}`}>
                <Text style={[styles.strong, { color: c.tone[a.tone] }]}>{`${alertMark(a.tone)} ${a.label}: `}</Text>
                {a.text}
                {a.since ? <Text style={{ color: c.text3 }}>{` \u00b7 ${a.since}`}</Text> : null}
              </Text>
            ))}
          </View>
        ) : null}
        {brief.synopsis ? <Text style={text}>{brief.synopsis}</Text> : null}
        {brief.issues.length ? (
          <View style={styles.part}>
            {heading(brief.issuesTitle)}
            {brief.issues.map((k) => (
              <View key={k.id} style={styles.issue}>
                <View style={[styles.issueDot, { backgroundColor: c.tone[k.tone] }]} />
                <Clamp
                  containerStyle={styles.flex}
                  style={text}
                  lines={BRIEF_LINES.issue}
                  open={open.has(k.id)}
                  onToggle={() => toggle(k.id)}
                  parts={[...(k.label ? [{ text: `${k.label}: `, style: styles.strong }] : []), { text: k.text }]}
                  tail={<SiteChip link={k.link} onOpenUrl={onOpenUrl} />}
                />
              </View>
            ))}
          </View>
        ) : null}
        {r ? (
          <View style={styles.part}>
            {heading(r.title, r.from)}
            <Clamp
              style={text}
              lines={BRIEF_LINES.reviews}
              open={open.has("reviews")}
              onToggle={() => toggle("reviews")}
              parts={[...(r.verdict ? [{ text: `${r.verdict}. `, style: [styles.strong, { color: c.tone[r.tone] }] }] : []), { text: r.text }]}
              tail={<SiteChip link={r.link} onOpenUrl={onOpenUrl} />}
            />
          </View>
        ) : null}
        {brief.bottomLine ? (
          <View style={styles.part}>
            {heading("Bottom line")}
            <Clamp style={text} lines={BRIEF_LINES.bottom} open={open.has("bottom")} onToggle={() => toggle("bottom")} parts={[{ text: brief.bottomLine }]} />
          </View>
        ) : null}
        {brief.product && !brief.live ? <ProductLink product={brief.product} onOpenUrl={onOpenUrl} /> : null}
        {/* At the bottom: Top Sources (a post review) or Top Alternatives (a product review), up to 3 links (the owner asked for these in December 2026). */}
        {brief.top && !brief.live ? (
          <View style={styles.part}>
            {heading(brief.top.title)}
            {brief.top.items.map((item) => (
              <TopRow key={item.id} item={item} onOpenUrl={onOpenUrl} />
            ))}
          </View>
        ) : null}
        {brief.live ? (
          <>
            <LiveSteps steps={brief.live} started={Boolean(brief.headline || brief.synopsis || brief.issues.length)} />
            {/* Three spheres circling at the bottom of the screen while the review is still loading. */}
            <Orbs reduceMotion={reduceMotion} />
          </>
        ) : (
          <View style={styles.briefFoot}>
            {brief.warning ? <Text style={[styles.small, { color: c.tone.warn }]}>{brief.warning}</Text> : null}
            <View style={styles.footRow}>
              <Text style={[styles.footNote, { color: c.text3 }]} numberOfLines={1}>
                {brief.note}
              </Text>
              {brief.sources.length ? (
                <Pressable
                  onPress={() => {
                    animate();
                    setSources((f) => !f);
                  }}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: sources }}
                  accessibilityLabel="Sources"
                  accessibilityHint={sources ? "Folds the sources away" : "Shows where the evidence came from"}
                >
                  <Text style={[styles.fullLink, { color: c.link }]}>Sources {sources ? "▾" : "▸"}</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        )}
      </View>
      {sources && !brief.live ? (
        <View style={[styles.sourceList, { borderTopColor: c.border }]}>
          {brief.sources.map((src) => (
            <SourceRow key={src.id} source={src} onOpenUrl={onOpenUrl} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * A product review's link to the product's page, in light blue (the owner asked for it in December
 * 2026), and under it, when the review scored below 86, a warning in the score's color.
 */
function ProductLink({ product, onOpenUrl }: { product: BriefProduct; onOpenUrl(url: string): void }) {
  const c = useColors();
  const warn = product.warning ? scorePaint(product.score, product.rating, c).color : c.text3;
  return (
    <View style={styles.part}>
      <Pressable
        onPress={() => onOpenUrl(product.link.url)}
        style={({ pressed }) => [styles.productRow, pressed ? styles.pressed : null]}
        accessibilityRole="link"
        accessibilityLabel={`${product.label}, ${product.host}${product.warning ? `. Warning: ${product.warning}` : ""}`}
        accessibilityHint="Opens the page"
        hitSlop={6}
      >
        <Text style={styles.productIcon}>{"\u{1F6D2}"}</Text>
        <Text style={[styles.productText, { color: c.link }]} numberOfLines={1}>
          <Text style={styles.strong}>{product.label}</Text>
          <Text style={{ color: withAlpha(c.link, 0.8) }}>{`  ${product.host} \u203A`}</Text>
        </Text>
      </Pressable>
      {product.warning ? (
        <Text style={[styles.productWarn, { color: warn }]} importantForAccessibility="no" accessibilityElementsHidden>
          {`\u26A0\uFE0E ${product.warning}`}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * One of the links at the bottom of the briefing, in light blue: a top source (its title, then its
 * site), or a trusted vendor (its name, why it can be trusted, then its site). Tap it to open the page.
 */
function TopRow({ item, onOpenUrl }: { item: BriefTopItem; onOpenUrl(url: string): void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => onOpenUrl(item.url)}
      style={({ pressed }) => [styles.topRow, pressed ? styles.pressed : null]}
      accessibilityRole="link"
      accessibilityLabel={`${item.name}${item.why ? `. ${item.why}` : ""}, ${item.site}`}
      accessibilityHint="Opens the page"
      hitSlop={3}
    >
      <View style={[styles.sourceDot, { backgroundColor: c.link }]} />
      <Text style={[styles.briefText, styles.flex, { color: c.text }]} numberOfLines={2}>
        <Text style={[styles.strong, { color: c.link }]}>{item.name}</Text>
        {item.why ? `: ${item.why}` : ""}
        <Text style={[styles.chip, { color: withAlpha(c.link, 0.8) }]}>{`  ${item.site} \u203A`}</Text>
      </Text>
    </Pressable>
  );
}

/** One of the sources, in light blue: tap it to open the page. */
function SourceRow({ source, onOpenUrl }: { source: BriefSource; onOpenUrl(url: string): void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => onOpenUrl(source.url)}
      style={({ pressed }) => [styles.source, pressed ? styles.pressed : null]}
      accessibilityRole="link"
      accessibilityLabel={`${source.title}, ${source.site}${source.unseen ? ". This link didn't come up in this review's research" : ""}`}
      hitSlop={4}
    >
      <View style={[styles.sourceDot, { backgroundColor: source.unseen ? c.tone.caution : c.link }]} />
      <View style={styles.flex}>
        <Text style={[styles.sourceTitle, { color: c.link }]} numberOfLines={2}>
          {source.title}
        </Text>
        <Text style={[styles.sourceSite, { color: source.unseen ? c.tone.caution : withAlpha(c.link, 0.8) }]} numberOfLines={1}>
          {source.site}
          {source.unseen ? " · didn't come up in the research" : ""}
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * A running review's latest steps, under what's been written so far: the newest in full, the ones
 * before it fading. Before anything is written, they are all the briefing shows. The three spheres
 * under them (`Orbs`) show it's still loading.
 */
function LiveSteps({ steps, started }: { steps: LiveStep[]; started: boolean }) {
  const c = useColors();
  if (!steps.length) {
    return (
      <View style={[styles.live, started ? styles.liveAfter : null]}>
        <View style={styles.step}>
          <Text style={[styles.stepText, { color: c.text2 }]}>Starting…</Text>
        </View>
      </View>
    );
  }
  const n = steps.length;
  return (
    <View style={[styles.live, started ? [styles.liveAfter, { borderTopColor: c.border }] : null]} accessibilityLiveRegion="polite">
      {steps.map((st, i) => (
        <View key={st.id} style={[styles.step, { opacity: st.now ? 1 : Math.max(0.35, 0.75 - (n - 1 - i) * 0.15) }]}>
          <Text style={[styles.stepIcon, styles.stepEmoji]}>{st.icon}</Text>
          <Text style={[styles.stepText, { color: st.now ? c.text : c.text2 }, st.now ? styles.strong : null]} numberOfLines={2}>
            {st.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // Room at the bottom for Feedback / Input and the arrows, which sit over the end of the page.
  content: { paddingBottom: 72 },
  header: { flexDirection: "row", alignItems: "stretch", minHeight: BUBBLE + 10 },
  headLabel: { paddingLeft: 10, paddingTop: 12, paddingBottom: 4 },
  topicTitle: { fontSize: 18, fontWeight: "800", lineHeight: 23 },
  close: { fontSize: 16, paddingTop: 18, paddingLeft: 8, width: 26 },
  // The popup's ✕ sits on the top right corner of the review's glass.
  closeAt: { position: "absolute", top: 2, right: 3 },
  closeBtn: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  closeText: { fontSize: 13, fontWeight: "700", lineHeight: 16 },
  railCol: { width: RAIL_W, paddingTop: 8 },
  bubble: { width: BUBBLE, height: BUBBLE, borderRadius: BUBBLE / 2, borderWidth: 3, alignItems: "center", justifyContent: "center" },
  lifted: { boxShadow: "0px 3px 6px rgba(0, 0, 0, 0.16)" },
  icon: { fontSize: 15 },
  small: { fontSize: 13, fontWeight: "600", lineHeight: 18 },
  pressed: { opacity: 0.6 },
  // Between a child screen's name and what it holds.
  between: { height: StyleSheet.hairlineWidth, marginHorizontal: SCREEN_PAD },
  // A child screen's contents: its name, then what it holds.
  kidScreen: { paddingBottom: 8 },
  kidHeader: { paddingHorizontal: SCREEN_PAD, marginBottom: 6 },
  altList: { paddingHorizontal: SCREEN_PAD + 2, paddingTop: 8, gap: 12 },
  alt: { flexDirection: "row", alignItems: "flex-start", gap: 9 },
  altName: { fontSize: 15.5, fontWeight: "800", lineHeight: 20 },
  altEmpty: { paddingHorizontal: SCREEN_PAD + 2, paddingTop: 10, paddingBottom: 4 },
  // Trending Posts: a feed, one post after another.
  feed: { gap: 0 },
  feedRule: { height: StyleSheet.hairlineWidth, marginVertical: 10 },
  feedTitle: { fontSize: 15.5, fontWeight: "800", lineHeight: 20, marginTop: 1, marginBottom: 2 },
  // A review's briefing, made to fit on one phone screen.
  brief: { paddingHorizontal: SCREEN_PAD + 2, paddingTop: 10, paddingBottom: 10 },
  briefHeadline: { fontSize: 16.5, fontWeight: "800", lineHeight: 21, marginBottom: 3 },
  briefText: { fontSize: 15, lineHeight: 20 },
  strong: { fontWeight: "700" },
  // The alerts under the headline, each on a line of its own.
  alerts: { gap: 2, marginBottom: 5 },
  part: { marginTop: 11 },
  partTitle: { fontSize: 11.5, fontWeight: "800", lineHeight: 15, letterSpacing: 0.6, textTransform: "uppercase", marginBottom: 3 },
  partFrom: { fontWeight: "600", letterSpacing: 0, textTransform: "none" },
  issue: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 3 },
  issueDot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  chip: { fontSize: 12, fontWeight: "700" },
  briefFoot: { marginTop: 11, gap: 2 },
  footRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  footNote: { flex: 1, fontSize: 12.5, lineHeight: 17 },
  fullLink: { fontSize: 13.5, fontWeight: "800", lineHeight: 18 },
  // A product review's link to the product's page, and the warning under it.
  productRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  productIcon: { fontSize: 15, lineHeight: 20 },
  productText: { flex: 1, fontSize: 15, lineHeight: 20 },
  productWarn: { fontSize: 13.5, fontWeight: "700", lineHeight: 18, marginTop: 3 },
  // Top Sources or Top Alternatives, at the bottom of the briefing: one link a row.
  topRow: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 3 },
  // The sources, folded out under the briefing, in light blue.
  sourceList: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: SCREEN_PAD + 2, paddingTop: 10, paddingBottom: 12, gap: 10 },
  source: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  sourceDot: { width: 7, height: 7, borderRadius: 3.5, marginTop: 7 },
  sourceTitle: { fontSize: 14.5, fontWeight: "600", lineHeight: 20 },
  sourceSite: { fontSize: 12, fontWeight: "600", lineHeight: 16 },
  // A running review's latest steps.
  live: { gap: 6 },
  liveAfter: { marginTop: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  step: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  stepIcon: { width: 20, marginTop: 0 },
  stepEmoji: { fontSize: 14, lineHeight: 20, textAlign: "center" },
  stepText: { flex: 1, fontSize: 14, lineHeight: 20 },
  // Kept at the bottom of the screen, see-through, so the starry sky shows behind it.
  bottom: { alignItems: "center", paddingTop: 6, paddingHorizontal: SCREEN_X },
});
