import type { ReactNode } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { inTwo, type Layout } from "../../lib/troolies/layout";
import type { LookId } from "../../lib/troolies/looks";
import { useListening } from "./Act";
import { feel } from "./feel";
import { Pane } from "./Glass";
import { Close } from "./Hud";
import { LIE, N, TROO, sciFi, useGrown } from "./look";
import { from01, useArrive, useFloat } from "./motion";
import { Oo, ooWidth } from "./Oo";

/** The two rounds for company: one for a room full of people, and one for two. */
export function Together({ l, still, onTable, onFaceOff, onHome }: { l: Layout; still: boolean; onTable(): void; onFaceOff(): void; onHome(): void }) {
  const loaded = useSciFi();
  const listening = useListening();
  const top = l.hud.y + l.hud.h + (l.small ? 12 : 30);
  const room = l.h - Math.max(l.bottom, 14) - (l.small ? 14 : 34) - top;
  const gap = l.small ? 20 : 30;
  const h = Math.min(290, (room - gap) / 2);
  const from = top + Math.max(0, (room - 2 * h - gap) * 0.4);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={listening ? "box-none" : "none"}>
      <Close l={l} label="Back to the start" onPress={onHome} />
      <View pointerEvents="none" style={{ position: "absolute", left: l.left + 60, width: l.cw - 120, top: l.hud.y, height: l.hud.h, alignItems: "center", justifyContent: "center" }}>
        <Text accessibilityRole="header" allowFontScaling={false} style={[sciFi(loaded, 1.4), { color: "#ffffff", fontSize: l.cw < 340 ? 14.5 : 17 }]}>
          PLAY TOGETHER
        </Text>
        <Text maxFontSizeMultiplier={1.15} style={{ color: N.text2, fontSize: 13.5, marginTop: 2 }}>
          One phone is enough.
        </Text>
      </View>
      <Way l={l} i={0} y={from} h={h} color={LIE} title="LIE TO THE TABLE" line="2 to 8 people. Pass the phone and lie." still={still} onPress={onTable}>
        <Crowd size={Math.min(h * 0.24, (l.cw - 44) * 0.135)} still={still} />
      </Way>
      <Way l={l} i={1} y={from + h + gap} h={h} color={N.hue.sky} title="FACE-OFF" line="Just the two of you. Slap first, and be right." still={still} onPress={onFaceOff}>
        <Flat tall={h * 0.5} still={still} />
      </Way>
    </View>
  );
}

/** One of them: a glass screen with a picture of how it's played, its name and a line about it. */
function Way({ l, i, y, h, color, title, line, still, onPress, children }: { l: Layout; i: number; y: number; h: number; color: string; title: string; line: string; still: boolean; onPress(): void; children: ReactNode }) {
  const loaded = useSciFi();
  const v = useArrive(still, 180 + i * 130, 620, true);
  const size = l.small ? 14 : 15.5;
  const grown = useGrown(1.15);
  return (
    <Animated.View style={{ position: "absolute", left: l.left + 22, width: l.cw - 44, top: y, opacity: from01(v, 0, 1), transform: [{ translateY: from01(v, 40, 0, true) }] }}>
      <Pressable
        onPress={() => {
          feel.tap();
          onPress();
        }}
        accessibilityRole="button"
        accessibilityLabel={`${title === "FACE-OFF" ? "Face-Off" : "Lie to the Table"}. ${line}`}
        style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.97 : 1 }] })}
      >
        <Pane color={color} solid={0.86} radius={24} pad={0}>
          <View style={{ height: h, alignItems: "center" }}>
            <View pointerEvents="none" style={{ flex: 1, alignSelf: "stretch", alignItems: "center", justifyContent: "center", paddingTop: 8 }}>
              {children}
            </View>
            <Text allowFontScaling={false} numberOfLines={1} style={[sciFi(loaded, 1.1), { color: mix(color, "#ffffff", 0.55), fontSize: l.cw < 340 ? 16 : 20 }]}>
              {title}
            </Text>
            <Text maxFontSizeMultiplier={1.15} style={{ color: "#ffffff", fontSize: size, lineHeight: size * 1.35, fontWeight: "600", textAlign: "center", marginTop: 5, marginBottom: l.small ? 13 : 20, paddingHorizontal: 14 }}>
              {inTwo(line, (l.cw - 44 - 28) / grown, size)}
            </Text>
          </View>
        </Pane>
      </Pressable>
    </Animated.View>
  );
}

const WHO: readonly { wear: LookId; look: [number, number] }[] = [
  { wear: "party", look: [0.8, 0.2] },
  { wear: "sleuth", look: [0, 0.3] },
  { wear: "crown", look: [-0.8, 0.2] },
];
/** A few of them in their hats, with the middle one telling something. */
function Crowd({ size, still }: { size: number; still: boolean }) {
  const bob = useFloat(still, 1900);
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: size * 0.42, paddingTop: size * 0.7 }}>
      {WHO.map(({ wear }, i) => (
        <Animated.View key={wear} style={{ transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: i === 1 ? [size * 0.06, -size * 0.06] : [-size * 0.03, size * 0.03] }) }] }}>
          <Oo size={i === 1 ? size * 1.16 : size * 0.9} still={still} wear={wear} mood={i === 1 ? "wow" : "calm"} />
        </Animated.View>
      ))}
    </View>
  );
}

/** The phone flat on a table, seen from above: a side for each, with the same two pads, and Oo in between. */
function Flat({ tall, still }: { tall: number; still: boolean }) {
  const turn = useFloat(still, 2300);
  const wide = tall * 0.62;
  const eye = tall * 0.13;
  const pads = (far: boolean) => (
    <View style={{ position: "absolute", left: 6, right: 6, ...(far ? { top: 6, flexDirection: "row-reverse" } : { bottom: 6, flexDirection: "row" }), gap: 4 }}>
      {[LIE, TROO].map((color) => (
        <View key={color} style={{ flex: 1, height: tall * 0.2, borderRadius: 5, backgroundColor: mix("#0b1220", color, 0.72), borderWidth: 1, borderColor: color }} />
      ))}
    </View>
  );
  const fist = (far: boolean) => (
    <Text allowFontScaling={false} style={{ fontSize: tall * 0.34, lineHeight: tall * 0.44, transform: [{ rotate: far ? "180deg" : "0deg" }] }}>
      🖐️
    </Text>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: tall * 0.12 }}>
      <View style={{ alignSelf: "flex-start" }}>{fist(true)}</View>
      <View style={{ width: wide, height: tall, borderRadius: tall * 0.1, borderWidth: 2, borderColor: withAlpha("#ffffff", 0.75), backgroundColor: "#0a1122", overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
        <View style={{ position: "absolute", left: 0, right: 0, top: 0, height: "50%", backgroundImage: `linear-gradient(180deg, ${withAlpha(N.hue.orange, 0.5)} 0%, ${withAlpha(N.hue.orange, 0)} 100%)` }} />
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "50%", backgroundImage: `linear-gradient(0deg, ${withAlpha(N.hue.sky, 0.5)} 0%, ${withAlpha(N.hue.sky, 0)} 100%)` }} />
        {pads(true)}
        {pads(false)}
        <Animated.View style={{ width: ooWidth(eye), height: eye, transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] }) }] }}>
          <Oo size={eye} still thick={false} wear={null} />
        </Animated.View>
      </View>
      <View style={{ alignSelf: "flex-end" }}>{fist(false)}</View>
    </View>
  );
}
