/**
 * The app for the stand-in iPhone (phone.mjs): one page of night sky with the game's card on it, and the
 * game around it, just as the app has it (mobile/src/app/_layout.tsx).
 */
import { useEffect } from "react";
import { AppRegistry, LogBox, StyleSheet, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StarField } from "../../../mobile/src/components/StarField";
import { TrooliesCard } from "../../../mobile/src/components/troolies/TrooliesCard";
import { WithTroolies } from "../../../mobile/src/components/troolies/WithTroolies";
import { SettingsProvider, useSettings } from "../../../mobile/src/lib/settings";
import { loadSoundSetting, setSoundActive } from "../../../mobile/src/lib/sound";

function Page() {
  const { reduceMotion } = useSettings();
  useEffect(() => {
    void loadSoundSetting().then(() => setSoundActive(true));
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: "#04060d", justifyContent: "flex-end", padding: 18 }}>
      <View style={StyleSheet.absoluteFill}>
        <StarField reduceMotion={reduceMotion} />
      </View>
      <TrooliesCard />
    </View>
  );
}

function App() {
  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <WithTroolies>
          <Page />
        </WithTroolies>
      </SettingsProvider>
    </SafeAreaProvider>
  );
}
// (Only its bar over the page: what it would say is told all the same.)
LogBox.ignoreAllLogs(true);
AppRegistry.registerComponent("main", () => App);
