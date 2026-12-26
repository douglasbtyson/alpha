import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { capsSize, wordsSize } from "../../lib/troolies/layout";
import { fitted } from "../../lib/troolies/looks";
import { FLIERS, calledAs, guessed, type FlierId, type Told } from "../../lib/troolies/week";
import { useListening } from "./Act";
import { Beams } from "./Beams";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { Pane } from "./Glass";
import { CAPSULE_COLORS, GOLD, LIE, LOST, N, WON, sciFi } from "./look";
import { bounce, from01, glide, useArrive, useFloat, useLater } from "./motion";
import { Oo, ooWidth, upOf } from "./Oo";

/** Once one is picked (ms): when each of the lies is shot at, how long the beams take to get there, how long what's left stands there, and how long it takes to step forward. */
const SHOTS = { at: [420, 1240], lands: 320, stands: 620, steps: 460 };
/** With Reduce Motion the lies are simply gone, and this is how long what's left is looked at (ms). */
const STILL = { gone: 240, stands: 1100 };

/** How the three stand (points): how wide and tall each is, what's between them, how far down what's asked is, and they, under it. On a tall phone (`tall`, all of its page) they stand nearer its middle. */
export const lineOf = (width: number, small: boolean, tall: number) => {
  const gap = small ? 8 : 11;
  const w = (width - 2 * gap) / 3;
  const down = small ? 4 : Math.round(Math.min(64, Math.max(0, tall - 640) * 0.3));
  return { gap, w, h: Math.round(w * 1.42), down, top: down + (small ? 56 : 70) };
};
export type Line = ReturnType<typeof lineOf>;

/**
 * Before you're told what kind of flier you were, you say so yourself: three of them in a row, each in
 * its costume (`ids`, week.ts), one of them you and the other two lies about you. Tap the one you take
 * yourself for. Oo, up over the middle of them, shoots the lies one after the other, yours last if it
 * was one, and whoever is left steps forward. `eyes`: where Oo's are, from this row's top left corner.
 */
export function WhichOne({ told, ids, line, width, small, still, eyes, lookX, onPick, onDone }: {
  told: Told;
  ids: readonly FlierId[];
  line: Line;
  width: number;
  small: boolean;
  still: boolean;
  eyes: { x: number; y: number; apart: number };
  /** Where Oo looks, from the left one (-1) to the right one (1). */
  lookX: Animated.Value;
  onPick(): void;
  onDone(): void;
}) {
  const loaded = useSciFi();
  const later = useLater();
  const listening = useListening();
  const { gap, w, h, down, top } = line;
  const is = ids.indexOf(told.id);
  const [pick, setPick] = useState<number | null>(null);
  const [shot, setShot] = useState<readonly number[]>([]);
  const [gone, setGone] = useState<readonly number[]>([]);
  const [forward, setForward] = useState(false);
  const picked = useRef(false);
  const knew = pick === is;
  // It's plain how it went once yours is gone, or nobody else is left.
  const plain = pick !== null && (knew ? gone.length > 1 : gone.includes(pick));
  const middle = (i: number) => i * (w + gap) + w / 2;
  const names = useMemo(() => ids.map((id) => calledAs(id).replace(/^the /, "")), [ids]);
  const size = Math.min(...names.map((name) => wordsSize(name, w - 14, small ? 14 : 16.5, 9)));

  useEffect(() => {
    if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibilityWithOptions("One of these was you this week. The other two are lies.", { queue: true });
  }, []);

  const choose = (i: number) => {
    // (Not as they come up: that's the second tap of two on the page before.)
    if (picked.current || !listening) return;
    picked.current = true;
    setPick(i);
    onPick();
    feel.grab();
    const lies = [0, 1, 2].filter((x) => x !== is).sort((a, b) => Number(a === i) - Number(b === i));
    const say = () => (i === is ? feel.right(1) : feel.wrong());
    if (still) {
      later(() => {
        setGone(lies);
        say();
      }, STILL.gone);
      later(onDone, STILL.gone + STILL.stands);
      return;
    }
    lies.forEach((x, n) => {
      later(() => glide(lookX, x - 1, 170, Easing.out(Easing.quad)).start(), SHOTS.at[n]! - 170);
      later(() => {
        setShot((all) => [...all, x]);
        feel.beam();
      }, SHOTS.at[n]!);
      later(() => {
        setGone((all) => [...all, x]);
        feel.burst();
      }, SHOTS.at[n]! + SHOTS.lands);
    });
    const end = SHOTS.at[1]! + SHOTS.lands;
    later(say, end + 170);
    later(() => setForward(true), end + SHOTS.stands);
    later(onDone, end + SHOTS.stands + SHOTS.steps);
  };

  const asked = plain ? guessed(knew, told.tally.of) : "ONE OF THESE WAS YOU";
  return (
    <View style={{ width, height: top + h, paddingTop: down }}>
      <Heading key={asked} text={asked} still={still} size={capsSize(asked, width, small ? 16 : 18, 1)} color={plain ? (knew ? WON : LOST) : "#ffffff"} loaded={loaded} />
      <Text maxFontSizeMultiplier={1.1} style={[styles.under, { opacity: pick === null ? 1 : 0 }]} accessibilityElementsHidden={pick !== null} importantForAccessibility={pick === null ? "auto" : "no"}>
        Two are lies. Tap yourself.
      </Text>
      {ids.map((id, i) => (
        <Suspect
          key={id}
          id={id}
          name={names[i]!}
          i={i}
          left={i * (w + gap)}
          top={top}
          w={w}
          h={h}
          size={size}
          still={still}
          state={gone.includes(i) ? "gone" : gone.length > 1 ? (forward ? "forward" : "you") : pick === i ? "picked" : "there"}
          aside={middle(1) - middle(i)}
          disabled={pick !== null}
          onLook={() => (still ? undefined : glide(lookX, i - 1, 160).start())}
          onPress={() => choose(i)}
        />
      ))}
      {shot.map((i) => (
        <Beams key={i} from={eyes} to={{ x: middle(i), y: top + h * 0.42 }} color={N.accent} still={still} />
      ))}
      {still ? null : gone.map((i) => <Burst key={i} x={middle(i)} y={top + h * 0.45} reach={w * 1.05} color={LIE} count={20} rings={2} still={still} seed={i + 5} ms={1000} />)}
    </View>
  );
}

/** What's asked of you, and then how that went. */
function Heading({ text, size, color, still, loaded }: { text: string; size: number; color: string; still: boolean; loaded: boolean }) {
  const v = useArrive(still, 0, 420, true);
  return (
    <Animated.Text accessibilityRole="header" allowFontScaling={false} style={[sciFi(loaded, 1), styles.heading, { fontSize: size, color, opacity: from01(v, 0, 1), transform: [{ scale: from01(v, 0.7, 1, true) }] }]}>
      {text}
    </Animated.Text>
  );
}

type Standing = "there" | "picked" | "gone" | "you" | "forward";

/** One of the three: Oo in its costume, and what it goes by. */
function Suspect({ id, name, i, left, top, w, h, size, still, state, aside, disabled, onLook, onPress }: {
  id: FlierId;
  name: string;
  i: number;
  left: number;
  top: number;
  w: number;
  h: number;
  size: number;
  still: boolean;
  state: Standing;
  /** How far it is to the middle. */
  aside: number;
  disabled: boolean;
  onLook(): void;
  onPress(): void;
}) {
  const come = useArrive(still, 160 + i * 130, 620, true);
  const bob = useFloat(still, 2800 + i * 380, i * 460);
  const press = useRef(new Animated.Value(0)).current;
  const end = useRef(new Animated.Value(0)).current;
  const step = useRef(new Animated.Value(0)).current;
  const gone = state === "gone";
  const you = state === "you" || state === "forward";
  useEffect(() => {
    if (gone) glide(end, 1, still ? 160 : 130).start();
    if (state === "forward") glide(step, 1, SHOTS.steps, Easing.inOut(Easing.cubic)).start();
  }, [gone, state, end, step, still]);
  const fit = fitted(w * 0.38, upOf(FLIERS[id].wears), w * 0.22);
  const color = you ? GOLD : state === "picked" ? "#ffffff" : CAPSULE_COLORS[i % 3]!;
  return (
    <Animated.View
      pointerEvents={gone ? "none" : "auto"}
      style={{
        position: "absolute",
        left,
        top,
        width: w,
        height: h,
        opacity: Animated.multiply(come.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1], extrapolate: "clamp" }), from01(end, 1, 0)),
        transform: [
          { translateX: from01(step, 0, aside) },
          { translateY: Animated.add(from01(come, 60, 0, true), from01(bob, -2.5, 2.5)) },
          { scale: Animated.multiply(Animated.multiply(from01(press, 1, 0.94), from01(end, 1, still ? 1 : 1.16)), from01(step, 1, 1.12)) },
        ],
      }}
    >
      <Pressable
        onPress={onPress}
        onPressIn={() => {
          glide(press, 1, 80).start();
          onLook();
        }}
        onPressOut={() => bounce(press, 0).start()}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={name}
        accessibilityHint={disabled ? undefined : "Says this one was you"}
        accessibilityElementsHidden={gone}
        importantForAccessibility={gone ? "no-hide-descendants" : "auto"}
        style={StyleSheet.absoluteFill}
      >
        <Pane color={color} strong={you || state === "picked"} pad={0} radius={16} depth={16} solid={0.84} style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={{ position: "absolute", left: (w - ooWidth(fit.eye)) / 2, top: w * 0.29 + fit.down }}>
          <Oo size={fit.eye} still wear={FLIERS[id].wears} mood={you ? "wink" : "calm"} />
        </View>
        <View pointerEvents="none" style={styles.placard}>
          <Text allowFontScaling={false} style={[styles.name, { fontSize: size, lineHeight: size * 1.2 }]}>
            {name}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  heading: { textAlign: "center", lineHeight: 24 },
  under: { color: N.text2, fontSize: 15.5, lineHeight: 20, fontWeight: "600", textAlign: "center", marginTop: 1 },
  placard: { position: "absolute", left: 5, right: 5, bottom: 12 },
  name: { color: "#ffffff", fontWeight: "800", textAlign: "center" },
});
