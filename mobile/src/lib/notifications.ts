import { isRunningInExpoGo } from "expo";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useEffect, useRef } from "react";
import type { Client } from "./api";
import { bannerStyleFrom, type BannerStyle } from "./setup";
import { useSettings } from "./settings";

/** Push notifications need the installed app; Expo Go can't receive this project's notifications. */
export const notificationsAvailable = !isRunningInExpoGo();

// While troonooz is open, its own status banner shows the result, so don't also pop a notification.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export type NotificationPermission = "granted" | "denied" | "undetermined";

export async function notificationPermission(): Promise<NotificationPermission> {
  if (!notificationsAvailable) return "denied";
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? "granted" : p.canAskAgain ? "undetermined" : "denied";
}

/** How troonooz's banners show. Only you can change it (Settings → Notifications → troonooz → Banner Style). */
export async function bannerStyle(): Promise<BannerStyle> {
  if (!notificationsAvailable) return "unknown";
  const p = await Notifications.getPermissionsAsync();
  return bannerStyleFrom(p.granted, p.ios?.alertStyle);
}

/** Asks iOS for permission (once; after that only Settings can change it). */
export async function askForNotifications(): Promise<NotificationPermission> {
  if (!notificationsAvailable) return "denied";
  const p = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
  return p.granted ? "granted" : "denied";
}

/** Registers this iPhone with the server; false when it can't (no permission, offline, old server). */
export async function registerForNotifications(client: Client | null): Promise<boolean> {
  if (!client || !notificationsAvailable) return false;
  if ((await notificationPermission()) !== "granted") return false;
  try {
    await client.registerDevice(await pushToken());
    return true;
  } catch {
    return false;
  }
}

async function pushToken(): Promise<string> {
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
  return (await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)).data;
}

/**
 * Tells your troonooz server how to reach this iPhone, whenever notifications are allowed and the
 * server changes, so it can say "Questionable · 57" when a check finishes. Also opens the right
 * check when a notification is tapped.
 */
export function useNotifications(): { register(): Promise<void> } {
  const { client } = useSettings();
  const registeredFor = useRef<string | null>(null);

  const register = async () => {
    // Offline, or a server from before notifications: tried again next launch.
    if (await registerForNotifications(client)) registeredFor.current = client?.server ?? null;
  };

  useEffect(() => {
    if (client && registeredFor.current !== client.server) void register();
  }, [client]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!notificationsAvailable) return;
    const handled = new Set<string>();
    const open = (response: Notifications.NotificationResponse | null) => {
      if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      const key = response.notification.request.identifier;
      if (handled.has(key)) return;
      handled.add(key);
      const data = response.notification.request.content.data as { reportId?: unknown; jobId?: unknown } | undefined;
      const id = typeof data?.reportId === "string" ? data.reportId : typeof data?.jobId === "string" ? data.jobId : null;
      if (id) router.push({ pathname: "/report/[id]", params: { id } });
    };
    open(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, []);

  return { register };
}
