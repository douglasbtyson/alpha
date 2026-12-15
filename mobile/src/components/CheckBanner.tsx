import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LoadingOrbs } from "./Orbs";
import { goToMyScoops } from "./TopBar";
import { useActiveChecks } from "../lib/activeChecks";
import { bannerFor } from "../lib/banner";
import { scorePaint } from "../lib/scoreColor";
import { useColors } from "../lib/theme";

/**
 * A slim bar under the title bar while a review runs: "Getting the review · 0:45" over the stage it's on, the
 * latest line of its progress (up to two lines of it, like "Searched: “shark on the highway”").
 * As soon as the verdict's headline is written, it says so ("Likely scam store · 18" over the
 * headline) while the rest of the report is finished. Then the verdict for a minute once it's done. Tap to open the review. Screens that already show
 * the review's progress pass `viewing` so the bar doesn't repeat it.
 */
export function CheckBanner({ viewing }: { viewing: string | null }) {
  const c = useColors();
  const { jobs, dismissed, dismiss, together } = useActiveChecks();
  const [, setTick] = useState(0);
  const running = jobs.some((j) => j.status === "running");

  // Re-render every second while a review runs, so the timer counts up.
  useEffect(() => {
    if (!jobs.length) return;
    const t = setInterval(() => setTick((n) => n + 1), running ? 1000 : 5000);
    return () => clearInterval(t);
  }, [jobs.length, running]);

  const state = bannerFor(jobs, { now: Date.now(), dismissed, viewing, together });
  if (state.kind === "none") return null;

  const open = () => {
    // A review in progress shows on HQ (the owner asked for this in December 2026).
    if (state.kind === "running") return void goToMyScoops();
    const id = state.kind === "done" ? state.reportId : state.jobId;
    dismiss(state.jobId);
    router.push({ pathname: "/report/[id]", params: { id } });
  };
  const early = state.kind === "running" ? state.verdict : null;
  // The score's color (red, orange, yellow or green by the score as shown) once there is one.
  const tone =
    state.kind === "done"
      ? state.rating
        ? scorePaint(state.score, state.rating, c).color
        : c.tone.neutral
      : state.kind === "failed"
        ? c.tone.bad
        : early
          ? scorePaint(early.score, early.rating, c).color
          : c.accent;
  const title =
    state.kind === "running"
      ? early
        ? early.title
        : `Getting the review · ${state.elapsed}${state.others ? ` · ${state.others + 1} reviews running` : ""}`
      : state.kind === "done"
        ? state.title
        : "The review didn't finish";
  const detail = state.kind === "running" ? (early ? early.headline : (state.step ?? "Starting…")) : state.kind === "done" ? state.headline : state.message;
  // With the verdict out, the rest is still being written.
  const finishing = state.kind === "running" && early ? `Finishing the review · ${state.elapsed}${state.others ? ` · ${state.others + 1} reviews running` : ""}` : "";

  return (
    <View style={[styles.wrap, { backgroundColor: c.bg }]}>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${detail}.${finishing ? ` ${finishing}.` : ""} Open the review.`}
        accessibilityLiveRegion="polite"
        style={({ pressed }) => [styles.bar, { backgroundColor: c.surface, borderColor: c.border, borderLeftColor: tone, opacity: pressed ? 0.85 : 1 }]}
      >
        {state.kind === "running" ? (
          <LoadingOrbs color={early ? tone : undefined} />
        ) : (
          <View style={[styles.dot, { backgroundColor: tone }]}>
            <Text style={styles.dotText}>{state.kind === "done" ? "✓" : "!"}</Text>
          </View>
        )}
        <View style={styles.text}>
          <Text style={[styles.title, { color: c.text }]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={[styles.detail, { color: c.text2 }]} numberOfLines={state.kind === "running" && !early ? 2 : 1}>
            {detail}
          </Text>
          {finishing ? (
            <Text style={[styles.detail, { color: c.text3 }]} numberOfLines={1}>
              {finishing}
            </Text>
          ) : null}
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
