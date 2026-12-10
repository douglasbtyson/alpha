import * as Haptics from "expo-haptics";
import { router, useFocusEffect, useNavigation } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, Animated, Image, Platform, Pressable, RefreshControl, StyleSheet, Text, TextInput, View, useWindowDimensions, type HostInstance } from "react-native";
import { Arm } from "../components/Pipes";
import { StarField } from "../components/StarField";
import { whenOnScreen } from "../components/Travel";
import { Body } from "../components/ui";
import { OVERALL, auditTime, label, rowTime, scoreText } from "../lib/labels";
import { scorePaint } from "../lib/scoreColor";
import { useActiveChecks } from "../lib/activeChecks";
import { glassLook, withAlpha } from "../lib/glass";
import { keepFilter, keepSearch, keptFilter, keptSearch, passes, searchResults, type ScoopFilter } from "../lib/scoopFilter";
import { useSettings } from "../lib/settings";
import { auditTitle } from "../lib/title";
import { scoopKind } from "../lib/tree";
import { useColors } from "../lib/theme";
import { TRAVEL, armOpacity, armReach, armRoute, arrived, canLeave, hqOpacity, hqRoute, hqShift, landing, litOpacity, onSetOff, rowEnd, setOff, tripFor, type Trip } from "../lib/travel";
import type { Point } from "../lib/tree3d";
import type { RecordSummary } from "../lib/types";
import { usePickCheck } from "../lib/usePickCheck";

/** How My HQ's glass rows look in 3D: each leans back a little, so its thickness shows along its bottom edge. */
const SLAB = { lean: 12, depth: 22, slices: 3 };
const SLAB_EDGE = SLAB.depth * Math.sin((SLAB.lean * Math.PI) / 180);

/** How long after the last letter typed My HQ asks your troonooz server to search (ms). */
const SEARCH_WAIT_MS = 300;

/** One frame of the arm from My HQ to a scoop, in My HQ's page's points (lib/travel.ts). */
interface ArmFrame {
  route: Point[];
  reach: number;
  lit: number;
  opacity: number;
  /** How far left the page has slid. */
  dx: number;
}

/** The arm's frames, kept apart from the list so drawing them redraws only the arm. */
function createArmStore() {
  let frame: ArmFrame | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => frame,
    set(next: ArmFrame | null) {
      frame = next;
      for (const l of listeners) l();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
type ArmStore = ReturnType<typeof createArmStore>;

/**
 * My HQ (called Home until the owner renamed it in December 2026, and My Scoops before that): every
 * scoop on the server, newest first, under Upload Scoop, its filters and the search box. It floats
 * in the same starry sky as the scoops (the owner asked for this in December 2026): the rows are
 * glass slabs, and the stars drift behind them as the list scrolls. My HQ lives on the far left of
 * the 3D world, the scoops to its right (the owner asked for this in December 2026): tap one and the
 * view moves right along a 3D pipe out of its row, My HQ sliding away left as the scoop's screen
 * slides in at the pipe's end (lib/travel.ts); going back to My HQ runs it backward.
 */
export default function History() {
  const c = useColors();
  const { server, client, reduceMotion } = useSettings();
  const { jobs: activeJobs } = useActiveChecks();
  const { pick, busy } = usePickCheck();
  const [reports, setReports] = useState<RecordSummary[] | null>(null);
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
  // How far the list has scrolled, for the stars behind it.
  const scrolled = useRef(new Animated.Value(0)).current;

  // ---- Moving to a scoop, on the right, along its arm, and back (lib/travel.ts) ----
  const { width } = useWindowDimensions();
  const navigation = useNavigation();
  const page = useRef<HostInstance>(null);
  const pageAt = useRef<{ top: number; h: number } | null>(null);
  const rowViews = useRef(new Map<string, HostInstance>()).current;
  const shownNow = useRef(shown);
  shownNow.current = shown;
  // Opened by a move from a scoop: the list starts out of sight, where the scoop's screen left it.
  const [startTrip] = useState(() => (reduceMotion ? null : tripFor("hq", null)));
  const slide = useRef(new Animated.Value(startTrip ? hqShift(TRAVEL.swap, width) : 0)).current;
  const fade = useRef(new Animated.Value(startTrip ? hqOpacity(TRAVEL.swap) : 1)).current;
  const arm = useMemo(createArmStore, []);
  const frame = useRef<number | null>(null);
  const restTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const moving = useRef(false);
  const instance = useRef(`hq-${Math.random().toString(36).slice(2)}`).current;

  const measurePage = useCallback((then?: () => void) => {
    const view = page.current;
    if (!view) return then?.();
    view.measureInWindow((_x, y, _w, h) => {
      pageAt.current = { top: y, h };
      then?.();
    });
  }, []);
  /** The move at `p` (0: here; 1: at the scoop): the list slid left and faded, and the arm. */
  const draw = useCallback(
    (trip: Trip, p: number, row?: Point) => {
      // Until My HQ has been measured, it starts where the page the trip left did (the same title bar).
      const top = pageAt.current?.top ?? trip.top;
      // Coming back: onto the row as it really is here, from where the scoop's screen aimed.
      const end = row ? landing(trip.row, row, p) : trip.row;
      const route = hqRoute(armRoute({ x: end.x, y: end.y - top }, { x: TRAVEL.edge, y: trip.attachY - top }, width), width);
      slide.setValue(hqShift(p, width));
      fade.setValue(hqOpacity(p));
      arm.set({ route: trip.to === "scoop" ? route : [...route].reverse(), reach: armReach(p, trip.to), lit: litOpacity(p, trip.to), opacity: armOpacity(p), dx: hqShift(p, width) });
    },
    [arm, fade, slide, width],
  );
  const stopFrames = () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  };
  /** Plays the move from `from` to `to` over `ms`. */
  const run = useCallback(
    (trip: Trip, from: number, to: number, ms: number, row?: Point) =>
      new Promise<void>((resolve) => {
        stopFrames();
        const start = Date.now();
        const tick = () => {
          const k = Math.min(1, (Date.now() - start) / ms);
          draw(trip, from + (to - from) * k, row);
          if (k < 1) frame.current = requestAnimationFrame(tick);
          else {
            frame.current = null;
            resolve();
          }
        };
        tick();
      }),
    [draw],
  );
  /** My HQ as it is at rest: the list in place, no arm. */
  const rest = useCallback(() => {
    stopFrames();
    slide.setValue(0);
    fade.setValue(1);
    arm.set(null);
  }, [arm, fade, slide]);
  /**
   * Leaves for a scoop along its arm: out of its row (the row given, or the scoop's own row, or the
   * first one), and sets off the move for the scoop's screen to finish.
   */
  const leaveFor = useCallback(
    (id: string | null, rowView?: HostInstance | null) =>
      new Promise<Trip | null>((resolve) => {
        if (restTimer.current) clearTimeout(restTimer.current);
        measurePage(() => {
          const at = pageAt.current ?? { top: 0, h: 0 };
          const go = (middle: number) => {
            const end = rowEnd(middle - at.top, width, at.h || middle - at.top + TRAVEL.margin);
            const trip: Trip = { to: "scoop", id, row: { x: end.x, y: end.y + at.top }, attachY: at.top + TRAVEL.attach, top: at.top, at: Date.now() };
            // My HQ closes without a slide of its own when it goes to the main screen: the move is the animation.
            navigation.setOptions({ animation: "none" });
            void run(trip, 0, TRAVEL.swap, TRAVEL.outMs).then(() => {
              setOff(trip);
              resolve(trip);
            });
          };
          const first = shownNow.current[0]?.id;
          const view = rowView ?? rowViews.get(id ?? first ?? "") ?? null;
          if (view) view.measureInWindow((_x, y, _w, h) => go(y + h / 2));
          else go(at.top + TRAVEL.firstRow);
        });
      }),
    [measurePage, navigation, rowViews, run, width],
  );

  // Back on My HQ: along the arm from a scoop, if that's how it was reached, else as it was left.
  // While it's on top, it can leave for a scoop along its arm (its Back, and the yellow forward arrow).
  useFocusEffect(
    useCallback(() => {
      if (restTimer.current) clearTimeout(restTimer.current);
      // Reached along the arm, My HQ came in with no slide of its own; once it has arrived, it slides
      // in from the left as usual. Changing it while it's still arriving can hold the screen back.
      const slides = () => navigation.setOptions({ animation: "slide_from_left" });
      const coming = reduceMotion ? null : tripFor("hq", null);
      let cancel: (() => void) | undefined;
      if (coming) {
        // Held where the scoop's screen left it until My HQ is really on screen, then the rest of the way.
        draw(coming, TRAVEL.swap);
        cancel = whenOnScreen(() => page.current, (box) => {
          if (box) pageAt.current = { top: box.y, h: box.h };
          const land = (row?: Point) =>
            void run(coming, TRAVEL.swap, 0, TRAVEL.outMs, row).then(() => {
              arrived(coming);
              rest();
              slides();
            });
          // The scoop's own row, if it's listed, else the first one: where the arm comes to rest.
          const at = pageAt.current;
          const view = rowViews.get(coming.id ?? "") ?? rowViews.get(shownNow.current[0]?.id ?? "") ?? null;
          if (!view || !at) return land();
          view.measureInWindow((_x, y, _w, h) => {
            const end = rowEnd(y + h / 2 - at.top, width, at.h || y + h / 2 - at.top + TRAVEL.margin);
            land({ x: end.x, y: end.y + at.top });
          });
        });
      } else {
        rest();
        slides();
      }
      const stop = reduceMotion ? undefined : canLeave("hq", instance, (to) => leaveFor(to.id));
      return () => {
        stop?.();
        cancel?.();
        // Gone to a scoop: back in place once out of sight, for a swipe back to it.
        restTimer.current = setTimeout(() => {
          if (!tripFor("hq", null)) rest();
        }, 400);
      };
    }, [draw, instance, leaveFor, navigation, reduceMotion, rest, rowViews, run, width]),
  );
  // A move back to My HQ set off while the scoop's screen is still on top: be ready for it, out of sight.
  useEffect(
    () =>
      onSetOff((trip) => {
        if (trip.to !== "hq" || reduceMotion) return;
        if (restTimer.current) clearTimeout(restTimer.current);
        stopFrames();
        draw(trip, TRAVEL.swap);
      }),
    [draw, reduceMotion],
  );
  useEffect(
    () => () => {
      stopFrames();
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
      try {
        await leaveFor(id, view);
        router.push({ pathname: "/report/[id]", params: { id, via: "arm" } });
      } finally {
        moving.current = false;
      }
    },
    [leaveFor, reduceMotion],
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
    <View style={styles.head}>
      {server ? (
        <UploadLink
          busy={busy}
          onPress={async () => {
            const id = await pick();
            if (id) router.push({ pathname: "/report/[id]", params: { id } });
          }}
        />
      ) : null}
      {/* Which scoops to list: Products and Posts start checked, Score 70+ unchecked (the owner asked for these in December 2026). */}
      {server ? (
        <View style={styles.filters} accessibilityRole="toolbar" accessibilityLabel="Filter scoops">
          <FilterBox label="Products" checked={filter.products} color={c.hue.violet} onPress={() => toggle("products")} />
          <FilterBox label="Posts" checked={filter.posts} color={c.hue.sky} onPress={() => toggle("posts")} />
          <FilterBox label="Score 70+" checked={filter.high} color={c.accent} onPress={() => toggle("high")} />
        </View>
      ) : null}
      {server ? <SearchBox value={search} onChange={setSearch} /> : null}
      {error ? (
        <Text style={[styles.error, { color: c.tone.bad }]} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );

  return (
    <View ref={page} style={styles.flex} onLayout={() => measurePage()}>
      <StarField reduceMotion={reduceMotion} drift={scrolled} />
      <Animated.View style={[styles.flex, { opacity: fade, transform: [{ translateX: slide }] }]}>
      <Animated.FlatList
        style={styles.flex}
        data={shown}
        keyExtractor={(r) => r.id}
        ListHeaderComponent={header}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrolled } } }], { useNativeDriver: true })}
        scrollEventThrottle={16}
        refreshControl={server ? <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.text2} /> : undefined}
        ListEmptyComponent={
          server && reports ? (
            <Body muted style={styles.empty}>
              {searching ? `No scoops match “${search.trim()}”.` : reports.length ? "No scoops match these filters." : "No scoops yet."}
            </Body>
          ) : undefined
        }
        renderItem={({ item }) => (
          <ReportRow
            item={item}
            image={item.thumbnail_url && client ? client.image(item.thumbnail_url) : item.thumbnail ? { uri: item.thumbnail } : null}
            views={rowViews}
            onOpen={openScoop}
          />
        )}
        initialNumToRender={12}
        windowSize={7}
      />
      </Animated.View>
      <HqArm store={arm} spark={!reduceMotion} />
    </View>
  );
}

/** The arm to a scoop while moving along it, over the list (which slides away under it). */
function HqArm({ store, spark }: { store: ArmStore; spark: boolean }) {
  const f = useSyncExternalStore(store.subscribe, store.get, store.get);
  if (!f) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateX: f.dx }] }]}>
      <Arm route={f.route} reach={f.reach} lit={f.lit} opacity={f.opacity} spark={spark} />
    </View>
  );
}

/**
 * Upload Scoop: just its words, with the up-arrow emoji before them and no button behind them (the
 * owner asked for this in December 2026, and for the arrow to be an emoji rather than drawn in the
 * words' color). Picks a screenshot or photo to scoop.
 */
function UploadLink({ busy, onPress }: { busy: boolean; onPress(): void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel="Upload Scoop"
      accessibilityHint="Pick a screenshot or photo to scoop"
      accessibilityState={{ busy, disabled: busy }}
      hitSlop={{ top: 8, bottom: 8, left: 24, right: 24 }}
      style={({ pressed }) => [styles.upload, { opacity: pressed ? 0.55 : 1 }]}
    >
      {busy ? (
        <ActivityIndicator color={c.accent} style={styles.arrow} />
      ) : (
        <Text style={styles.emoji} importantForAccessibility="no" accessibilityElementsHidden maxFontSizeMultiplier={1.3}>
          ⬆️
        </Text>
      )}
      <Text style={[styles.uploadText, { color: c.accent }]}>Upload Scoop</Text>
    </Pressable>
  );
}

/** The search box under the filters, on glass, with a magnifying glass and the iPhone's own clear button. */
function SearchBox({ value, onChange }: { value: string; onChange(text: string): void }) {
  const c = useColors();
  const look = glassLook(c.accent, c.glass);
  return (
    <View style={[styles.search, { backgroundColor: withAlpha(c.surface, c.isDark ? 0.62 : 0.78), backgroundImage: look.sheen, borderColor: withAlpha(c.accent, 0.55), boxShadow: look.shadow }]}>
      <View style={styles.lens} importantForAccessibility="no" accessibilityElementsHidden>
        <View style={[styles.lensRing, { borderColor: c.text3 }]} />
        <View style={[styles.lensHandle, { backgroundColor: c.text3 }]} />
      </View>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder="Search scoops"
        placeholderTextColor={c.text3}
        style={[styles.searchInput, { color: c.text }]}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        accessibilityLabel="Search scoops"
        accessibilityHint="Finds scoops by title, headline, site or date"
        selectionColor={c.accent}
        keyboardAppearance={c.isDark ? "dark" : "light"}
      />
      {value ? (
        <Pressable onPress={() => onChange("")} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} style={styles.clear}>
          <Text style={[styles.clearText, { color: c.text3 }]}>✕</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A checkbox with its word beside it: a rounded square, filled with its color and a check when checked. */
function FilterBox({ label, checked, color, onPress }: { label: string; checked: boolean; color: string; onPress(): void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
      style={({ pressed }) => [styles.filter, { opacity: pressed ? 0.7 : 1 }]}
    >
      <View style={[styles.box, { borderColor: checked ? color : c.borderStrong, backgroundColor: checked ? color : "transparent" }]}>
        {checked ? <Text style={[styles.tick, { color: c.isDark ? c.bg : "#ffffff" }]}>✓</Text> : null}
      </View>
      <Text style={[styles.filterText, { color: c.text }]}>{label}</Text>
    </Pressable>
  );
}

/**
 * One past scoop, on one line (the owner asked for this in December 2026): a small picture, when it
 * ran ("12/09 5:34pm"), the scoop's title, and its score. VoiceOver also reads the verdict. It sits
 * on a glass slab, light purple for products and light blue for posts, that leans back a little so
 * its thickness shows below it, like the scoops' own glass screens.
 */
function ReportRow({
  item,
  image,
  views,
  onOpen,
}: {
  item: RecordSummary;
  image: { uri: string; headers?: Record<string, string> } | null;
  /** Where each row's view is kept, so its arm can leave from it. */
  views: Map<string, HostInstance>;
  onOpen(id: string, view: HostInstance | null): void;
}) {
  const slab = useRef<HostInstance>(null);
  const c = useColors();
  // Red, orange, yellow or green by the score as shown, shaded within each (the owner asked for these in December 2026).
  const paint = scorePaint(item.trust_score, item.rating, c);
  const [ratingLabel] = label(OVERALL, item.rating);
  // The scoop's own title ("Dallas Airport iPad Theft"), never the verdict words ("Recycled hoax: …").
  const title = auditTitle(item);
  // Product scoops are light purple, post scoops light blue (the owner asked for this in December 2026).
  const what = scoopKind(item);
  const tint = what === "nothing" ? null : c.kind[what];
  const look = glassLook(what === "products" ? c.hue.violet : what === "posts" ? c.hue.sky : c.text3, c.glass);
  return (
    <View
      style={styles.slab}
      ref={(v) => {
        if (v) views.set(item.id, v);
        else if (views.get(item.id) === slab.current) views.delete(item.id);
        slab.current = v;
      }}
    >
      {/* The slab's thickness: outlines stepping down behind it, the last filled faintly, as on the tree's glass. */}
      {Array.from({ length: SLAB.slices }, (_, i) => {
        const f = (i + 1) / SLAB.slices;
        return (
          <View
            key={i}
            pointerEvents="none"
            style={[
              styles.edge,
              { top: SLAB_EDGE * f, bottom: -SLAB_EDGE * f, borderColor: tint ? withAlpha(tint.border, 0.55) : look.edge, backgroundColor: i === SLAB.slices - 1 ? look.back : "transparent" },
            ]}
          />
        );
      })}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${what === "products" ? "Product scoop" : what === "posts" ? "Post scoop" : "Scoop"}, ${auditTime(item.created_at)}. ${title}. ${ratingLabel}${item.rating === "nothing_to_check" ? "" : `, trust score ${scoreText(item.trust_score, item.rating)}`}${item.disputed ? ", disputed" : ""}.`}
        onPress={() => onOpen(item.id, slab.current)}
        style={({ pressed }) => [
          styles.row,
          {
            // As see-through as a scoop's own glass screen (the owner asked for this in December 2026).
            backgroundColor: tint ? withAlpha(tint.bg, c.glass.fill) : look.fill,
            backgroundImage: look.sheen,
            borderColor: tint?.border ?? look.border,
            boxShadow: look.shadow,
            opacity: pressed ? 0.8 : 1,
          },
        ]}
      >
        {image ? <Image source={image} style={[styles.thumb, { backgroundColor: c.surface2 }]} /> : <View style={[styles.thumb, { backgroundColor: c.surface2 }]} />}
        <Text style={styles.rowLine} numberOfLines={1}>
          <Text style={[styles.rowTime, { color: c.text3 }]}>{rowTime(item.created_at)}</Text>
          {"  "}
          <Text style={[styles.rowHeadline, { color: c.text }]}>{title}</Text>
        </Text>
        <View style={[styles.pill, { backgroundColor: paint.soft }]}>
          <Text style={[styles.pillText, { color: paint.color }]}>{scoreText(item.trust_score, item.rating)}</Text>
        </View>
      </Pressable>
    </View>
  );
}

// One-line rows (the owner asked for these in December 2026): a small picture, when it ran, the
// title, and the score, with small margins, each on a glass slab with room under it for its edge.
const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 80, gap: 5 + SLAB_EDGE },
  head: { gap: 8, marginBottom: 6 },
  upload: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, minHeight: 40, alignSelf: "center", paddingHorizontal: 10 },
  uploadText: { fontSize: 18, fontWeight: "700" },
  arrow: { width: 22, height: 22 },
  // The up-arrow emoji, a little larger than the words so it reads as a picture.
  emoji: { fontSize: 20, lineHeight: 24 },
  filters: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4, paddingVertical: 2 },
  filter: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 32 },
  box: { width: 20, height: 20, borderRadius: 5, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  tick: { fontSize: 13, lineHeight: 15, fontWeight: "800" },
  filterText: { fontSize: 15, fontWeight: "600" },
  search: { flexDirection: "row", alignItems: "center", gap: 8, height: 40, borderRadius: 20, borderWidth: 1, paddingLeft: 13, paddingRight: 10 },
  lens: { width: 16, height: 16 },
  lensRing: { position: "absolute", left: 0, top: 0, width: 11.5, height: 11.5, borderRadius: 6, borderWidth: 2 },
  lensHandle: { position: "absolute", left: 9.4, top: 11, width: 6, height: 2.2, borderRadius: 1.1, transform: [{ rotate: "45deg" }] },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: 0, height: 40 },
  clear: { width: 22, height: 22, alignItems: "center", justifyContent: "center" },
  clearText: { fontSize: 15, fontWeight: "700" },
  error: { fontSize: 15, marginTop: 6 },
  empty: { textAlign: "center", marginTop: 18 },
  slab: { position: "relative" },
  edge: { position: "absolute", left: 0, right: 0, borderRadius: 10, borderWidth: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 4, paddingLeft: 5, paddingRight: 6, borderRadius: 10, borderWidth: 1 },
  thumb: { width: 28, height: 28, borderRadius: 6 },
  rowLine: { flex: 1, lineHeight: 19 },
  rowTime: { fontSize: 13, fontWeight: "500", fontVariant: ["tabular-nums"] },
  rowHeadline: { fontSize: 15, fontWeight: "600" },
  pill: { minWidth: 34, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  pillText: { fontSize: 14, fontWeight: "800" },
});
