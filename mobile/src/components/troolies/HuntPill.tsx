import { Pressable, StyleSheet, Text } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import type { Trick } from "../../lib/troolies/types";
import { TRICKS } from "../../lib/troolies/tricks";
import { feel } from "./feel";
import { GOLD, INK, sciFi } from "./look";

/** Off after one more lie of a kind, for the look it earns: three stories in a line-up, and one of them is it (Hunt.tsx). */
export function HuntPill({ trick, color, even, onPress }: { trick: Trick; color: string; /** That kind has got you: here's your chance. */ even?: boolean; onPress(): void }) {
  const loaded = useSciFi();
  // (Solid when it's gold: mixed into the dark it turns muddy.)
  const gold = color === GOLD;
  return (
    <Pressable
      onPress={() => {
        feel.tap();
        onPress();
      }}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={`${even ? "Get even" : "Hunt one"}: ${TRICKS[trick].many}`}
      accessibilityHint="Shows three stories, and one of them is it"
      style={({ pressed }) => [styles.pill, { borderColor: color, backgroundColor: gold ? GOLD : mix("#0b1220", color, 0.34), boxShadow: `0px 0px 12px ${withAlpha(color, 0.45)}, 0px 3px 0px ${mix(color, "#000000", 0.6)}`, transform: [{ translateY: pressed ? 2 : 0 }] }]}
    >
      <Text allowFontScaling={false} style={[sciFi(loaded, 0.7), { color: gold ? INK : "#ffffff", fontSize: 12 }]}>
        {even ? "GET EVEN" : "HUNT ONE"}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { height: 34, borderRadius: 17, borderWidth: 1.4, paddingHorizontal: 13, justifyContent: "center" },
});
