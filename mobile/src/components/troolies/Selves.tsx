import { StyleSheet, Text, View } from "react-native";
import { withAlpha } from "../../lib/glass";
import { wordsSize } from "../../lib/troolies/layout";
import { fitted } from "../../lib/troolies/looks";
import { FLIERS, FLIER_IDS, calledAs, type FlierId } from "../../lib/troolies/week";
import { GOLD, MAX_TEXT, N } from "./look";
import { Oo, ooWidth, upOf } from "./Oo";

/** How many stand in the row at most, how wide each one's place is, how big its eyes are and how much room there is over them for a hat, and its name (points). */
const ROW = { most: 5, wide: 72, eye: 19, over: 9, name: 11.5 };

/**
 * Everybody you've been so far (week.ts), side by side like an old class photo, each in its costume and
 * the newest one in gold: the last few of them, and how many of all the kinds of flier that makes.
 */
export function Selves({ ids, width }: { ids: readonly FlierId[]; width: number }) {
  const row = ids.slice(-ROW.most);
  const wide = Math.min(ROW.wide, width / row.length);
  const names = row.map((id) => calledAs(id).replace(/^the /, ""));
  const size = Math.min(...names.map((name) => wordsSize(name, wide - 6, ROW.name, 8)));
  return (
    <View accessible accessibilityLabel={`You’ve been ${ids.length} of the ${FLIER_IDS.length} kinds of flier so far: ${ids.map(calledAs).join(", ")}.`} style={{ alignItems: "center" }}>
      <View style={{ flexDirection: "row" }}>
        {row.map((id, i) => {
          const you = i === row.length - 1;
          const { eye, down } = fitted(ROW.eye, upOf(FLIERS[id].wears), ROW.over);
          return (
            <View key={id} style={{ width: wide, alignItems: "center", opacity: you ? 1 : 0.8 }}>
              {you ? <View style={styles.light} /> : null}
              <View style={{ height: ROW.over + ROW.eye, paddingTop: ROW.over + down }}>
                <View style={{ width: ooWidth(eye) }}>
                  <Oo size={eye} still mood={you ? "wink" : "calm"} wear={FLIERS[id].wears} />
                </View>
              </View>
              <Text allowFontScaling={false} numberOfLines={2} style={{ color: you ? GOLD : N.text2, fontSize: size, lineHeight: size * 1.25, fontWeight: "800", textAlign: "center", marginTop: 10 }}>
                {names[i]}
              </Text>
            </View>
          );
        })}
      </View>
      <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.count}>
        {`${ids.length} of ${FLIER_IDS.length} kinds so far`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  light: { position: "absolute", top: -ROW.eye * 0.5, width: 96, height: 80, borderRadius: 48, backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha(GOLD, 0.2)} 0%, ${withAlpha(GOLD, 0.06)} 45%, ${withAlpha(GOLD, 0)} 70%)` },
  count: { color: N.text2, fontSize: 15.5, lineHeight: 22, fontWeight: "600", textAlign: "center", marginTop: 7 },
});
