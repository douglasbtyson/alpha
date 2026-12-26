import { useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { linesAt, linesSize, wordWidth, type Layout } from "../../lib/troolies/layout";
import { Called, type Hat, type Score } from "../../lib/troolies/table";
import { BigType } from "./BigType";
import { feel } from "./feel";
import { GlassButton } from "./Glass";
import { Close } from "./Hud";
import { GOLD, N, sciFi, useGrown } from "./look";
import { Stage } from "./Looks";
import { from01, useArrive, useFloat } from "./motion";
import { Oo, hangOf, ooWidth, upOf } from "./Oo";
import { Points, useArmed } from "./TableBits";

/** The quieter thing to do, over the button. */
export function Link({ l, title, onPress }: { l: Layout; title: string; onPress(): void }) {
  return (
    <Pressable
      onPress={() => {
        feel.tap();
        onPress();
      }}
      accessibilityRole="button"
      hitSlop={8}
      style={({ pressed }) => ({ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.next.y - 36, height: 28, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
    >
      <Text maxFontSizeMultiplier={1.1} numberOfLines={1} style={{ color: N.link, fontSize: 15.5, fontWeight: "700" }}>
        {title} ›
      </Text>
    </Pressable>
  );
}

/** Whose turn it is: Oo stands there in their hat until the phone has reached them, with everybody's points underneath, or, on the last lap, only what there is to win. */
export function Pass({ l, still, hats, all, who, first, news, says, dark, turn, onReady, onOver, onFix, onLeave }: { l: Layout; still: boolean; hats: readonly Hat[]; all: readonly Score[]; who: number; first: boolean; /** Something new from this turn on. */ news: string | null; /** In other words than the party round's: over the name, under it, and on the button. */ says?: { over: string; under: string; go: string }; /** The points are out of sight. */ dark?: boolean; turn: string; onReady(): void; /** The table was left partway: it can start over. */ onOver?(): void; /** The last turn's count can be put right. */ onFix?(): void; onLeave(): void }) {
  const loaded = useSciFi();
  const grown = useGrown(1.1);
  const s = l.small;
  const hat = hats[who]!;
  const come = useArrive(still, 80, 700, true);
  const rest = useArrive(still, 420, 520);
  const bob = useFloat(still, 3200);
  const armed = useArmed("pass", 700);
  // Starting over takes a second tap: it's right over the button everybody's thumb is after.
  const [sure, setSure] = useState(false);
  const board = first || dark ? 0 : s ? 62 : 72;
  const link = onOver || onFix ? 34 : 0;
  const quiet = news ?? says?.under ?? "Everybody else, no peeking.";
  const letters = says ? linesSize(quiet, (l.cw - 40) / grown, 15.5, 12) : 15.5;
  const name = Called(hat).toUpperCase();
  const size = Math.min(s ? 38 : 46, (l.cw - 44) / wordWidth(name));
  // All of it in the middle of the room there is, however tall the hat: from the line over it to the ones under the name.
  // (Oo makes itself small for a rule that takes three lines on a small iPhone.)
  const from = l.hud.y + 42;
  const room = l.next.y - link - board - (board ? (s ? 8 : 18) : 0) - from;
  const lines = quiet.split("\n").reduce((n, line) => n + linesAt(line, (l.cw - 40) / grown, letters), 0);
  const [up, down] = [0.62 + upOf(hat.id), 0.86 + hangOf(hat.id)];
  const words = { over: s ? 46 : 62, under: (s ? 15 : 28) + size * 1.25 + lines * 21 * grown };
  const eye = Math.max(46, Math.min(s ? 70 : 92, (room - words.over - words.under) / (up + down)));
  const over = eye * up + words.over;
  const mid = from + over + Math.max(0, room - over - eye * down - words.under) * 0.45;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Close l={l} label={says ? "Leave the round" : "Leave the table"} onPress={onLeave} />
      <Text allowFontScaling={false} style={[sciFi(loaded, 0.8), styles.count, { top: l.hud.y + 17, right: l.w - l.left - l.cw + 20 }]}>
        {turn}
      </Text>
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left, width: l.cw, top: mid - over, alignItems: "center", opacity: rest }}>
        <Text allowFontScaling={false} style={[sciFi(loaded, 1), { color: N.text, fontSize: s ? 15 : 17 }]}>
          {says?.over ?? (first ? "FIRST UP" : "PASS THE PHONE TO")}
        </Text>
      </Animated.View>
      <Stage x={l.cx} y={mid + eye * 0.5} wide={ooWidth(eye) * 1.15} color={N.accent} />
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.cx - ooWidth(eye) / 2, top: mid - eye * 0.62, opacity: from01(come, 0, 1), transform: [{ translateY: Animated.add(from01(come, -160, 0, true), bob.interpolate({ inputRange: [0, 1], outputRange: [-5, 5] })) }] }}>
        <Oo size={eye} still={still} wear={hat.id} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left + 20, width: l.cw - 40, top: mid + eye * (0.86 + hangOf(hat.id)) + (s ? 8 : 16), alignItems: "center", opacity: rest }}>
        <BigType text={name} size={size} color={GOLD} />
        <Text maxFontSizeMultiplier={1.1} style={[styles.quiet, { marginTop: s ? 7 : 12, fontSize: letters }, news ? { color: "#ffffff" } : null]}>
          {quiet}
        </Text>
      </Animated.View>
      {first || dark ? null : (
        <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left + 12, top: l.next.y - link - board - (s ? 8 : 18), opacity: rest }}>
          <Points hats={hats} all={all} now={who} width={l.cw - 24} small={s} />
        </Animated.View>
      )}
      <Animated.View style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.next.y, opacity: rest }}>
        <GlassButton
          title={says?.go ?? "THAT’S ME"}
          disabled={!armed}
          onPress={() => {
            feel.tap();
            onReady();
          }}
        />
      </Animated.View>
      {link && armed ? <Link l={l} title={onOver ? (sure ? "Tap again to start over" : says ? "Start a new round" : "Start a new table") : "Fix the last count"} onPress={() => (onOver && !sure ? setSure(true) : (onOver ?? onFix)?.())} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  quiet: { color: N.text2, fontSize: 15.5, lineHeight: 21, fontWeight: "600", textAlign: "center" },
  count: { position: "absolute", color: N.text2, fontSize: 12 },
});
