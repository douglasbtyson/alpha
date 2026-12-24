/** The preview's page (preview.mjs): the bottom of Settings, in the starry sky, with the way into the game around it, as in the app. */
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { StarField } from "../../mobile/src/components/StarField";
import { TrooliesCard } from "../../mobile/src/components/troolies/TrooliesCard";
import { WithTroolies } from "../../mobile/src/components/troolies/WithTroolies";
import { loadSoundSetting, setSoundActive, setSoundOn, useSoundOn } from "../../mobile/src/lib/sound";
import { useSettings } from "../../mobile/src/lib/settings";

function Page() {
  const { reduceMotion } = useSettings();
  const sound = useSoundOn();
  return (
    <View style={styles.page}>
      <View style={StyleSheet.absoluteFill}>
        <StarField reduceMotion={reduceMotion} />
      </View>
      <View style={styles.settings}>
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

/** Says so when words to share were copied. */
function Copied() {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const tell = () => setShown((n) => n + 1);
    window.addEventListener("troolies-copied", tell);
    return () => window.removeEventListener("troolies-copied", tell);
  }, []);
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => setShown(0), 1800);
    return () => clearTimeout(t);
  }, [shown]);
  return shown ? (
    <View pointerEvents="none" style={styles.copied}>
      <Text style={{ color: "#ffffff", fontSize: 15, fontWeight: "600" }}>Copied, ready to paste</Text>
    </View>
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
      <Copied />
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
  copied: { position: "absolute", bottom: 40, alignSelf: "center", paddingHorizontal: 18, paddingVertical: 11, borderRadius: 14, backgroundColor: "rgba(15, 23, 42, 0.95)", borderWidth: 1, borderColor: "rgba(94, 234, 212, 0.6)" },
});

createRoot(document.getElementById("root")).render(<App />);
