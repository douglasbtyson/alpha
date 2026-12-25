import { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { withAlpha } from "../../lib/glass";
import { lookOf, lookFor, lookProgress, type LookId } from "../../lib/troolies/looks";
import type { Layout } from "../../lib/troolies/layout";
import { useProgress } from "../../lib/troolies/store";
import type { Trick } from "../../lib/troolies/types";
import { feel } from "./feel";
import { Pane } from "./Glass";
import { GOLD, LOCKED, MAX_TEXT, N, sciFi } from "./look";
import { bounce, from01, useArrive } from "./motion";
import { Oo, ooWidth, upOf } from "./Oo";

/** How far along a look is, a dot for each one caught; past seven, in numbers. `last`: how the newest of them comes in. */
export function Dots({ have, goal, size = 7, color = GOLD, last }: { have: number; goal: number; size?: number; color?: string; last?: Animated.Value }) {
  if (goal > 7)
    return (
      <Text allowFontScaling={false} style={{ color: have ? color : N.text3, fontSize: Math.max(12.5, size * 1.9), fontWeight: "800" }}>
        {have}/{goal}
      </Text>
    );
  return (
    <View style={{ flexDirection: "row", gap: size * 0.62 }}>
      {Array.from({ length: goal }, (_, i) => (
        <View key={i} style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1, borderColor: withAlpha(color, 0.45) }}>
          {i < have ? <Animated.View style={[{ margin: -1, width: size, height: size, borderRadius: size / 2, backgroundColor: color, boxShadow: `0px 0px ${size}px ${withAlpha(color, 0.7)}` }, last && i === have - 1 ? { opacity: from01(last, 0, 1), transform: [{ scale: from01(last, 3.4, 1, true) }] } : null]} /> : null}
        </View>
      ))}
    </View>
  );
}

/**
 * Next to a trick's name once a story is told: what catching enough of its lies gets Oo, how far along
 * that is, and the look itself, only a shape until it's yours. `caught`: this one counted, and its dot comes
 * down last. `soon`: the look was just earned, and is about to be put on.
 */
export function TowardLook({ trick, caught, soon, still }: { trick: Trick; caught: boolean; soon: boolean; still: boolean }) {
  const progress = useProgress();
  const land = useArrive(still, caught ? 780 : 0, 400, true);
  const look = lookFor(trick);
  const { have, goal, earned } = lookProgress(look, progress);
  const shown = earned && !soon;
  const eye = 17;
  return (
    <View accessible accessibilityLabel={shown ? `Oo's look for this trick: ${look.name}` : `Catch ${goal - have} more like it, and Oo gets ${look.prize}`} style={{ flexDirection: "row", alignItems: "flex-end", gap: 11, height: 32, marginTop: -10 }}>
      {shown ? null : (
        <View style={{ alignItems: "flex-end", gap: 4, paddingBottom: 4 }}>
          <Text allowFontScaling={false} style={{ color: have >= goal ? GOLD : N.text2, fontSize: 12, lineHeight: 15, fontWeight: "700" }}>
            {have >= goal ? "Caught them all" : `For ${look.prize}`}
          </Text>
          <Dots have={have} goal={goal} last={caught ? land : undefined} />
        </View>
      )}
      <View style={{ width: ooWidth(eye), marginRight: 4 }}>
        <Oo size={eye} still wear={look.id} thick={false} color={shown ? undefined : LOCKED.oo} ink={shown ? null : LOCKED.ink} />
      </View>
    </View>
  );
}

/** A gold plate that says Oo has a new look, over the top left corner of the true story's glass (its picture is in the right one). */
export function NewLookPlate({ id, l, top, still }: { id: LookId; l: Layout; top: number; still: boolean }) {
  const loaded = useSciFi();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => bounce(v, 1, 5, 80).start(), [v]);
  return (
    <Animated.View pointerEvents="none" accessibilityLiveRegion="polite" accessible accessibilityLabel={`New look for Oo: ${lookOf(id).name}`} style={[styles.plate, { top: top - (l.small ? 9 : 14), left: l.left + 26, opacity: from01(v, 0, 1), transform: still ? [] : [{ scale: from01(v, 0.3, 1, true) }] }]}>
      <Text allowFontScaling={false} numberOfLines={1} style={[sciFi(loaded, 0.7), { color: GOLD, fontSize: 11 }]}>
        NEW LOOK <Text style={{ color: "#ffffff" }}>{lookOf(id).name.toUpperCase()}</Text>
      </Text>
    </Animated.View>
  );
}

/** Oo's new looks, once a flight or a Rush is over: each one on, and its name; one by itself with what Oo has to say about it, several side by side. `first`: the first ever, which is also when Oo is introduced. */
export function NewLooks({ looks, first = false, worn = false, still, delay = 0, onAll }: { looks: readonly LookId[]; first?: boolean; /** Oo has it on right above this, so one by itself has no picture. */ worn?: boolean; still: boolean; delay?: number; onAll?(): void }) {
  const loaded = useSciFi();
  const v = useArrive(still, delay, 620, true);
  const several = looks.length > 1;
  const eye = several ? 32 : 38;
  // Room over them all for the tallest.
  const over = Math.max(4, ...looks.map((id) => upOf(id) * eye));
  return (
    <Animated.View style={{ opacity: from01(v, 0, 1), transform: still ? [] : [{ scale: from01(v, 0.86, 1, true) }] }}>
      <Pressable
        disabled={!onAll}
        onPress={() => {
          feel.tap();
          onAll?.();
        }}
        accessibilityRole={onAll ? "button" : undefined}
        accessibilityLabel={`New for Oo: ${looks.map((id) => lookOf(id).name).join(", ")}`}
        accessibilityHint={onAll ? "Opens all of Oo’s looks" : undefined}
      >
        <Pane color={GOLD} pad={16} depth={20}>
          {/* (The way to the rest is up here with its name: below, it was under what the landing keeps at its foot.) */}
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", columnGap: 12 }}>
            <Text maxFontSizeMultiplier={1.15} accessibilityRole="header" style={[sciFi(loaded, 1.2), { color: GOLD, fontSize: 12, flexShrink: 1 }]}>
              {first ? "MEET Oo. IT LIKES HATS." : several ? "NEW LOOKS FOR Oo" : lookOf(looks[0]!).days ? "YOURS TO KEEP" : "A NEW LOOK FOR Oo"}
            </Text>
            {onAll ? (
              <Text maxFontSizeMultiplier={1.15} style={{ color: N.link, fontSize: 15, lineHeight: 18, fontWeight: "600" }}>
                {"See\u00a0all\u00a0›"}
              </Text>
            ) : null}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-evenly", rowGap: 6, marginTop: 10 }}>
            {looks.map((id) =>
              several ? (
                <View key={id} style={{ width: "33%", alignItems: "center" }}>
                  <View style={{ paddingTop: over, paddingBottom: 11 }}>
                    <Oo size={eye} still={still} wear={id} />
                  </View>
                  <Text maxFontSizeMultiplier={1.15} numberOfLines={2} style={{ color: "#ffffff", fontSize: 14, lineHeight: 18, fontWeight: "800", textAlign: "center" }}>
                    {lookOf(id).name}
                  </Text>
                  {/* (Oo has had the season's look on all along: what's new is that it stays.) */}
                  {lookOf(id).days ? (
                    <Text maxFontSizeMultiplier={1.15} style={{ color: N.text2, fontSize: 12.5, lineHeight: 17 }}>
                      Yours to keep
                    </Text>
                  ) : null}
                </View>
              ) : (
                <View key={id} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 20 }}>
                  {worn ? null : (
                    <View style={{ width: ooWidth(eye), marginLeft: 10, paddingTop: over, paddingBottom: 8 }}>
                      <Oo size={eye} still={still} wear={id} />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text maxFontSizeMultiplier={MAX_TEXT} style={{ color: "#ffffff", fontSize: 18, lineHeight: 23, fontWeight: "800" }}>
                      {lookOf(id).name}
                    </Text>
                    <Text maxFontSizeMultiplier={MAX_TEXT} style={{ color: N.text2, fontSize: 15, lineHeight: 20.5, marginTop: 2 }}>
                      {lookOf(id).line}
                    </Text>
                  </View>
                </View>
              ),
            )}
          </View>
        </Pane>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  plate: { position: "absolute", height: 28, borderRadius: 14, paddingHorizontal: 13, alignItems: "center", justifyContent: "center", borderWidth: 1.4, borderColor: GOLD, backgroundColor: "#1c1708", boxShadow: `0px 0px 16px ${withAlpha(GOLD, 0.55)}` },
});
