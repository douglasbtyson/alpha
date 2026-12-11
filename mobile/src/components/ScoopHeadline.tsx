import { useMemo, useState, useSyncExternalStore } from "react";
import { StyleSheet, View } from "react-native";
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
 * its briefing, children and Feedback / Input folded away, exactly as the scoop's own screen shows it
 * while moving (its picture, title, verdict and score on its glass screen, with nothing around it).
 * From the scoop itself once it has been fetched (tapping its row starts fetching it), else from what
 * My HQ's row knows. The arm draws its own end, where it joins.
 */
export function ScoopHeadline({ id, width }: { id: string | null; width: number }) {
  const c = useColors();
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
    </View>
  );
}

// As the scoop's own page lays it out (CheckTree).
const styles = StyleSheet.create({
  stage: { position: "absolute", left: 0, top: 0 },
});
