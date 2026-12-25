/** The preview's page (preview.mjs): the bottom of Settings, in the starry sky, with the way into the game around it, as in the app. */
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { StarField } from "../../mobile/src/components/StarField";
import { TrooliesCard } from "../../mobile/src/components/troolies/TrooliesCard";
import { WithTroolies } from "../../mobile/src/components/troolies/WithTroolies";
import { loadSoundSetting, setSoundActive, setSoundOn, useSoundOn } from "../../mobile/src/lib/sound";
import { useSettings } from "../../mobile/src/lib/settings";

function Page() {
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
        {/* Settings' own cards, only hinted at. */}
        <View style={[styles.card, { height: 54 }]} />
        <View style={[styles.card, { height: 96 }]} />
        <TrooliesCard style={{ marginTop: 26 }} />
        <Text style={styles.note}>Troolies lives at the bottom of Settings. Tap it to fly in.</Text>
        <Pressable accessibilityRole="switch" accessibilityState={{ checked: sound }} onPress={() => setSoundOn(!sound)} style={styles.sound}>
          <Text style={styles.soundText}>Sound: {sound ? "on" : "off"}</Text>
        </Pressable>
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
    const t = setTimeout(() => setShared(null), 5000);
    return () => clearTimeout(t);
  }, [shared]);
  return shared ? (
    // (Copied, it only says so, and goes by itself: a tap goes through to the game.)
    <Pressable pointerEvents={shared.copied ? "none" : "auto"} accessibilityRole="button" accessibilityLabel="Close" onPress={() => setShared(null)} style={styles.shared}>
      <Text style={styles.sharedTitle}>{shared.copied ? "Copied, ready to paste ✓" : "Copy these words to share them"}</Text>
      <Text selectable style={styles.sharedWords}>
        {shared.message}
      </Text>
    </Pressable>
  ) : null;
}

function App() {
  useEffect(() => {
    void loadSoundSetting();
    const follow = () => setSoundActive(document.visibilityState === "visible");
    follow();
    document.addEventListener("visibilitychange", follow);
    return () => document.removeEventListener("visibilitychange", follow);
  }, []);
  return (
    <View style={{ flex: 1 }}>
      <WithTroolies>
        <Page />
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
  shared: { position: "absolute", bottom: 34, alignSelf: "center", width: "88%", maxWidth: 380, paddingHorizontal: 18, paddingVertical: 13, borderRadius: 18, backgroundColor: "rgba(15, 23, 42, 0.97)", borderWidth: 1, borderColor: "rgba(94, 234, 212, 0.6)" },
  sharedTitle: { color: "#5eead4", fontSize: 15, fontWeight: "700" },
  sharedWords: { color: "#e6ebf5", fontSize: 14.5, lineHeight: 20, marginTop: 6 },
});

createRoot(document.getElementById("root")).render(<App />);
