/** The preview's page (preview.mjs): the bottom of Settings, in the starry sky, with the way into the game around it, as in the app. */
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { StarField } from "../../mobile/src/components/StarField";
import { SmallPlanet } from "../../mobile/src/components/troolies/Planet";
import { TrooliesCard } from "../../mobile/src/components/troolies/TrooliesCard";
import { WithTroolies } from "../../mobile/src/components/troolies/WithTroolies";
import { loadSoundSetting, setSoundActive, setSoundOn, useSoundOn } from "../../mobile/src/lib/sound";
import { useSettings } from "../../mobile/src/lib/settings";
import { dayNamed, planetOf } from "../../mobile/src/lib/troolies/days";
import { WEEK, comeBack, peek } from "./peek";

/** `day`: the day that's being looked at, when it isn't today. */
function Page({ day, onDay }) {
  const { reduceMotion } = useSettings();
  const sound = useSoundOn();
  // In the middle of the window to begin with; then its top stays where it is as the card grows with Oo's hats, as in the app.
  const { width, height } = useWindowDimensions();
  const [top, setTop] = useState(null);
  useEffect(() => setTop(null), [width, height]);
  return (
    <View style={[styles.page, top !== null && { justifyContent: "flex-start", paddingTop: top }]}>
      <View style={StyleSheet.absoluteFill}>
        <StarField reduceMotion={reduceMotion} />
      </View>
      <View style={styles.settings} onLayout={(e) => (top === null && e.nativeEvent.layout.height > 300 ? setTop(Math.max(18, e.nativeEvent.layout.y)) : undefined)}>
        <Text style={styles.title}>Settings</Text>
        {/* Settings' own cards, only hinted at, where there's room. */}
        {height > 760 ? <View style={[styles.card, { height: 54 }]} /> : null}
        {height > 860 ? <View style={[styles.card, { height: 96 }]} /> : null}
        <TrooliesCard style={{ marginTop: height > 760 ? 26 : 8 }} />
        <Text style={styles.note}>{"Troolies lives at the bottom of Settings.\nTap it to fly in."}</Text>
        <Pressable accessibilityRole="switch" accessibilityState={{ checked: sound }} onPress={() => setSoundOn(!sound)} style={styles.sound}>
          <Text style={styles.soundText}>Sound: {sound ? "on" : "off"}</Text>
        </Pressable>
        <View style={styles.ahead}>
          <Text style={styles.aheadTitle}>{day ? `It’s ${dayNamed(planetOf(day))}, January ${Number(day.slice(8))}` : "Every day flies differently"}</Text>
          <Text style={styles.aheadNote}>{day ? "Your fourth week, with the days before it flown for you. Your own game is safe." : "Look ahead to any day of your fourth week. (Only on this page.)"}</Text>
          <View style={styles.week}>
            {WEEK.map((d) => {
              const planet = planetOf(d);
              return (
                <Pressable key={d} accessibilityRole="button" accessibilityLabel={`Look ahead to ${dayNamed(planet)}`} accessibilityState={{ selected: d === day }} onPress={() => onDay(d)} style={[styles.day, d === day && styles.chosen]}>
                  <SmallPlanet id={planet.id} size={24} />
                  <Text allowFontScaling={false} style={styles.dayName}>
                    {dayNamed(planet).replace(/( Day|day|-day)$/, "")}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {day ? (
            <Pressable accessibilityRole="button" onPress={() => onDay(null)} style={[styles.sound, { minHeight: 38 }]}>
              <Text style={styles.soundText}>Back to your own game</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** What the Share sheet would send: says that the words were copied, and shows them; to copy by hand when the browser wouldn't. */
function Shared() {
  const [shared, setShared] = useState(null);
  useEffect(() => {
    const tell = (e) => setShared(e.detail);
    window.addEventListener("troolies-shared", tell);
    return () => window.removeEventListener("troolies-shared", tell);
  }, []);
  useEffect(() => {
    if (!shared?.copied) return;
    const t = setTimeout(() => setShared(null), 2600);
    return () => clearTimeout(t);
  }, [shared]);
  if (!shared) return null;
  // (Copied, it only says so, at the top, over nothing anybody would tap, and goes by itself.)
  if (shared.copied)
    return (
      <View pointerEvents="none" style={styles.copied}>
        <Text style={styles.sharedTitle}>Copied, ready to paste ✓</Text>
      </View>
    );
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setShared(null)} style={styles.shared}>
      <Text style={styles.sharedTitle}>Copy these words to share them</Text>
      <Text selectable style={styles.sharedWords}>
        {shared.message}
      </Text>
    </Pressable>
  );
}

function App() {
  const [day, setDay] = useState(null);
  const look = async (to) => {
    if (to) await peek(to);
    else comeBack();
    setDay(to);
  };
  useEffect(() => {
    void loadSoundSetting();
    const follow = () => setSoundActive(document.visibilityState === "visible");
    follow();
    document.addEventListener("visibilitychange", follow);
    return () => document.removeEventListener("visibilitychange", follow);
  }, []);
  return (
    <View style={{ flex: 1 }}>
      {/* (Everything starts anew on another day: what's moving goes by the clock.) */}
      <WithTroolies key={day}>
        <Page day={day} onDay={look} />
      </WithTroolies>
      <Shared />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#04060d", alignItems: "center", justifyContent: "center", padding: 18 },
  settings: { width: "100%", maxWidth: 420, padding: 18, borderRadius: 26, borderWidth: 1, borderColor: "rgba(148, 163, 184, 0.45)", backgroundColor: "rgba(20, 27, 45, 0.6)" },
  title: { color: "#f1f5f9", fontSize: 20, fontWeight: "700", textAlign: "center", marginBottom: 14 },
  card: { borderRadius: 16, marginTop: 10, backgroundColor: "rgba(148, 163, 184, 0.1)", borderWidth: 1, borderColor: "rgba(148, 163, 184, 0.14)" },
  note: { color: "#a9b4c8", fontSize: 14.5, lineHeight: 20, textAlign: "center", marginTop: 18 },
  sound: { alignSelf: "center", minHeight: 44, justifyContent: "center", paddingHorizontal: 18 },
  soundText: { color: "#7dd3fc", fontSize: 14.5, fontWeight: "600" },
  ahead: { borderTopWidth: 1, borderColor: "rgba(148, 163, 184, 0.2)", marginTop: 6, paddingTop: 12 },
  aheadTitle: { color: "#e6ebf5", fontSize: 14.5, fontWeight: "700", textAlign: "center" },
  aheadNote: { color: "#a9b4c8", fontSize: 13, lineHeight: 17, textAlign: "center", marginTop: 3 },
  week: { flexDirection: "row", justifyContent: "space-between", marginTop: 10 },
  day: { flex: 1, alignItems: "center", paddingTop: 9, paddingBottom: 6, borderRadius: 12, borderWidth: 1, borderColor: "transparent" },
  chosen: { borderColor: "rgba(94, 234, 212, 0.7)", backgroundColor: "rgba(94, 234, 212, 0.1)" },
  dayName: { color: "#cbd5e1", fontSize: 11, fontWeight: "600", marginTop: 7 },
  shared: { position: "absolute", bottom: 34, alignSelf: "center", width: "88%", maxWidth: 380, paddingHorizontal: 18, paddingVertical: 13, borderRadius: 18, backgroundColor: "rgb(15, 23, 42)", borderWidth: 1, borderColor: "rgba(94, 234, 212, 0.6)" },
  copied: { position: "absolute", top: 12, alignSelf: "center", paddingHorizontal: 16, paddingVertical: 8, borderRadius: 18, backgroundColor: "rgb(15, 23, 42)", borderWidth: 1, borderColor: "rgba(94, 234, 212, 0.6)" },
  sharedTitle: { color: "#5eead4", fontSize: 15, fontWeight: "700" },
  sharedWords: { color: "#e6ebf5", fontSize: 14.5, lineHeight: 20, marginTop: 6 },
});

createRoot(document.getElementById("root")).render(<App />);
