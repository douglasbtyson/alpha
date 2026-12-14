import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { BriefView } from "./CheckTree";
import { StarField } from "./StarField";
import { Tree3D } from "./Tree3D";
import { finishedHead, portraitOf, runningParts, useNow } from "./scoopParts";
import { useActiveChecks } from "../lib/activeChecks";
import { markViewed } from "../lib/marksStore";
import type { Client } from "../lib/api";
import { withAlpha } from "../lib/glass";
import { openLink } from "../lib/links";
import { useSettings } from "../lib/settings";
import { createSky } from "../lib/stars";
import { useColors } from "../lib/theme";
import { buildTree } from "../lib/tree";
import { useCheck, type CheckState } from "../lib/useCheck";

const openReport = (id: string) => router.push({ pathname: "/report/[id]", params: { id } });
const noBranch = () => {};

/**
 * Several reviews running at once, together on one page, each on its own 3D glass screen, one under
 * another in the same starry sky (the owner asked for this in December 2026). The page's own review
 * is first (`own`, whose state the page already follows), then the others, newest first. Each grows
 * as its report is written, with the three spheres at its bottom while it loads, and shows its
 * finished briefing once it's done; tap a finished one's title to open it in full, with Ask AI and
 * Similar Products or Trending Posts. They don't turn when dragged, so the page scrolls freely.
 */
export function ScoopStack({ ids, client, own }: { ids: readonly string[]; client: Client | null; own: { id: string; state: CheckState } }) {
  const { reduceMotion } = useSettings();
  // The starry sky turns with the first screen.
  const sky = useMemo(createSky, []);
  return (
    <View style={styles.flex}>
      <StarField reduceMotion={reduceMotion} sky={sky} />
      <ScrollView style={styles.flex} contentContainerStyle={styles.content}>
        {ids.map((id, i) => (
          <StackedScoop key={id} id={id} client={client} state={id === own.id ? own.state : undefined} onTurn={i === 0 ? sky.set : undefined} />
        ))}
      </ScrollView>
    </View>
  );
}

/** One of the reviews on the page: its own glass screen, as it runs and once it's done. */
function StackedScoop({ id, client, state: given, onTurn }: { id: string; client: Client | null; state?: CheckState; onTurn?(turn: number, tip: number): void }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const { reduceMotion } = useSettings();
  // The page's own review is already followed; the others follow themselves.
  const followed = useCheck(client, given ? undefined : id);
  const state = given ?? followed.state;
  // Its end seen here, the status banner doesn't announce it again on other screens.
  const { dismiss } = useActiveChecks();
  const ended = state.phase === "done" || state.phase === "matched" || state.phase === "error";
  // Opened, a new review's row on HQ stops glowing (lib/marks.ts).
  const openedId = state.phase === "done" ? state.record.id : null;
  useFocusEffect(
    useCallback(() => {
      if (ended) dismiss(id);
      if (openedId) {
        markViewed(openedId);
        markViewed(id);
      }
    }, [ended, id, dismiss, openedId]),
  );
  const now = useNow(state.phase === "running");
  const record = state.phase === "done" ? state.record : null;
  const tree = useMemo(() => (record ? buildTree(record) : null), [record]);

  if (state.phase === "running" || (record && tree)) {
    const parts = state.phase === "running" ? runningParts(state, now, c) : { head: finishedHead(record!, tree!, c, undefined, portraitOf(record, client)), brief: tree!.brief };
    return (
      <Tree3D
        head={parts.head}
        branches={[]}
        selected={null}
        onSelect={noBranch}
        reduceMotion={reduceMotion}
        width={width}
        inside={<BriefView brief={parts.brief} onOpenUrl={openLink} reduceMotion={reduceMotion} />}
        steerable={false}
        onHead={record ? () => openReport(record.id) : undefined}
        onTurn={onTurn}
      />
    );
  }

  // Waiting for the server, reviewed before, or stopped: a small glass card in its place.
  const glass = { backgroundColor: withAlpha(c.surface, 0.72), borderColor: c.border };
  if (state.phase === "loading") {
    return (
      <View style={[styles.card, glass, styles.center]}>
        <ActivityIndicator color={c.accent} />
      </View>
    );
  }
  if (state.phase === "matched") {
    return (
      <Pressable
        onPress={() => openReport(state.match.id)}
        style={({ pressed }) => [styles.card, glass, pressed ? styles.pressed : null]}
        accessibilityRole="button"
        accessibilityHint="Opens the earlier review"
      >
        <Text style={[styles.cardTitle, { color: c.text }]}>Reviewed before</Text>
        <Text style={[styles.cardText, { color: c.text2 }]} numberOfLines={2}>
          {state.match.headline}
        </Text>
      </Pressable>
    );
  }
  if (state.phase === "error") {
    return (
      <View style={[styles.card, glass]}>
        <Text style={[styles.cardTitle, { color: c.text }]}>{state.code === "not_found" ? "Review not found" : "The review didn't finish"}</Text>
        <Text style={[styles.cardText, { color: c.text2 }]}>{state.message}</Text>
      </View>
    );
  }
  return null;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // Room between the screens, and at the bottom for the arrows.
  content: { paddingBottom: 72, gap: 6 },
  center: { alignItems: "center", justifyContent: "center", minHeight: 90 },
  card: { marginHorizontal: 14, marginTop: 14, padding: 14, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, gap: 4 },
  cardTitle: { fontSize: 17, fontWeight: "800" },
  cardText: { fontSize: 14.5, lineHeight: 20 },
  pressed: { opacity: 0.7 },
});
