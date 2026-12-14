import { router, useFocusEffect, useLocalSearchParams, useNavigation } from "expo-router";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  LayoutAnimation,
  PanResponder,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type HostInstance,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { ARRIVING, ArrivingLine, FeedRow, FeedWaiting, HqHeader, LIST, MoreLoading, ReportRow, rowImage, styles as hq, type LineArrival, type RowArrival, type Spot } from "../components/HqList";
import { ScoopHeadline } from "../components/ScoopHeadline";
import { StoryScreen, type StoryHandle } from "../components/StoryScreen";
import { StarField } from "../components/StarField";
import { TravelLayer, slideOnceOpen, useTravel } from "../components/Travel";
import { Body } from "../components/ui";
import { useActiveChecks } from "../lib/activeChecks";
import type { ProgressLine } from "../lib/banner";
import { finishedBetween, landingNow, takeLanding, type Landing } from "../lib/landing";
import { STORY, type Rect } from "../lib/story";
import { HOLD, heldEnd, holdNote } from "../lib/hold";
import { FEED_POLL_MS, feedEmpty, feedProblem, keepFeed, keptFeed } from "../lib/feed";
import { openLink } from "../lib/links";
import { useCancelledLines } from "../lib/marksStore";
import { keptTitle, prefetchRecord } from "../lib/scoopCache";
import { keepSearch, keptSearch, searchResults } from "../lib/scoopFilter";
import { SECTIONS, emptySection, inSection, keepSection, keptSection, onSection, sectionOf, sectionWay, showsFeed, type Section } from "../lib/sections";
import { useSettings } from "../lib/settings";
import { tap } from "../lib/tap";
import { useColors } from "../lib/theme";
import {
  TRAVEL,
  sectionSwipe,
  arrived,
  attachPoint,
  canLeave,
  hqLook,
  keepHqLook,
  onSetOff,
  rowEnd,
  rowTop,
  scoopLook,
  setOff,
  sideOf,
  summaryOf,
  tripFor,
  type Box,
  type Leave,
  type Side,
  type Trip,
} from "../lib/travel";
import { scoopKind } from "../lib/tree";
import type { FeedAnswer, FeedStory, RecordSummary } from "../lib/types";

/** How long after the last letter typed HQ asks your troonooz server to search (ms). */
const SEARCH_WAIT_MS = 300;

/**
 * A scoop that finishes while HQ is on screen moves from the in-progress line down into the list,
 * as its new row's glass fades in behind it (the owner asked for this in December 2026).
 */
const ARRIVE = {
  /** The move (ms). */
  ms: 650,
  /** The rows under it sliding down to make room (ms). */
  slideMs: 320,
  /** How long the line holds it while its row comes from your troonooz server, at most (ms). */
  waitMs: 5000,
  /** The list scrolls back to its top first: its row is measured once it's this near (points), looking again this often (ms), this many times at most. */
  atTop: 2,
  lookMs: 90,
  looks: 12,
};

/** How many scoops HQ lists at first, how many more each time you scroll to its bottom, and how long "More loading..." shows at least (ms). */
const LIST_MORE = { first: 50, step: 20, showMs: 700 };

/**
 * Changing section (Posts, HQ, Products): the rows leave toward the side the view moves away
 * from, and the new section's rows come in from its own side (ms, and how far they slide, points).
 */
const SWAP = { outMs: 110, inMs: 210, slide: 46 };

/** What HQ lists: a scoop's row (Posts, Products, or a search), or a story on the Trending feed (HQ). */
type Item = { key: string; scoop: RecordSummary; story?: undefined } | { key: string; story: FeedStory; scoop?: undefined };

/** A scoop that has just finished, on its way from the in-progress line into the list. */
interface Arrival {
  id: string;
  /** The line as it was, held until the scoop's row is ready. */
  held: ProgressLine;
  /** The move, 0 to 1, on the phone's animation thread. */
  t: Animated.Value;
  /** Once both ends are measured: where the move starts and ends on the page, and the new row. */
  fly: { from: Spot; to: Spot; row: RecordSummary } | null;
}

/** Where a view is in the window. */
const measure = (view: HostInstance) => new Promise<Spot>((resolve) => view.measureInWindow((x, y, w, h) => resolve({ x, y, w, h })));

/**
 * HQ (called Home until the owner renamed it in December 2026, and My Scoops before that). Since
 * mid-December 2026 (the owner asked for all of this) it has three sections, chosen with the trio
 * of spheres locked at the top of every page (lib/sections.ts, `SectionBar` in TopBar.tsx): **My
 * HQ** itself shows the **Trending feed**, recent stories chosen by what you've scooped
 * (lib/feed.ts), in place of the list of scoops; **Posts** and **Products** list your scoops, newest
 * first, 50 at first and 20 more each time the list is scrolled to its bottom. A scoop in progress
 * shows in a block a third of the page tall at the top, with the portrait of what's being scooped,
 * and when it's done HQ changes to its section and the scoop moves into the list there, the view
 * following it: the list scrolls back to its top, an open story closes, and from a scoop's page the
 * view first travels back along the arm (lib/landing.ts). A story on the Trending feed opens when
 * tapped: its screen grows across the page with what it says and how others headlined it
 * (`StoryScreen`). The
 * search box searches every scoop from HQ, and the section's own from Posts or Products (Upload
 * is on the left of the title bar: `TopBarUpload`). It floats in the same starry sky as the scoops:
 * the rows are glass slabs, and the stars drift behind them as the list scrolls. HQ lives in the
 * middle of the 3D world, product scoops to its right and post scoops to its left, each joined to
 * its row by a level arm: tap one and the view pulls back a little, travels on a slant along the
 * lit arm with HQ and the scoop's headline both whole, and closes in on the scoop, which then
 * unfolds into its briefing (lib/travel.ts); going back to HQ runs it backward.
 */
export default function History() {
  const c = useColors();
  const { server, client, reduceMotion } = useSettings();
  const { jobs: activeJobs, setViewing } = useActiveChecks();
  // The list as it was last loaded, so HQ opens with it at once (and a scoop's screen can draw it).
  const [reports, setReports] = useState<RecordSummary[] | null>(() => hqLook().reports);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // The section you're on (the owner asked for sections in December 2026, in place of the
  // checkboxes): HQ lists every scoop, Posts only post scoops, Products only product scoops. The
  // enlarged sphere changes at once; the rows change over partway through their slide (`listed`).
  const [section, setSection] = useState<Section>(keptSection);
  const [listed, setListed] = useState<Section>(keptSection);
  const sectionNow = useRef(section);
  sectionNow.current = section;
  // The rows' slide while the section changes: 0 at rest, -1 gone off to the left, 1 off to the right.
  const swap = useRef(new Animated.Value(0)).current;
  // The search box (the owner asked for it in December 2026): matched at once on the list here, and
  // by your troonooz server, which searches every scoop, a moment after the last letter typed.
  const [search, setSearch] = useState(keptSearch);
  const [found, setFound] = useState<{ search: string; reports: RecordSummary[] } | null>(null);
  const searching = search.trim().length > 0;
  useEffect(() => {
    keepSearch(search);
    const wanted = search.trim();
    if (!wanted || !client) return;
    let gone = false;
    const timer = setTimeout(() => {
      client
        .reports(200, wanted)
        .then((list) => {
          if (!gone) setFound({ search: wanted, reports: list });
        })
        .catch(() => {});
    }, SEARCH_WAIT_MS);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [search, client]);
  // HQ's own section shows the Trending feed, unless something is typed in its search box (which searches every scoop).
  const feedOn = showsFeed(listed, search);
  const shown = useMemo(() => {
    if (feedOn) return [];
    const every = reports ?? [];
    const all = searching ? searchResults(every, found && found.search === search.trim() ? found.reports : null, search) : every;
    return all.filter((r) => inSection(r, listed));
  }, [reports, listed, search, searching, found, feedOn]);
  // How far the list has scrolled, for the stars behind it (on the phone's animation thread), and here.
  const scrolled = useRef(new Animated.Value(0)).current;
  const scrollY = useRef(0);
  // How HQ looks, for a scoop's screen to draw it during the move (lib/travel.ts).
  useEffect(() => {
    keepHqLook({ reports, rows: shown, error, open: true });
  }, [reports, shown, error]);
  useEffect(
    () => () => {
      keepHqLook({ open: false, scroll: 0 });
    },
    [],
  );

  // ---- Moving to a scoop, on the right, along its arm, and back (lib/travel.ts) ----
  const { width, height: windowH } = useWindowDimensions();
  const navigation = useNavigation();
  const page = useRef<HostInstance>(null);
  const pageBox = useRef<Box | null>(hqLook().box);
  const rowViews = useRef(new Map<string, HostInstance>()).current;
  const shownNow = useRef(shown);
  shownNow.current = shown;
  const travel = useTravel("hq");
  const { start, play, end, p } = travel;
  // Opened along the arm (`via`), HQ opened with no slide of its own; it gets its slide back once open.
  const { via } = useLocalSearchParams<{ via?: string }>();
  const firstFocus = useRef(true);
  const stopSlide = useRef<(() => void) | null>(null);
  // Back from a scoop along the arm: HQ's stars, settled while the move came here (as a scoop's
  // sky has them), glide back to where its list has them.
  const [glide, setGlide] = useState<{ scroll: number } | null>(null);
  const glideNow = useRef(glide);
  glideNow.current = glide;
  const restTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const moving = useRef(false);
  const landNow = useRef<(l: Landing | null, unseen?: boolean) => void>(() => {});
  const instance = useRef(`hq-${Math.random().toString(36).slice(2)}`).current;

  const measurePage = useCallback((then?: (box: Box | null) => void) => {
    const view = page.current;
    if (!view) return then?.(pageBox.current);
    view.measureInWindow((_x, y, _w, h) => {
      if (h > 0) {
        pageBox.current = { top: y, h };
        keepHqLook({ box: pageBox.current });
      }
      then?.(pageBox.current);
    });
  }, []);

  /**
   * Leaves for a scoop along its arm, out of its row (the row given, or the scoop's own row, or the
   * first one): the view travels all the way to the scoop's headline, and resolves once it's there,
   * for the caller to open the scoop's screen. `fresh`: the scoop's screen opens new; otherwise it's
   * returned to as it was left (the main screen, or one the arrows go back to).
   */
  const leaveFor = useCallback(
    (id: string | null, fresh: boolean, rowView?: HostInstance | null) =>
      new Promise<Trip | null>((resolve) => {
        if (restTimer.current) clearTimeout(restTimer.current);
        restTimer.current = null;
        measurePage((measured) => {
          const box = measured ?? { top: 0, h: 0 };
          // The scoop's screen as it will be: new, or as it was left (it's always at its top while moving).
          const seen = scoopLook(id ?? "main");
          const target = id ?? seen?.id ?? null;
          const list = shownNow.current;
          const i = target ? list.findIndex((r) => r.id === target) : -1;
          // Product scoops sit to the right of HQ, post scoops to its left (the owner asked for this in December 2026).
          const listed = i >= 0 ? list[i]! : summaryOf(target);
          const side: Side = listed ? sideOf(scoopKind(listed)) : (seen?.side ?? 1);
          const go = (middle: number | null, itsRow: boolean) => {
            const look = hqLook();
            // Where the rows really are, for the stand-in on the scoop's screen.
            if (itsRow && middle !== null && i >= 0) keepHqLook({ shift: middle - box.top + scrollY.current - look.rowH / 2 - rowTop(look, i, true) });
            const y = middle ?? (i >= 0 ? box.top + rowTop(hqLook(), i) - scrollY.current + look.rowH / 2 : box.top + TRAVEL.firstRow);
            const rowAt = rowEnd(y - box.top, width, box.h || y - box.top + TRAVEL.margin, side);
            const scoopBox = (!fresh && seen?.box) || box;
            const trip: Trip = {
              to: "scoop",
              id,
              side,
              row: { x: rowAt.x, y: rowAt.y + box.top },
              attach: attachPoint(scoopBox, width, side),
              hq: box,
              scoop: scoopBox,
              hqScroll: scrollY.current,
              at: Date.now(),
            };
            keepHqLook({ box, scroll: scrollY.current });
            // HQ closes without a slide of its own when it goes to the main screen: the move is the animation.
            stopSlide.current?.();
            navigation.setOptions({ animation: "none" });
            setGlide(null);
            start(trip, box, 0);
            setOff(trip);
            void play(1).then(() => resolve(trip));
          };
          // The scoop's own row if it's listed (where the list puts it, when it's scrolled out of the
          // list's reach), else the first one.
          const own = rowView ?? (target ? rowViews.get(target) : null) ?? null;
          const first = list[0] ? (rowViews.get(list[0].id) ?? null) : null;
          if (own) own.measureInWindow((_x, y, _w, h) => go(y + h / 2, true));
          else if (i < 0 && first) first.measureInWindow((_x, y, _w, h) => go(y + h / 2, false));
          else go(null, false);
        });
      }),
    [measurePage, navigation, rowViews, width, start, play],
  );
  const leave = useCallback<Leave>((to) => leaveFor(to.id, to.fresh ?? true), [leaveFor]);

  // Back on HQ: from a scoop along the arm, if that's how it was reached (its stars glide back to
  // where its list has them), else as it was left. While it's on top, it can leave for a scoop along
  // its arm (the yellow arrows).
  useFocusEffect(
    useCallback(() => {
      if (restTimer.current) clearTimeout(restTimer.current);
      restTimer.current = null;
      const coming = reduceMotion ? null : tripFor("hq", null);
      if (coming) arrived(coming);
      if (coming && glideNow.current) {
        void play(0, TRAVEL.settleMs).then((done) => {
          if (done) setGlide(null);
        });
      } else {
        end();
        setGlide(null);
      }
      // It slides in from the left as usual from now on, even if it came in with no slide of its own:
      // once it has finished opening, if it has only just been opened along the arm.
      const opening = firstFocus.current && Boolean(via);
      firstFocus.current = false;
      if (opening) stopSlide.current = slideOnceOpen(navigation, "slide_from_left");
      else navigation.setOptions({ animation: "slide_from_left" });
      const stop = reduceMotion ? undefined : canLeave("hq", instance, leave);
      return () => {
        stopSlide.current?.();
        stopSlide.current = null;
        stop?.();
        keepHqLook({ scroll: scrollY.current });
        // Gone to a scoop: back at rest once out of sight, for a swipe back to it.
        restTimer.current = setTimeout(() => {
          if (!tripFor("hq", null)) end();
        }, 400);
      };
    }, [end, play, instance, leave, navigation, reduceMotion, via]),
  );
  // A move back to HQ set off while a scoop's screen is on top: HQ gets ready out of sight, at
  // rest, with its stars where the scoop's sky has them, so they don't jump when it shows.
  useEffect(
    () =>
      onSetOff((trip) => {
        if (trip.to !== "hq" || reduceMotion) return;
        if (restTimer.current) clearTimeout(restTimer.current);
        restTimer.current = null;
        end();
        p.setValue(0.5);
        setGlide({ scroll: scrollY.current });
        // Coming because a scoop has just finished: the block holds it from the moment HQ shows.
        landNow.current(landingNow(Date.now()), true);
      }),
    [end, p, reduceMotion],
  );
  useEffect(
    () => () => {
      if (restTimer.current) clearTimeout(restTimer.current);
    },
    [],
  );

  // ---- A scoop finishing while HQ is on screen moves from the in-progress line into the list ----
  // (the owner asked for this in December 2026): the line holds it as it was until its row is ready,
  // the rows under it slide down to make room, and its words move down onto the new row, whose glass
  // fades in behind them.
  const reportsNow = useRef(reports);
  reportsNow.current = reports;
  // HQ goes to the section a finished scoop lives in once its row has come (`homeFor`, below).
  const homeFor = useRef<string | null>(null);
  /**
   * A finished scoop as the move into the list starts with it: held on the block as it last showed.
   * Not when its row is already listed in plain sight (a refresh brought it while HQ was on screen:
   * it's there, and the block just catches up); `unseen`: HQ wasn't on screen, so it still moves in.
   */
  const arrivalOf = (l: Landing | null, unseen: boolean): Arrival | null => {
    if (!l || reduceMotion || (!unseen && reportsNow.current?.some((r) => r.id === l.reportId))) return null;
    return { id: l.reportId, held: l.held, t: new Animated.Value(0), fly: null };
  };
  // (Opened from a scoop's page because one has just finished: it's on the block from the first frame, as the page it came from drew it.)
  const [arrival, setArrival] = useState<Arrival | null>(() => arrivalOf(landingNow(Date.now()), true));
  const arrivalNow = useRef(arrival);
  arrivalNow.current = arrival;
  const focusedNow = useRef(false);
  const list = useRef<{ scrollToOffset(to: { offset: number; animated?: boolean }): void } | null>(null);
  // The story open on the Trending feed, if one is (below).
  const story = useRef<StoryHandle | null>(null);
  /**
   * Follows a scoop that has just finished to its place (the owner asked for this in December 2026):
   * an open story closes, the list scrolls back to its top, the block holds the scoop until its row
   * has come, and then HQ changes to its section and the scoop moves down onto its row.
   */
  const land = useCallback(
    (l: Landing | null, unseen = false) => {
      if (!l) return;
      homeFor.current = l.reportId;
      if (arrivalNow.current?.id === l.reportId) return;
      story.current?.close();
      if (scrollY.current > ARRIVE.atTop) list.current?.scrollToOffset({ offset: 0, animated: !reduceMotion });
      const next = arrivalOf(l, unseen);
      if (next) setArrival(next);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reduceMotion],
  );
  const cancelled = useCancelledLines();
  const cancelledNow = useRef(cancelled);
  cancelledNow.current = cancelled;
  // Not while HQ is moving to or from a scoop along an arm.
  const travelNow = useRef(travel);
  travelNow.current = travel;
  const lineText = useRef<HostInstance | null>(null);
  const arrivingLine = useRef<HostInstance | null>(null);
  // The rows are sliding out and in for a change of section.
  const swapping = useRef(false);
  const jobsBefore = useRef(activeJobs);
  // Before the line is drawn without it, so the line never shows it gone and back.
  useLayoutEffect(() => {
    const before = jobsBefore.current;
    jobsBefore.current = activeJobs;
    if (before === activeJobs || arrivalNow.current || !focusedNow.current || moving.current || travelNow.current.scene || searching) return;
    // The line says a scoop was cancelled, not that this one was in progress: nothing to move from it.
    if (cancelledNow.current.length) return;
    // (Already listed, because a refresh brought it: it's there, and the line just catches up.)
    land(finishedBetween(before, activeJobs, keptTitle, Date.now()));
  }, [activeJobs, searching, land]);
  // The view came here from a scoop's page because a scoop has just finished (lib/landing.ts): it's picked up as HQ shows.
  const [focusTick, setFocusTick] = useState(0);
  useFocusEffect(
    useCallback(() => {
      land(takeLanding(Date.now()), true);
      setFocusTick((n) => n + 1);
    }, [land]),
  );
  /** Ends the move at once, with everything shown where it belongs (left partway, a row could stay faded). */
  const endArrival = useCallback(() => {
    const a = arrivalNow.current;
    if (!a) return;
    a.t.stopAnimation();
    a.t.setValue(1);
    setArrival(null);
  }, []);
  // Its row never came (your troonooz server was slow, or the filters leave it out): the line lets go.
  useEffect(() => {
    if (!arrival || arrival.fly) return;
    const timer = setTimeout(endArrival, ARRIVE.waitMs);
    return () => clearTimeout(timer);
  }, [arrival, endArrival]);
  useEffect(() => {
    // Its row came, in the section it belongs to, but isn't listed there: nothing to move onto. (While
    // HQ is still changing to its section, its row is on its way.)
    const row = arrival && !arrival.fly ? reports?.find((r) => r.id === arrival.id) : undefined;
    if (row && sectionOf(row) === listed && !shown.some((r) => r.id === row.id)) endArrival();
  }, [arrival, reports, shown, listed, endArrival]);
  const looks = useRef(0);
  const lookTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startAgain = useRef<() => void>(() => {});
  useEffect(
    () => () => {
      if (lookTimer.current) clearTimeout(lookTimer.current);
    },
    [],
  );
  /** Its row is laid out: measures where the move starts (the line's words) and ends (the row's), and sets it off. */
  const startArrival = useCallback(() => {
    const a = arrivalNow.current;
    const from = lineText.current;
    const to = arrivingLine.current;
    const row = shownNow.current.find((r) => r.id === a?.id);
    // Not while the rows are sliding in after a change of section: they're measured once they've settled.
    if (!a || a.fly || !from || !to || !row || swapping.current) return;
    // Nor while the list is still scrolling back to its top: it looks again in a moment.
    if (scrollY.current > ARRIVE.atTop && looks.current < ARRIVE.looks) {
      looks.current += 1;
      if (lookTimer.current) clearTimeout(lookTimer.current);
      lookTimer.current = setTimeout(() => startAgain.current(), ARRIVE.lookMs);
      return;
    }
    looks.current = 0;
    void Promise.all([measure(from), measure(to)]).then(([start, end]) => {
      if (arrivalNow.current !== a) return;
      if (!start.w || !end.w) return endArrival();
      const top = pageBox.current?.top ?? 0;
      setArrival({ ...a, fly: { from: { ...start, y: start.y - top }, to: { ...end, y: end.y - top }, row } });
    });
  }, [endArrival]);
  startAgain.current = startArrival;
  // Its row was already listed when the view got here (HQ was underneath): it moves onto it once it's drawn.
  useEffect(() => {
    if (!arrival || arrival.fly || !shown.some((r) => r.id === arrival.id)) return;
    const timer = setTimeout(() => startAgain.current(), 120);
    return () => clearTimeout(timer);
  }, [arrival, shown]);
  // The move itself, once its words are on the page.
  useEffect(() => {
    if (!arrival?.fly) return;
    const move = Animated.timing(arrival.t, { toValue: 1, duration: ARRIVE.ms, easing: Easing.inOut(Easing.cubic), useNativeDriver: true });
    move.start(({ finished }) => {
      if (finished) setArrival((a) => (a === arrival ? null : a));
    });
    return () => move.stop();
  }, [arrival]);
  // Leaving HQ ends it: the scoop is simply in the list, as it would have been.
  useFocusEffect(
    useCallback(() => {
      focusedNow.current = true;
      return () => {
        focusedNow.current = false;
        endArrival();
      };
    }, [endArrival]),
  );
  landNow.current = land;
  const lineArrival = useMemo<LineArrival | null>(
    () =>
      arrival
        ? {
            held: arrival.fly ? null : arrival.held,
            fade: arrival.fly ? arrival.t.interpolate({ inputRange: [0, ...ARRIVING.lineBack], outputRange: [0, 0, 1] }) : null,
            textRef: (v) => {
              lineText.current = v;
            },
          }
        : null,
    [arrival],
  );
  const arrivingT = arrival?.t ?? null;
  const rowArrival = useMemo<RowArrival | null>(
    () =>
      arrivingT
        ? {
            glass: arrivingT.interpolate({ inputRange: [0, ...ARRIVING.glassIn], outputRange: [0, 0, 1] }),
            line: arrivingT.interpolate({ inputRange: [0, 0.97, 1], outputRange: [0, 0, 1] }),
            onLine: (v) => {
              arrivingLine.current = v;
            },
            onReady: startArrival,
          }
        : null,
    [arrivingT, startArrival],
  );

  /**
   * Changes section, from a tap on its sphere or a swipe across them (at the top of every page), or
   * because a scoop has just finished and HQ goes to where it lives (`keep`: the scoop's move into
   * its list carries on). Posts is to HQ's left and Products to its right, as in the sky: going
   * right, the rows slide away to the left and the new section's come in from the right, and the
   * other way going left.
   */
  const choose = useCallback(
    (next: Section, keep = false) => {
      const way = sectionWay(sectionNow.current, next);
      if (!way) return;
      // An open story goes back into its row first: the rows are about to change.
      story.current?.close(true);
      if (!keep) tap();
      sectionNow.current = next;
      keepSection(next);
      setSection(next);
      if (!keep) endArrival();
      if (reduceMotion) {
        swap.setValue(0);
        setListed(next);
        return;
      }
      swap.stopAnimation();
      swapping.current = true;
      Animated.timing(swap, { toValue: -way, duration: SWAP.outMs, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(({ finished }) => {
        // Overtaken by another change of section: that one carries on from here.
        if (!finished) return;
        setListed(sectionNow.current);
        swap.setValue(way);
        Animated.timing(swap, { toValue: 0, duration: SWAP.inMs, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(({ finished: settled }) => {
          if (!settled) return;
          swapping.current = false;
          // A scoop that has just finished moves onto its row now that the rows have settled.
          startArrival();
        });
      });
    },
    [endArrival, reduceMotion, swap, startArrival],
  );
  // The spheres at the top of every page choose the section (lib/sections.ts): HQ follows.
  useEffect(() => onSection(() => choose(keptSection())), [choose]);
  // A swipe across the list changes section too (the owner asked in December 2026 for swipes in
  // every direction): leftward to the section on the right, rightward to the one on the left, the
  // rows sliding as when a sphere is tapped. Up and down scroll the list (and, held past its end, refresh it).
  const chooseNow = useRef(choose);
  chooseNow.current = choose;
  const [sectionPan] = useState(() =>
    PanResponder.create({
      // (Not with a story open: a swipe across closes that.)
      onMoveShouldSetPanResponder: (_e, g) => !moving.current && !openedNow.current && Math.abs(g.dx) > 14 && Math.abs(g.dx) > 2 * Math.abs(g.dy),
      onPanResponderRelease: (_e, g) => {
        const way = sectionSwipe(g.dx, g.dy);
        const next = way ? SECTIONS[SECTIONS.indexOf(sectionNow.current) + way] : undefined;
        if (next) chooseNow.current(next);
      },
    }),
  );
  // The iPhone's own swipe back slides one screen over another, so HQ doesn't use it (the owner
  // asked in December 2026 that screens never overlap), except with Reduce Motion, which has no move through the sky.
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: reduceMotion });
  }, [navigation, reduceMotion]);

  // ---- When a scoop is complete, HQ goes to where it lives: Posts or Products ----
  // (the owner asked for this in December 2026): once its row has come from your troonooz server,
  // the section changes, and the scoop moves from the in-progress block onto its row there.
  const ranBefore = useRef<Set<string>>(new Set());
  useEffect(() => {
    const was = ranBefore.current;
    ranBefore.current = new Set(activeJobs.filter((j) => j.status === "running").map((j) => j.id));
    if (!focusedNow.current || searching) return;
    const done = activeJobs.find((j) => j.status === "done" && was.has(j.id));
    if (done) homeFor.current = done.result?.report_id ?? done.id;
  }, [activeJobs, searching]);
  useEffect(() => {
    const row = homeFor.current ? reports?.find((r) => r.id === homeFor.current) : undefined;
    // (Its row came while the view was still on its way here: HQ goes to its section once it shows.)
    if (!row || !focusedNow.current) return;
    homeFor.current = null;
    choose(sectionOf(row), true);
  }, [reports, choose, focusTick]);

  const rowSlide = useMemo(
    () => ({
      opacity: swap.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
      transform: [{ translateX: swap.interpolate({ inputRange: [-1, 1], outputRange: [-SWAP.slide, SWAP.slide] }) }],
    }),
    [swap],
  );

  /** Opens a scoop: along its arm, out of its row (`view`), unless Reduce Motion is on. */
  const openScoop = useCallback(
    async (id: string, view: HostInstance | null) => {
      if (moving.current) return;
      endArrival();
      // Its screen opens as the one on screen, so the status banner there never shows it (and moves
      // its page) before it's there.
      setViewing(id);
      if (reduceMotion) return router.push({ pathname: "/report/[id]", params: { id } });
      moving.current = true;
      tap();
      // Fetched on the way, so its screen usually opens with it, ready to unfold, once the view gets there.
      prefetchRecord(client, id);
      try {
        await leaveFor(id, true, view);
        router.push({ pathname: "/report/[id]", params: { id, via: "arm" } });
      } finally {
        moving.current = false;
      }
    },
    [client, leaveFor, reduceMotion, setViewing, endArrival],
  );

  // ---- The list, 50 scoops at first and 20 more each time you scroll to its bottom ----
  // (the owner asked for this in December 2026): while they come, circling spheres with "More
  // loading..." under them show at the bottom of the list.
  const [count, setCount] = useState<number>(LIST_MORE.first);
  const countNow = useRef(count);
  countNow.current = count;
  // Whether your troonooz server may have more than are listed (it sent as many as were asked for).
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const loadingMoreNow = useRef(false);

  const load = useCallback(async () => {
    if (!client) return;
    try {
      const want = countNow.current;
      const list = await client.reports(want);
      setMore(list.length >= want);
      // The scoop that has just finished arrives at the top: the rows under it slide down to make room.
      const coming = arrivalNow.current;
      const arriving = coming && !coming.fly ? list.find((r) => r.id === coming.id) : undefined;
      // (Not when HQ is about to change to the scoop's section: the whole list changes then.)
      if (arriving && sectionOf(arriving) === sectionNow.current && !reportsNow.current?.some((r) => r.id === arriving.id)) {
        LayoutAnimation.configureNext({ duration: ARRIVE.slideMs, update: { type: LayoutAnimation.Types.easeInEaseOut } });
      }
      setReports(list);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [client]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // ---- HQ's Trending feed: recent stories chosen by what you've scooped (lib/feed.ts) ----
  // (the owner asked for it in December 2026, in place of the list of scoops on HQ.) Loaded when
  // HQ's own section shows, and asked for again every few seconds while new stories are being found.
  const [feed, setFeed] = useState<FeedAnswer | null>(keptFeed);
  const [feedError, setFeedError] = useState<string | null>(null);
  const loadFeed = useCallback(
    async (fresh = false) => {
      if (!client) return;
      try {
        const answer = await client.feed(fresh);
        keepFeed(answer);
        setFeed(answer);
        setFeedError(null);
      } catch (err) {
        setFeedError(feedProblem(err as { message?: string; status?: number }));
      }
    },
    [client],
  );
  const onFeed = section === "hq";
  useFocusEffect(
    useCallback(() => {
      if (onFeed) void loadFeed();
    }, [onFeed, loadFeed]),
  );
  useEffect(() => {
    if (!onFeed || !feed?.finding) return;
    const timer = setTimeout(() => {
      if (navigation.isFocused()) void loadFeed();
    }, FEED_POLL_MS);
    return () => clearTimeout(timer);
  }, [onFeed, feed, loadFeed, navigation]);
  // Tapping a story opens it (the owner asked for this in December 2026): its screen grows out of
  // its row across the page, with 2-4 bullets on what it says and, at its bottom, the headlines
  // contrasting sources used, each a link (`StoryScreen`, lib/story.ts). The list behind pulls back and dims.
  const [opened, setOpened] = useState<{ story: FeedStory; from: Rect } | null>(null);
  const openedNow = useRef(opened);
  openedNow.current = opened;
  const storyT = useRef(new Animated.Value(0)).current;
  const openStory = useCallback(
    (item: FeedStory, view: HostInstance | null) => {
      if (openedNow.current || moving.current) return;
      tap();
      // Without its row to grow from, it just opens its page.
      if (!view) return openLink(item.url);
      view.measureInWindow((x, y, w, h) => {
        if (openedNow.current) return;
        setOpened({ story: item, from: { x, y: y - (pageBox.current?.top ?? 0), w, h } });
      });
    },
    [],
  );
  // Leaving HQ closes it.
  useFocusEffect(useCallback(() => () => story.current?.close(true), []));
  const behindStory = useMemo(
    () => ({
      opacity: storyT.interpolate({ inputRange: [0, 1], outputRange: [1, STORY.behind] }),
      transform: [{ scale: storyT.interpolate({ inputRange: [0, 1], outputRange: [1, STORY.behindScale] }) }],
    }),
    [storyT],
  );
  const items = useMemo<Item[]>(
    () => (feedOn ? (feed?.stories ?? []).map((story) => ({ key: `story-${story.url}`, story })) : shown.map((scoop) => ({ key: scoop.id, scoop }))),
    [feedOn, feed, shown],
  );

  /** At the bottom of the list: 20 more, with the circling spheres and "More loading..." showing meanwhile. */
  const loadMore = useCallback(async () => {
    if (!client || !more || searching || feedOn || loadingMoreNow.current) return;
    loadingMoreNow.current = true;
    setLoadingMore(true);
    const shownAt = Date.now();
    const want = countNow.current + LIST_MORE.step;
    try {
      const list = await client.reports(want);
      // Long enough to be seen, rather than a flash.
      const left = LIST_MORE.showMs - (Date.now() - shownAt);
      if (left > 0) await new Promise((resolve) => setTimeout(resolve, left));
      countNow.current = want;
      setCount(want);
      setReports(list);
      setMore(list.length >= want);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      loadingMoreNow.current = false;
      setLoadingMore(false);
    }
  }, [client, more, searching, feedOn]);

  // When a scoop finishes (however it was started), show it here.
  const finished = activeJobs
    .filter((j) => j.status !== "running")
    .map((j) => j.id)
    .join(",");
  useEffect(() => {
    if (finished) void load();
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- A held swipe refreshes (the owner asked for this in December 2026; lib/hold.ts) ----
  // Drag the list past its top or its bottom and keep holding: it looks again, new stories for the
  // Trending feed (your troonooz server finds them at most once a minute) and the list of scoops.
  const [held, setHeld] = useState<{ end: "top" | "bottom"; state: "holding" | "refreshing" } | null>(null);
  const dragging = useRef(false);
  const heldAt = useRef<"top" | "bottom" | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshNow = useRef<(end: "top" | "bottom") => void>(() => {});
  refreshNow.current = (end) => {
    if (refreshing) return;
    tap();
    setRefreshing(true);
    setHeld({ end, state: "refreshing" });
    const shownAt = Date.now();
    void Promise.all([load(), feedOn ? loadFeed(true) : null]).then(async () => {
      // Long enough to be read, rather than a flash.
      const left = LIST_MORE.showMs - (Date.now() - shownAt);
      if (left > 0) await new Promise((resolve) => setTimeout(resolve, left));
      setRefreshing(false);
      setHeld(null);
    });
  };
  const dropHold = useCallback(() => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
    heldAt.current = null;
    setHeld((h) => (h?.state === "holding" ? null : h));
  }, []);
  const watchHold = useCallback(
    (e: NativeScrollEvent) => {
      const end = dragging.current ? heldEnd(e.contentOffset.y, e.contentSize.height, e.layoutMeasurement.height) : null;
      if (end === heldAt.current) return;
      dropHold();
      if (!end) return;
      heldAt.current = end;
      setHeld((h) => h ?? { end, state: "holding" });
      holdTimer.current = setTimeout(() => {
        holdTimer.current = null;
        refreshNow.current(end);
      }, HOLD.ms);
    },
    [dropHold],
  );
  useEffect(() => dropHold, [dropHold]);

  const header = (
    <HqHeader
      server={Boolean(server)}
      section={section}
      search={search}
      error={error}
      onSearch={setSearch}
      // (A page hidden underneath can be told a height of nothing, as a browser does: that isn't how it looks.)
      onHeight={(h) => {
        if (h > LIST.headGap + 1) keepHqLook({ headerH: h });
      }}
      line={lineArrival}
      interactive
    />
  );

  const scene = travel.scene;
  const settle = useMemo(() => (scene ? { p, scroll: scene.trip.hqScroll } : glide ? { p, scroll: glide.scroll } : null), [scene, glide, p]);
  // The scoop's screen the move goes to: the main screen's, when it names none.
  const standInId = scene ? (scene.trip.id ?? scoopLook("main")?.id ?? null) : null;
  return (
    <View ref={page} style={styles.flex} onLayout={() => measurePage()} {...sectionPan.panHandlers}>
      <StarField reduceMotion={reduceMotion} drift={scrolled} settle={settle} />
      <TravelLayer travel={travel} width={width} spark={!reduceMotion} other={scene ? <ScoopHeadline id={standInId} width={width} /> : null}>
        {/* With a story open, the list pulls back a little and dims behind its screen. */}
        <Animated.View style={[styles.flex, behindStory]} pointerEvents={opened ? "none" : "auto"}>
        <Animated.FlatList
          ref={list as never}
          style={styles.flex}
          data={items}
          keyExtractor={(item) => item.key}
          ListHeaderComponent={header}
          contentContainerStyle={hq.list}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrolled } } }], {
            useNativeDriver: true,
            listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
              scrollY.current = e.nativeEvent.contentOffset.y;
              if (server) watchHold(e.nativeEvent);
            },
          })}
          scrollEventThrottle={16}
          onScrollBeginDrag={() => {
            dragging.current = true;
          }}
          onScrollEndDrag={() => {
            dragging.current = false;
            dropHold();
          }}
          ListEmptyComponent={
            server && feedOn ? (
              <FeedWaiting text={feedEmpty(feed, feedError)} finding={!feedError && (!feed || feed.finding)} reduceMotion={reduceMotion} />
            ) : server && reports ? (
              <Body muted style={hq.empty}>
                {searching ? `No ${listed === "posts" ? "post scoops" : listed === "products" ? "product scoops" : "scoops"} match “${search.trim()}”.` : emptySection(listed, reports.length > 0)}
              </Body>
            ) : undefined
          }
          renderItem={({ item, index }) => (
            // The rows slide away and in together when the section changes.
            <Animated.View style={rowSlide}>
              {item.story ? (
                <FeedRow story={item.story} onOpen={openStory} />
              ) : (
                <ReportRow
                  item={item.scoop}
                  image={rowImage(item.scoop, client)}
                  views={rowViews}
                  onOpen={openScoop}
                  onHeight={index === 0 ? (h) => (h > 1 ? keepHqLook({ rowH: h, gap: LIST.gap, padTop: LIST.padTop }) : undefined) : undefined}
                  arrive={arrival && item.scoop.id === arrival.id ? rowArrival : null}
                />
              )}
            </Animated.View>
          )}
          extraData={arrival}
          initialNumToRender={12}
          windowSize={7}
          onEndReached={() => void loadMore()}
          onEndReachedThreshold={0.3}
          ListFooterComponent={loadingMore ? <MoreLoading reduceMotion={reduceMotion} /> : undefined}
        />
        </Animated.View>
        {opened ? (
          <StoryScreen
            ref={story}
            key={opened.story.url}
            story={opened.story}
            from={opened.from}
            page={{ w: width, h: pageBox.current?.h ?? Math.max(300, windowH - 170) }}
            t={storyT}
            client={client}
            reduceMotion={reduceMotion}
            onClosed={() => setOpened(null)}
          />
        ) : null}
      </TravelLayer>
      {/* Always following the rows' slide: when a change of section replaces every row at once (the
          Trending feed's stories for a section's scoops), the slide would otherwise have nothing
          following it for a moment, which stops it, leaving the new rows invisible. */}
      <Animated.View pointerEvents="none" style={[styles.follow, rowSlide]} />
      {held && !scene ? (
        <View pointerEvents="none" style={[styles.held, held.end === "top" ? styles.heldTop : styles.heldBottom]} accessible accessibilityLiveRegion="polite">
          <Text style={[styles.heldText, { color: c.text, backgroundColor: c.surface, borderColor: c.border }]}>{holdNote(held.state, feedOn)}</Text>
        </View>
      ) : null}
      {arrival?.fly ? <ArrivingLine t={arrival.t} from={arrival.fly.from} to={arrival.fly.to} held={arrival.held} row={arrival.fly.row} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  follow: { position: "absolute", left: 0, top: 0, width: 1, height: 1 },
  held: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  heldTop: { top: 10 },
  heldBottom: { bottom: 64 },
  heldText: { fontSize: 14, fontWeight: "600", paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, borderWidth: 1, overflow: "hidden" },
});
