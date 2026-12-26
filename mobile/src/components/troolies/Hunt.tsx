import { useState } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { SCORE } from "../../lib/troolies/game";
import type { LineUp } from "../../lib/troolies/hunt";
import type { Layout } from "../../lib/troolies/layout";
import { fitted, lookFor, lookProgress, newLooks, toEarn } from "../../lib/troolies/looks";
import type { Progress } from "../../lib/troolies/progress";
import { currentProgress } from "../../lib/troolies/store";
import type { Trick } from "../../lib/troolies/types";
import { evenText } from "../../lib/troolies/week";
import { ACT, Act } from "./Act";
import { feel } from "./feel";
import { useOnceLifted } from "./hand";
import { Close } from "./Hud";
import { GOLD, LOCKED, N, sciFi } from "./look";
import { useArrive, useLater } from "./motion";
import { Dots } from "./NewLooks";
import { Oo, OoDressing, asItCame, ooWidth } from "./Oo";
import { useWantPhotos } from "./photos";
import { TrioRound } from "./TrioRound";

/**
 * The hunt: off after one more lie of a kind, for the look it earns Oo. Three stories come up in a
 * line-up, two of them true, and a tap picks out the one you're after (TrioRound.tsx). One question, its
 * story, and you're one closer; then the next, as long as you like. What it's all for waits at the top, only
 * a shape until it's yours, with a dot for each one caught. From "Your week" it's to get even (`even`): on
 * until you've caught as many as got you, and a look earned on the way is a surprise.
 */
export function Hunt({
  l,
  still,
  trick,
  first,
  even,
  progress,
  deal,
  onTold,
  onHop,
  onShake,
  onDone,
}: {
  l: Layout;
  still: boolean;
  trick: Trick;
  first: LineUp;
  /** How many of them got you, and how many you've caught since. */
  even?: { times: number; back: number };
  progress: Progress;
  /** Another line-up; null when there's none to find. */
  deal(): LineUp | null;
  /** One has been answered: what comes of it is kept at once. */
  onTold(line: LineUp, ok: boolean): void;
  onHop(): void;
  onShake(): void;
  /** Off it, with this many caught. */
  onDone(caught: number): void;
}) {
  const loaded = useSciFi();
  const later = useLater();
  const onceLifted = useOnceLifted();
  const [caught, setCaught] = useState(0);
  const [at, setAt] = useState({ n: 0, line: first });
  // What comes after this one, once it's answered: another, until the look is earned.
  const [then, setThen] = useState<LineUp | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [dressing, setDressing] = useState(asItCame);
  const top = useArrive(still, 200, 700);
  useWantPhotos([at.line.trio]);
  const look = lookFor(trick);
  const { have, goal, earned } = lookProgress(look, progress);
  // (Getting even, it may have been Oo's all along.)
  const [had] = useState(earned);
  const fit = fitted(EYE, look.up, 14);
  const says = earned && !had ? `You got Oo ${look.prize}!` : even ? evenText({ id: trick, times: even.times }, even.back + caught) : toEarn(look, progress);
  const won = even ? even.back + caught >= even.times || (earned && !had) : earned;

  const answered = (ok: boolean) => {
    const before = currentProgress();
    onTold(at.line, ok);
    const now = currentProgress();
    const won = newLooks(before, now);
    if (won.length) setDressing((d) => ({ ...d, won: [...d.won, ...won] }));
    if (ok) setCaught(caught + 1);
    setThen((even ? even.back + caught + (ok ? 1 : 0) >= even.times : now.looks.includes(look.id)) ? null : deal());
    return { points: ok ? SCORE.trio : 0, times: 1 };
  };
  const on = () => {
    if (!then) {
      onDone(caught);
      return;
    }
    setLeaving(true);
    feel.hop();
    onHop();
    later(
      () =>
        onceLifted(() => {
          setAt(({ n }) => ({ n: n + 1, line: then }));
          setThen(null);
          setDressing(asItCame());
          setLeaving(false);
        }),
      still ? 210 : ACT.outMs + 40,
    );
  };

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <OoDressing.Provider value={dressing}>
        <Act key={at.n} l={l} leaving={leaving} still={still}>
          <TrioRound story={at.line.trio} l={l} still={still} hint={false} last={false} hunt={{ next: then ? "HUNT AGAIN" : "DONE" }} onAnswer={answered} onShake={onShake} onDone={on} />
        </Act>
      </OoDressing.Provider>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: top }]} pointerEvents="box-none">
        <Close l={l} label="Stop hunting" onPress={() => onDone(caught)} />
        <View pointerEvents="none" accessible accessibilityLiveRegion="polite" accessibilityLabel={`${even ? "Getting even" : "The hunt"}. ${says}`} style={{ position: "absolute", left: l.left + SIDE, width: l.cw - 2 * SIDE, top: l.hud.y, minHeight: l.hud.h, alignItems: "center", justifyContent: "center" }}>
          <Text allowFontScaling={false} style={[sciFi(loaded, 2), { color: "#ffffff", fontSize: 17 }]}>
            {even ? "GET EVEN" : "THE HUNT"}
          </Text>
          <Text maxFontSizeMultiplier={l.small ? 1 : 1.15} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: won ? GOLD : N.text2, fontSize: l.w < 350 ? 12.5 : 13.5, lineHeight: 17, marginTop: 2, textAlign: "center" }}>
            {says}
          </Text>
        </View>
        {/* (Once it's earned, Oo has it on, right under here.) */}
        {earned || even ? null : (
          <View pointerEvents="none" style={{ position: "absolute", right: l.w - l.left - l.cw + 12, width: SIDE - 16, top: l.hud.y + 6, alignItems: "center" }}>
            <View style={{ height: EYE, paddingTop: fit.down }}>
              <View style={{ width: ooWidth(fit.eye) }}>
                <Oo size={fit.eye} still wear={look.id} thick={false} color={LOCKED.oo} ink={LOCKED.ink} />
              </View>
            </View>
            <View style={{ marginTop: 9 }}>
              <Dots have={have} goal={goal} size={6.5} />
            </View>
          </View>
        )}
      </Animated.View>
    </View>
  );
}

/** How tall Oo's eyes are at the top right, and the room there is on each side of what's said in the middle. */
const EYE = 21;
const SIDE = 72;
