import * as Haptics from "expo-haptics";
import { Platform } from "react-native";
import { zap } from "./sound";

/**
 * A tap on a screen: the iPhone's light tick, and a soft circuit zap (the owner asked for the zap in
 * December 2026; lib/sound.ts).
 */
export function tap(): void {
  if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
  zap();
}
