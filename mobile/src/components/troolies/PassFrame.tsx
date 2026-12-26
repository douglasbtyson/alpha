import { useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix } from "../../lib/glass";
import { bent } from "../../lib/troolies/fib";
import { capsSize, inTwo, lineSize, lineWidth, linesAt, type Layout } from "../../lib/troolies/layout";
import { fitted } from "../../lib/troolies/looks";
import { asTold, signed, tryIt, type Framed } from "../../lib/troolies/pass";
import { quoted, within } from "../../lib/troolies/quotes";
import type { Hat } from "../../lib/troolies/table";
import { feel } from "./feel";
import { Pane } from "./Glass";
import { LIE, N, TROO, sciFi, useGrown } from "./look";
import { useArrive } from "./motion";
import { Oo, upOf } from "./Oo";
import { Stump } from "./Stump";

const LEAD = 1.34;
const SIZES = [18, 17, 16, 15, 14, 13, 12];

/** How one of them is hung: the letters it's in, and what there's room for under it (points): who told it to whom, and a friend to try it on. */
interface Fit {
  size: number;
  told: number;
  friend: number;
  high: number;
  /** Who told it to whom, in lines this large. */
  caption: string;
  small: number;
}

/** The room there is for it: from where, and how high. */
interface Room {
  l: Layout;
  y: number;
  h: number;
}
const widthOf = (l: Layout) => l.cw - (l.small ? 40 : 52);
const padOf = (l: Layout) => (l.small ? 13 : 17);
const eyeOf = (l: Layout) => (l.small ? 26 : 32);
/** How high the line at its top is: a title's, or as much as its links take. (A line of text in a box that's a hair too short for it isn't cut on an iPhone: it's gone.) */
const headOf = (friend: number, grown: number) => (friend ? 20 : Math.ceil(21 * grown) + 1);
/** How far the one who told it sticks out over the frame. */
const above = (l: Layout) => eyeOf(l) * 0.62;
const roomIn = ({ l, h }: Room) => h - above(l) - 12;

/** The largest it can be and still have everything; or without who told it; or with the friend up next to the title. None: then it isn't hung. */
function hangs(at: Room, what: Framed, hats: readonly [Hat, Hat], grown: number): Fit | undefined {
  const { l } = at;
  const pad = padOf(l);
  const inner = (widthOf(l) - 2 * pad) / grown;
  const told = signed(what, hats);
  const small = Math.max(12, Math.min(l.small ? 13.5 : 14.5, lineSize(told.length > 46 ? told.slice(0, told.length / 2) : told, inner, 14.5, 12)));
  const caption = inTwo(told, inner, small);
  const text = quoted(bent(asTold(what.turn.story.parts, what.lie)));
  const word = Math.max(...text.split(" ").map(lineWidth));
  const under = 8 + caption.split("\n").length * small * LEAD * grown;
  const ways = [{ told: under, friend: 9 + 21 * grown }, { told: 0, friend: 9 + 21 * grown }, { told: 0, friend: 0 }];
  return ways.flatMap((way) => SIZES.map((size) => ({ ...way, size, caption, small, high: 2 * pad + headOf(way.friend, grown) + 6 + linesAt(text, inner, size) * size * LEAD * grown + way.told + way.friend }))).find((x) => x.high <= roomIn(at) && word * x.size <= inner);
}

/** What's hung up at the end of Pass the Lie, under the crown: the best lie of all, and behind it, one after another, every other one that fooled one of the two, or that was in anybody's own words. */
export function Frames({ all, ...at }: Room & { still: boolean; /** The best one first. */ all: readonly Framed[]; hats: readonly [Hat, Hat] }) {
  const [nth, setNth] = useState(0);
  const grown = useGrown(1.1);
  const hung = all.flatMap((what) => {
    const fit = hangs(at, what, at.hats, grown);
    return fit ? [{ what, fit }] : [];
  });
  if (!hung.length) return null;
  const next = hung.length > 1 ? `${((nth + 1) % hung.length) + 1} of ${hung.length}` : null;
  return <Frame key={nth} {...at} {...hung[nth % hung.length]!} first={!nth} next={next} onNext={() => setNth(nth + 1)} />;
}

/**
 * One of them, framed, with whoever told it sitting on the frame, and a friend to try it on; or a true
 * story that got burned. Where there's little room, the friend and the next one go up in place of the
 * title.
 */
function Frame({ l, still, y, h, what, fit, hats, first, next, onNext }: Room & { still: boolean; what: Framed; fit: Fit; hats: readonly [Hat, Hat]; first: boolean; /** Which one there is behind it. */ next: string | null; onNext(): void }) {
  const loaded = useSciFi();
  const grown = useGrown(1.1);
  // It's hung on the wall, and settles.
  const hang = useArrive(still, first ? 1100 : 0, 1100, true);
  const s = l.small;
  const hat = hats[what.turn.liar];
  const parts = asTold(what.turn.story.parts, what.lie);
  const [w, pad, eye] = [widthOf(l), padOf(l), eyeOf(l)];
  const oo = fitted(eye, upOf(hat.id), 8);
  const color = what.lie ? LIE : TROO;
  const title = what.crown ? (what.lie ? "THE WINNING LIE" : "THE WINNING TRUTH") : !what.lie ? "IT WAS TRUE!" : what.sold ? "HALL OF SHAME" : "NICE TRY";
  // (Beside those two: as much as is left of the line, whatever is on it by then.)
  const words = lineWidth("Send the answer") + (next ? lineWidth(`${next}\u00a0›`) : 0);
  const beside = w - 2 * pad - words * styles.link.fontSize * grown - eye * 1.7 - (next ? 24 : 10);
  const titleSize = fit.friend ? Math.min(s ? 14.5 : 16, capsSize(title, w - 2 * pad - eye * 1.7, 16, 1.2)) : capsSize(title, beside, 12, 1.2);
  const friend = <Stump story={tryIt(what)} max={1.1} style={fit.friend ? { alignSelf: "flex-start", marginTop: 9 } : undefined} word={styles.link} />;
  const more = next ? (
    <Pressable
      onPress={() => {
        feel.tap();
        onNext();
      }}
      accessibilityRole="button"
      accessibilityLabel="Another one"
      accessibilityHint={`Shows ${next}`}
      hitSlop={8}
      style={({ pressed }) => ({ marginTop: fit.friend ? 9 : 0, marginRight: fit.friend ? 0 : eye * 1.7, opacity: pressed ? 0.6 : 1 })}
    >
      <Text maxFontSizeMultiplier={1.1} style={styles.link}>
        {`${fit.friend ? "Next: " : ""}${next}\u00a0›`}
      </Text>
    </Pressable>
  ) : fit.friend ? null : (
    <View style={{ width: eye * 1.7 }} />
  );
  const top = y + above(l) + 6 + Math.max(0, (roomIn({ l, y, h }) - fit.high) * 0.42);
  return (
    <Animated.View pointerEvents="box-none" style={{ position: "absolute", left: l.cx - w / 2, width: w, top, transformOrigin: "top", transform: [{ rotate: hang.interpolate({ inputRange: [0, 1], outputRange: ["-5deg", "0deg"] }) }] }}>
      <Pane color={color} solid={0.86} radius={18} pad={pad}>
        <View style={[styles.head, { height: headOf(fit.friend, grown) }]}>
          {titleSize < 9 ? null : (
            <Text allowFontScaling={false} accessibilityRole="header" numberOfLines={1} style={[sciFi(loaded, 1.2), { color: mix(color, "#ffffff", 0.35), fontSize: titleSize, lineHeight: 20 }]}>
              {title}
            </Text>
          )}
          {fit.friend ? null : friend}
          {fit.friend ? null : more}
        </View>
        <Text maxFontSizeMultiplier={1.1} style={[styles.told, { fontSize: fit.size, lineHeight: fit.size * LEAD, marginTop: 6 }]}>
          “
          {parts.map((p, i) => (
            <Text key={i} style={p.fib === undefined ? null : { color: mix(LIE, "#ffffff", 0.18), fontWeight: "900" }}>
              {within(p.fib ?? p.text)}
            </Text>
          ))}
          ”
        </Text>
        {fit.told ? (
          <Text maxFontSizeMultiplier={1.1} style={[styles.quiet, { fontSize: fit.small, lineHeight: fit.small * LEAD, marginTop: 8 }]}>
            {fit.caption}
          </Text>
        ) : null}
        {fit.friend ? (
          <View style={styles.foot}>
            {friend}
            {more}
          </View>
        ) : null}
      </Pane>
      <View pointerEvents="none" style={{ position: "absolute", right: pad + 2, top: oo.down - above(l) }}>
        <Oo size={oo.eye} still={still} wear={hat.id} mood={what.sold ? "wink" : "oops"} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  told: { color: "#ffffff", fontWeight: "700" },
  quiet: { color: N.text2, fontWeight: "600" },
  foot: { flexDirection: "row", justifyContent: "space-between", columnGap: 14 },
  link: { color: N.link, fontSize: 15.5, lineHeight: 21, fontWeight: "700" },
});
