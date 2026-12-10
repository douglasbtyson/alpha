import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Body, Button } from "../components/ui";
import { OVERALL, auditTime, label, rowTime, scoreText } from "../lib/labels";
import { scorePaint } from "../lib/scoreColor";
import { useActiveChecks } from "../lib/activeChecks";
import { withAlpha } from "../lib/glass";
import { keepFilter, keptFilter, passes, type ScoopFilter } from "../lib/scoopFilter";
import { useSettings } from "../lib/settings";
import { auditTitle } from "../lib/title";
import { scoopKind } from "../lib/tree";
import { useColors } from "../lib/theme";
import type { RecordSummary } from "../lib/types";
import { usePickCheck } from "../lib/usePickCheck";

/**
 * Home (called My Scoops until the owner renamed it in December 2026): every scoop on the server,
 * newest first, under the Upload Scoop button and its filters. Tap one to open it in 3D.
 */
export default function History() {
  const c = useColors();
  const { server, client } = useSettings();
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
  const shown = useMemo(() => (reports ?? []).filter((r) => passes(r, filter)), [reports, filter]);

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
        <Button
          title="Upload Scoop"
          accessibilityHint="Pick a screenshot or photo to scoop"
          busy={busy}
          // Its background at 70% (the owner asked for this in December 2026); the words stay solid.
          style={{ backgroundColor: withAlpha(c.accent, 0.7) }}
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
      {error ? (
        <Text style={[styles.error, { color: c.tone.bad }]} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );

  return (
    <FlatList
      data={shown}
      keyExtractor={(r) => r.id}
      ListHeaderComponent={header}
      contentContainerStyle={styles.list}
      refreshControl={server ? <RefreshControl refreshing={refreshing} onRefresh={refresh} /> : undefined}
      ListEmptyComponent={server && reports ? <Body muted>{reports.length ? "No scoops match these filters." : "No scoops yet."}</Body> : undefined}
      renderItem={({ item }) => <ReportRow item={item} image={item.thumbnail_url && client ? client.image(item.thumbnail_url) : item.thumbnail ? { uri: item.thumbnail } : null} />}
      initialNumToRender={8}
      windowSize={5}
    />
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
 * ran ("12/09 5:34pm"), the scoop's title, and its score. VoiceOver also reads the verdict.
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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${what === "products" ? "Product scoop" : what === "posts" ? "Post scoop" : "Scoop"}, ${auditTime(item.created_at)}. ${title}. ${ratingLabel}${item.rating === "nothing_to_check" ? "" : `, trust score ${scoreText(item.trust_score, item.rating)}`}${item.disputed ? ", disputed" : ""}.`}
      onPress={() => router.push({ pathname: "/report/[id]", params: { id: item.id } })}
      style={({ pressed }) => [styles.row, { backgroundColor: tint?.bg ?? c.surface, borderColor: tint?.border ?? c.border, borderWidth: tint ? 1 : StyleSheet.hairlineWidth, opacity: pressed ? 0.85 : 1 }]}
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
  );
}

// One-line rows (the owner asked for these in December 2026): a small picture, when it ran, the
// title, and the score, with small margins.
const styles = StyleSheet.create({
  list: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 40, gap: 5 },
  head: { gap: 8, marginBottom: 4 },
  filters: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4, paddingVertical: 2 },
  filter: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 32 },
  box: { width: 20, height: 20, borderRadius: 5, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  tick: { fontSize: 13, lineHeight: 15, fontWeight: "800" },
  filterText: { fontSize: 15, fontWeight: "600" },
  error: { fontSize: 15, marginTop: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 4, paddingLeft: 5, paddingRight: 6, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth },
  thumb: { width: 28, height: 28, borderRadius: 6 },
  rowLine: { flex: 1, lineHeight: 19 },
  rowTime: { fontSize: 13, fontWeight: "500", fontVariant: ["tabular-nums"] },
  rowHeadline: { fontSize: 15, fontWeight: "600" },
  pill: { minWidth: 34, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  pillText: { fontSize: 14, fontWeight: "800" },
});
