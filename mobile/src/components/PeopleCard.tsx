import * as Clipboard from "expo-clipboard";
import { useCallback, useEffect, useState } from "react";
import { Alert, Share, StyleSheet, Text, View } from "react-native";
import { Body, Button, Card, LinkLine } from "./ui";
import { APP_STORE_CONNECT, TAILSCALE_MACHINES, inviteText } from "../lib/connect";
import { personDetail, personTitle, usageText } from "../lib/people";
import { openInSafari } from "../lib/setupActions";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";
import type { PeopleInfo, SharedPerson } from "../lib/types";

/**
 * Settings' People card. For the owner: everyone they share their computer with through Tailscale
 * (each has their own HQ list of reviews and notifications), how many reviews each has made, and a button to
 * turn someone's access off; and, under Invite someone, a link for each step of letting someone in:
 * Tailscale's Machines page (to share the server), App Store Connect (to add them to TestFlight),
 * and the Share sheet with an invite that ends in a connect link, so they have no address to type
 * (the owner asked for a link for each step in December 2026). For anyone else: that their reviews
 * are their own. Hidden when the server is from before people were kept apart, or can't be reached.
 */
export function PeopleCard({ style }: { style?: object }) {
  const c = useColors();
  const { client, server } = useSettings();
  const [info, setInfo] = useState<PeopleInfo | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    if (!client) return setInfo(null);
    try {
      setInfo(await client.people());
    } catch {
      setInfo(null);
    }
  }, [client]);

  useEffect(() => {
    void load();
  }, [load]);

  const setBlocked = async (p: SharedPerson, blocked: boolean) => {
    if (!client) return;
    setBusy(p.id);
    setError(null);
    try {
      await client.setBlocked(p.id, blocked);
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const askToBlock = (p: SharedPerson) =>
    Alert.alert(`Turn off ${personTitle(p)}'s access?`, "They won't be able to use your troonooz until you turn it back on. Their reviews stay saved on your computer.", [
      { text: "Cancel", style: "cancel" },
      { text: "Turn off", style: "destructive", onPress: () => void setBlocked(p, true) },
    ]);

  // The steps to join, ending with the link that connects their app to this server, ready to send in a message.
  const sendInvite = async () => {
    if (!server) return;
    const message = inviteText(server);
    setCopied(false);
    try {
      await Share.share({ message });
    } catch {
      // No Share sheet here: copy it instead, to paste into a message.
      await Clipboard.setStringAsync(message).catch(() => {});
      setCopied(true);
    }
  };

  if (!info) return null;

  if (!info.you.owner) {
    return (
      <Card style={style}>
        <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
          Your reviews
        </Text>
        <Body muted style={styles.small}>
          This troonooz was shared with you. Only you see your reviews here, and only your iPhone is notified about them.
        </Body>
        <Text style={[styles.detail, { color: c.text2 }]}>{usageText(info.you)}</Text>
      </Card>
    );
  }

  return (
    <Card style={style}>
      <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
        People
      </Text>
      {info.separating ? (
        <Body muted style={styles.small}>
          Share your computer with someone in Tailscale and they get their own HQ, with their own reviews: they don't see yours, and you don't see theirs. Their reviews are paid from your Claude
          account.
        </Body>
      ) : (
        <Body style={[styles.small, { color: c.tone.bad }]}>
          troonooz can't tell people apart on your computer right now, so anyone you share it with sees your reviews. Check that Tailscale is running on your computer, then restart
          troonooz.
        </Body>
      )}

      <View style={[styles.row, { borderTopColor: c.border }]}>
        <Text style={[styles.name, { color: c.text }]}>You</Text>
        {info.you.account ? <Text style={[styles.detail, { color: c.text3 }]}>{info.you.account}</Text> : null}
        <Text style={[styles.detail, { color: c.text2 }]}>{usageText(info.you)}</Text>
      </View>

      {info.people.map((p) => (
        <View key={p.id} style={[styles.row, { borderTopColor: c.border }]}>
          <Text style={[styles.name, { color: p.blocked ? c.text3 : c.text }]}>
            {personTitle(p)}
            {p.blocked ? " · access off" : ""}
          </Text>
          <Text style={[styles.detail, { color: c.text3 }]}>{personDetail(p)}</Text>
          <Text style={[styles.detail, { color: c.text2 }]}>{usageText(p)}</Text>
          <Button
            title={p.blocked ? "Turn access back on" : "Turn off access"}
            kind="plain"
            busy={busy === p.id}
            onPress={() => (p.blocked ? void setBlocked(p, false) : askToBlock(p))}
            style={styles.action}
          />
        </View>
      ))}
      {info.separating && info.people.length === 0 ? (
        <Text style={[styles.detail, styles.none, { color: c.text3 }]}>Nobody else uses your troonooz yet.</Text>
      ) : null}
      {info.separating && server ? (
        <View style={[styles.row, { borderTopColor: c.border }]}>
          <Text style={[styles.name, { color: c.text }]}>Invite someone</Text>
          <LinkLine
            label="1. Share your server in Tailscale"
            then="On the Machines page, tap … next to your troonooz server, then Share…, and send them the invite link it makes."
            onPress={() => openInSafari(TAILSCALE_MACHINES)}
            style={styles.step}
          />
          <LinkLine
            label="2. Add them to TestFlight"
            then="In App Store Connect: troonooz → TestFlight → your External Testing group → add their email."
            onPress={() => openInSafari(APP_STORE_CONNECT)}
            style={styles.step}
          />
          <LinkLine
            label="3. Send them the connect link"
            then="The invite lists their steps and ends with a link: one tap on it connects their troonooz to your server."
            onPress={() => void sendInvite()}
            style={styles.step}
          />
          {copied ? (
            <Text style={[styles.detail, { color: c.tone.good }]} accessibilityLiveRegion="polite">
              Copied the invite. Paste it into a message to them.
            </Text>
          ) : null}
        </View>
      ) : null}
      {error ? (
        <Text style={[styles.detail, { color: c.tone.bad }]} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 18, fontWeight: "700", marginBottom: 2 },
  small: { fontSize: 14, marginBottom: 4 },
  row: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, marginTop: 10 },
  name: { fontSize: 16, fontWeight: "700" },
  detail: { fontSize: 14, marginTop: 2 },
  none: { marginTop: 10 },
  step: { marginTop: 8 },
  action: { alignSelf: "flex-start", marginTop: 2, paddingHorizontal: 0, minHeight: 36 },
});
