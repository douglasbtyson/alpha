import { Image, StyleSheet, Text, View } from "react-native";
import { Badge, Body, Button, Card } from "./ui";
import { OVERALL, label, scoreText, scoreTone, timeAgo } from "../lib/labels";
import { scorePaint } from "../lib/scoreColor";
import { useColors } from "../lib/theme";
import type { MatchInfo } from "../lib/types";

const MATCH_WORDS: Record<string, string> = { image: "image", video: "video", url: "link", text: "text", story: "story" };

export function MatchView({ match, onOpen, onFresh, busy }: { match: MatchInfo; onOpen(): void; onFresh(): void; busy: boolean }) {
  const c = useColors();
  const tone = scoreTone(match.trust_score, match.rating);
  const on = match.matched_on.map((m) => MATCH_WORDS[m] ?? m).join(", ");
  return (
    <View style={styles.page}>
      <Card>
        <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
          {match.story ? "Same story as an earlier review" : "Reviewed before"}
        </Text>
        <Body muted style={{ marginTop: 4 }}>
          {match.story
            ? `This looks like the same story as ${match.story.checks} earlier review${match.story.checks === 1 ? "" : "s"}: ${match.story.reason}`
            : `troonooz already reviewed this ${on || "content"} ${timeAgo(match.created_at)}, so you get the answer instantly at no cost.`}
        </Body>
        <View style={[styles.matchRow, { backgroundColor: c.surface2 }]}>
          {match.thumbnail ? <Image source={{ uri: match.thumbnail }} style={styles.matchThumb} /> : null}
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[styles.draftHeadline, { color: c.text }]}>{match.headline}</Text>
            <Badge text={label(OVERALL, match.rating)[0]} tone={tone} />
          </View>
          <Text style={[styles.draftScore, { color: scorePaint(match.trust_score, match.rating, c).color }]}>{scoreText(match.trust_score, match.rating)}</Text>
        </View>
        <Button title="See that review" onPress={onOpen} />
        <Button title="Run a fresh review instead" kind="plain" onPress={onFresh} busy={busy} style={{ marginTop: 4 }} />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12 },
  title: { fontSize: 22, fontWeight: "800" },
  draftScore: { fontSize: 30, fontWeight: "800", fontVariant: ["tabular-nums"] },
  draftHeadline: { fontSize: 18, fontWeight: "700", lineHeight: 24 },
  matchRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 14, marginVertical: 14 },
  matchThumb: { width: 60, height: 60, borderRadius: 10 },
});
