import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

/**
 * This iPhone's model identifier ("iPhone16,1"), from expo-device's native part, which is only in
 * builds made after December 18, 2026: without it (an earlier build, or a web browser) the model
 * isn't known and this is null.
 *
 * It asks for the native part by name and never loads the expo-device package itself. Loading a
 * package whose native part is missing can't be caught: a `require` that throws while the app is
 * running is reported as a fatal error before any try/catch sees it, and the app closes. That
 * crashed build 1.3.0 (10) when Settings' shortcut step was shown (December 18, 2026).
 */
export function deviceModelId(): string | null {
  if (Platform.OS !== "ios") return null;
  try {
    const id = requireOptionalNativeModule<{ modelId?: unknown }>("ExpoDevice")?.modelId;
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
