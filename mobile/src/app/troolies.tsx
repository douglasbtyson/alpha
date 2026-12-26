import { router } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { openTroolies } from "../lib/troolies/panel";

/**
 * A link to Troolies (troonooz://troolies) opens the game over the page underneath: like Settings,
 * it's a place in the 3D sky, not a page of its own (components/troolies/WithTroolies.tsx).
 */
export default function TrooliesRoute() {
  useEffect(() => {
    openTroolies();
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, []);
  return <View style={{ flex: 1 }} />;
}
