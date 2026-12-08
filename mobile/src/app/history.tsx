import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Body, Button } from "../components/ui";
import { CONTENT_TYPES, OVERALL, auditTime, label, scoreText, scoreTone } from "../lib/labels";
import { useActiveChecks } from "../lib/activeChecks";
import { useSettings } from "../lib/settings";
import { auditTitle } from "../lib/title";
import { scoopKind } from "../lib/tree";
import { useColors } from "../lib/theme";
import type { RecordSummary } from "../lib/types";
import { usePickCheck } from "../lib/usePickCheck";

/** Every scoop on the server, newest first. Tap one to open it in 3D. */
export default function History() {
  const c = useColors();
  const { server, client } = useSettings();
  const { jobs: activeJobs } = useActiveChecks();
  const { pick, busy } = usePickCheck();
  const [reports, setReports] = useState<RecordSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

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
          title="New Scoop"
          accessibilityHint="Pick a screenshot or photo to scoop"
          busy={busy}
          onPress={async () => {
            const id = await pick();
            if (id) router.push({ pathname: "/report/[id]", params: { id } });
          }}
        />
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
      data={reports ?? []}
      keyExtractor={(r) => r.id}
      ListHeaderComponent={header}
      contentContainerStyle={styles.list}
      refreshControl={server ? <RefreshControl refreshing={refreshing} onRefresh={refresh} /> : undefined}
      ListEmptyComponent={server && reports ? <Body muted>No scoops yet.</Body> : undefined}
      renderItem={({ item }) => <ReportRow item={item} image={item.thumbnail_url && client ? client.image(item.thumbnail_url) : item.thumbnail ? { uri: item.thumbnail } : null} />}
      initialNumToRender={8}
      windowSize={5}
    />
  );
}

function ReportRow({ item, image }: { item: RecordSummary; image: { uri: string; headers?: Record<string, string> } | null }) {
  const c = useColors();
  const tone = scoreTone(item.trust_score, item.rating);
  const [ratingLabel] = label(OVERALL, item.rating);
  const kind = [CONTENT_TYPES[item.content_type], item.platform].filter(Boolean).join(" · ");
  // The scoop's own title ("Dallas Airport iPad Theft"), never the verdict words ("Recycled hoax: …").
  const title = auditTitle(item);
  // Product scoops are light purple, post scoops light blue (the owner asked for this in December 2026).
  const what = scoopKind(item);
  const tint = what === "nothing" ? null : c.kind[what];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${what === "products" ? "Product scoop" : what === "posts" ? "Post scoop" : "Scoop"}, ${auditTime(item.created_at)}. ${title}. ${ratingLabel}${item.rating === "nothing_to_check" ? "" : `, trust score ${scoreText(item.trust_score, item.rating)}`}.`}
      onPress={() => router.push({ pathname: "/report/[id]", params: { id: item.id } })}
      style={({ pressed }) => [styles.row, { backgroundColor: tint?.bg ?? c.surface, borderColor: tint?.border ?? c.border, borderWidth: tint ? 1 : StyleSheet.hairlineWidth, opacity: pressed ? 0.85 : 1 }]}
    >
      {image ? <Image source={image} style={[styles.thumb, { backgroundColor: c.surface2 }]} /> : <View style={[styles.thumb, { backgroundColor: c.surface2 }]} />}
      <View style={styles.rowText}>
        <Text style={[styles.rowHeadline, { color: c.text }]} numberOfLines={1}>
          {title}
        </Text>
        {/* When it ran first, then the verdict, the kind of thing and where. */}
        <Text style={[styles.rowMeta, { color: c.text3 }]} numberOfLines={1}>
          {auditTime(item.created_at)} · <Text style={[styles.rowRating, { color: c.tone[tone] }]}>{ratingLabel}</Text>
          {[kind, item.disputed ? "Disputed" : ""]
            .filter(Boolean)
            .map((x) => ` · ${x}`)
            .join("")}
        </Text>
      </View>
      <View style={[styles.pill, { backgroundColor: c.toneSoft[tone] }]}>
        <Text style={[styles.pillText, { color: c.tone[tone] }]}>{scoreText(item.trust_score, item.rating)}</Text>
      </View>
    </Pressable>
  );
}

// Compact rows (about half the height they were): one line for the scoop's title, one for the verdict,
// kind and time, small margins.
const styles = StyleSheet.create({
  list: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 40, gap: 6 },
  head: { gap: 8, marginBottom: 4 },
  error: { fontSize: 15, marginTop: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  thumb: { width: 40, height: 40, borderRadius: 8 },
  rowText: { flex: 1, gap: 1 },
  rowHeadline: { fontSize: 15, fontWeight: "600", lineHeight: 19 },
  rowMeta: { fontSize: 12.5, lineHeight: 16 },
  rowRating: { fontWeight: "700" },
  pill: { minWidth: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", paddingHorizontal: 5 },
  pillText: { fontSize: 15, fontWeight: "800" },
});
