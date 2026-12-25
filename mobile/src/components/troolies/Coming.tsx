import { StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import type { DayPlanet } from "../../lib/troolies/days";
import { Pane } from "./Glass";
import { NAVY, sciFi, zeros } from "./look";
import { SmallPlanet, skinOf } from "./Planet";

/** The next day's flight: its planet, the Big One at its end, and whether its day has begun (the last one landed past midnight). */
export interface Next {
  planet: DayPlanet;
  /** Its name; "Round two: …" for one you've met, "Big news: …" for one from this week's. */
  boss: string | null;
  today: boolean;
}

/** How tall the plate is, on a small iPhone and on the others. */
export const COMING_H = { small: 54, tall: 60 };

/**
 * What tomorrow brings, on a plate: its planet and the Big One at the end. It's what brings you back,
 * so it stays put over the landing's buttons, and once the day's flight is flown it's in the middle of
 * the title screen. `left`: how long until then ("8h 12m"). A tag says how many days in a row it would make.
 */
export function Coming({ planet, boss, today, streak, small, left }: Next & { streak: number; small: boolean; left?: string }) {
  const loaded = useSciFi();
  const color = skinOf(planet.id).ring;
  const when = today ? "Today" : "Tomorrow";
  return (
    <View accessible accessibilityLabel={`${when} is ${planet.name}${left ? `, in ${left}` : ""}. ${boss ? `The Big One. ${boss}.` : planet.rule} It would be day ${streak + 1} in a row.`}>
      <Pane color={color} fill={NAVY} pad={0} depth={12} solid={0.94} radius={17}>
        <View style={{ height: small ? COMING_H.small : COMING_H.tall, flexDirection: "row", alignItems: "center", gap: 19, paddingLeft: 19, paddingRight: 13 }}>
          <SmallPlanet id={planet.id} size={small ? 30 : 34} />
          <View style={{ flex: 1 }}>
            <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[sciFi(loaded, 0.9), { color, fontSize: 11.5 }]}>
              {zeros(left && !today ? `${planet.name} IN ${left.toUpperCase()}` : `${when.toUpperCase()} IS ${planet.name}`, loaded)}
            </Text>
            <Text maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.boss}>
              {boss ?? planet.rule}
            </Text>
          </View>
        </View>
      </Pane>
      <View style={[styles.day, { borderColor: color }]}>
        <Text allowFontScaling={false} style={[sciFi(loaded, 0.6), { color, fontSize: 10.5 }]}>
          {zeros(`DAY ${streak + 1}`, loaded)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  boss: { color: "#ffffff", fontSize: 16, lineHeight: 21, fontWeight: "800", marginTop: 2 },
  day: { position: "absolute", right: 14, top: -10, paddingHorizontal: 9, height: 21, borderRadius: 10.5, borderWidth: 1.2, backgroundColor: "#12101f", justifyContent: "center" },
});
