import { router, useFocusEffect, useLocalSearchParams, useNavigation } from "expo-router";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Image,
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
import { ARRIVING, ArrivingLine, FeedAdding, FeedRow, FeedWaiting, HqHeader, LIST, ListScreen, MoreLoading, SCREEN, listScreenTop, ReportRow, SectionStandIn, rowImage, styles as hq, type LineArrival, type RowArrival, type Spot } from "../components/HqList";
import { ScoopHeadline } from "../components/ScoopHeadline";
import { StoryScreen, type StoryHandle } from "../components/StoryScreen";
import { StarField } from "../components/StarField";
import { TravelLayer, slideOnceOpen, useTravel } from "../components/Travel";
import { Body } from "../components/ui";
import { useActiveChecks } from "../lib/activeChecks";
import { announceFinished } from "../lib/announce";
import type { ProgressLine } from "../lib/banner";
import { finishedBetween, landingNow, takeLanding, type Landing } from "../lib/landing";
import { SECTION_MOVE, frameAt, moveScale, sampledCurve, sectionSpan } from "../lib/sectionMove";
import { STORY, type Rect } from "../lib/story";
import { heldEnd } from "../lib/hold";
import { FEED_ADD_WAIT_MS, FEED_POLL_MS, canAddStories, feedEmpty, feedProblem, keepFeed, keptFeed } from "../lib/feed";
import { openLink } from "../lib/links";
import { recentReviews } from "../lib/recent";
import { useCancelledLines } from "../lib/marksStore";
import { keptTitle, prefetchRecord } from "../lib/scoopCache";
import { keepSearch, keptSearch, searchResults } from "../lib/scoopFilter";
import { SECTIONS, emptySection, inSection, keepSection, keptSection, onSection, sectionOf, sectionWay, showsFeed, type Section } from "../lib/sections";
import { useSettings } from "../lib/settings";
import { tap } from "../lib/tap";
import { withAlpha } from "../lib/glass";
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
import { trooliesOpen } from "../lib/troolies/panel";
import type { FeedAnswer, FeedStory, RecordSummary } from "../lib/types";

/** How long after the last letter typed HQ asks your troonooz server to search (ms). */
const SEARCH_WAIT_MS = 300;

/**
 * A review that finishes while HQ is on screen moves from the in-progress line down into the list,
 * as its new row's glass fades in behind it (the owner asked for this in December 2026).
 */
const ARRIVE = {
  /** The move (ms). */
  ms: 1300,
  /** Once it's on its row, how long it rests there before the view goes on to the review itself (ms). */
  restMs: 320,
  /** The rows under it sliding down to make room (ms). */
  slideMs: 640,
  /** How long the line holds it while its row comes from your troonooz server, at most (ms). */
  waitMs: 5000,
  /** The list scrolls back to its top first: its row is measured once it's this near (points), looking again this often (ms), this many times at most. */
  atTop: 2,
  lookMs: 90,
  looks: 12,
};

/** How many reviews HQ lists at first, how many more each time you scroll to its bottom, and how long "More loading..." shows at least (ms). */
const LIST_MORE = { first: 50, step: 20, showMs: 700 };

/** A change of section under way: which way the view moves (1: to the section on the right) and where to (lib/sectionMove.ts). */
interface SectionMove {
  way: 1 | -1;
  to: Section;
}

/** What HQ lists: a review's row (Posts, Products, or a search), or a story on the Trending feed (HQ). */
type Item = { key: string; scoop: RecordSummary; story?: undefined } | { key: string; story: FeedStory; scoop?: undefined };

/** A review that has just finished, on its way from the in-progress line into the list. */
interface Arrival {
  id: string;
  /** The line as it was, held until the review's row is ready. */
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
 * HQ** itself shows the **Trending feed**, recent stories chosen by what you've reviewed
 * (lib/feed.ts), in place of the list of reviews; **Posts** and **Products** list your reviews, newest
 * first, 50 at first and 20 more each time the list is scrolled to its bottom. A review in progress
 * shows in a block a third of the page tall at the top, with the portrait of what's being reviewed,
 * and when it's done HQ changes to its section and the review moves into the list there, the view
 * following it: the list scrolls back to its top, an open story closes, and from a review's page the
 * view first travels back along the arm (lib/landing.ts). A story on the Trending feed opens when
 * tapped: its screen grows across the page with what it says and how others headlined it
 * (`StoryScreen`). The
 * search box searches every review from HQ, and the section's own from Posts or Products (Upload
 * is on the left of the title bar: `TopBarUpload`). It floats in the same starry sky as the reviews:
 * the rows are glass slabs, and the stars drift behind them as the list scrolls. HQ lives in the
 * middle of the 3D world, product reviews to its right and post reviews to its left, each joined to
 * its row by a level arm: tap one and the view pulls back a little, travels on a slant along the
 * lit arm with HQ and the review's headline both whole, and closes in on the review, which then
 * unfolds into its briefing (lib/travel.ts); going back to HQ runs it backward.
 */
export default function History() {
  const c = useColors();
  const { server, client, reduceMotion } = useSettings();
  const { jobs: activeJobs, setViewing } = useActiveChecks();
  // The list as it was last loaded, so HQ opens with it at once (and a review's screen can draw it).
  const [reports, setReports] = useState<RecordSummary[] | null>(() => hqLook().reports);
  const [error, setError] = useState<string | null>(null);
  // The section you're on (the owner asked for sections in December 2026, in place of the
  // checkboxes): HQ lists every review, Posts only post reviews, Products only product reviews. The
  // enlarged sphere changes at once; the rows change over partway through their slide (`listed`).
  const [section, setSection] = useState<Section>(keptSection);
  const [listed, setListed] = useState<Section>(keptSection);
  const sectionNow = useRef(section);
  sectionNow.current = section;
  // The move through the sky while the section changes (lib/sectionMove.ts): 0 at rest on the
  // section listed, 1 once the view has reached the next one.
  const swap = useRef(new Animated.Value(0)).current;
  const [move, setMove] = useState<SectionMove | null>(null);
  const moveNow = useRef<SectionMove | null>(null);
  // Where the view is among the sections, for the stars behind them: -1 Posts, 0 HQ, 1 Products.
  const skyPan = useRef(new Animated.Value(SECTIONS.indexOf(keptSection()) - 1)).current;
  // The search box (the owner asked for it in December 2026): matched at once on the list here, and
  // by your troonooz server, which searches every review, a moment after the last letter typed.
  const [search, setSearch] = useState(keptSearch);
  const [found, setFound] = useState<{ search: string; reports: RecordSummary[] } | null>(null);
  // (HQ's own section has no search box: what was typed on Posts or Products doesn't apply there.)
  const searching = sectionNow.current !== "hq" && search.trim().length > 0;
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
  // HQ's own section shows the Trending feed.
  const feedOn = showsFeed(listed);
  const shown = useMemo(() => {
    if (feedOn) return [];
    const every = reports ?? [];
    const all = searching ? searchResults(every, found && found.search === search.trim() ? found.reports : null, search) : every;
    return all.filter((r) => inSection(r, listed));
  }, [reports, listed, search, searching, found, feedOn]);
  // Recent Reviews, the first thing on HQ's own section (the owner asked for it in December 2026):
  // the reviews of the last 48 hours, 10 at most, three showing at a time (lib/recent.ts).
  const recent = useMemo(() => recentReviews(reports, Date.now()), [reports]);
  // The rows a review that has just finished can move onto without leaving the section you're on
  // (the owner asked on December 18, 2026 to stay on HQ): Recent Reviews on HQ's own section, the
  // section's list on Posts and Products.
  const landable = feedOn ? recent : shown;
  const landableNow = useRef(landable);
  landableNow.current = landable;
  // How far the list has scrolled, for the stars behind it (on the phone's animation thread), and here.
  const scrolled = useRef(new Animated.Value(0)).current;
  // The glass screen the list sits on (the owner asked for it on December 18, 2026): it starts just over the first row, follows the
  // list up as it scrolls, and stops at the top of the list, where the rows then scroll inside its border.
  const screenAt = useRef(new Animated.Value(listScreenTop(hqLook().headerH))).current;
  const screenTop = useMemo(
    () => Animated.subtract(screenAt, scrolled).interpolate({ inputRange: [0, 4000], outputRange: [0, 4000], extrapolateLeft: "clamp", extrapolateRight: "extend" }),
    [screenAt, scrolled],
  );
  const scrollY = useRef(0);
  // How HQ looks, for a review's screen to draw it during the move (lib/travel.ts).
  useEffect(() => {
    keepHqLook({ reports, rows: shown, error, open: true });
  }, [reports, shown, error]);
  useEffect(
    () => () => {
      keepHqLook({ open: false, scroll: 0 });
    },
    [],
  );

  // ---- Moving to a review, on the right, along its arm, and back (lib/travel.ts) ----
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
  // Back from a review along the arm: HQ's stars, settled while the move came here (as a review's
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
   * Leaves for a review along its arm, out of its row (the row given, or the review's own row, or the
   * first one): the view travels all the way to the review's headline, and resolves once it's there,
   * for the caller to open the review's screen. `fresh`: the review's screen opens new; otherwise it's
   * returned to as it was left (the main screen, or one the arrows go back to).
   */
  const leaveFor = useCallback(
    (id: string | null, fresh: boolean, rowView?: HostInstance | null) =>
      new Promise<Trip | null>((resolve) => {
        if (restTimer.current) clearTimeout(restTimer.current);
        restTimer.current = null;
        measurePage((measured) => {
          const box = measured ?? { top: 0, h: 0 };
          // The review's screen as it will be: new, or as it was left (it's always at its top while moving).
          const seen = scoopLook(id ?? "main");
          const target = id ?? seen?.id ?? null;
          const list = shownNow.current;
          const i = target ? list.findIndex((r) => r.id === target) : -1;
          // Product reviews sit to the right of HQ, post reviews to its left (the owner asked for this in December 2026).
          const listed = i >= 0 ? list[i]! : summaryOf(target);
          const side: Side = listed ? sideOf(scoopKind(listed)) : (seen?.side ?? 1);
          const go = (middle: number | null, itsRow: boolean) => {
            const look = hqLook();
            // Where the rows really are, for the stand-in on the review's screen.
            if (itsRow && middle !== null && i >= 0) keepHqLook({ shift: middle - box.top + scrollY.current - look.rowH / 2 - rowTop(look, i, true) });
            const y = middle ?? (i >= 0 ? box.top + rowTop(hqLook(), i) - scrollY.current + look.rowH / 2 : box.top + TRAVEL.firstRow);
            const rowAt = rowEnd(y - box.top, width, box.h || y - box.top + TRAVEL.margin, side);
            const scoopBox = (!fresh && seen?.box) || box;
            const trip: Trip = {
              to: "scoop",
              id,
              side,
              row: { x: rowAt.x, y: rowAt.y + box.top },
              rowH: look.rowH,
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
          // The review's own row if it's listed (where the list puts it, when it's scrolled out of the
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

  // Back on HQ: from a review along the arm, if that's how it was reached (its stars glide back to
  // where its list has them), else as it was left. While it's on top, it can leave for a review along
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
        // Gone to a review: back at rest once out of sight, for a swipe back to it.
        restTimer.current = setTimeout(() => {
          if (!tripFor("hq", null)) end();
        }, 400);
      };
    }, [end, play, instance, leave, navigation, reduceMotion, via]),
  );
  // A move back to HQ set off while a review's screen is on top: HQ gets ready out of sight, at
  // rest, with its stars where the review's sky has them, so they don't jump when it shows.
  useEffect(
    () =>
      onSetOff((trip) => {
        if (trip.to !== "hq" || reduceMotion) return;
        if (restTimer.current) clearTimeout(restTimer.current);
        restTimer.current = null;
        end();
        p.setValue(0.5);
        setGlide({ scroll: scrollY.current });
        // Coming because a review has just finished: the block holds it from the moment HQ shows.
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

  // ---- A review finishing while HQ is on screen moves from the in-progress line into the list ----
  // (the owner asked for this in December 2026): the line holds it as it was until its row is ready,
  // the rows under it slide down to make room, and its words move down onto the new row, whose glass
  // fades in behind them.
  const reportsNow = useRef(reports);
  reportsNow.current = reports;
  // The finished review whose row is waited for (`homeFor`, below).
  const homeFor = useRef<string | null>(null);
  const openScoopNow = useRef<(id: string, view: HostInstance | null) => Promise<void> | void>(() => {});
  /**
   * A finished review as the move into the list starts with it: held on the block as it last showed.
   * Not when its row is already listed in plain sight (a refresh brought it while HQ was on screen:
   * it's there, and the block just catches up); `unseen`: HQ wasn't on screen, so it still moves in.
   */
  const arrivalOf = (l: Landing | null, unseen: boolean): Arrival | null => {
    if (!l || reduceMotion || (!unseen && reportsNow.current?.some((r) => r.id === l.reportId))) return null;
    return { id: l.reportId, held: l.held, t: new Animated.Value(0), fly: null };
  };
  // (Opened from a review's page because one has just finished: it's on the block from the first frame, as the page it came from drew it.)
  const [arrival, setArrival] = useState<Arrival | null>(() => arrivalOf(landingNow(Date.now()), true));
  const arrivalNow = useRef(arrival);
  arrivalNow.current = arrival;
  const focusedNow = useRef(false);
  const list = useRef<{ scrollToOffset(to: { offset: number; animated?: boolean }): void } | null>(null);
  // The story open on the Trending feed, if one is (below).
  const story = useRef<StoryHandle | null>(null);
  /**
   * Follows a review that has just finished to its place (the owner asked for this in December 2026):
   * an open story closes, the list scrolls back to its top, the block holds the review until its row
   * has come, and then the review moves down onto its row in the section you're on (under Recent
   * Reviews on HQ's own section). HQ no longer changes section for it (December 18, 2026).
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
  // Not while HQ is moving to or from a review along an arm.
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
    if (before === activeJobs) return;
    // The view is already on its way to a review (one that has just landed, or a row tapped): this
    // one is named in the notice at the top of that review's page instead (lib/newReviews.ts).
    // The same when another one is still moving onto its row: that one opens, and this one is named over it.
    if (focusedNow.current && (moving.current || arrivalNow.current)) {
      const l = finishedBetween(before, activeJobs, keptTitle, Date.now());
      if (l && l.reportId !== arrivalNow.current?.id) announceFinished(l, client);
      return;
    }
    if (arrivalNow.current || !focusedNow.current || travelNow.current.scene || searching) return;
    // The line says a review was cancelled, not that this one was in progress: nothing to move from it.
    if (cancelledNow.current.length) return;
    // (Already listed, because a refresh brought it: it's there, and the line just catches up.)
    land(finishedBetween(before, activeJobs, keptTitle, Date.now()));
  }, [activeJobs, searching, land, client]);
  // The view came here from a review's page because a review has just finished (lib/landing.ts): it's picked up as HQ shows.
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
    // Its row came, but not on the section you're on (a product review while on Posts, or one with
    // nothing to verify, which Recent Reviews leaves out): it's in its own section, added there in the
    // background, and it opens by itself all the same (the owner asked on December 18, 2026 that
    // finished reviews open by themselves). With something else under way (a story open, a review
    // opening), the notice at the top names it instead, and a tap on that opens it.
    const row = arrival && !arrival.fly ? reports?.find((r) => r.id === arrival.id) : undefined;
    if (!row || !arrival || moveNow.current || landable.some((r) => r.id === row.id)) return;
    const landing = { id: arrival.id, reportId: arrival.id, held: arrival.held, at: Date.now() };
    endArrival();
    // (Playing Troolies, the notice over the game names it already: opening it would end the game.)
    if (trooliesOpen()) return;
    if (focusedNow.current && !moving.current && !openedNow.current) void openScoopNow.current(row.id, null);
    else announceFinished(landing, client);
  }, [arrival, reports, landable, client, endArrival]);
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
    const row = landableNow.current.find((r) => r.id === a?.id);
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
    if (!arrival || arrival.fly || !landable.some((r) => r.id === arrival.id)) return;
    const timer = setTimeout(() => startAgain.current(), 120);
    return () => clearTimeout(timer);
  }, [arrival, landable]);
  // The move itself, once its words are on the page.
  useEffect(() => {
    if (!arrival?.fly) return;
    const move = Animated.timing(arrival.t, { toValue: 1, duration: ARRIVE.ms, easing: Easing.inOut(Easing.cubic), useNativeDriver: true });
    move.start(({ finished }) => {
      if (!finished) return;
      setArrival((a) => (a === arrival ? null : a));
      // And then the view goes on to the review itself (the owner asked in December 2026 for a
      // finished review to be opened): a moment on its row first, so it's seen to have landed there.
      opening.current = setTimeout(() => openLanded.current(arrival.id), ARRIVE.restMs);
    });
    return () => move.stop();
  }, [arrival]);
  // Opening the review that has just landed, a moment after it's on its row (set once `openScoop` is made, below).
  const openLanded = useRef<(id: string) => void>(() => {});
  const opening = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (opening.current) clearTimeout(opening.current);
    },
    [],
  );
  // Leaving HQ ends it: the review is simply in the list, as it would have been.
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
   * because a review has just finished and HQ goes to where it lives (`keep`: the review's move into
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
      // Another section is a new screen: the warp, a futuristic zap (the owner asked for it in December 2026).
      if (!keep) tap("warp");
      sectionNow.current = next;
      keepSection(next);
      setSection(next);
      if (!keep) endArrival();
      if (reduceMotion) {
        swap.setValue(0);
        skyPan.setValue(SECTIONS.indexOf(next) - 1);
        setListed(next);
        return;
      }
      swap.stopAnimation();
      skyPan.stopAnimation();
      // Overtaken partway: the section the view was on its way to is listed at once, and the new move starts from there.
      const under = moveNow.current;
      if (under) setListed(under.to);
      else if (scrollY.current > ARRIVE.atTop) list.current?.scrollToOffset({ offset: 0, animated: true });
      const going: SectionMove = { way, to: next };
      moveNow.current = going;
      swapping.current = true;
      swap.setValue(0);
      setMove(going);
      const timing = { duration: SECTION_MOVE.ms, easing: Easing.inOut(Easing.cubic), useNativeDriver: true };
      Animated.timing(skyPan, { toValue: SECTIONS.indexOf(next) - 1, ...timing }).start();
      Animated.timing(swap, { toValue: 1, ...timing }).start(({ finished }) => {
        // Overtaken by another change of section: that one carries on from here.
        if (!finished || moveNow.current !== going) return;
        // The view is on the next section's screen: the list itself takes over from it (below).
        list.current?.scrollToOffset({ offset: 0, animated: false });
        setListed(going.to);
        setArrivedAt(going);
      });
    },
    [endArrival, reduceMotion, swap, skyPan],
  );
  // The list has drawn the next section's rows, out of sight: it comes back to the middle as the
  // stand-in it takes over from goes, and a review that has just finished moves onto its row.
  const [arrivedAt, setArrivedAt] = useState<SectionMove | null>(null);
  useEffect(() => {
    if (!arrivedAt) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        if (moveNow.current !== arrivedAt) return;
        moveNow.current = null;
        swap.setValue(0);
        setMove(null);
        setArrivedAt(null);
        swapping.current = false;
        startArrival();
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [arrivedAt, swap, startArrival]);
  // The spheres at the top of every page choose the section (lib/sections.ts): HQ follows.
  useEffect(() => onSection(() => choose(keptSection())), [choose]);
  // A swipe across the list changes section too (the owner asked in December 2026 for swipes in
  // every direction): leftward to the section on the right, rightward to the one on the left, the
  // rows sliding as when a sphere is tapped. Up and down scroll the list (and past the bottom of the Trending feed, add stories to it).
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

  // ---- When a review is complete, HQ stays on the section you're on ----
  // (the owner asked for this on December 18, 2026, in place of HQ changing to Posts or Products):
  // the review moves from the in-progress block onto its row here, under Recent Reviews on HQ's own
  // section, and is in its own section's list, Posts or Products, in the background.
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
    // With Reduce Motion nothing moves into the list: the finished review just opens.
    if (reduceMotion && !moving.current && !trooliesOpen()) void openScoopNow.current(row.id, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reports, focusTick]);

  // How the two sections' screens are drawn during the move: both pulled back, the one you're
  // leaving panning away and the one you're going to panning in, each in a glass frame meanwhile.
  const moving3d = useMemo(() => {
    if (!move) return null;
    const span = sectionSpan(width);
    return {
      scale: { transform: [{ scale: swap.interpolate(sampledCurve(moveScale)) }] },
      own: { transform: [{ translateX: swap.interpolate({ inputRange: [0, 1], outputRange: [0, -move.way * span] }) }] },
      other: { transform: [{ translateX: swap.interpolate({ inputRange: [0, 1], outputRange: [move.way * span, 0] }) }] },
      frame: swap.interpolate(sampledCurve(frameAt, 15)),
    };
  }, [move, swap, width]);
  /** The rows a section lists, as its screen shows them while the view is on its way there. */
  const rowsOf = useCallback(
    (to: Section) => {
      const every = reports ?? [];
      const typed = to !== "hq" && search.trim().length > 0;
      const all = typed ? searchResults(every, found && found.search === search.trim() ? found.reports : null, search) : every;
      return all.filter((r) => inSection(r, to)).slice(0, SECTION_MOVE.rows);
    },
    [reports, search, found],
  );

  /** Opens a review: along its arm, out of its row (`view`), unless Reduce Motion is on. */
  const openScoop = useCallback(
    async (id: string, view: HostInstance | null) => {
      if (moving.current) return;
      endArrival();
      // Its screen opens as the one on screen, so the status banner there never shows it (and moves
      // its page) before it's there.
      setViewing(id);
      if (reduceMotion) return router.push({ pathname: "/report/[id]", params: { id } });
      moving.current = true;
      // The review pops out of its row: a whoosh (the owner asked for it in December 2026).
      tap("whoosh");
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
  // The review that has just landed on its row opens: only if HQ is still showing it there, with
  // nothing else under way (you didn't leave, change section, open a story or start typing), and
  // never under Troolies: the notice over the game names it, and a tap on that opens it.
  openScoopNow.current = openScoop;
  openLanded.current = (id) => {
    if (!focusedNow.current || moving.current || moveNow.current || openedNow.current || searching || trooliesOpen()) return;
    if (!landableNow.current.some((r) => r.id === id)) return;
    void openScoop(id, rowViews.get(id) ?? null);
  };

  // ---- The list, 50 reviews at first and 20 more each time you scroll to its bottom ----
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
      // The review that has just finished arrives at the top: the rows under it slide down to make room.
      const coming = arrivalNow.current;
      const arriving = coming && !coming.fly ? list.find((r) => r.id === coming.id) : undefined;
      // (Only where its row shows: Recent Reviews on HQ's own section, or its own section's list.)
      if (arriving && (sectionNow.current === "hq" || sectionOf(arriving) === sectionNow.current) && !reportsNow.current?.some((r) => r.id === arriving.id)) {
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

  // ---- HQ's Trending feed: recent stories chosen by what you've reviewed (lib/feed.ts) ----
  // (the owner asked for it in December 2026, in place of the list of reviews on HQ.) Loaded when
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
        // Their pictures too, so HQ's section shows whole the moment it's chosen.
        for (const s of answer.stories) if (s.image) void Image.prefetch(s.image).catch(() => {});
      } catch (err) {
        setFeedError(feedProblem(err as { message?: string; status?: number }));
      }
    },
    [client],
  );
  // Also while Posts or Products shows: troonooz opens on one of those, and HQ's stories are
  // preloaded behind it (the owner asked for this in December 2026).
  const onFeed = section === "hq";
  useFocusEffect(
    useCallback(() => {
      void loadFeed();
    }, [loadFeed]),
  );
  useEffect(() => {
    if (!feed?.finding) return;
    const timer = setTimeout(() => {
      if (navigation.isFocused()) void loadFeed();
    }, FEED_POLL_MS);
    return () => clearTimeout(timer);
  }, [feed, loadFeed, navigation]);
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
      tap("whoosh");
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

  // When a review finishes (however it was started), show it here.
  const finished = activeJobs
    .filter((j) => j.status !== "running")
    .map((j) => j.id)
    .join(",");
  useEffect(() => {
    if (finished) void load();
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Scrolling past the bottom of the Trending feed adds stories to it (the owner asked for this
  // in December 2026, in place of a held swipe at either end that looked for new stories; lib/hold.ts) ----
  // Your troonooz server finds five more, different stories (a few cents) and puts them at the end
  // of the feed; the circling spheres fade in under the list meanwhile. Past the top, nothing happens.
  const [adding, setAdding] = useState(false);
  const addingNow = useRef(false);
  const dragging = useRef(false);
  const here = useRef(true);
  useEffect(
    () => () => {
      here.current = false;
    },
    [],
  );
  const feedNow = useRef(feed);
  feedNow.current = feed;
  const addStories = useCallback(async () => {
    if (!client || addingNow.current || !canAddStories(feedNow.current)) return;
    addingNow.current = true;
    setAdding(true);
    tap();
    const began = Date.now();
    const take = (answer: FeedAnswer) => {
      keepFeed(answer);
      if (here.current) setFeed(answer);
    };
    try {
      let answer = await client.moreFeed();
      take(answer);
      // Asked again every few seconds until they're in.
      while (answer.adding && here.current && Date.now() - began < FEED_ADD_WAIT_MS) {
        await new Promise((resolve) => setTimeout(resolve, FEED_POLL_MS));
        answer = await client.feed();
        take(answer);
      }
      // Long enough to be seen, rather than a flash.
      const left = LIST_MORE.showMs - (Date.now() - began);
      if (left > 0) await new Promise((resolve) => setTimeout(resolve, left));
    } catch {
      // A server from before this, or out of reach: the feed stays as it is.
    } finally {
      addingNow.current = false;
      if (here.current) setAdding(false);
    }
  }, [client]);
  const watchEnd = useCallback(
    (e: NativeScrollEvent) => {
      if (dragging.current && heldEnd(e.contentOffset.y, e.contentSize.height, e.layoutMeasurement.height) === "bottom") void addStories();
    },
    [addStories],
  );

  const header = (
    <HqHeader
      server={Boolean(server)}
      section={section}
      recent={feedOn ? recent : null}
      views={rowViews}
      arrive={arrival && rowArrival ? { id: arrival.id, row: rowArrival } : null}
      onOpen={openScoop}
      search={search}
      error={error}
      onSearch={setSearch}
      // (A page hidden underneath can be told a height of nothing, as a browser does: that isn't how it looks.)
      onHeight={(h) => {
        if (h <= LIST.headGap + 1) return;
        keepHqLook({ headerH: h });
        // The list's screen keeps its place just over the first row as the header grows or shrinks (the in-progress block opening).
        Animated.timing(screenAt, { toValue: listScreenTop(h), duration: reduceMotion ? 0 : SCREEN.moveMs, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      }}
      line={lineArrival}
      interactive
    />
  );

  const scene = travel.scene;
  // The glass frame around each section's screen while the view is pulled back, like HQ's on its way to a review.
  const frameLook = {
    fill: withAlpha(c.glass.tint, c.isDark ? 0.42 : 0.5),
    edge: { borderColor: withAlpha(c.text, c.isDark ? 0.34 : 0.28), boxShadow: `0px 0px 24px 4px ${withAlpha(c.hue.green, c.isDark ? 0.34 : 0.2)}` },
  };
  const settle = useMemo(() => (scene ? { p, scroll: scene.trip.hqScroll } : glide ? { p, scroll: glide.scroll } : null), [scene, glide, p]);
  // The review's screen the move goes to: the main screen's, when it names none.
  const standInId = scene ? (scene.trip.id ?? scoopLook("main")?.id ?? null) : null;
  return (
    <View ref={page} style={styles.flex} onLayout={() => measurePage()} {...sectionPan.panHandlers}>
      <StarField reduceMotion={reduceMotion} drift={scrolled} settle={settle} pan={skyPan} />
      <TravelLayer travel={travel} width={width} spark={!reduceMotion} other={scene ? <ScoopHeadline id={standInId} width={width} /> : null}>
        {/* With a story open, the list pulls back a little and dims behind its screen. */}
        <Animated.View style={[styles.flex, moving3d?.scale]} pointerEvents={move ? "none" : "box-none"}>
        <Animated.View style={[styles.flex, move ? styles.framed : null, moving3d?.own]}>
        {moving3d ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: frameLook.fill, opacity: moving3d.frame }]} /> : null}
        <Animated.View style={[styles.flex, behindStory]} pointerEvents={opened ? "none" : "auto"}>
        {server ? <ListScreen top={screenTop} /> : null}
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
              if (server && feedOn) watchEnd(e.nativeEvent);
            },
          })}
          scrollEventThrottle={16}
          onScrollBeginDrag={() => {
            dragging.current = true;
          }}
          onScrollEndDrag={() => {
            dragging.current = false;
          }}
          ListEmptyComponent={
            server && feedOn ? (
              <FeedWaiting text={feedEmpty(feed, feedError)} finding={!feedError && (!feed || feed.finding)} reduceMotion={reduceMotion} />
            ) : server && reports ? (
              <Body muted style={hq.empty}>
                {searching ? `No ${listed === "posts" ? "post reviews" : listed === "products" ? "product reviews" : "reviews"} match “${search.trim()}”.` : emptySection(listed, reports.length > 0)}
              </Body>
            ) : undefined
          }
          renderItem={({ item, index }) => (
            <View>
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
            </View>
          )}
          extraData={arrival}
          initialNumToRender={12}
          windowSize={7}
          onEndReached={() => void loadMore()}
          onEndReachedThreshold={0.3}
          ListFooterComponent={feedOn && adding ? <FeedAdding reduceMotion={reduceMotion} /> : loadingMore ? <MoreLoading reduceMotion={reduceMotion} /> : undefined}
        />
        </Animated.View>
        {moving3d ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.frame, frameLook.edge, { opacity: moving3d.frame }]} /> : null}
        </Animated.View>
        {/* The section the view is moving to, on its own glass screen beside this one, until the list itself shows it. */}
        {move && moving3d ? (
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.framed, moving3d.other]}>
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: frameLook.fill, opacity: moving3d.frame }]} />
            <SectionStandIn section={move.to} rows={rowsOf(move.to)} feed={feed} search={search} error={error} any={Boolean(reports?.length)} recent={showsFeed(move.to) ? recent : null} />
            <Animated.View style={[StyleSheet.absoluteFill, styles.frame, frameLook.edge, { opacity: moving3d.frame }]} />
          </Animated.View>
        ) : null}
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
      {arrival?.fly ? <ArrivingLine t={arrival.t} from={arrival.fly.from} to={arrival.fly.to} held={arrival.held} row={arrival.fly.row} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // While the view moves between sections, each is a screen: its corners rounded, nothing showing past its edges.
  framed: { borderRadius: SECTION_MOVE.corner, overflow: "hidden" },
  frame: { borderRadius: SECTION_MOVE.corner, borderWidth: 2.5 },
});
