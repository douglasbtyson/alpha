import { Platform } from "react-native";

/**
 * This iPhone's model identifier ("iPhone16,1"), from expo-device. That's a native part of the app,
 * in builds made after December 18, 2026: without it (an earlier build, or a web browser) the model
 * isn't known and this is null.
 */
export function deviceModelId(): string | null {
  if (Platform.OS !== "ios") return null;
  try {
    // Loaded only when asked, so an app without it still starts.
    const id = (require("expo-device") as typeof import("expo-device")).modelId as unknown;
    return typeof id === "string" && id ? id : null;
  } catch {
    return null;
  }
}

/** The iPhone's iOS version as a whole number (17, 18, 26…), or null off iOS. */
export function iosVersion(): number | null {
  if (Platform.OS !== "ios") return null;
  const n = parseInt(String(Platform.Version), 10);
  return Number.isFinite(n) ? n : null;
}
