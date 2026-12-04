import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Badge, Body, Button } from "../components/ui";
import { CONTENT_TYPES, OVERALL, label, scoreText, scoreTone, timeAgo } from "../lib/labels";
import { useActiveChecks } from "../lib/activeChecks";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";
import type { RecordSummary } from "../lib/types";
import { usePickCheck } from "../lib/usePickCheck";

/** Every audit on the server, newest first. Tap one to open it in 3D. */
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

  // When an audit finishes (however it was started), show it here.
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
          title="Audit a screenshot or photo"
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
      ListEmptyComponent={server && reports ? <Body muted>No audits yet.</Body> : undefined}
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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.headline}. ${ratingLabel}${item.rating === "nothing_to_check" ? "" : `, trust score ${item.trust_score}`}. ${timeAgo(item.created_at)}`}
      onPress={() => router.push({ pathname: "/report/[id]", params: { id: item.id } })}
      style={({ pressed }) => [styles.row, { backgroundColor: c.surface, borderColor: c.border, opacity: pressed ? 0.85 : 1 }]}
    >
      {image ? <Image source={image} style={[styles.thumb, { backgroundColor: c.surface2 }]} /> : <View style={[styles.thumb, { backgroundColor: c.surface2 }]} />}
      <View style={styles.rowText}>
        <Text style={[styles.rowHeadline, { color: c.text }]} numberOfLines={2}>
          {item.headline}
        </Text>
        <Text style={[styles.rowMeta, { color: c.text3 }]} numberOfLines={1}>
          {[kind, timeAgo(item.created_at), item.disputed ? "Disputed" : ""].filter(Boolean).join(" · ")}
        </Text>
        <Badge text={ratingLabel} tone={tone} />
      </View>
      <View style={[styles.pill, { backgroundColor: c.toneSoft[tone] }]}>
        <Text style={[styles.pillText, { color: c.tone[tone] }]}>{scoreText(item.trust_score, item.rating)}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, paddingBottom: 40, gap: 10 },
  head: { gap: 8, marginBottom: 6 },
  error: { fontSize: 15, marginTop: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  thumb: { width: 56, height: 56, borderRadius: 10 },
  rowText: { flex: 1, gap: 4 },
  rowHeadline: { fontSize: 16, fontWeight: "600" },
  rowMeta: { fontSize: 13 },
  pill: { minWidth: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  pillText: { fontSize: 17, fontWeight: "800" },
});
