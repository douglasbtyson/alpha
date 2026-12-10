import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BriefView } from "./CheckTree";
import { ScoopCard } from "./ScoopCard";
import { finishedHead } from "./scoopParts";
import { Tree3D, type Kid3D } from "./Tree3D";
import { keptLayout, keptRecord, onRecord } from "../lib/scoopCache";
import { useColors } from "../lib/theme";
import { summaryOf } from "../lib/travel";
import { buildTree } from "../lib/tree";
import type { AnalysisRecord } from "../lib/types";

const nothing = () => {};

/**
 * A scoop's screen as My HQ draws it while the view moves between them (lib/travel.ts): the scoop
 * itself once it has been fetched (`ScoopFace`), else a card with what My HQ's row knows (`ScoopCard`),
 * which turns into the scoop if it arrives on the way. Scrolled `scroll` points, as the scoop's page is.
 */
export function ScoopStandIn({ id, width, scroll }: { id: string | null; width: number; scroll: number }) {
  const record = useSyncExternalStore(onRecord, () => keptRecord(id));
  // There from the start: drawn at once. Arriving on the way: fading in over the card.
  const [first] = useState(record);
  const fade = useRef(new Animated.Value(record ? 1 : 0)).current;
  const [cardGone, setCardGone] = useState(Boolean(record));
  useEffect(() => {
    if (!record || record === first) return;
    Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start(({ finished }) => {
      if (finished) setCardGone(true);
    });
  }, [record, first, fade]);
  return (
    <>
      {cardGone ? null : (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>
          <ScoopCard summary={summaryOf(id)} width={width} />
        </Animated.View>
      )}
      {record ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
          <ScoopFace record={record} width={width} scroll={scroll} />
        </Animated.View>
      ) : null}
    </>
  );
}

/**
 * A finished scoop's screen drawn still, exactly as its own screen shows it at rest (the same 3D
 * screen, briefing and children, laid out as it was measured there), with nothing to tap, and
 * Feedback / Input at the bottom. The arm's own collar marks where it joins, so it has no stub.
 */
export function ScoopFace({ record, width, scroll }: { record: AnalysisRecord; width: number; scroll: number }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const tree = useMemo(() => buildTree(record), [record]);
  const head = useMemo(() => finishedHead(record, tree, c), [record, tree, c]);
  const kids: Kid3D[] = useMemo(() => tree.kids.map((k) => ({ id: k.id, title: k.title, color: k.id === "ask" ? c.hue.violet : c.hue.sky })), [tree, c]);
  const inside = useMemo(() => <BriefView brief={tree.brief} onOpenUrl={nothing} reduceMotion />, [tree]);
  const [layout] = useState(() => keptLayout(record.id));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={[styles.stage, { top: -scroll, width }]}>
        <Tree3D head={head} branches={[]} selected={null} onSelect={nothing} reduceMotion width={width} inside={inside} kids={kids} steerable={false} initialLayout={layout} />
      </View>
      <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <View style={styles.dispute}>
          {record.disputed ? (
            <Text style={[styles.disputeNote, { color: c.text }]}>Thanks for your feedback. This result is marked as disputed and won't be reused.</Text>
          ) : (
            <Text style={[styles.disputeLink, { color: c.accent }]}>Feedback / Input</Text>
          )}
        </View>
      </View>
    </View>
  );
}

// As the scoop's own page lays them out (CheckTree, and Feedback / Input in CheckView).
const styles = StyleSheet.create({
  stage: { position: "absolute", left: 0 },
  foot: { position: "absolute", left: 0, right: 0, bottom: 0, alignItems: "center", paddingTop: 6, paddingHorizontal: 12 },
  dispute: { opacity: 0.5, alignItems: "center" },
  disputeLink: { fontSize: 15, fontWeight: "700", paddingVertical: 4 },
  disputeNote: { fontSize: 13, textAlign: "center" },
});
