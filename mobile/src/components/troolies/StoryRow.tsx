import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions, type HostInstance, type StyleProp, type ViewStyle } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { openLink } from "../../lib/links";
import { told } from "../../lib/troolies/ballpark";
import { shownAs } from "../../lib/troolies/deck";
import { bent, fibIn } from "../../lib/troolies/fib";
import { COLUMN, LINKS, footOf } from "../../lib/troolies/layout";
import { commas, unstranded } from "../../lib/troolies/quotes";
import { asSentence, headlineOf, type Story, type Trio } from "../../lib/troolies/types";
import { feel } from "./feel";
import { GOLD, KIND_COLOR, LIE, LOST, MAX_TEXT, N, TROO, WON, ball, burnt, girth, numerals, sciFi, useGrown } from "./look";
import { StoryPicture } from "./RealPicture";
import { Stump } from "./Stump";
import { Truths } from "./TrioRound";

/** What lies beside a story in a list, at most: the page's two sides and its row's own (points). */
const SIDES = 79;

/** What a story turned out to be, in a word: for its row and its card. */
export function verdictOf(s: Story): { text: string; color: string } {
  if (s.kind === "claim") return s.troo ? { text: "Troo", color: TROO } : { text: "Lie", color: LIE };
  if (s.kind === "fib") return { text: "Fix the Fib", color: KIND_COLOR.fib };
  if (s.kind === "bend") return { text: "Your Turn to Lie", color: KIND_COLOR.bend };
  // (What it says is a rumor, and it would read as the truth.)
  if (s.kind === "fishy") return { text: "Smells Fishy: a lie", color: KIND_COLOR.fishy };
  if (s.kind === "tale") return { text: "Tall Tale", color: KIND_COLOR.tale };
  if (s.kind === "twisted") return { text: "Twisted", color: KIND_COLOR.twisted };
  if (s.kind === "eggs") return { text: `${s.first.year} beat ${s.then.year}`, color: GOLD };
  if (s.kind === "warp") return { text: String(s.year), color: GOLD };
  if (s.kind === "guess") return { text: told(s), color: GOLD };
  return s.kind === "trio" ? { text: "Pop the Lie", color: N.hue.violet } : { text: "The Big One", color: N.hue.rose };
}

/** A Pop the Lie's lie: as it's said there, or `alone`, with the name of what it's about, where the title isn't over it. */
const lieIn = (s: Trio, alone: boolean) => {
  const lie = s.says.find((x) => x.lie);
  return (alone && lie?.alone) || lie?.text;
};

/** The true story in full, with the picture from the page that settles it, that page, and a way to pass it on. `bare`: without its punch line, which is already there. (One told the other way around starts with how it goes. And one of a Pop the Lie's statements has all of that story, whose page it is: the joke it had was its own.) */
export function StoryBody({ story: s, bare: joked }: { story: Story; bare?: boolean }) {
  const said = s.kind === "claim" ? s.said : undefined;
  const bare = joked && !said;
  const story = said ? said.of : s.kind === "claim" ? shownAs(s) : s;
  const first = story !== s && story.kind === "claim" ? story : undefined;
  const lie = story.kind === "trio" && !story.says[said?.at ?? -1]?.lie ? lieIn(story, Boolean(said)) : null;
  const fib = story.kind === "fib" ? fibIn(story.parts).said : null;
  const tall = story.kind === "tale" ? story.bent.map((i) => bent(story.lines[i]!.parts)) : [];
  // (A Chicken or Egg has a page for each of its two years, unless one page tells both.)
  const pages = story.kind === "eggs" && story.first.source.url !== story.then.source.url ? [story.first, story.then].map((t) => ({ ...t.source, name: `${t.year}: ${t.source.name}` })) : [story.source];
  const grown = useGrown();
  const foot = footOf(pages.map((p) => p.name), Math.min(COLUMN, useWindowDimensions().width) - SIDES, styles.link.fontSize, grown, { letters: styles.tell.fontSize * grown, around: 0 });
  const over = first ? { color: first.troo ? TROO : LIE, is: first.troo ? "Troo: " : "Lie: ", text: first.say } : lie ? { color: LIE, is: "The lie: ", text: lie } : fib ? { color: LIE, is: "The fib: ", text: fib } : tall.length ? { color: LIE, is: tall.length > 1 ? "The lies: " : "The lie: ", text: tall.join(" ") } : null;
  return (
    <View>
      {over ? (
        <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.lie}>
          <Text style={{ color: over.color, fontWeight: "800" }}>{over.is}</Text>
          {over.text}
        </Text>
      ) : null}
      {bare ? null : (
        <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.punch}>
          {unstranded(story.punch)}
        </Text>
      )}
      <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.story, bare ? { marginTop: 0 } : null]}>
        {story.story}
      </Text>
      {story.kind === "trio" ? <Truths story={story} /> : null}
      <StoryPicture story={story} />
      <View style={[styles.foot, foot.stacked ? styles.stacked : null]}>
        <View style={{ flexShrink: 1, gap: 9 }}>
          {pages.map((page) => (
            <Pressable key={page.url} onPress={() => openLink(page.url)} accessibilityRole="link" accessibilityHint="Opens the page" hitSlop={pages.length > 1 ? { top: 4, bottom: 4, left: 8, right: 8 } : 8} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
              <Text maxFontSizeMultiplier={MAX_TEXT} numberOfLines={2} style={[styles.link, { fontSize: foot.size }]}>
                {page.name}
                {"\u00a0›"}
              </Text>
            </Pressable>
          ))}
        </View>
        <Stump key={story.id} story={story} word={styles.tell} max={MAX_TEXT} />
      </View>
    </View>
  );
}

/** The small mark on the picture of a story that got you: violet, with a ✕. */
export function GotYou({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" style={[styles.got, style]}>
      <Text allowFontScaling={false} style={styles.gotMark}>
        ✕
      </Text>
    </View>
  );
}

/** In a Face-Off: which side got a story's light, by its color and its name; or nobody did. */
export type Lit = { color: string; name: string } | null;

/** One story in a list: how it went (`ok`; null when it was only told at the table), its picture and what it said. Tap it for the true story. `joke`: its punch line is there from the start, big. `light`: whose it was, in place of how it went. `points`: what it paid, in place of a ✓: next to a story that's a lie, that would read as "true". `onOpen`: it was tapped open, and this is the row. */
export function StoryRow({ story, ok, open: startsOpen = false, joke, light, points, onOpen }: { story: Story; ok: boolean | null; open?: boolean; joke?: boolean; light?: Lit; points?: number; onOpen?(row: HostInstance | null): void }) {
  const [open, setOpen] = useState(startsOpen);
  const row = useRef<HostInstance>(null);
  const v = verdictOf(story);
  const loaded = useSciFi();
  // How many letters of its punch line fit beside the picture and the mark: its last two words are only held together when they do.
  const grown = useGrown();
  const beside = Math.min(COLUMN, useWindowDimensions().width) - 146;
  const held = Math.min(15, Math.floor(beside / (18.5 * 0.6 * grown)));
  const color = light !== undefined ? (light?.color ?? N.text3) : ok === null ? N.hue.sky : ok ? WON : LOST;
  return (
    <View ref={row} style={[styles.row, { borderColor: withAlpha(color, open ? 0.9 : 0.5), backgroundColor: withAlpha(ok === false ? mix("#0b1220", LOST, 0.12) : "#111a30", 0.76) }]}>
      <Pressable
        onPress={() => {
          feel.tap();
          setOpen(!open);
          if (!open) onOpen?.(row.current);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${asSentence(headlineOf(story))} ${v.text}. ${light !== undefined ? (light ? `${light.name}’s light` : "Nobody’s light") : ok === null ? "Told at the table" : ok ? "You got it" : "You missed it"}.${points ? ` ${commas(points)} points.` : ""}`}
        style={({ pressed }) => [styles.head, { opacity: pressed ? 0.7 : 1 }]}
      >
        <View>
          <Text allowFontScaling={false} style={[{ fontSize: 24 }, girth(story)]}>
            {story.emoji}
          </Text>
          {ok === false ? <GotYou style={{ right: -6, top: -4 }} /> : null}
        </View>
        <View style={{ flex: 1 }}>
          <Text maxFontSizeMultiplier={MAX_TEXT} numberOfLines={open ? undefined : joke ? 5 : 3} style={joke ? styles.small : styles.say}>
            {joke ? <Text style={{ color: v.color, fontWeight: "900" }}>{v.text}: </Text> : null}
            {unstranded(headlineOf(story))}
          </Text>
          {joke ? (
            <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.punch, { marginTop: 3 }]}>
              {unstranded(story.punch, held)}
            </Text>
          ) : (
            <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.verdict, { color: v.color }]}>
              {v.text}
            </Text>
          )}
        </View>
        {light !== undefined ? <View style={light ? ball(color, 16) : burnt(color, 16)} /> : null}
        {points !== undefined ? (
          points > 0 ? <Text allowFontScaling={false} style={[sciFi(loaded, 0.4), { color: ok ? GOLD : N.text2, fontSize: 13.5 }]}>{`+${numerals(points, loaded)}`}</Text> : null
        ) : ok ? (
          <Text allowFontScaling={false} style={{ color, fontSize: 17, fontWeight: "900" }}>
            ✓
          </Text>
        ) : null}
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
  got: { position: "absolute", width: 16, height: 16, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: LOST },
  gotMark: { color: "#1a1030", fontSize: 9.5, lineHeight: 13, fontWeight: "900" },
  body: { paddingHorizontal: 14, paddingBottom: 14, paddingTop: 2 },
  lie: { color: N.text2, fontSize: 15, lineHeight: 20.5, marginBottom: 8 },
  punch: { color: "#ffffff", fontSize: 18.5, lineHeight: 24, fontWeight: "800" },
  story: { color: N.text, fontSize: 16, lineHeight: 23, marginTop: 5 },
  foot: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 11, columnGap: LINKS.gap },
  stacked: { flexDirection: "column", alignItems: "flex-start", rowGap: 12 },
  link: { color: N.link, fontSize: 15, fontWeight: "600" },
  tell: { color: mix(N.accent, "#ffffff", 0.45), fontSize: 15, fontWeight: "700" },
});
