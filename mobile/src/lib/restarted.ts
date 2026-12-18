import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * When troonooz restarts itself to install an update, iOS hands it the link it was last opened with
 * again. If that was the shortcut's troonooz://scan, the app came back on "No screenshot to review"
 * (the owner saw this in December 2026). So a restart is noted just before it happens, and a scan
 * link that arrives right after one is taken as the restart, not as a new double-tap.
 */
const KEY = "troonooz.restarted";
/** How long after a restart a scan link is still taken as the restart's (ms). */
export const RESTART_WINDOW_MS = 60_000;

export function justRestarted(notedAt: number | null, now: number): boolean {
  return notedAt !== null && Number.isFinite(notedAt) && now >= notedAt && now - notedAt < RESTART_WINDOW_MS;
}

export async function noteRestart(now = Date.now()): Promise<void> {
  await AsyncStorage.setItem(KEY, String(now)).catch(() => {});
}

/** Whether the app just restarted itself; asking takes the note away, so it counts once. */
export async function takeRestart(now = Date.now()): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw === null) return false;
    await AsyncStorage.removeItem(KEY);
    return justRestarted(Number(raw), now);
  } catch {
    return false;
  }
}
