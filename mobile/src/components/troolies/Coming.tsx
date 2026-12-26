import { StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import type { DayPlanet } from "../../lib/troolies/days";
import { capsSize, lineSize } from "../../lib/troolies/layout";
import { Pane } from "./Glass";
import { NAVY, sciFi, useGrown, zeros } from "./look";
import { SmallPlanet, skinOf } from "./Planet";

/** The next day's flight: its planet, the Big One at its end, and whether its day has begun (the last one landed past midnight). */
export interface Next {
  planet: DayPlanet;
  /** Its name; "It's back: …" for one you've met, "Big news: …" for one from this week's (`billing`). */
  boss: string | null;
  today: boolean;
}

/** How tall the plate is, on a small iPhone and on the others. */
export const COMING_H = { small: 54, tall: 60 };
/** Between what's on the plate and at its ends; what its words leave of its width to the planet, with its border. */
const GAP = 19;
const END = 13;
const wordsRoom = (width: number, planet: number) => width - planet - 2 * GAP - END - 3;

/**
 * What tomorrow brings, on a plate: its planet and the Big One at the end. It's what brings you back,
 * so it stays put over the landing's buttons, and once the day's flight is flown it's in the middle of
 * the title screen. `left`: how long until then ("8h 12m"). A tag says how many days in a row it would make.
 */
export function Coming({ planet, boss, today, streak, small, left, width }: Next & { streak: number; small: boolean; left?: string; /** The plate's: its Big One's name is as large as fits on one line. */ width: number }) {
  const loaded = useSciFi();
  const ball = small ? 30 : 34;
  const color = skinOf(planet.id).ring;
  const when = today ? "Today" : "Tomorrow";
  const room = wordsRoom(width, ball);
  const grown = useGrown(1.1);
  const label = left && !today ? `${planet.name} IN ${left.toUpperCase()}` : `${when.toUpperCase()} IS ${planet.name}`;
  return (
    <View accessible accessibilityLabel={`${when} is ${planet.name}${left ? `, in ${left}` : ""}. ${boss ? `The Big One. ${boss}.` : planet.rule} It would be day ${streak + 1} in a row.`}>
      <Pane color={color} fill={NAVY} pad={0} depth={12} solid={0.94} radius={17}>
        <View style={{ height: small ? COMING_H.small : COMING_H.tall, flexDirection: "row", alignItems: "center", gap: GAP, paddingLeft: GAP, paddingRight: END }}>
          <SmallPlanet id={planet.id} size={ball} />
          <View style={{ flex: 1 }}>
            <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[sciFi(loaded, 0.9), { color, fontSize: capsSize(label, room, 11.5, 0.9) }]}>
              {zeros(label, loaded)}
            </Text>
            <Text maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.boss, { fontSize: lineSize(boss ?? planet.rule, room / grown, 16, 12) }]}>
              {boss ?? planet.rule}
            </Text>
          </View>
        </View>
      </Pane>
      <View style={[styles.day, { borderColor: color }]}>
        <Text allowFontScaling={false} style={[sciFi(loaded, 0.5), { color, fontSize: 10 }]}>
          {zeros(streak ? `MAKES ${streak + 1} IN A ROW` : "DAY 1", loaded)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  boss: { color: "#ffffff", lineHeight: 21, fontWeight: "800", marginTop: 2 },
  day: { position: "absolute", right: 14, top: -13, paddingHorizontal: 9, height: 20, borderRadius: 10, borderWidth: 1.2, backgroundColor: "#12101f", justifyContent: "center" },
});
