import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Body, Button, Card } from "./ui";
import { askForNotifications, notificationPermission, notificationsAvailable, registerForNotifications, type NotificationPermission } from "../lib/notifications";
import { openNotificationSettings } from "../lib/setupActions";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";

/**
 * Turn on "review finished" notifications, and show whether they work. `bare` drops the card and
 * title (for use inside another card); `onChange` is told after you turn them on or try again.
 */
export function NotificationsCard({ style, bare, onChange }: { style?: object; bare?: boolean; onChange?(): void }) {
  const c = useColors();
  const { client } = useSettings();
  const [permission, setPermission] = useState<NotificationPermission | null>(null);
  const [registered, setRegistered] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const p = await notificationPermission();
      if (!alive) return;
      setPermission(p);
      if (p === "granted") {
        const ok = await registerForNotifications(client);
        if (alive) setRegistered(ok);
      }
    })();
    return () => {
      alive = false;
    };
  }, [client]);

  if (!notificationsAvailable) return null;

  const turnOn = async () => {
    // iOS asks only once: after a no, the switch is in troonooz's notification settings.
    if (permission === "denied") {
      openNotificationSettings();
      return;
    }
    setBusy(true);
    const p = permission === "granted" ? "granted" : await askForNotifications();
    setPermission(p);
    if (p === "granted") setRegistered(await registerForNotifications(client));
    setBusy(false);
    onChange?.();
  };

  const status =
    permission === "granted"
      ? registered === false
        ? { ok: false, text: client ? "Allowed, but your troonooz server didn't answer. Check that it's running and up to date, then try again." : "Allowed. Connect to your troonooz server above to finish." }
        : registered
          ? { ok: true, text: "On. Reviews you start on this iPhone show their progress and verdict as a notification." }
          : null
      : permission === "denied"
        ? { ok: false, text: "Notifications are off for troonooz. Tap the button, then turn on Allow Notifications." }
        : null;

  const Wrap = bare ? View : Card;
  return (
    <Wrap style={style}>
      {bare ? null : <Text style={[styles.title, { color: c.text }]}>Notify me when a review finishes</Text>}
      <Body muted>A notification shows each step of a review, then the verdict, usually within a minute or two, so you don't have to wait in troonooz. Tap it to see the whole review.</Body>
      {status ? (
        <Text style={[styles.status, { color: status.ok ? c.tone.good : c.tone.warn }]} accessibilityLiveRegion="polite">
          {status.text}
        </Text>
      ) : null}
      {permission !== "granted" || registered === false ? (
        <Button
          title={permission === "denied" ? "Open notification settings" : registered === false ? "Try again" : "Turn on notifications"}
          kind="secondary"
          busy={busy}
          onPress={turnOn}
          style={styles.button}
        />
      ) : null}
    </Wrap>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 18, fontWeight: "700", marginBottom: 6 },
  status: { fontSize: 15, marginTop: 10 },
  button: { marginTop: 12 },
});
