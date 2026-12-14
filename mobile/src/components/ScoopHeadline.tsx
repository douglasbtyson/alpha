import { useMemo, useState, useSyncExternalStore } from "react";
import { StyleSheet, View } from "react-native";
import { rowImage } from "./HqList";
import { finishedHead, jobHead, portraitOf, summaryHead } from "./scoopParts";
import { Tree3D, headOnly, type Head3D } from "./Tree3D";
import { useActiveChecks } from "../lib/activeChecks";
import { runningTitle } from "../lib/banner";
import { keptHead, keptLayout, keptRecord, onRecord } from "../lib/scoopCache";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";
import { UNNAMED_TITLE } from "../lib/title";
import { summaryOf } from "../lib/travel";
import { buildTree } from "../lib/tree";

const nothing = () => {};

/**
 * A scoop's screen as My HQ draws it while the view moves to it (lib/travel.ts): just its headline,
 * its briefing, children and Feedback / Input folded away, exactly as the scoop's own screen shows it
 * while moving (its picture, title, verdict and score on its glass screen, with nothing around it).
 * From the scoop itself once it has been fetched (tapping its row starts fetching it); a scoop still
 * running as its own screen last drew it, or from the list of running scoops; else from what My HQ's
 * row knows. The arm draws its own end, where it joins.
 */
export function ScoopHeadline({ id, width }: { id: string | null; width: number }) {
  const head = useMovingHead(id)!;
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

/**
 * A scoop's headline as it shows while moving to it, before its screen has its own: from the scoop
 * once fetched; a scoop still running as its own screen last drew it, or from the list of running
 * scoops (with its title as soon as its report names it); else from what My HQ's row knows. Its
 * screen shows the same while it loads, so nothing changes when the screens change over. Not
 * `wanted`: null, with nothing worked out.
 */
export function useMovingHead(id: string | null, wanted = true): Head3D | null {
  const c = useColors();
  const { client } = useSettings();
  const record = useSyncExternalStore(onRecord, () => keptRecord(id));
  const summary = summaryOf(id);
  const { jobs } = useActiveChecks();
  const job = id && !record ? (jobs.find((j) => j.id === id && j.status === "running") ?? null) : null;
  return useMemo(() => {
    if (!wanted) return null;
    // A drawing that can't be made from what's known falls back to the next one: it never stops the move.
    try {
      if (record) return finishedHead(record, buildTree(record), c, undefined, portraitOf(record, client));
    } catch {
      // A scoop that can't be drawn: its headline from what My HQ knows instead.
    }
    if (job) {
      const head = keptHead<Head3D>(job.id) ?? jobHead(job, Date.now(), c);
      // Its title as soon as the report names it, even before its own screen has drawn it.
      const title = runningTitle(job);
      return title && head.subject === UNNAMED_TITLE ? { ...head, subject: title } : head;
    }
    return summaryHead(summary, summary ? rowImage(summary, client) : null, c);
  }, [wanted, record, job, summary, client, c]);
}

// As the scoop's own page lays it out (CheckTree).
const styles = StyleSheet.create({
  stage: { position: "absolute", left: 0, top: 0 },
});
