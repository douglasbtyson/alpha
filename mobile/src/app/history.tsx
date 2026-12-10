import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, Image, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from "react-native";
import { StarField } from "../components/StarField";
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
import type { RecordSummary } from "../lib/types";
import { usePickCheck } from "../lib/usePickCheck";

/** How Home's glass rows look in 3D: each leans back a little, so its thickness shows along its bottom edge. */
const SLAB = { lean: 12, depth: 22, slices: 3 };
const SLAB_EDGE = SLAB.depth * Math.sin((SLAB.lean * Math.PI) / 180);

/** How long after the last letter typed Home asks your troonooz server to search (ms). */
const SEARCH_WAIT_MS = 300;

/**
 * Home (called My Scoops until the owner renamed it in December 2026): every scoop on the server,
 * newest first, under Upload Scoop, its filters and the search box. Tap one to open it in 3D. It
 * floats in the same starry sky as the scoops (the owner asked for this in December 2026): the rows
 * are glass slabs, and the stars drift behind them as the list scrolls.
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
    <View style={styles.flex}>
      <StarField reduceMotion={reduceMotion} drift={scrolled} />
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
        renderItem={({ item }) => <ReportRow item={item} image={item.thumbnail_url && client ? client.image(item.thumbnail_url) : item.thumbnail ? { uri: item.thumbnail } : null} />}
        initialNumToRender={12}
        windowSize={7}
      />
    </View>
  );
}

/**
 * Upload Scoop: just its words, with an up arrow before them and no button behind them (the owner
 * asked for this in December 2026). Picks a screenshot or photo to scoop.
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
      {busy ? <ActivityIndicator color={c.accent} style={styles.arrow} /> : <UpArrow color={c.accent} />}
      <Text style={[styles.uploadText, { color: c.accent }]}>Upload Scoop</Text>
    </Pressable>
  );
}

/** An up arrow, drawn as lines: two sides of a square turned a quarter for its point, and a stem. */
function UpArrow({ color }: { color: string }) {
  return (
    <View style={styles.arrow} importantForAccessibility="no" accessibilityElementsHidden>
      <View style={[styles.arrowStem, { backgroundColor: color }]} />
      <View style={[styles.arrowHead, { borderColor: color }]} />
    </View>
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
function ReportRow({ item, image }: { item: RecordSummary; image: { uri: string; headers?: Record<string, string> } | null }) {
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
    <View style={styles.slab}>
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
        onPress={() => router.push({ pathname: "/report/[id]", params: { id: item.id } })}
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
  arrow: { width: 16, height: 19, alignItems: "center" },
  arrowStem: { position: "absolute", top: 2.5, bottom: 0, width: 2.6, borderRadius: 1.3 },
  arrowHead: { position: "absolute", top: 1.6, width: 11, height: 11, borderTopWidth: 2.6, borderLeftWidth: 2.6, borderTopLeftRadius: 1.5, transform: [{ rotate: "45deg" }] },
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
