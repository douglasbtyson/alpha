import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useActiveChecks } from "../lib/activeChecks";
import { bannerFor } from "../lib/banner";
import { useColors } from "../lib/theme";

/**
 * A slim bar under the title bar while a scoop runs: "Getting the scoop · 0:45" over the stage it's on, the
 * latest line of its progress (up to two lines of it, like "Searched: “shark on the highway”").
 * Then the verdict for a minute once it's done. Tap to open the scoop. Screens that already show
 * the scoop's progress pass `viewing` so the bar doesn't repeat it.
 */
export function CheckBanner({ viewing }: { viewing: string | null }) {
  const c = useColors();
  const { jobs, dismissed, dismiss } = useActiveChecks();
  const [, setTick] = useState(0);
  const running = jobs.some((j) => j.status === "running");

  // Re-render every second while a scoop runs, so the timer counts up.
  useEffect(() => {
    if (!jobs.length) return;
    const t = setInterval(() => setTick((n) => n + 1), running ? 1000 : 5000);
    return () => clearInterval(t);
  }, [jobs.length, running]);

  const state = bannerFor(jobs, { now: Date.now(), dismissed, viewing });
  if (state.kind === "none") return null;

  const open = () => {
    const id = state.kind === "done" ? state.reportId : state.jobId;
    if (state.kind !== "running") dismiss(state.jobId);
    router.push({ pathname: "/report/[id]", params: { id } });
  };
  const tone = state.kind === "done" ? c.tone[state.tone] : state.kind === "failed" ? c.tone.bad : c.accent;
  const title =
    state.kind === "running"
      ? `Getting the scoop · ${state.elapsed}${state.others ? ` · ${state.others + 1} scoops running` : ""}`
      : state.kind === "done"
        ? state.title
        : "The scoop didn't finish";
  const detail = state.kind === "running" ? (state.step ?? "Starting…") : state.kind === "done" ? state.headline : state.message;

  return (
    <View style={[styles.wrap, { backgroundColor: c.bg }]}>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${detail}. Open the scoop.`}
        accessibilityLiveRegion="polite"
        style={({ pressed }) => [styles.bar, { backgroundColor: c.surface, borderColor: c.border, borderLeftColor: tone, opacity: pressed ? 0.85 : 1 }]}
      >
        {state.kind === "running" ? (
          <ActivityIndicator color={c.accent} />
        ) : (
          <View style={[styles.dot, { backgroundColor: tone }]}>
            <Text style={styles.dotText}>{state.kind === "done" ? "✓" : "!"}</Text>
          </View>
        )}
        <View style={styles.text}>
          <Text style={[styles.title, { color: c.text }]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={[styles.detail, { color: c.text2 }]} numberOfLines={state.kind === "running" ? 2 : 1}>
            {detail}
          </Text>
        </View>
        {state.kind === "running" ? (
          <Text style={[styles.open, { color: c.accent }]}>View</Text>
        ) : (
          <Pressable onPress={() => dismiss(state.jobId)} accessibilityRole="button" accessibilityLabel="Dismiss" hitSlop={12} style={styles.close}>
            <Text style={{ color: c.text3, fontSize: 20, lineHeight: 22 }}>{"×"}</Text>
          </Pressable>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 12, paddingTop: 8 },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: 4,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  dot: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  dotText: { color: "#fff", fontWeight: "800", fontSize: 14 },
  text: { flex: 1, gap: 1 },
  title: { fontSize: 15, fontWeight: "700" },
  detail: { fontSize: 13 },
  open: { fontSize: 15, fontWeight: "600" },
  close: { width: 28, height: 28, alignItems: "center", justifyContent: "center" },
});
