import { requireOptionalNativeModule } from "expo";
import { useEffect } from "react";

/** Expo's keep-awake module, already in the app (Expo itself depends on it). Null where it isn't (the web preview). */
interface KeepAwakeModule {
  activate(tag: string): Promise<boolean>;
  deactivate(tag: string): Promise<boolean>;
}

let native: KeepAwakeModule | null | undefined;
function keepAwakeModule(): KeepAwakeModule | null {
  if (native === undefined) {
    try {
      native = requireOptionalNativeModule<KeepAwakeModule>("ExpoKeepAwake");
    } catch {
      native = null;
    }
  }
  return native;
}

const TAG = "troonooz-audit";

/**
 * Keeps the iPhone's screen on while `on` is true (a review is running and troonooz is open), so it
 * doesn't dim and lock while you watch. iOS lets the screen sleep again as soon as you leave the app.
 * Two things that each need it on go by a `tag` of their own, so one ending doesn't end the other's.
 */
export function useKeepAwake(on: boolean, tag: string = TAG): void {
  useEffect(() => {
    const mod = keepAwakeModule();
    if (!on || !mod) return;
    mod.activate(tag).catch(() => {});
    return () => {
      mod.deactivate(tag).catch(() => {});
    };
  }, [on, tag]);
}
