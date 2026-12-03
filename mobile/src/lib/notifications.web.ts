import type { NotificationPermission } from "./notifications";
import type { BannerStyle } from "./setup";

/** The web preview has no push notifications. */
export const notificationsAvailable = false;

export async function bannerStyle(): Promise<BannerStyle> {
  return "unknown";
}

export async function notificationPermission(): Promise<NotificationPermission> {
  return "denied";
}

export async function registerForNotifications(): Promise<boolean> {
  return false;
}

export async function askForNotifications(): Promise<NotificationPermission> {
  return "denied";
}

export function useNotifications(): { register(): Promise<void> } {
  return { register: async () => {} };
}
