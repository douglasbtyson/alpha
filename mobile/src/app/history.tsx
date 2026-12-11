import * as Haptics from "expo-haptics";
import { router, useFocusEffect, useLocalSearchParams, useNavigation } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Platform, RefreshControl, StyleSheet, View, useWindowDimensions, type HostInstance, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { HqHeader, LIST, ReportRow, rowImage, styles as hq } from "../components/HqList";
import { ScoopHeadline } from "../components/ScoopHeadline";
import { StarField } from "../components/StarField";
import { TravelLayer, slideOnceOpen, useTravel } from "../components/Travel";
import { Body } from "../components/ui";
import { useActiveChecks } from "../lib/activeChecks";
import { prefetchRecord } from "../lib/scoopCache";
import { keepFilter, keepSearch, keptFilter, keptSearch, passes, searchResults, type ScoopFilter } from "../lib/scoopFilter";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";
import { TRAVEL, arrived, attachPoint, canLeave, hqLook, keepHqLook, onSetOff, rowEnd, rowTop, scoopLook, setOff, tripFor, type Box, type Leave, type Trip } from "../lib/travel";
import type { RecordSummary } from "../lib/types";

/** How long after the last letter typed My HQ asks your troonooz server to search (ms). */
const SEARCH_WAIT_MS = 300;

/**
 * My HQ (called Home until the owner renamed it in December 2026, and My Scoops before that): every
 * scoop on the server, newest first, under its in-progress line, filters and search box (Upload is on the
 * left of its title bar: `TopBarUpload`). It floats
 * in the same starry sky as the scoops (the owner asked for this in December 2026): the rows are
 * glass slabs, and the stars drift behind them as the list scrolls. My HQ lives on the far left of
 * the 3D world, the scoops to its right, each joined to its row by a level arm (the owner asked for
 * these in December 2026): tap one and the view pulls back a little, travels on a slant along the
 * lit arm with My HQ and the scoop's headline both whole, and closes in on the scoop, which then
 * unfolds into its briefing (lib/travel.ts); going back to My HQ runs it backward.
 */
export default function History() {
  const c = useColors();
  const { server, client, reduceMotion } = useSettings();
  const { jobs: activeJobs, setViewing } = useActiveChecks();
  // The list as it was last loaded, so My HQ opens with it at once (and a scoop's screen can draw it).
  const [reports, setReports] = useState<RecordSummary[] | null>(() => hqLook().reports);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<ScoopFilter>(keptFilter);
  const toggle = (key: keyof ScoopFilter) => {
    const next = { ...filter, [key]: !filter[key] };
    keepFilter(next);
    setFilter(next);
  };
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
  const shown = useMemo(() => {
    const listed = reports ?? [];
    const all = searching ? searchResults(listed, found && found.search === search.trim() ? found.reports : null, search) : listed;
    return all.filter((r) => passes(r, filter));
  }, [reports, filter, search, searching, found]);
  // How far the list has scrolled, for the stars behind it (on the phone's animation thread), and here.
  const scrolled = useRef(new Animated.Value(0)).current;
  const scrollY = useRef(0);
  // How My HQ looks, for a scoop's screen to draw it during the move (lib/travel.ts).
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
  const { width } = useWindowDimensions();
  const navigation = useNavigation();
  const page = useRef<HostInstance>(null);
  const pageBox = useRef<Box | null>(hqLook().box);
  const rowViews = useRef(new Map<string, HostInstance>()).current;
  const shownNow = useRef(shown);
  shownNow.current = shown;
  const travel = useTravel("hq");
  const { start, play, end, p } = travel;
  // Opened along the arm (`via`), My HQ opened with no slide of its own; it gets its slide back once open.
  const { via } = useLocalSearchParams<{ via?: string }>();
  const firstFocus = useRef(true);
  const stopSlide = useRef<(() => void) | null>(null);
  // Back from a scoop along the arm: My HQ's stars, settled while the move came here (as a scoop's
  // sky has them), glide back to where its list has them.
  const [glide, setGlide] = useState<{ scroll: number } | null>(null);
  const glideNow = useRef(glide);
  glideNow.current = glide;
  const restTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const moving = useRef(false);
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
          const go = (middle: number | null, itsRow: boolean) => {
            const look = hqLook();
            // Where the rows really are, for the stand-in on the scoop's screen.
            if (itsRow && middle !== null && i >= 0) keepHqLook({ shift: middle - box.top + scrollY.current - look.rowH / 2 - rowTop(look, i, true) });
            const y = middle ?? (i >= 0 ? box.top + rowTop(hqLook(), i) - scrollY.current + look.rowH / 2 : box.top + TRAVEL.firstRow);
            const rowAt = rowEnd(y - box.top, width, box.h || y - box.top + TRAVEL.margin);
            const scoopBox = (!fresh && seen?.box) || box;
            const trip: Trip = {
              to: "scoop",
              id,
              row: { x: rowAt.x, y: rowAt.y + box.top },
              attach: attachPoint(scoopBox),
              hq: box,
              scoop: scoopBox,
              hqScroll: scrollY.current,
              at: Date.now(),
            };
            keepHqLook({ box, scroll: scrollY.current });
            // My HQ closes without a slide of its own when it goes to the main screen: the move is the animation.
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

  // Back on My HQ: from a scoop along the arm, if that's how it was reached (its stars glide back to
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
  // A move back to My HQ set off while a scoop's screen is on top: My HQ gets ready out of sight, at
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
      }),
    [end, p, reduceMotion],
  );
  useEffect(
    () => () => {
      if (restTimer.current) clearTimeout(restTimer.current);
    },
    [],
  );

  /**
   * Opens a scoop: along its arm, out of its row (`view`; or the in-progress line, for a scoop in
   * progress: `running`), unless Reduce Motion is on.
   */
  const openScoop = useCallback(
    async (id: string, view: HostInstance | null, running = false) => {
      if (moving.current) return;
      // Its screen opens as the one on screen, so the status banner there never shows it (and moves
      // its page) before it's there.
      setViewing(id);
      if (reduceMotion) return router.push({ pathname: "/report/[id]", params: { id } });
      moving.current = true;
      if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
      // Fetched on the way, so its screen usually opens with it, ready to unfold, once the view gets
      // there. A scoop in progress has no report yet: its screen follows it as it's written.
      if (!running) prefetchRecord(client, id);
      try {
        await leaveFor(id, true, view);
        router.push({ pathname: "/report/[id]", params: { id, via: "arm" } });
      } finally {
        moving.current = false;
      }
    },
    [client, leaveFor, reduceMotion, setViewing],
  );

  const load = useCallback(async () => {
    if (!client) return;
    try {
      setReports(await client.reports(50));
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

  // When a scoop finishes (however it was started), show it here.
  const finished = activeJobs
    .filter((j) => j.status !== "running")
    .map((j) => j.id)
    .join(",");
  useEffect(() => {
    if (finished) void load();
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const header = (
    <HqHeader
      server={Boolean(server)}
      filter={filter}
      search={search}
      error={error}
      onToggle={toggle}
      onSearch={setSearch}
      onProgress={(id, view) => void openScoop(id, view, true)}
      onHeight={(h) => keepHqLook({ headerH: h })}
    />
  );

  const scene = travel.scene;
  const settle = useMemo(() => (scene ? { p, scroll: scene.trip.hqScroll } : glide ? { p, scroll: glide.scroll } : null), [scene, glide, p]);
  // The scoop's screen the move goes to: the main screen's, when it names none.
  const standInId = scene ? (scene.trip.id ?? scoopLook("main")?.id ?? null) : null;
  return (
    <View ref={page} style={styles.flex} onLayout={() => measurePage()}>
      <StarField reduceMotion={reduceMotion} drift={scrolled} settle={settle} />
      <TravelLayer travel={travel} width={width} spark={!reduceMotion} other={scene ? <ScoopHeadline id={standInId} width={width} /> : null}>
        <Animated.FlatList
          style={styles.flex}
          data={shown}
          keyExtractor={(r) => r.id}
          ListHeaderComponent={header}
          contentContainerStyle={hq.list}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrolled } } }], {
            useNativeDriver: true,
            listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
              scrollY.current = e.nativeEvent.contentOffset.y;
            },
          })}
          scrollEventThrottle={16}
          refreshControl={server ? <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.text2} /> : undefined}
          ListEmptyComponent={
            server && reports ? (
              <Body muted style={hq.empty}>
                {searching ? `No scoops match “${search.trim()}”.` : reports.length ? "No scoops match these filters." : "No scoops yet."}
              </Body>
            ) : undefined
          }
          renderItem={({ item, index }) => (
            <ReportRow
              item={item}
              image={rowImage(item, client)}
              views={rowViews}
              onOpen={openScoop}
              onHeight={index === 0 ? (h) => keepHqLook({ rowH: h, gap: LIST.gap, padTop: LIST.padTop }) : undefined}
            />
          )}
          initialNumToRender={12}
          windowSize={7}
        />
      </TravelLayer>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
