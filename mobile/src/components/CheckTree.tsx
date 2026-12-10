import { useFocusEffect, useNavigation, useRoute } from "expo-router";
import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type HostInstance,
  type ScrollViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AskChat } from "./AskChat";
import { Clamp } from "./Clamp";
import { HqStandIn } from "./HqList";
import { Orbs } from "./Orbs";
import { ProductsScreen, TrendingScreen } from "./Finds";
import { RefocusPanel } from "./Refocus";
import { ScoopCard } from "./ScoopCard";
import { StarField } from "./StarField";
import { TravelLayer, useTravel, whenOnScreen } from "./Travel";
import { Tree3D, type Head3D, type Kid3D } from "./Tree3D";
import type { Client } from "../lib/api";
import { setBarBack } from "../lib/barBack";
import { withAlpha } from "../lib/glass";
import { keepLayout, keptLayout } from "../lib/scoopCache";
import { createSky } from "../lib/stars";
import { useColors } from "../lib/theme";
import { scorePaint } from "../lib/scoreColor";
import { useSettings } from "../lib/settings";
import {
  TRAVEL,
  arrived,
  attachFor,
  attachPoint,
  canLeave,
  courseOf,
  hqLook,
  keepScoopLook,
  onSetOff,
  pendingTrip,
  rememberAttach,
  rowPoint,
  seenAt,
  setOff,
  summaryOf,
  tripGoesTo,
  type Box,
  type Leave,
  type Trip,
} from "../lib/travel";
import type { Alternatives, Brief, BriefLink, BriefProduct, BriefSource, LiveStep, TreeKid } from "../lib/tree";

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
  /** The scoop's one-screen briefing (synopsis, key issues, reviews, bottom line, sources); while it runs, as far as it's written. */
  brief: Brief;
  reduceMotion: boolean;
  onOpenUrl(url: string): void;
  /** Kept at the bottom of the screen, over the starry sky, e.g. Feedback / Input. */
  footer?: ReactNode;
  /** False: sideways drags don't turn the tree (a scoop that's still running). */
  steerable?: boolean;
  /** Tapping what was scooped, with no child screen open. */
  onHead?(): void;
  /** The child screens under the scoop's screen, in order (none while it runs). */
  kids?: TreeKid[];
  /** What the alternatives' child screen holds: Similar Products or Trending Posts. */
  alternatives?: Alternatives | null;
  /**
   * What Ask AI needs: the scoop, the server, and three suggested questions; for a post or product
   * scoop, Refocus too: the other focuses it offers, and what to do once the refocused scoop starts.
   */
  ask?: { reportId: string; client: Client | null; questions: string[]; refocus?: { foci: string[]; onStarted(newId: string): void } | null } | null;
  /**
   * Where Similar Products and Trending Posts are looked up (after the scoop; see lib/finds.ts).
   * Without it, the screen shows the report's own alternatives.
   */
  finds?: { reportId: string; client: Client | null } | null;
  /** The scoop's id, so its screen is joined to My HQ on its left by an arm, and moves along it (lib/travel.ts). */
  hqId?: string | null;
}

/** How long a scoop opened from My HQ may take to load before a spinner shows (ms). */
const SPINNER_AFTER_MS = 400;

/**
 * A scoop in 3D: what was scooped at the top, with its briefing on its own glass screen under its
 * title, in a starry sky that turns with it. While the scoop runs, the briefing grows on that same
 * screen as the report is written, with the latest steps under it; once it's done, its child screens
 * hang under it: Ask AI, and Similar Products or Trending Posts. Tap one and the briefing folds away,
 * leaving the title, while the child's screen grows out of it with what it holds. While a drag turns
 * the tree, the page doesn't scroll.
 */
export function CheckTree({ head, brief, reduceMotion, onOpenUrl, footer, steerable = true, onHead, kids = [], alternatives = null, ask = null, finds = null, hqId = null }: Props) {
  const c = useColors();
  const { width } = useWindowDimensions();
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
  const closeKid = () => setKid(null);
  // Closing a child screen (its ✕, or a tap on the scoop's own screen) goes back up to the scoop,
  // the page scrolling up while the child's screen shrinks away and the briefing unfolds (the owner
  // asked for this in December 2026).
  // While Trending Posts or Similar Products is open, a yellow back arrow on the left of the title bar
  // closes it and goes back up to the scoop (the owner asked for this in December 2026).
  const routeKey = useRoute().key;
  const altOpen = kid === "alternatives";
  useEffect(() => {
    if (!altOpen) return;
    setBarBack(routeKey, { label: "Back to the scoop", onPress: () => setKid(null) });
    return () => setBarBack(routeKey, null);
  }, [altOpen, routeKey]);
  const lastKid = useRef<string | null>(kid);
  useEffect(() => {
    if (lastKid.current && !kid) scroll.current?.scrollTo({ y: 0, animated: !reduceMotion });
    lastKid.current = kid;
  }, [kid, reduceMotion]);
  // The input box sits at the bottom of Ask AI's screen: once the keyboard is up, bring it into view.
  const toInput = useCallback(() => {
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 350);
  }, []);

  // ---- Moving to and from My HQ, which lives on the left, along the arm (lib/travel.ts) ----
  // This page carries the scoop's half of the move: the scoop's screen and My HQ's stand-in, both
  // whole, with the level arm between them, as the view pulls back and travels on a slant.
  const route = useRoute();
  const navigation = useNavigation();
  // The main screen (which shows the running or most recent scoop) is where a move that names no scoop goes.
  const main = route.name === "index";
  const motion = Boolean(hqId) && !reduceMotion;
  const travel = useTravel("scoop", () => {
    const t = motion ? pendingTrip() : null;
    return t && tripGoesTo(t, hqId, main) ? { trip: t, box: t.scoop, at: TRAVEL.swap } : null;
  });
  const { start, play, end } = travel;
  const page = useRef<HostInstance>(null);
  const pageBox = useRef<Box | null>(null);
  const scrolled = useRef(0);
  // Where the arm meets the scoop's screen: the middle of its title, below the top of the page (Tree3D).
  const attachLocal = useRef<number | null>(attachFor(hqId));
  // Laid out as it was last time it was seen, so it's right from its first frame (it's measured again anyway).
  const [seenLayout] = useState(() => keptLayout(hqId));
  const arriving = useRef<Trip | null>(null);
  const restTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const instance = useRef(`scoop-${Math.random().toString(36).slice(2)}`).current;
  const measurePage = useCallback((then?: (box: Box | null) => void) => {
    const v = page.current;
    if (!v) return then?.(pageBox.current);
    v.measureInWindow((_x, y, _w, h) => {
      if (h > 0) pageBox.current = { top: y, h };
      then?.(pageBox.current);
    });
  }, []);
  /** Notes how this screen looks, for a move to it from My HQ that finds it as it was left. */
  const keepLook = useCallback(() => {
    if (!hqId) return;
    keepScoopLook(main ? "main" : hqId, { id: hqId, scroll: scrolled.current, attach: attachLocal.current ?? TRAVEL.attach, box: pageBox.current });
  }, [hqId, main]);

  /** Arriving from My HQ: drawn where My HQ left the move (the middle), then the rest of the way once really on screen. */
  const arrive = useCallback(
    (trip: Trip) => {
      arriving.current = trip;
      const first = pageBox.current ?? trip.scoop;
      start(trip, first, TRAVEL.swap);
      let cancelled = false;
      let finished = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const stopLooking = whenOnScreen(
        () => page.current,
        (seen) => {
          const box = seen && seen.h > 0 ? { top: seen.y, h: seen.h } : first;
          pageBox.current = box;
          const began = Date.now();
          const go = () => {
            timer = null;
            if (cancelled) return;
            // The arm meets the scoop's title: wait a moment for it to be measured.
            if (attachLocal.current === null && Date.now() - began < 600) {
              timer = setTimeout(go, 30);
              return;
            }
            const here: Trip = { ...trip, scoop: box, attach: attachPoint(box, attachLocal.current ?? TRAVEL.attach, scrolled.current) };
            start(here, box, TRAVEL.swap);
            void play(1).then((done) => {
              if (!done || cancelled) return;
              finished = true;
              arrived(trip);
              arriving.current = null;
              end();
              // It came in with no slide of its own; from now on it slides as usual (a swipe back to My HQ).
              navigation.setOptions({ animation: "default" });
            });
          };
          go();
        },
      );
      return () => {
        cancelled = true;
        stopLooking();
        if (timer) clearTimeout(timer);
        if (arriving.current === trip) arriving.current = null;
        // Left before it got here (Settings opened, say): it's here, at rest, for when it's back
        // (its slide is set when it's back on top, not while it may be leaving).
        if (!finished) {
          arrived(trip);
          end();
        }
      };
    },
    [start, play, end, navigation],
  );

  /** Leaving for My HQ: the scoop's half of the move, then the move is set off for My HQ to finish. */
  const leave = useCallback<Leave>(
    (to) =>
      new Promise<Trip | null>((resolve) => {
        measurePage((measured) => {
          const box = measured ?? { top: 0, h: 0 };
          const look = hqLook();
          // My HQ opens fresh (scrolled to the top), or is returned to as it was left.
          const hqScroll = to.fresh ? 0 : look.scroll;
          const hqBox = look.box ?? box;
          const target = to.id ?? hqId;
          const row =
            rowPoint(look, target, hqScroll, width, hqBox) ??
            rowPoint(look, look.rows[0]?.id ?? null, hqScroll, width, hqBox) ?? { x: width - TRAVEL.rowInset, y: hqBox.top + TRAVEL.firstRow };
          const trip: Trip = {
            to: "hq",
            id: target,
            row,
            attach: attachPoint(box, attachLocal.current ?? TRAVEL.attach, scrolled.current),
            hq: hqBox,
            scoop: box,
            hqScroll,
            scoopScroll: scrolled.current,
            at: Date.now(),
          };
          keepLook();
          // This screen closes without a slide of its own: the move is the animation.
          navigation.setOptions({ animation: "none" });
          start(trip, box, 1);
          void play(TRAVEL.swap).then(() => {
            setOff(trip);
            resolve(trip);
          });
        });
      }),
    [measurePage, hqId, width, keepLook, navigation, start, play],
  );

  // Coming back to this screen: along the arm from My HQ, if that's how it was reached, else as it
  // was left. While it's on top, it can leave for My HQ along the arm (the title bar's My HQ and the
  // yellow back arrow ask it to).
  useFocusEffect(
    useCallback(() => {
      if (!hqId) return;
      if (restTimer.current) clearTimeout(restTimer.current);
      restTimer.current = null;
      let cancel: (() => void) | undefined;
      const t = motion ? pendingTrip() : null;
      if (t && tripGoesTo(t, hqId, main)) {
        if (arriving.current !== t) cancel = arrive(t);
      } else {
        end();
        navigation.setOptions({ animation: "default" });
      }
      const stop = motion ? canLeave("scoop", instance, leave) : undefined;
      return () => {
        stop?.();
        cancel?.();
        keepLook();
        // Gone (to My HQ along the arm, or anywhere): at rest once out of sight, for a swipe back to it.
        restTimer.current = setTimeout(() => {
          if (!tripGoesTo(pendingTrip(), hqId, main)) end();
        }, 400);
      };
    }, [hqId, motion, main, arrive, end, navigation, instance, leave, keepLook]),
  );
  // A move to this screen set off while it's underneath (the main screen, from My HQ's Back): ready
  // for it, out of sight, so it shows the move from its first frame.
  useEffect(() => {
    if (!motion) return;
    return onSetOff((t) => {
      if (!tripGoesTo(t, hqId, main)) return;
      if (restTimer.current) clearTimeout(restTimer.current);
      restTimer.current = null;
      start(t, pageBox.current ?? t.scoop, TRAVEL.swap);
    });
  }, [motion, hqId, main, start]);
  useEffect(
    () => () => {
      if (restTimer.current) clearTimeout(restTimer.current);
    },
    [],
  );

  // Similar Products has no line under its title (the owner asked for this in December 2026).
  // Similar Products and Trending Posts have no line under their title (the owner asked for this in December 2026).
  const badge = (k: TreeKid) => (k.id === "ask" ? (ask?.refocus ? "Ask troonooz, or correct what this scoop is about" : "Ask troonooz about this scoop") : undefined);

  const scene = travel.scene;
  return (
    <View ref={page} style={styles.flex} onLayout={() => measurePage()}>
      <StarField reduceMotion={reduceMotion} sky={sky} />
      <TravelLayer travel={travel} width={width} spark={!reduceMotion} other={scene ? <HqStandIn scroll={scene.trip.hqScroll} height={scene.trip.hq.h} /> : null}>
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
                      {/* Under Ask AI, on posts and products: Correct the focus of this scoop (the owner asked for it in December 2026). */}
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
          hq={hqId ? { id: hqId } : null}
          initialLayout={seenLayout}
          onAttach={(y) => {
            attachLocal.current = y;
            if (hqId) rememberAttach(hqId, y);
          }}
          onLayoutKnown={(layout) => {
            if (hqId) keepLayout(hqId, layout);
          }}
        />
      </ScrollView>
      {footer ? <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 10) }]}>{footer}</View> : null}
      </TravelLayer>
    </View>
  );
}

/**
 * A scoop's page opened from My HQ, while its scoop loads: the move held where My HQ left it, at the
 * middle, with My HQ and the scoop's screen (a card with what My HQ's row knows, until the scoop is
 * here) both whole and in view, the lit arm between them. Once the scoop is here, its own screen
 * carries on the move (CheckTree). A spinner shows over the card if it's slow.
 */
export function TravelHold({ trip }: { trip: Trip }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const { reduceMotion } = useSettings();
  const page = useRef<HostInstance>(null);
  const travel = useTravel("scoop", () => ({ trip, box: trip.scoop, at: TRAVEL.swap }));
  const { start } = travel;
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SPINNER_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  const box = travel.scene?.box ?? trip.scoop;
  // The middle of the card, on screen, for the spinner.
  const k = courseOf(trip, width);
  const spot = seenAt(TRAVEL.swap, k, { x: k.off.x + width / 2, y: trip.scoop.top + k.off.y + 180 });
  return (
    <View
      ref={page}
      style={styles.flex}
      onLayout={() =>
        page.current?.measureInWindow((_x, y, _w, h) => {
          if (h > 0 && (Math.abs(y - box.top) > 0.5 || Math.abs(h - box.h) > 0.5)) start(trip, { top: y, h }, TRAVEL.swap);
        })
      }
    >
      <StarField reduceMotion={reduceMotion} />
      <TravelLayer travel={travel} width={width} spark={!reduceMotion} other={<HqStandIn scroll={trip.hqScroll} height={trip.hq.h} />}>
        <ScoopCard summary={summaryOf(trip.id)} width={width} />
      </TravelLayer>
      {slow ? (
        <View pointerEvents="none" style={[styles.spinner, { left: spot.x - 20, top: spot.y - box.top - 20 }]}>
          <ActivityIndicator color={c.accent} size="large" />
        </View>
      ) : null}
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
 * A scoop's briefing, on its own screen under its title, its one score, and its dateline, made to
 * fit on one phone screen: the verdict's headline, a brief synopsis (always in full), the key issues
 * (each with the site that backs it, as a small light-blue link), what people say, and the bottom
 * line. The longer parts show a few lines ending in a light-blue "…"; tap one to read all of it.
 * Under it: how the scoop was done, and the sources, folded away until "Sources" is tapped, each
 * linking straight to its page. While the scoop runs, the parts appear as they're written, with the
 * latest steps under them.
 */
export function BriefView({ brief, onOpenUrl, reduceMotion }: { brief: Brief; onOpenUrl(url: string): void; reduceMotion: boolean }) {
  const c = useColors();
  // The parts tapped open to read in full, and whether the sources show.
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const [sources, setSources] = useState(false);
  const animate = () => {
    if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.create(180, "easeInEaseOut", "opacity"));
    if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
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
        {brief.live ? (
          <>
            <LiveSteps steps={brief.live} started={Boolean(brief.headline || brief.synopsis || brief.issues.length)} />
            {/* Three spheres circling at the bottom of the screen while the scoop is still loading. */}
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
 * A product scoop's link to the product's page, in light blue (the owner asked for it in December
 * 2026), and under it, when the scoop scored below 86, a warning in the score's color.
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

/** One of the sources, in light blue: tap it to open the page. */
function SourceRow({ source, onOpenUrl }: { source: BriefSource; onOpenUrl(url: string): void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => onOpenUrl(source.url)}
      style={({ pressed }) => [styles.source, pressed ? styles.pressed : null]}
      accessibilityRole="link"
      accessibilityLabel={`${source.title}, ${source.site}${source.unseen ? ". This link didn't come up in this scoop's research" : ""}`}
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
 * A running scoop's latest steps, under what's been written so far: the newest in full, the ones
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
  // A scoop's briefing, made to fit on one phone screen.
  brief: { paddingHorizontal: SCREEN_PAD + 2, paddingTop: 10, paddingBottom: 10 },
  briefHeadline: { fontSize: 16.5, fontWeight: "800", lineHeight: 21, marginBottom: 3 },
  briefText: { fontSize: 15, lineHeight: 20 },
  strong: { fontWeight: "700" },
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
  // A product scoop's link to the product's page, and the warning under it.
  productRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  productIcon: { fontSize: 15, lineHeight: 20 },
  productText: { flex: 1, fontSize: 15, lineHeight: 20 },
  productWarn: { fontSize: 13.5, fontWeight: "700", lineHeight: 18, marginTop: 3 },
  // The sources, folded out under the briefing, in light blue.
  sourceList: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: SCREEN_PAD + 2, paddingTop: 10, paddingBottom: 12, gap: 10 },
  source: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  sourceDot: { width: 7, height: 7, borderRadius: 3.5, marginTop: 7 },
  sourceTitle: { fontSize: 14.5, fontWeight: "600", lineHeight: 20 },
  sourceSite: { fontSize: 12, fontWeight: "600", lineHeight: 16 },
  // A running scoop's latest steps.
  live: { gap: 6 },
  liveAfter: { marginTop: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  step: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  stepIcon: { width: 20, marginTop: 0 },
  stepEmoji: { fontSize: 14, lineHeight: 20, textAlign: "center" },
  stepText: { flex: 1, fontSize: 14, lineHeight: 20 },
  // Kept at the bottom of the screen, see-through, so the starry sky shows behind it.
  bottom: { alignItems: "center", paddingTop: 6, paddingHorizontal: SCREEN_X },
  spinner: { position: "absolute", width: 40, height: 40, alignItems: "center", justifyContent: "center" },
});
