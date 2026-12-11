import { useMemo, useState, useSyncExternalStore } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { rowImage } from "./HqList";
import { finishedHead, summaryHead } from "./scoopParts";
import { Tree3D, headOnly } from "./Tree3D";
import { keptLayout, keptRecord, onRecord } from "../lib/scoopCache";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";
import { summaryOf } from "../lib/travel";
import { buildTree } from "../lib/tree";

const nothing = () => {};

/**
 * A scoop's screen as My HQ draws it while the view moves to it (lib/travel.ts): just its headline,
 * its briefing folded away and its children hidden, exactly as the scoop's own screen shows it while
 * moving (its picture, title, verdict and score on its glass screen), and Feedback / Input at the
 * bottom once the scoop has loaded. From the scoop itself once it has been fetched (tapping its row
 * starts fetching it), else from what My HQ's row knows. The arm draws its own end, where it joins.
 */
export function ScoopHeadline({ id, width }: { id: string | null; width: number }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { client } = useSettings();
  const record = useSyncExternalStore(onRecord, () => keptRecord(id));
  const summary = summaryOf(id);
  const head = useMemo(
    () => (record ? finishedHead(record, buildTree(record), c) : summaryHead(summary, summary ? rowImage(summary, client) : null, c)),
    [record, summary, client, c],
  );
  // Its title as it was measured on its own screen, so it's right from its first frame.
  const [layout] = useState(() => headOnly(keptLayout(id)));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={[styles.stage, { width }]}>
        <Tree3D head={head} branches={[]} selected={null} onSelect={nothing} reduceMotion width={width} inside={null} kids={[]} steerable={false} collapsed="now" initialLayout={layout} />
      </View>
      {record ? (
        <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <View style={styles.dispute}>
            {record.disputed ? (
              <Text style={[styles.disputeNote, { color: c.text }]}>Thanks for your feedback. This result is marked as disputed and won't be reused.</Text>
            ) : (
              <Text style={[styles.disputeLink, { color: c.accent }]}>Feedback / Input</Text>
            )}
          </View>
        </View>
      ) : null}
    </View>
  );
}

// As the scoop's own page lays them out (CheckTree, and Feedback / Input in CheckView).
const styles = StyleSheet.create({
  stage: { position: "absolute", left: 0, top: 0 },
  foot: { position: "absolute", left: 0, right: 0, bottom: 0, alignItems: "center", paddingTop: 6, paddingHorizontal: 12 },
  dispute: { opacity: 0.5, alignItems: "center" },
  disputeLink: { fontSize: 15, fontWeight: "700", paddingVertical: 4 },
  disputeNote: { fontSize: 13, textAlign: "center" },
});
