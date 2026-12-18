import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import type { Client } from "./api";
import { bannerStyle, notificationPermission, registerForNotifications } from "./notifications";
import { setupSteps, setupSummary, shortcutLink, type SetupFacts, type SetupStep } from "./setup";
import { useSettings } from "./settings";

export interface SetupCheck {
  facts: Omit<SetupFacts, "now">;
  /** The shortcut's iCloud link saved on your troonooz server (makes adding it one tap), or null. */
  shortcutUrl: string | null;
  /** False when the server couldn't be asked (not connected, offline, or a server from before one-tap setup). */
  serverAnswered: boolean;
}

/**
 * Finds out where each step of the double-tap review setup stands: asks iOS about notifications and
 * banners, registers this iPhone with your troonooz server (proof it can reach you), and asks the
 * server when the shortcut last sent a review.
 */
export async function checkSetup(client: Client | null): Promise<SetupCheck> {
  const [permission, banners, info] = await Promise.all([
    notificationPermission().catch(() => null),
    bannerStyle().catch(() => "unknown" as const),
    client ? client.setup().catch(() => null) : Promise.resolve(null),
  ]);
  const registered = permission === "granted" && client ? await registerForNotifications(client) : permission === "granted" ? false : null;
  // null: the shortcut has never sent a review. Missing: the server didn't say (offline, or from before the checklist).
  const shortcutUsedAt = info && info.last_shortcut_at !== undefined ? info.last_shortcut_at : undefined;
  return {
    facts: {
      permission,
      registered,
      banners,
      connected: client !== null,
      shortcutUsedAt,
      ...(info?.shortcut_way ? { shortcutWay: info.shortcut_way } : {}),
      needsKey: info?.needs_key === true,
    },
    shortcutUrl: shortcutLink(info?.shortcut_url),
    serverAnswered: info !== null,
  };
}

export interface SetupStatus {
  steps: SetupStep[];
  summary: ReturnType<typeof setupSummary>;
  /** Null until the first check finishes. */
  check: SetupCheck | null;
  /** Look again now (for example right after turning on notifications). */
  refresh(): void;
  /** Use this shortcut link from now on (just saved on the server). */
  setShortcutUrl(url: string | null): void;
}

const CHECKING: SetupFacts = { permission: null, registered: null, banners: null, connected: true, shortcutUsedAt: undefined, now: 0 };

/**
 * Where each setup step stands, checked again whenever you come back to troonooz (for example from
 * Settings). With `initial` (a check just made), it starts from that instead of checking again.
 */
export function useSetupStatus(initial?: SetupCheck): SetupStatus {
  const { client } = useSettings();
  const [check, setCheck] = useState<SetupCheck | null>(initial ?? null);
  const [tick, setTick] = useState(0);
  const latest = useRef(0);
  const fresh = useRef(initial !== undefined);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") setTick((t) => t + 1);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (fresh.current) {
      fresh.current = false;
      return;
    }
    const run = ++latest.current;
    checkSetup(client)
      .then((result) => {
        if (run === latest.current) setCheck(result);
      })
      .catch(() => {});
  }, [client, tick]);

  const refresh = useCallback(() => setTick((t) => t + 1), []);
  const setShortcutUrl = useCallback((url: string | null) => setCheck((prev) => (prev ? { ...prev, shortcutUrl: url } : prev)), []);
  const steps = setupSteps(check ? { ...check.facts, now: Date.now() } : { ...CHECKING, connected: client !== null });
  return { steps, summary: setupSummary(steps), check, refresh, setShortcutUrl };
}
