import * as Haptics from "expo-haptics";
import { Platform } from "react-native";
import { warp, whoosh, zap } from "./sound";

/**
 * A tap on a screen: the iPhone's light tick, and a sound (lib/sound.ts): a soft circuit zap; or,
 * when the tap expands or minimizes a screen, a whoosh; or, when it goes to a new screen, the warp,
 * a futuristic zap (the owner asked for the zap, and then for the whoosh and the warp, in December
 * 2026). `null`: just the tick (the sound comes from what the tap sets off).
 */
export function tap(sound: "zap" | "whoosh" | "warp" | null = "zap"): void {
  if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
  if (sound === "zap") zap();
  else if (sound === "whoosh") whoosh();
  else if (sound === "warp") warp();
}
