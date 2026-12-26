import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { withAlpha } from "../../lib/glass";
import { capsSize, lineWidth, wordWidth, type Layout } from "../../lib/troolies/layout";
import { fitted } from "../../lib/troolies/looks";
import { Called, called, crowned, mentions, ranked, type Hat, type Score } from "../../lib/troolies/table";
import { BigType } from "./BigType";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { GlassButton } from "./Glass";
import { Close } from "./Hud";
import { Stage } from "./Looks";
import { GOLD, LIE, N, sciFi } from "./look";
import { from01, glide, useArrive, useFloat, useLater } from "./motion";
import { Oo, ooWidth, upOf } from "./Oo";
import { Points, Pop, useArmed } from "./TableBits";

/** Everybody has read their three: one more lap, with no script and with the points out of sight, or the crown right now. */
export function LastLap({ l, still, hats, all, onLap, onCrown, onLeave }: { l: Layout; still: boolean; hats: readonly Hat[]; all: readonly Score[]; onLap(): void; onCrown(): void; onLeave(): void }) {
  const loaded = useSciFi();
  const s = l.small;
  const rise = useArrive(still, 80, 620);
  const rest = useArrive(still, 420, 520);
  const armed = useArmed("lap", 1100);
  const size = Math.min(s ? 44 : 56, (l.cw - 50) / wordWidth("NO SCRIPT"));
  const top = l.hud.y + (s ? 58 : l.page.h * 0.13);
  const point = (n: string, text: string) => (
    <View key={n} style={{ flexDirection: "row", gap: 12, alignItems: "center", marginTop: s ? 11 : 16 }}>
      <Text allowFontScaling={false} style={{ fontSize: s ? 24 : 28, width: 38, textAlign: "center" }}>
        {n}
      </Text>
      <Text maxFontSizeMultiplier={1.1} style={{ flex: 1, color: "#ffffff", fontSize: s ? 16.5 : 18.5, lineHeight: s ? 22 : 25, fontWeight: "700" }}>
        {text}
      </Text>
    </View>
  );
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Close l={l} label="Leave the table" onPress={onLeave} />
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left + 26, width: l.cw - 52, top, opacity: rise, transform: [{ translateY: from01(rise, 24, 0) }] }}>
        <View style={{ alignItems: "center" }}>
          <Text allowFontScaling={false} style={[sciFi(loaded, 1), { color: N.text, fontSize: s ? 15 : 17, marginBottom: s ? 4 : 8 }]}>
            THE LAST LAP
          </Text>
          <BigType text="NO SCRIPT" size={size} color={GOLD} />
        </View>
        <View style={{ marginTop: s ? 12 : 22 }}>
          {point("🤥", "Tell the table three things about yourself.")}
          {point("🔥", "Make one up. Oo burns it.")}
          {point("🙈", "Double points, hidden until the end. Take a last look!")}
        </View>
      </Animated.View>
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left + 12, width: l.cw - 24, top: l.next.y - (s ? 138 : 176), alignItems: "center", opacity: rest }}>
        <Points hats={hats} all={all} width={l.cw - 24} small={s} />
      </Animated.View>
      <Animated.View style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.next.y - (s ? 62 : 74), opacity: rest }}>
        <GlassButton title="WE’RE IN" disabled={!armed} onPress={onLap} />
      </Animated.View>
      <Animated.View style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.next.y, opacity: rest }}>
        <GlassButton title="JUST THE CROWN" quiet disabled={!armed} onPress={onCrown} />
      </Animated.View>
    </View>
  );
}

/** Why it's not everybody with that many points who has the crown. */
const LEVEL = ["Level on points. The better liar gets it.", "Level on points. The better liars get it."] as const;

/** How far up a crown goes on somebody's hat (in shares of an eye): it hangs over a propeller, or that couldn't be seen; and it sits on a helmet, not on its antenna. */
const perch = (id: Hat["id"]) => (id === "helmet" ? 0.3 : upOf(id) + (id === "beanie" ? 0.17 : 0));

/** How it's told who won (ms): when the first place is told, how long from one to the next (with few of you, and with many), and the breath held before the crown comes down. */
const REVEAL = { from: 650, few: 720, many: 430, breath: 900, dropMs: 460 };

/**
 * The end of it: how everybody did, from last place to first, with the crown hanging over an empty
 * stage; and then it comes down on whoever has the most, with a word on the biggest liar and on whoever
 * believes everything.
 */
export function Crowned({ l, still, hats, all, two = false, won, foot, onAgain, onHome }: { l: Layout; still: boolean; hats: readonly Hat[]; all: readonly Score[]; /** It was only the two of them, who don't fool a whole table: their points say it all. */ two?: boolean; /** Who has the crown when it doesn't go by the points, and what it was for (`null`: the points, after all). */ won?: { king: number; by: string | null }; /** Something to remember it by, in the room that's left over the buttons (`top` and `height`, in points). */ foot?: (top: number, height: number) => ReactNode; onAgain(): void; onHome(): void }) {
  const loaded = useSciFi();
  const later = useLater();
  const s = l.small;
  const kings = useMemo(() => (won ? [won.king] : crowned(all)), [all, won?.king]); // eslint-disable-line react-hooks/exhaustive-deps
  const { liar, trusting } = useMemo(() => mentions(all), [all]);
  const order = useMemo(() => [...kings, ...ranked(all).filter((i) => !kings.includes(i))], [all, kings]);
  const each = hats.length > 4 ? REVEAL.many : REVEAL.few;
  const below = hats.length - kings.length;
  const crownAt = still ? 0 : REVEAL.from + below * each + REVEAL.breath;
  const rest = useArrive(still, still ? 0 : crownAt + 700, 520);
  const armed = useArmed("end", crownAt + 900);
  const drop = useRef(new Animated.Value(0)).current;
  const sway = useFloat(still, 1500);
  // How many have been told, from the last place up; and whether the crown is down.
  const [shown, setShown] = useState(still ? hats.length : 0);
  const [on, setOn] = useState(still);
  useEffect(() => {
    if (still) {
      drop.setValue(1);
      return;
    }
    for (let i = 0; i < below; i++)
      later(() => {
        setShown(i + 1);
        feel.tick();
      }, REVEAL.from + i * each);
    glide(drop, 1, REVEAL.dropMs, Easing.in(Easing.cubic), crownAt - REVEAL.dropMs).start();
    later(() => {
      setShown(hats.length);
      setOn(true);
      feel.win();
    }, crownAt);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // (A crown each when they're level, however many there are.)
  const many = kings.length;
  const eye = Math.min((s ? 50 : 68) * (many > 1 ? 0.84 : 1), (l.cw - 30) / many / ooWidth(1.12));
  const up = Math.max(0.2, ...kings.map((i) => perch(hats[i]!.id)));
  const tall = Math.ceil(hats.length / 2) * (s ? 54 : 74);
  // (With few of you the list is short: it all sits lower on a tall phone.)
  const top = l.hud.y + (s ? 12 : 26) + (s ? 0 : Math.max(0, Math.min(70, (l.next.y - l.hud.y - 400 - tall - (foot ? 190 : 0)) * 0.45)));
  const ooY = top + 26 + eye * up + (s ? 26 : 36);
  const apart = Math.min((l.cw - 30) / many, ooWidth(eye) * 1.45);
  const own = kings.map((i) => hats[i]!.name.toUpperCase());
  const names = many === 1 ? `THE ${own[0]}` : many === hats.length && many > 2 ? "ALL OF YOU" : many > 3 ? `A ${["FOUR", "FIVE", "SIX", "SEVEN"][many - 4]}-WAY TIE` : `${own.slice(0, -1).join(", ")} & ${own[own.length - 1]}`;
  const nameY = ooY + eye * 1.34;
  const nameSize = Math.min(s ? 34 : 44, (l.cw - 40) / wordWidth(names));
  const best = all[kings[0]!]!;
  // (Somebody else has as many points and no crown: that takes a word, or it looks rigged.)
  const level = !won && all.filter((x) => x.points === best.points).length > many ? LEVEL[many > 1 ? 1 : 0] : null;
  const what = won?.by ?? `${best.points} ${best.points === 1 ? "POINT" : "POINTS"}${many > 1 ? " EACH" : ""}`;
  // (For two of you, one's the better liar and the other isn't: that's the crown.)
  const words = [
    liar === null ? null : { what: "Biggest liar", who: called(hats[liar]!), how: `fooled ${all[liar]!.fooled}` },
    trusting === null ? null : { what: "Most trusting", who: called(hats[trusting]!), how: `fell for ${all[trusting]!.fell}` },
  ].filter((x) => x !== null);
  const wordSize = Math.min(15.5, ...words.map((x) => (l.cw - 30) / lineWidth(`${x.what}: ${x.who}, ${x.how}`)));
  const list = nameY + nameSize * 1.3 + 32 + (words.length + (level ? 1 : 0)) * 22 + (s ? 10 : 24);
  const w = (l.cw - 32 - 10) / 2;
  const rows = Math.ceil(hats.length / 2);
  const rowH = Math.min(s ? 46 : 66, (l.next.y - (s ? 12 : 24) - list) / rows - 8);
  // (As large as the longest name lets all of them be: nobody's is smaller for being longer.)
  const nameIn = Math.min(14, ...hats.map((h) => (w - 68 - ooWidth(l.cw < 350 ? 0 : rowH * 0.36)) / lineWidth(h.name)));
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Close l={l} label="Back to the start" onPress={onHome} />
      <Text pointerEvents="none" allowFontScaling={false} style={[sciFi(loaded, 1), { position: "absolute", left: l.left, width: l.cw, top: top + 4, color: N.text, fontSize: s ? 13.5 : 15, textAlign: "center" }]}>
        THE CROWN GOES TO
      </Text>
      {/* (Until it's told, one empty stage with one crown over it: two would say that it's a tie.) */}
      {on ? null : (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Stage x={l.cx} y={ooY + eye * 1.06} wide={ooWidth(eye) * 1.1} color={GOLD} />
          <Animated.Text allowFontScaling={false} style={{ position: "absolute", left: l.cx - 40, width: 80, top: ooY - eye * 0.2, fontSize: 38, lineHeight: 46, textAlign: "center", transform: [{ translateY: Animated.add(from01(drop, 0, eye * 0.5), sway.interpolate({ inputRange: [0, 1], outputRange: [-5, 5] })) }, { rotate: sway.interpolate({ inputRange: [0, 1], outputRange: ["-9deg", "7deg"] }) }] }}>
            👑
          </Animated.Text>
        </View>
      )}
      {on
        ? kings.map((i, k) => {
            const x = l.cx + (k - (many - 1) / 2) * apart;
            return (
              <View key={i} pointerEvents="none" style={StyleSheet.absoluteFill}>
                <Stage x={x} y={ooY + eye * 1.06} wide={ooWidth(eye) * 1.1} color={GOLD} />
                <View style={{ position: "absolute", left: x - ooWidth(eye) / 2, top: ooY }}>
                  <Pop still={still}>
                    <Oo size={eye} still={still} wear={hats[i]!.id} mood="wink" />
                  </Pop>
                </View>
                <Text allowFontScaling={false} style={{ position: "absolute", left: x - 40, width: 80, top: ooY - eye * (perch(hats[i]!.id) + 0.57), fontSize: Math.min(40, eye * 0.62), lineHeight: Math.min(48, eye * 0.76), textAlign: "center", transform: [{ rotate: "-6deg" }] }}>
                  👑
                </Text>
              </View>
            );
          })
        : null}
      {on ? <Burst x={l.cx} y={ooY + eye * 0.4} reach={s ? 190 : 230} color={GOLD} count={34} rings={3} still={still} seed={best.points * 7 + 5} ms={1500} /> : null}
      {on ? (
        <View pointerEvents="none" style={{ position: "absolute", left: l.left, width: l.cw, top: nameY, alignItems: "center" }}>
          <Pop still={still}>
            <BigType text={names} size={nameSize} color={GOLD} />
          </Pop>
          <Text allowFontScaling={false} numberOfLines={1} style={[sciFi(loaded, 0.6), { color: "#ffffff", fontSize: capsSize(what, l.cw - 40, 15, 0.6), lineHeight: 21, marginTop: 6, marginBottom: 5 }]}>
            {what}
          </Text>
          {level ? (
            <Text allowFontScaling={false} numberOfLines={1} style={[styles.quiet, { color: "#ffffff", fontSize: Math.min(15.5, (l.cw - 30) / lineWidth(level)), lineHeight: 22 }]}>
              {level}
            </Text>
          ) : null}
          {words.map((x) => (
            <Text key={x.what} allowFontScaling={false} numberOfLines={1} style={[styles.quiet, { fontSize: wordSize, lineHeight: 22 }]}>
              {x.what}: <Text style={{ color: x.what === "Biggest liar" ? LIE : N.accent, fontWeight: "800" }}>{x.who}</Text>, {x.how}
            </Text>
          ))}
        </View>
      ) : null}
      <View pointerEvents="none" style={{ position: "absolute", left: l.left + 16, width: l.cw - 32, top: list, flexDirection: "row", flexWrap: "wrap", gap: 8, columnGap: 10, justifyContent: "center" }}>
        {order.map((i, place) => {
          const hat = hats[i]!;
          const oo = l.cw < 350 ? 0 : rowH * 0.36;
          // (A helmet is wider than what's in it.)
          const fit = fitted(oo, upOf(hat.id), hat.id === "helmet" ? 0 : rowH * 0.3);
          const me = all[i]!;
          const top1 = kings.includes(i);
          // (Its place is kept, empty, until it's told: from the last one up.)
          if (place < hats.length - shown) return <View key={hat.id} style={[styles.card, { width: w, height: rowH, opacity: 0.45, borderColor: withAlpha(N.hue.sky, 0.3) }]} />;
          const card = (
            <View accessible accessibilityLabel={`${Called(hat)}: ${me.points} ${me.points === 1 ? "point" : "points"}${two ? "" : `, fooled ${me.fooled}, fell for ${me.fell || "none"}`}`} style={[styles.card, { width: w, height: rowH, borderColor: withAlpha(top1 ? GOLD : N.hue.sky, top1 ? 0.9 : 0.35) }]}>
              {oo ? (
                <View style={{ width: ooWidth(oo), height: oo, alignItems: "center", paddingTop: fit.down }}>
                  <Oo size={fit.eye} still thick={false} wear={hat.id} />
                </View>
              ) : null}
              <View style={{ flex: 1 }}>
                <Text allowFontScaling={false} numberOfLines={1} style={{ color: "#ffffff", fontSize: nameIn, lineHeight: 18, fontWeight: "800" }}>
                  {hat.name}
                </Text>
                {/* (On a card too low for two lines, the name has it to itself.) */}
                {two || rowH < 35 ? null : (
                  <Text allowFontScaling={false} numberOfLines={1} style={{ color: N.text2, fontSize: 12, fontWeight: "600" }}>
                    {`fooled ${me.fooled}`}
                  </Text>
                )}
              </View>
              <Text allowFontScaling={false} style={{ color: top1 ? GOLD : "#ffffff", fontSize: 23, lineHeight: 28, fontWeight: "900" }}>
                {me.points}
              </Text>
            </View>
          );
          return (
            <Pop key={hat.id} still={still}>
              {card}
            </Pop>
          );
        })}
      </View>
      {foot && on ? (
        <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { opacity: rest }]}>
          {foot(list + rows * (rowH + 8), l.next.y - (s ? 12 : 24) - list - rows * (rowH + 8))}
        </Animated.View>
      ) : null}
      <Animated.View style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.next.y, flexDirection: "row", gap: 12, opacity: rest }}>
        <GlassButton title="FLY HOME" quiet disabled={!armed} onPress={onHome} style={{ flex: 0.8 }} />
        <GlassButton title="PLAY AGAIN" disabled={!armed} onPress={onAgain} style={{ flex: 1 }} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  quiet: { color: N.text2, fontSize: 15.5, lineHeight: 21, fontWeight: "600", textAlign: "center" },
  card: { flexDirection: "row", alignItems: "center", gap: 7, borderWidth: 1.2, borderRadius: 13, paddingLeft: 9, paddingRight: 12, backgroundColor: withAlpha("#0b1220", 0.72) },
});
