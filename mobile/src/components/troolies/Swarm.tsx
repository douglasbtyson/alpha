import { memo, useMemo } from "react";
import { Animated, Text, View } from "react-native";
import { ROOM, SWARM, WREATH_AT, WREATH_SEEN, centerOf, seedScale, seedsOf, wreathScale, wreathsOf, type Wreath } from "../../lib/troolies/ballpark";
import type { Guess } from "../../lib/troolies/types";
import { from01, useTurn } from "./motion";

/**
 * What a Ballpark counts, swarming in space: up to a hundred, every one of them is there; past that,
 * you fly back from it and wreaths of more and more of them come in from outside, smaller and closer
 * together the more there are. All of it is moved by the dial's place alone (`v`), on the phone's
 * animation thread; `n` only says how many of the first hundred show.
 */
export const Swarm = memo(function Swarm({ v, n, story, x, y, reach, still, seed }: { v: Animated.Value; n: number; story: Guess; x: number; y: number; reach: number; still: boolean; seed: number }) {
  const { from, to } = story;
  const what = story.pile ?? story.emoji;
  const turn = useTurn(still, 150_000);
  const wreaths = useMemo(() => wreathsOf({ from, to }, reach), [from, to, reach]);
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", left: x, top: y, width: 0, height: 0, transform: [{ rotate: from01(turn, 0, 1).interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }}>
      {/* The outside first, so what's nearer the middle is over it. */}
      {[...wreaths].reverse().map((w) => (
        <Ring key={w.at} v={v} w={w} what={what} reach={reach} />
      ))}
      <Seeds v={v} n={Math.min(n, SWARM.each)} what={what} from={from} to={to} reach={reach} seed={seed} />
    </Animated.View>
  );
});

/** The first hundred, one by one. */
function Seeds({ v, n, what, from, to, reach, seed }: { v: Animated.Value; n: number; what: string; from: number; to: number; reach: number; seed: number }) {
  const seeds = useMemo(() => seedsOf(seed), [seed]);
  const look = useMemo(() => {
    const [lo, hi] = [Math.log10(from), Math.log10(to)];
    const at = Array.from({ length: Math.round((hi - lo) * 5) + 1 }, (_, i) => lo + i / 5);
    return {
      scale: v.interpolate({ inputRange: at, outputRange: at.map((p) => seedScale(p, reach)), extrapolate: "clamp" }),
      opacity: v.interpolate({ inputRange: [0, 3.4, 4.4], outputRange: [1, 1, 0], extrapolate: "clamp" }),
    };
  }, [v, from, to, reach]);
  // (A few of them wouldn't sit around the middle by themselves.)
  const middle = n < 12 ? centerOf(seeds, n) : { x: 0, y: 0 };
  return (
    <Animated.View style={{ position: "absolute", width: 0, height: 0, opacity: look.opacity, transform: [{ scale: look.scale }] }}>
      <View style={{ position: "absolute", left: middle.x * reach, top: middle.y * reach, width: 0, height: 0 }}>
        {seeds.map((s, k) => (
          <Seed key={k} what={what} x={s.x * reach} y={s.y * reach} tilt={s.tilt} grown={seedScale(Math.log10(k + 1), reach)} size={reach * SWARM.of100} shown={k < n} />
        ))}
      </View>
    </Animated.View>
  );
}

/** One of them, drawn as large as it's ever seen (`grown` times its size among a hundred) and scaled down from there, so it's never blurred. */
const Seed = memo(function Seed({ what, x, y, tilt, grown, size, shown }: { what: string; x: number; y: number; tilt: number; grown: number; size: number; shown: boolean }) {
  const drawn = size * grown;
  const box = drawn * 1.5;
  return (
    <Text allowFontScaling={false} style={{ position: "absolute", left: x - box / 2, top: y - box / 2, width: box, height: box, lineHeight: box, textAlign: "center", fontSize: drawn, opacity: shown ? 1 : 0, transform: [{ scale: 1 / grown }, { rotate: `${tilt}deg` }] }}>
      {what}
    </Text>
  );
});

/** A wreath of them, in a few pieces of a few rows each, that comes in from outside as there get to be that many, and shrinks into the middle as there get to be more. */
const Ring = memo(function Ring({ v, w, what, reach }: { v: Animated.Value; w: Wreath; what: string; reach: number }) {
  const look = useMemo(() => {
    const at = WREATH_AT.map((p) => w.at + p);
    return {
      scale: v.interpolate({ inputRange: at, outputRange: WREATH_AT.map(wreathScale), extrapolate: "clamp" }),
      opacity: v.interpolate({ inputRange: at, outputRange: [...WREATH_SEEN], extrapolate: "clamp" }),
    };
  }, [v, w.at]);
  const room = w.size * ROOM;
  const wide = w.cols * room * 1.6 + 8;
  const tall = w.rows * room;
  const row = what.repeat(w.cols);
  const mid = (reach * (1 + wreathScale(SWARM.every))) / 2;
  return (
    <Animated.View style={{ position: "absolute", width: 0, height: 0, opacity: look.opacity, transform: [{ scale: look.scale }] }}>
      {Array.from({ length: SWARM.pieces }, (_, i) => {
        const a = w.turn + (i / SWARM.pieces) * Math.PI * 2;
        return (
          <Text
            key={i}
            allowFontScaling={false}
            style={{ position: "absolute", left: mid * Math.cos(a) - wide / 2, top: mid * Math.sin(a) - tall / 2, width: wide, height: tall, lineHeight: room, letterSpacing: w.size * 0.12, textAlign: "center", fontSize: w.size, transform: [{ rotate: `${(a * 180) / Math.PI + 90}deg` }] }}
          >
            {Array.from({ length: w.rows }, () => row).join("\n")}
          </Text>
        );
      })}
    </Animated.View>
  );
});
