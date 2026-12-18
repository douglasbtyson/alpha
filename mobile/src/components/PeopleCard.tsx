import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Clipboard from "expo-clipboard";
import { useCallback, useEffect, useState } from "react";
import { Alert, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { Body, Button, Card, LinkLine } from "./ui";
import { APP_STORE_CONNECT, TAILSCALE_MACHINES, inviteText, isPersonalKey, tailscaleInvite, testflightLink } from "../lib/connect";
import { personDetail, personTitle, usageText } from "../lib/people";
import { openInSafari } from "../lib/setupActions";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";
import type { PeopleInfo, SharedPerson } from "../lib/types";

/**
 * Settings' People card. For the owner: everyone they share their computer with through Tailscale
 * (each has their own HQ list of reviews and notifications), how many reviews each has made, and a button to
 * turn someone's access off; and, under Invite someone, everything it takes to let someone in, from
 * the iPhone alone (the owner asked on December 18, 2026 to add testers only from their phone, as
 * simply as possible for both sides). Once: troonooz's TestFlight public link, made in App Store
 * Connect and pasted here, kept on this iPhone, so nobody's email has to be added to TestFlight.
 * Then, for each person: make their Tailscale invite on the Machines page, paste it, and send the
 * invite, one message in which each of their steps is a link to tap, ending with the connect link.
 * For anyone else: that their reviews are their own. Hidden when the server is from before people
 * were kept apart, or can't be reached.
 */
const TESTFLIGHT_KEY = "troonooz.testflight";

export function PeopleCard({ style }: { style?: object }) {
  const c = useColors();
  const { client, server, token } = useSettings();
  // Off the VPN: who the next invite is for, and whether it's being made.
  const [inviteName, setInviteName] = useState("");
  const [inviting, setInviting] = useState(false);
  const [info, setInfo] = useState<PeopleInfo | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // troonooz's TestFlight public link, kept on this iPhone, and the Tailscale invite pasted for the next person.
  const [testflight, setTestflight] = useState<string | null>(null);
  const [tailscale, setTailscale] = useState<string | null>(null);
  const [pasteNote, setPasteNote] = useState<string | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(TESTFLIGHT_KEY).then(
      (saved) => setTestflight(testflightLink(saved)),
      () => {},
    );
  }, []);

  /** Takes a link from what was last copied: the TestFlight public link (kept), or one person's Tailscale invite. */
  const paste = async (what: "testflight" | "tailscale") => {
    setPasteNote(null);
    const text = await Clipboard.getStringAsync().catch(() => "");
    if (what === "testflight") {
      const link = testflightLink(text);
      if (!link) return setPasteNote("That isn't a TestFlight public link (https://testflight.apple.com/join/…). Copy it in App Store Connect, then tap Paste again.");
      setTestflight(link);
      AsyncStorage.setItem(TESTFLIGHT_KEY, link).catch(() => {});
    } else {
      const link = tailscaleInvite(text);
      if (!link) return setPasteNote("That isn't a Tailscale invite link. On the Machines page, tap … next to your troonooz server, then Share…, copy the link, and tap Paste again.");
      setTailscale(link);
    }
  };
  const forgetTestflight = () => {
    setTestflight(null);
    setPasteNote(null);
    AsyncStorage.removeItem(TESTFLIGHT_KEY).catch(() => {});
  };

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
    setCopied(false);
    setError(null);
    let message: string;
    if (info?.public && client) {
      // Off the VPN: your troonooz makes a one-time invite for this person, and the link carries it.
      setInviting(true);
      try {
        const { code } = await client.invite(inviteName.trim());
        message = inviteText(server, { testflight, invite: code });
      } catch (err) {
        return setError((err as Error).message);
      } finally {
        setInviting(false);
      }
    } else message = inviteText(server, { tailscale, testflight });
    try {
      const sent = await Share.share({ message });
      // An invite is for one person: the next one gets their own.
      if (sent.action === Share.sharedAction) {
        setTailscale(null);
        setInviteName("");
      }
      void load();
    } catch {
      // No Share sheet here: copy it instead, to paste into a message.
      await Clipboard.setStringAsync(message).catch(() => {});
      setCopied(true);
    }
  };

  if (!info) return null;

  // Whether this iPhone still needs Tailscale to reach troonooz (the owner asked in December 2026 to take troonooz off the VPN).
  const keyLine = isPersonalKey(token) ? (
    <Text style={[styles.detail, { color: c.tone.good }]}>
      {info.public ? "✓ This iPhone works without Tailscale." : "✓ This iPhone has its own key: it will work without Tailscale once this troonooz has a public address."}
    </Text>
  ) : null;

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
        {keyLine}
      </Card>
    );
  }

  return (
    <Card style={style}>
      <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
        People
      </Text>
      {info.public ? (
        <Body muted style={styles.small}>
          Your troonooz has a public address: the people you invite need no Tailscale. Each gets their own HQ, with their own reviews: they don't see yours, and you don't see theirs. Their reviews
          are paid from your Claude account.
        </Body>
      ) : info.separating ? (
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
        {keyLine}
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
      {(info.separating || info.public) && server ? (
        <View style={[styles.row, { borderTopColor: c.border }]}>
          <Text style={[styles.name, { color: c.text }]}>Invite someone</Text>
          {testflight ? (
            <View style={styles.step}>
              <Text style={[styles.detail, { color: c.tone.good }]}>✓ TestFlight link saved: nobody's email to add</Text>
              <Button title="Use a different TestFlight link" kind="plain" onPress={forgetTestflight} style={styles.action} />
            </View>
          ) : (
            <View>
              <LinkLine
                label="Once: get troonooz's TestFlight link"
                then="In App Store Connect: troonooz → TestFlight → your External Testing group → Public Link → Enable. Copy the link, come back, and tap Paste. After that you never add anyone's email."
                onPress={() => openInSafari(APP_STORE_CONNECT)}
                style={styles.step}
              />
              <Button title="Paste the TestFlight link" kind="secondary" onPress={() => void paste("testflight")} style={styles.paste} />
            </View>
          )}
          {info.public ? (
            <View>
              <TextInput
                value={inviteName}
                onChangeText={setInviteName}
                placeholder="Their name (so you know who's who)"
                placeholderTextColor={c.text3}
                autoCorrect={false}
                maxLength={60}
                accessibilityLabel="Their name"
                style={[styles.input, { color: c.text, borderColor: c.borderStrong, backgroundColor: c.surface2 }]}
              />
              <Button title="Send the invite" busy={inviting} onPress={() => void sendInvite()} style={styles.paste} />
              <Text style={[styles.detail, { color: c.text3 }]}>
                One message with two links: install troonooz, then connect. They need no Tailscale. The connect link is theirs alone, works once, and is good for a week.
                {info.invites ? ` ${info.invites} invite${info.invites === 1 ? " is" : "s are"} waiting to be used.` : ""}
              </Text>
            </View>
          ) : (
          <>
          <LinkLine
            label="1. Make their Tailscale invite"
            then="On the Machines page, tap … next to your troonooz server, then Share…, and copy the invite link. Each person needs their own."
            onPress={() => openInSafari(TAILSCALE_MACHINES)}
            style={styles.step}
          />
          {tailscale ? (
            <Text style={[styles.detail, { color: c.tone.good }]}>✓ 2. Tailscale invite pasted, ready to send</Text>
          ) : (
            <Button title="2. Paste the Tailscale invite" kind="secondary" onPress={() => void paste("tailscale")} style={styles.paste} />
          )}
          <LinkLine
            label="3. Send the invite"
            then={
              tailscale && testflight
                ? "One message: they tap its links in order, and the last one connects their troonooz to your server."
                : "The invite lists their steps and ends with a link that connects their troonooz to your server. Paste the links above first, and every step in it is one tap for them."
            }
            onPress={() => void sendInvite()}
            style={styles.step}
          />
          </>
          )}
          {pasteNote ? (
            <Text style={[styles.detail, { color: c.tone.bad }]} accessibilityRole="alert">
              {pasteNote}
            </Text>
          ) : null}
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
  paste: { alignSelf: "flex-start", marginTop: 6 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, marginTop: 10 },
  action: { alignSelf: "flex-start", marginTop: 2, paddingHorizontal: 0, minHeight: 36 },
});
