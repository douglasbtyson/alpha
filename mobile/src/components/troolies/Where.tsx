import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import type { Untold } from "../../lib/troolies/flight";
import type { Run } from "../../lib/troolies/game";
import type { Layout } from "../../lib/troolies/layout";
import { TOPICS } from "../../lib/troolies/tricks";
import type { Topic } from "../../lib/troolies/types";
import { Bubble } from "./Bubble";
import { feel } from "./feel";
import { GlassButton } from "./Glass";
import { Close } from "./Hud";
import { GOLD, N, sciFi } from "./look";
import { from01, useArrive, useFloat } from "./motion";

/** Where each corner floats: three rows, the lowest the nearest, and how far each hangs out of its row (points). */
const ROWS: readonly { near: number; of: readonly [Topic, number][] }[] = [
  { near: 1.02, of: [["culture", 7], ["nature", -9], ["space", 4]] },
  { near: 1.04, of: [["history", -5], ["money", 10], ["ai", -8], ["food", 6]] },
  { near: 1.22, of: [["science", -6], ["photos", 8], ["tech", -4]] },
];
const HUES = [N.hue.violet, N.hue.sky, N.hue.orange, N.accent, N.hue.blue];
/** The room for what's written under a bubble (points). */
const WORDS = 40;

/**
 * Where to: the ten corners of the sky a free flight can head for, each a bubble with how many stories
 * there are new to you. (One turns gold only once every one of its stories has been found.) Tap one and it's off there; or, along the bottom, off to anywhere, or on with a
 * flight left partway.
 */
export function Where({ l, still, news, open, onTopic, onAnywhere, onHome }: { l: Layout; still: boolean; news: Untold; /** The free flight left partway, if there is one. */ open: Run | null; onTopic(topic: Topic): void; onAnywhere(): void; onHome(): void }) {
  const loaded = useSciFi();
  const top = l.hud.y + l.hud.h + (l.small ? 2 : 14);
  const row = (l.next.y - (l.small ? 8 : 26) - top) / ROWS.length;
  const size = Math.min(92, (row - WORDS) / 1.22 - 6, (l.cw / 4) * 0.74);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Close l={l} label="Back to the start" onPress={onHome} />
      <View pointerEvents="none" style={{ position: "absolute", left: l.left + 60, width: l.cw - 120, top: l.hud.y, height: l.hud.h, alignItems: "center", justifyContent: "center" }}>
        <Text accessibilityRole="header" allowFontScaling={false} style={[sciFi(loaded, 2), { color: "#ffffff", fontSize: 17 }]}>
          WHERE TO?
        </Text>
        <Text maxFontSizeMultiplier={1.15} style={{ color: N.text2, fontSize: 13.5, marginTop: 2 }}>
          Pick a corner of the sky.
        </Text>
      </View>
      {ROWS.map(({ near, of }, r) =>
        of.map(([topic, dy], i) => (
          <Corner
            key={topic}
            n={r * 3 + i}
            topic={topic}
            fresh={news[topic].now}
            later={news[topic].later > 0}
            size={size * near}
            // (Three to a row stand a little closer together than they could.)
            x={l.left + l.cw * (of.length === 3 ? 0.2 + 0.3 * i : (i + 0.5) / of.length)}
            y={top + row * (r + 0.5) + dy * (l.small ? 0.5 : 1)}
            wide={l.cw / (of.length === 3 ? 3.35 : 4)}
            still={still}
            onPress={() => onTopic(topic)}
          />
        )),
      )}
      <View style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.next.y }}>
        <GlassButton
          title={open ? `FLY ON: STOP ${open.at + 1}` : "ANYWHERE"}
          hint={open ? "The free flight you left partway" : "A free flight about a bit of everything"}
          onPress={() => {
            feel.tap();
            onAnywhere();
          }}
        />
      </View>
    </View>
  );
}

/** One corner of the sky: a bubble with what pictures it, floating, and under it its name and what's new there. */
function Corner({ n, topic, fresh, later, size, x, y, wide, still, onPress }: { n: number; topic: Topic; fresh: number; /** There are more, waiting for a day's flight or their season. */ later: boolean; size: number; x: number; y: number; wide: number; still: boolean; onPress(): void }) {
  const loaded = useSciFi();
  const v = useArrive(still, 320 + n * 55, 640, true);
  const bob = useFloat(still, 2900 + ((n * 370) % 1300), n * 260);
  const { sky, emoji } = TOPICS[topic];
  return (
    <Pressable
      onPress={() => {
        feel.tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${sky}: ${fresh ? `${fresh} new ${fresh === 1 ? "story" : "stories"}` : later ? "more to come" : "all found"}`}
      accessibilityHint="Flies there"
      style={({ pressed }) => ({ position: "absolute", left: x - wide / 2, width: wide, top: y - (size + WORDS) / 2, alignItems: "center", opacity: pressed ? 0.7 : 1 })}
    >
      <Animated.View style={{ transform: [{ scale: from01(v, 0, 1, true) }, { translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [-4, 4] }) }] }}>
        <Bubble size={size} emoji={emoji} color={fresh || later ? HUES[n % HUES.length]! : GOLD} />
      </Animated.View>
      <Animated.View style={{ alignItems: "center", height: WORDS, paddingTop: 8, opacity: from01(v, 0, 1) }}>
        <Text allowFontScaling={false} numberOfLines={1} style={[sciFi(loaded, 0.4), { color: "#ffffff", fontSize: wide < 90 ? 10.5 : 12 }]}>
          {sky.toUpperCase()}
        </Text>
        <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={{ color: fresh || later ? N.text2 : GOLD, fontSize: 13, marginTop: 1 }}>
          {fresh ? `${fresh} new` : later ? "More to come" : "All found"}
        </Text>
      </Animated.View>
    </Pressable>
  );
}
