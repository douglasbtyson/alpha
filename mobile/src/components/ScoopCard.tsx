import { Image, StyleSheet, Text, View } from "react-native";
import { rowImage } from "./HqList";
import { glassLook, withAlpha } from "../lib/glass";
import { scoreText } from "../lib/labels";
import { scorePaint } from "../lib/scoreColor";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";
import { auditTitle } from "../lib/title";
import { TRAVEL } from "../lib/travel";
import type { RecordSummary } from "../lib/types";

/** The briefing's lines while it loads (each a share of the screen's width; 0: the room between parts). */
const LINES = [0.9, 0.84, 0.93, 0.66, 0, 0.34, 0.88, 0.79, 0.91, 0.58, 0, 0.3, 0.86, 0.72, 0.9, 0.62];

/**
 * A scoop's screen before its scoop has loaded, for the move to it from My HQ (lib/travel.ts): its
 * glass screen at the top of the page, as wide as the scoop's own, with what My HQ's row knows (the
 * picture, the title and the score, in the score's color) where the scoop's own title goes, and soft
 * lines where its briefing will be. Without a row (`summary` null), just the screen and its lines.
 */
export function ScoopCard({ summary, width }: { summary: RecordSummary | null; width: number }) {
  const c = useColors();
  const { client } = useSettings();
  const paint = summary ? scorePaint(summary.trust_score, summary.rating, c) : null;
  const look = glassLook(paint?.color ?? c.text3, c.glass);
  const image = summary ? rowImage(summary, client) : null;
  const line = withAlpha(c.text, c.isDark ? 0.13 : 0.1);
  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[
        styles.box,
        { left: TRAVEL.edge, width: width - 2 * TRAVEL.edge, backgroundColor: look.fill, backgroundImage: look.sheen, borderColor: look.border, boxShadow: look.shadow },
      ]}
    >
      <View style={styles.head}>
        {image ? <Image source={image} style={[styles.thumb, { backgroundColor: c.surface2 }]} /> : <View style={[styles.thumb, { backgroundColor: c.surface2 }]} />}
        <View style={styles.text}>
          {summary ? (
            <Text style={[styles.subject, { color: c.text }]} numberOfLines={3} maxFontSizeMultiplier={1.3}>
              {auditTitle(summary)}
            </Text>
          ) : (
            <View style={[styles.bar, styles.titleBar, { backgroundColor: line }]} />
          )}
          <View style={[styles.bar, { width: "58%", backgroundColor: paint ? withAlpha(paint.color, 0.35) : line }]} />
          <View style={[styles.bar, { width: "44%", backgroundColor: line }]} />
        </View>
        <View style={styles.scoreBox}>
          {summary && paint ? (
            <Text style={[styles.score, { color: paint.color, textShadowColor: withAlpha(paint.color, 0.5) }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {scoreText(summary.trust_score, summary.rating)}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={[styles.lines, { borderTopColor: look.border }]}>
        {LINES.map((w, i) => (w ? <View key={i} style={[styles.bar, { width: `${Math.round(w * 100)}%`, backgroundColor: line }]} /> : <View key={i} style={styles.space} />))}
      </View>
    </View>
  );
}

// As the scoop's own screen is laid out (Tree3D's SubjectBox), so the card turns into it smoothly.
const styles = StyleSheet.create({
  box: { position: "absolute", top: 14, borderRadius: 16, borderWidth: 1.5 },
  head: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10 },
  thumb: { width: 44, height: 44, borderRadius: 8 },
  text: { flex: 1, gap: 5 },
  subject: { fontSize: 16, fontWeight: "800", lineHeight: 21 },
  titleBar: { width: "80%", height: 16 },
  scoreBox: { minWidth: 46, alignItems: "center", justifyContent: "center" },
  score: { fontSize: 30, lineHeight: 36, fontWeight: "800", fontVariant: ["tabular-nums"], textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 10 },
  lines: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 13, paddingTop: 13, paddingBottom: 16, gap: 9 },
  bar: { height: 11, borderRadius: 5.5 },
  space: { height: 4 },
});
