import { Orbitron_700Bold } from "@expo-google-fonts/orbitron/700Bold";
import { useFonts } from "expo-font";

/**
 * The futuristic lettering for the section names above My HQ's spheres (the owner asked for
 * "futuristic sci-fi text" in December 2026): Orbitron Bold, an open font (SIL Open Font License)
 * that ships inside the app, so nothing is fetched.
 */
export const SCI_FI = "Orbitron_700Bold";

/** Loads the lettering; true once it can be used. Until then (a moment, the first time), the system's own bold letters show, spaced out. */
export function useSciFi(): boolean {
  const [loaded] = useFonts({ [SCI_FI]: Orbitron_700Bold });
  return loaded;
}
