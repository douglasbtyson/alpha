import { Stack, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { LoadingOrbs } from "../components/Orbs";
import { Body, Button, Card, LinkLine } from "../components/ui";
import { makeClient } from "../lib/api";
import { connectTrouble, connectVerdict, inviteCode, type ConnectVerdict } from "../lib/connect";
import { hostOf } from "../lib/labels";
import { normalizeServer } from "../lib/server";
import { openTailscale } from "../lib/setupActions";
import { useSettings } from "../lib/settings";
import { openSettings } from "../lib/settingsPanel";
import { useColors } from "../lib/theme";

/** Back to the screen the link was tapped over, or the main screen when the link opened troonooz. */
function leave(): void {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

/**
 * Opened by a connect link (troonooz://connect?server=…), which the owner sends from Settings'
 * People card: one tap connects the app to their troonooz server, with no address to type (the
 * owner asked for a link for each setup step in December 2026). It always asks first, naming the
 * server: a link from anywhere could otherwise point the app, and the reviews sent from it, at
 * someone else's server. The server is kept only once it has answered as troonooz. When the server
 * is off the VPN, the link also carries a one-time invite (`invite=`), which is traded for this
 * iPhone's own key (the owner asked in December 2026 to take troonooz off the VPN).
 */
export default function ConnectScreen() {
  const c = useColors();
  const params = useLocalSearchParams<{ server?: string; invite?: string }>();
  // A server off the VPN: the link carries this person's one-time invite, which the app trades for its own key.
  const invite = inviteCode(params.invite);
  const settings = useSettings();
  const wanted = normalizeServer(Array.isArray(params.server) ? params.server[0] : params.server);
  const [busy, setBusy] = useState(false);
  const [verdict, setVerdict] = useState<ConnectVerdict | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);

  // No HQ on the left: there may be no server to list reviews from yet.
  const header = <Stack.Screen options={{ title: "Connect", headerLeft: () => null }} />;

  if (!settings.ready) {
    return (
      <View style={[styles.page, styles.center]}>
        {header}
        <LoadingOrbs size="large" />
      </View>
    );
  }

  if (!wanted) {
    return (
      <View style={styles.page}>
        {header}
        <Card>
          <Text style={[styles.title, { color: c.text }]}>This connect link isn't complete</Text>
          <Body muted>It doesn't name a troonooz server. Ask whoever sent it for the server's address, and enter it yourself.</Body>
          <Button title="Enter server address" onPress={openSettings} style={styles.gap} />
          <Button title="Not now" kind="plain" onPress={leave} />
        </Card>
      </View>
    );
  }

  const host = hostOf(wanted);
  const current = settings.server;

  const connect = async () => {
    setBusy(true);
    setTrouble(null);
    try {
      const asked = await makeClient(wanted, null).health();
      // Only a troonooz server is handed the invite; its key is then kept in the Keychain for this server.
      if (invite && asked.app === "troonooz" && asked.key_required) {
        const { key } = await makeClient(wanted, null).join(invite);
        const answer = connectVerdict(await makeClient(wanted, key).health());
        if (answer.keep) await settings.setServer(wanted, key);
        setVerdict(answer);
        return;
      }
      const answer = connectVerdict(asked);
      if (answer.keep) await settings.setServer(wanted);
      setVerdict(answer);
    } catch (err) {
      setTrouble(connectTrouble(err));
    } finally {
      setBusy(false);
    }
  };

  // Just connected (or tried to), or the app was already using this server.
  if (verdict || current === wanted) {
    const ok = verdict ? verdict.ok : true;
    const kept = verdict ? verdict.keep : true;
    return (
      <View style={styles.page}>
        {header}
        <Card>
          <Text style={[styles.title, { color: c.text }]}>{ok ? "Connected" : kept ? "Connected, with one thing to fix" : "Couldn't connect"}</Text>
          <Text style={[styles.host, { color: c.text2 }]}>{host}</Text>
          {verdict?.ok ? null : (
            <Text style={[styles.status, { color: ok ? c.tone.good : c.tone.warn }]} accessibilityRole="alert">
              {verdict ? verdict.text : "troonooz is already using this server."}
            </Text>
          )}
          {ok ? (
            <>
              <Body muted style={styles.small}>
                Next, set up double-tap reviews: a double-tap on the back of your iPhone reviews what's on screen. It takes about two minutes.
              </Body>
              <Button title="Set up double-tap reviews" onPress={() => router.replace("/backtap")} style={styles.gap} />
            </>
          ) : kept ? (
            <Button title="Open Settings" onPress={openSettings} style={styles.gap} />
          ) : (
            <Button title="Try again" onPress={() => setVerdict(null)} style={styles.gap} />
          )}
          <Button title="Done" kind="plain" onPress={leave} />
        </Card>
      </View>
    );
  }

  return (
    <View style={styles.page}>
      {header}
      <Card>
        <Text style={[styles.title, { color: c.text }]}>{current ? "Switch troonooz server?" : "Connect to this troonooz server?"}</Text>
        <Text style={[styles.host, { color: c.text2 }]}>{host}</Text>
        <Body muted style={styles.small}>
          {current ? `The app is set up for ${hostOf(current)} now. ` : ""}The screenshots, links and text you review are sent to this server, so only connect to one run by someone you trust.
        </Body>
        <Button title={current ? `Switch to ${host}` : "Connect"} busy={busy} onPress={() => void connect()} style={styles.gap} />
        <Button title={current ? "Keep my current server" : "Not now"} kind="plain" disabled={busy} onPress={leave} />
        {trouble ? (
          <>
            <Text style={[styles.status, { color: c.tone.warn }]} accessibilityRole="alert">
              {trouble}
            </Text>
            <LinkLine label="Get or open Tailscale" onPress={openTailscale} style={styles.gap} />
          </>
        ) : null}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: 16 },
  center: { alignItems: "center", justifyContent: "center" },
  title: { fontSize: 20, fontWeight: "800" },
  host: { fontSize: 16, fontWeight: "600", marginTop: 4 },
  small: { fontSize: 14, lineHeight: 20, marginTop: 8 },
  status: { fontSize: 15, lineHeight: 21, marginTop: 10 },
  gap: { marginTop: 14 },
});
