import { router } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { openSettings } from "../lib/settingsPanel";

/**
 * Settings is no longer a page of its own: it's a glass screen in the 3D sky, in front of whatever
 * page it's opened from (the owner asked for this in December 2026; `SettingsPanel`). A link that
 * still comes here opens that screen over the page underneath.
 */
export default function SettingsRoute() {
  useEffect(() => {
    openSettings();
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, []);
  return <View style={{ flex: 1 }} />;
}
