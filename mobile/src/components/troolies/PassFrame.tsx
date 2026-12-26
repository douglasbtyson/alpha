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
import { LIE, N, sciFi, useGrown } from "./look";
import { useArrive } from "./motion";
import { Oo, upOf } from "./Oo";
import { Stump } from "./Stump";

const LEAD = 1.34;
const SIZES = [18, 17, 16, 15, 14, 13, 12];

/** What's hung up at the end of Pass the Lie, under the crown: the best lie of all, and behind it, one after another, every other one there was in anybody's own words. */
export function Frames({ all, ...rest }: { l: Layout; still: boolean; /** The room there is for it: from where, and how high. */ y: number; h: number; /** The best one first. */ all: readonly Framed[]; hats: readonly [Hat, Hat] }) {
  const [at, setAt] = useState(0);
  return <Frame key={at} {...rest} what={all[at % all.length]!} first={!at} onNext={all.length > 1 ? () => setAt(at + 1) : undefined} />;
}

/**
 * One of them, framed, with whoever told it sitting on the frame, and a friend to try it on; or a true
 * story that got burned. Where there's little room, the friend goes next to the title, or in place of
 * it; where there's none, it's left out.
 */
function Frame({ l, still, y, h, what, hats, first, onNext }: { l: Layout; still: boolean; y: number; h: number; what: Framed; hats: readonly [Hat, Hat]; first: boolean; onNext?(): void }) {
  const loaded = useSciFi();
  const grown = useGrown(1.1);
  // It's hung on the wall, and settles.
  const hang = useArrive(still, first ? 1100 : 0, 1100, true);
  const s = l.small;
  const hat = hats[what.turn.liar];
  const parts = asTold(what.turn.story.parts, what.lie);
  const w = l.cw - (s ? 40 : 52);
  const pad = s ? 13 : 17;
  const inner = w - 2 * pad;
  const eye = s ? 26 : 32;
  const oo = fitted(eye, upOf(hat.id), 8);
  const title = !what.lie ? "IT WAS TRUE!" : what.sold ? "HALL OF SHAME" : "NICE TRY";
  const told = signed(what, hats);
  const small = Math.max(12, Math.min(s ? 13.5 : 14.5, lineSize(told.length > 46 ? told.slice(0, told.length / 2) : told, inner / grown, 14.5, 12)));
  const caption = inTwo(told, inner / grown, small);
  const above = eye * 0.62;
  const room = h - above - 12;
  const text = quoted(bent(parts));
  const word = Math.max(...text.split(" ").map(lineWidth));
  const under = 8 + caption.split("\n").length * small * LEAD * grown;
  // With the caption and the friend under it; without the caption; or with the friend up next to the title.
  const ways = [{ told: under, friend: 9 + 21 * grown }, { told: 0, friend: 9 + 21 * grown }, { told: 0, friend: 0 }];
  const fit = ways.flatMap((way) => SIZES.map((size) => ({ ...way, size, high: 2 * pad + 20 + 6 + linesAt(text, inner / grown, size) * size * LEAD * grown + way.told + way.friend }))).find((x) => x.high <= room && word * x.size <= inner / grown);
  if (!fit) return null;
  // (Beside the friend: as much as is left of the line, whatever is on it by then.)
  const beside = inner - lineWidth("Send the answer") * styles.link.fontSize * grown - eye * 1.7 - 10;
  const titleSize = fit.friend ? (s ? 14.5 : 16) : capsSize(title, beside, 12, 1.2);
  const friend = <Stump story={tryIt(what)} max={1.1} style={fit.friend ? { alignSelf: "flex-start", marginTop: 9 } : { marginRight: eye * 1.7 }} word={styles.link} />;
  const top = y + above + 6 + Math.max(0, (room - fit.high) * 0.42);
  return (
    <Animated.View pointerEvents="box-none" style={{ position: "absolute", left: l.cx - w / 2, width: w, top, transformOrigin: "top", transform: [{ rotate: hang.interpolate({ inputRange: [0, 1], outputRange: ["-5deg", "0deg"] }) }] }}>
      <Pane color={LIE} solid={0.86} radius={18} pad={pad}>
        <View style={styles.head}>
          {titleSize < 9 ? null : (
            <Text allowFontScaling={false} accessibilityRole="header" numberOfLines={1} style={[sciFi(loaded, 1.2), { color: mix(LIE, "#ffffff", 0.35), fontSize: titleSize, lineHeight: 20 }]}>
              {title}
            </Text>
          )}
          {fit.friend ? null : friend}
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
          <Text maxFontSizeMultiplier={1.1} style={[styles.quiet, { fontSize: small, lineHeight: small * LEAD, marginTop: 8 }]}>
            {caption}
          </Text>
        ) : null}
        {fit.friend ? (
          <View style={styles.foot}>
            {friend}
            {onNext ? (
              <Pressable
                onPress={() => {
                  feel.tap();
                  onNext();
                }}
                accessibilityRole="button"
                accessibilityLabel="Another one"
                accessibilityHint="Shows another lie of the two of you"
                hitSlop={8}
                style={({ pressed }) => ({ marginTop: 9, opacity: pressed ? 0.6 : 1 })}
              >
                <Text maxFontSizeMultiplier={1.1} style={styles.link}>
                  {"Another one\u00a0›"}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </Pane>
      <View pointerEvents="none" style={{ position: "absolute", right: pad + 2, top: oo.down - eye * 0.62 }}>
        <Oo size={oo.eye} still={still} wear={hat.id} mood={what.sold ? "wink" : "oops"} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  head: { height: 20, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  told: { color: "#ffffff", fontWeight: "700" },
  quiet: { color: N.text2, fontWeight: "600" },
  foot: { flexDirection: "row", justifyContent: "space-between", columnGap: 14 },
  link: { color: N.link, fontSize: 15.5, lineHeight: 21, fontWeight: "700" },
});
