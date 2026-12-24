import { useState } from "react";
import { Pressable, Share, StyleSheet, Text, View } from "react-native";
import { mix, withAlpha } from "../../lib/glass";
import { openLink } from "../../lib/links";
import { storyText } from "../../lib/troolies/share";
import { asSentence, headlineOf, type Story } from "../../lib/troolies/types";
import { feel } from "./feel";
import { GOLD, LIE, LOST, MAX_TEXT, N, TROO, WON, girth } from "./look";
import { StoryPicture } from "./RealPicture";
import { Truths } from "./TrioRound";

/** What a story turned out to be, in a word: for its row and its card. */
export function verdictOf(s: Story): { text: string; color: string } {
  if (s.kind === "claim") return s.troo ? { text: "Troo", color: TROO } : { text: "Lie", color: LIE };
  if (s.kind === "warp") return { text: String(s.year), color: GOLD };
  return s.kind === "trio" ? { text: "Pop the Lie", color: N.hue.violet } : { text: "The Big One", color: N.hue.rose };
}

/** The true story in full, with the picture from the page that settles it, that page, and a way to pass it on. `bare`: without its punch line, which is already there. */
export function StoryBody({ story, bare }: { story: Story; bare?: boolean }) {
  const lie = story.kind === "trio" ? story.says.find((s) => s.lie)?.text : null;
  return (
    <View>
      {lie ? (
        <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.lie}>
          <Text style={{ color: LIE, fontWeight: "800" }}>The lie: </Text>
          {lie}
        </Text>
      ) : null}
      {bare ? null : (
        <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.punch}>
          {story.punch}
        </Text>
      )}
      <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.story, bare ? { marginTop: 0 } : null]}>
        {story.story}
      </Text>
      {story.kind === "trio" ? <Truths story={story} /> : null}
      <StoryPicture story={story} />
      <View style={styles.foot}>
        <Pressable onPress={() => openLink(story.source.url)} accessibilityRole="link" accessibilityHint="Opens the page" hitSlop={8} style={({ pressed }) => ({ flexShrink: 1, opacity: pressed ? 0.6 : 1 })}>
          <Text maxFontSizeMultiplier={MAX_TEXT} numberOfLines={1} style={styles.link}>
            {story.source.name} ›
          </Text>
        </Pressable>
        <Pressable onPress={() => void Share.share({ message: storyText(story) }).catch(() => {})} accessibilityRole="button" accessibilityLabel="Stump a friend with this one" hitSlop={8} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
          <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.tell}>
            Stump a friend
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

/** One story in a list: how it went, its picture and what it said. Tap it for the true story. `joke`: its punch line is there from the start, big. */
export function StoryRow({ story, ok, open: startsOpen = false, joke }: { story: Story; ok: boolean; open?: boolean; joke?: boolean }) {
  const [open, setOpen] = useState(startsOpen);
  const v = verdictOf(story);
  return (
    <View style={[styles.row, { borderColor: withAlpha(ok ? WON : LOST, open ? 0.9 : 0.5), backgroundColor: withAlpha(ok ? "#111a30" : mix("#0b1220", LOST, 0.12), 0.76) }]}>
      <Pressable
        onPress={() => {
          feel.tap();
          setOpen((o) => !o);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${asSentence(headlineOf(story))} ${v.text}. You ${ok ? "got it" : "missed it"}.`}
        style={({ pressed }) => [styles.head, { opacity: pressed ? 0.7 : 1 }]}
      >
        <Text allowFontScaling={false} style={[{ fontSize: 24 }, girth(story)]}>
          {story.emoji}
        </Text>
        <View style={{ flex: 1 }}>
          <Text maxFontSizeMultiplier={MAX_TEXT} numberOfLines={open ? undefined : 3} style={joke ? styles.small : styles.say}>
            {joke ? <Text style={{ color: v.color, fontWeight: "900" }}>{v.text}: </Text> : null}
            {headlineOf(story)}
          </Text>
          {joke ? (
            <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.punch, { marginTop: 3 }]}>
              {story.punch}
            </Text>
          ) : (
            <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.verdict, { color: v.color }]}>
              {v.text}
            </Text>
          )}
        </View>
        <Text allowFontScaling={false} style={{ color: ok ? WON : LOST, fontSize: 17, fontWeight: "900" }}>
          {ok ? "✓" : "✕"}
        </Text>
      </Pressable>
      {open ? (
        <View style={styles.body}>
          <StoryBody story={story} bare={joke} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { borderWidth: 1.2, borderRadius: 16, marginTop: 10, overflow: "hidden" },
  head: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 11 },
  say: { color: "#ffffff", fontSize: 16, lineHeight: 21, fontWeight: "700" },
  small: { color: N.text2, fontSize: 14.5, lineHeight: 19.5, fontWeight: "600" },
  verdict: { fontSize: 13.5, fontWeight: "700", marginTop: 2 },
  body: { paddingHorizontal: 14, paddingBottom: 14, paddingTop: 2 },
  lie: { color: N.text2, fontSize: 15, lineHeight: 20.5, marginBottom: 8 },
  punch: { color: "#ffffff", fontSize: 18.5, lineHeight: 24, fontWeight: "800" },
  story: { color: N.text, fontSize: 16, lineHeight: 23, marginTop: 5 },
  foot: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 11, columnGap: 14 },
  link: { color: N.link, fontSize: 15, fontWeight: "600" },
  tell: { color: mix(N.accent, "#ffffff", 0.45), fontSize: 15, fontWeight: "700" },
});
