import * as Haptics from "expo-haptics";
import { router, useFocusEffect, useNavigation } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Platform, RefreshControl, StyleSheet, View, useWindowDimensions, type HostInstance, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { HqHeader, LIST, ReportRow, rowImage, styles as hq } from "../components/HqList";
import { ScoopStandIn } from "../components/ScoopFace";
import { StarField } from "../components/StarField";
import { TravelLayer, useTravel, whenOnScreen } from "../components/Travel";
import { Body } from "../components/ui";
import { useActiveChecks } from "../lib/activeChecks";
import { prefetchRecord } from "../lib/scoopCache";
import { keepFilter, keepSearch, keptFilter, keptSearch, passes, searchResults, type ScoopFilter } from "../lib/scoopFilter";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";
import {
  TRAVEL,
  arrived,
  attachFor,
  attachPoint,
  canLeave,
  hqLook,
  keepHqLook,
  onSetOff,
  rowEnd,
  rowTop,
  scoopLook,
  setOff,
  tripFor,
  type Box,
  type Leave,
  type Trip,
} from "../lib/travel";
import type { RecordSummary } from "../lib/types";
import { usePickCheck } from "../lib/usePickCheck";

/** How long after the last letter typed My HQ asks your troonooz server to search (ms). */
const SEARCH_WAIT_MS = 300;

/**
 * My HQ (called Home until the owner renamed it in December 2026, and My Scoops before that): every
 * scoop on the server, newest first, under Upload Scoop, its filters and the search box. It floats
 * in the same starry sky as the scoops (the owner asked for this in December 2026): the rows are
 * glass slabs, and the stars drift behind them as the list scrolls. My HQ lives on the far left of
 * the 3D world, the scoops to its right, each joined to its row by a level arm (the owner asked for
 * these in December 2026): tap one and the view pulls back until My HQ and the scoop's screen are
 * both in view, whole, travels on a slant along the lit arm, and closes in on the scoop
 * (lib/travel.ts); going back to My HQ runs it backward.
 */
export default function History() {
  const c = useColors();
  const { server, client, reduceMotion } = useSettings();
  const { jobs: activeJobs } = useActiveChecks();
  const { pick, busy } = usePickCheck();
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
  // Opened by a move from a scoop: drawn from its first frame where the scoop's screen left the move.
  const travel = useTravel("hq", () => {
    const t = reduceMotion ? null : tripFor("hq", null);
    return t ? { trip: t, box: t.hq, at: TRAVEL.swap } : null;
  });
  const { start, play, end } = travel;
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
   * Leaves for a scoop along its arm: out of its row (the row given, or the scoop's own row, or the
   * first one), and sets off the move for the scoop's screen to finish. `fresh`: the scoop's screen
   * opens new; otherwise it's returned to as it was left (the main screen, or one the arrows go back to).
   */
  const leaveFor = useCallback(
    (id: string | null, fresh: boolean, rowView?: HostInstance | null) =>
      new Promise<Trip | null>((resolve) => {
        if (restTimer.current) clearTimeout(restTimer.current);
        measurePage((measured) => {
          const box = measured ?? { top: 0, h: 0 };
          // The scoop's screen as it will be: new, scrolled to its top, or as it was left.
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
            const scoopScroll = !fresh && seen ? seen.scroll : 0;
            const local = (!fresh && seen?.attach) || attachFor(target) || TRAVEL.attach;
            const trip: Trip = {
              to: "scoop",
              id,
              row: { x: rowAt.x, y: rowAt.y + box.top },
              attach: attachPoint(scoopBox, local, scoopScroll),
              hq: box,
              scoop: scoopBox,
              hqScroll: scrollY.current,
              scoopScroll,
              at: Date.now(),
            };
            keepHqLook({ box, scroll: scrollY.current });
            // My HQ closes without a slide of its own when it goes to the main screen: the move is the animation.
            navigation.setOptions({ animation: "none" });
            start(trip, box, 0);
            void play(TRAVEL.swap).then(() => {
              setOff(trip);
              resolve(trip);
            });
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

  /** Arriving from a scoop: drawn where the scoop's screen left the move (the middle), then onto the scoop's row as it really is. */
  const arrive = useCallback(
    (trip: Trip) => {
      start(trip, pageBox.current ?? trip.hq, TRAVEL.swap);
      let cancelled = false;
      let finished = false;
      const stopLooking = whenOnScreen(
        () => page.current,
        (seen) => {
          if (cancelled) return;
          const box = seen && seen.h > 0 ? { top: seen.y, h: seen.h } : (pageBox.current ?? trip.hq);
          pageBox.current = box;
          keepHqLook({ box });
          const land = (row?: { x: number; y: number }) => {
            if (cancelled) return;
            start(row ? { ...trip, land: row } : trip, box, TRAVEL.swap);
            void play(0).then((done) => {
              if (!done || cancelled) return;
              finished = true;
              arrived(trip);
              end();
              // Reached along the arm, My HQ came in with no slide of its own; from now on it slides in from the left as usual.
              navigation.setOptions({ animation: "slide_from_left" });
            });
          };
          // The scoop's own row, if it's listed, else the first one: where the arm comes to rest. Found
          // from the list's own layout, not measured: mid-move, the list is drawn small.
          const target = trip.id ?? scoopLook("main")?.id ?? null;
          const list = shownNow.current;
          const own = target ? list.findIndex((r) => r.id === target) : -1;
          const i = own >= 0 ? own : list.length ? 0 : -1;
          if (i < 0) return land();
          const look = hqLook();
          const rowAt = rowEnd(rowTop(look, i) - scrollY.current + look.rowH / 2, width, box.h);
          land({ x: rowAt.x, y: rowAt.y + box.top });
        },
      );
      return () => {
        cancelled = true;
        stopLooking();
        // Left before it got here: it's here, at rest, for when it's back (its slide is set when it's back on top).
        if (!finished) {
          arrived(trip);
          end();
        }
      };
    },
    [start, play, end, navigation, width],
  );

  // Back on My HQ: along the arm from a scoop, if that's how it was reached, else as it was left.
  // While it's on top, it can leave for a scoop along its arm (its Back, and the yellow forward arrow).
  useFocusEffect(
    useCallback(() => {
      if (restTimer.current) clearTimeout(restTimer.current);
      restTimer.current = null;
      const coming = reduceMotion ? null : tripFor("hq", null);
      let cancel: (() => void) | undefined;
      if (coming) cancel = arrive(coming);
      else {
        end();
        navigation.setOptions({ animation: "slide_from_left" });
      }
      const stop = reduceMotion ? undefined : canLeave("hq", instance, leave);
      return () => {
        stop?.();
        cancel?.();
        keepHqLook({ scroll: scrollY.current });
        // Gone to a scoop: back at rest once out of sight, for a swipe back to it.
        restTimer.current = setTimeout(() => {
          if (!tripFor("hq", null)) end();
        }, 400);
      };
    }, [arrive, end, instance, leave, navigation, reduceMotion]),
  );
  // A move back to My HQ set off while a scoop's screen is still on top: be ready for it, out of sight.
  useEffect(
    () =>
      onSetOff((trip) => {
        if (trip.to !== "hq" || reduceMotion) return;
        if (restTimer.current) clearTimeout(restTimer.current);
        restTimer.current = null;
        start(trip, pageBox.current ?? trip.hq, TRAVEL.swap);
      }),
    [start, reduceMotion],
  );
  useEffect(
    () => () => {
      if (restTimer.current) clearTimeout(restTimer.current);
    },
    [],
  );

  /** Opens a scoop: along its arm, out of its row (`view`), unless Reduce Motion is on. */
  const openScoop = useCallback(
    async (id: string, view: HostInstance | null) => {
      if (moving.current) return;
      if (reduceMotion) return router.push({ pathname: "/report/[id]", params: { id } });
      moving.current = true;
      if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
      // Fetched on the way, so its screen is usually there, whole, before the screens change over.
      prefetchRecord(client, id);
      try {
        await leaveFor(id, true, view);
        router.push({ pathname: "/report/[id]", params: { id, via: "arm" } });
      } finally {
        moving.current = false;
      }
    },
    [client, leaveFor, reduceMotion],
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
      busy={busy}
      filter={filter}
      search={search}
      error={error}
      onUpload={async () => {
        const id = await pick();
        if (id) router.push({ pathname: "/report/[id]", params: { id } });
      }}
      onToggle={toggle}
      onSearch={setSearch}
      onHeight={(h) => keepHqLook({ headerH: h })}
    />
  );

  const scene = travel.scene;
  const settle = useMemo(() => (scene ? { p: travel.p, scroll: scene.trip.hqScroll } : null), [scene, travel.p]);
  // The scoop's screen the move goes to (or comes from): the main screen's, when it names none.
  const standInId = scene ? (scene.trip.id ?? scoopLook("main")?.id ?? null) : null;
  return (
    <View ref={page} style={styles.flex} onLayout={() => measurePage()}>
      <StarField reduceMotion={reduceMotion} drift={scrolled} settle={settle} />
      <TravelLayer travel={travel} width={width} spark={!reduceMotion} other={scene ? <ScoopStandIn id={standInId} width={width} scroll={scene.trip.scoopScroll} /> : null}>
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
