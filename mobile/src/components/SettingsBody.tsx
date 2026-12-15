import Constants from "expo-constants";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, View, type ScrollViewInstance } from "react-native";
import { DoubleTapCard } from "./DoubleTapCard";
import { PeopleCard } from "./PeopleCard";
import { UpdatesCard } from "./UpdatesCard";
import { Body, Button, Card, LinkLine, SectionLabel, Segmented } from "./ui";
import { makeClient } from "../lib/api";
import { normalizeServer } from "../lib/server";
import type { CheckMode } from "../lib/api";
import { openTailscale } from "../lib/setupActions";
import { useSettings } from "../lib/settings";
import { setSoundOn, useSoundOn } from "../lib/sound";
import { useColors } from "../lib/theme";

/**
 * What the Settings screen holds: sounds, your troonooz server, how thorough, people, the double-tap
 * setup and app updates. It's drawn on a glass screen in the 3D sky, in front of the page it was
 * opened from (`SettingsPanel`; the owner asked for this in December 2026).
 */
export function SettingsBody() {
  const c = useColors();
  const { server, token, setServer, setToken, mode, setMode, reduceMotion } = useSettings();
  const [address, setAddress] = useState(server ?? "");
  // Never pre-filled: a saved token stays in the Keychain and is only replaced when you type a new one.
  const [tokenInput, setTokenInput] = useState("");
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const soundOn = useSoundOn();
  // The server's address is near the top of this page, under Sounds: the Double-tap review card's "Enter your server's address" link goes there.
  const page = useRef<ScrollViewInstance>(null);
  const serverY = useRef(0);

  useEffect(() => setAddress(server ?? ""), [server]);

  const save = async () => {
    setStatus(null);
    const origin = normalizeServer(address);
    if (!origin) {
      setStatus({ ok: false, text: "That doesn't look like a web address. It usually looks like https://your-computer.your-tailnet.ts.net" });
      return;
    }
    setTesting(true);
    // The token this server will be used with: the one just typed, else the one already saved for it.
    const effective = tokenInput.trim() || (origin === server ? token : null);
    try {
      await setServer(origin, tokenInput);
      setTokenInput("");
      const h = await makeClient(origin, null).health();
      if (h.app !== "troonooz") throw new Error("That address answered, but it isn't a troonooz server.");
      if (h.auth_required) {
        if (!effective) throw new Error("Connected, but this server needs its API token. Type it above and tap Save and test again.");
        await makeClient(origin, effective).reports(1);
      }
      if (h.you?.blocked) throw new Error("Connected, but the owner of this troonooz has turned off your access.");
      const models = h.demo ? "demo mode (sample results)" : `${h.model}${h.quick_model ? `, quick reviews on ${h.quick_model}` : ""}`;
      setStatus({
        ok: h.claude_configured,
        text: h.claude_configured ? `Connected. troonooz is running with ${models}.` : "Connected, but the server has no Claude API key yet. Add one on the computer and restart troonooz.",
      });
    } catch (err) {
      setStatus({ ok: false, text: (err as Error).message });
    } finally {
      setTesting(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView ref={page} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        {/* Sounds, first on the page so it's easy to find (the owner asked for the switch in December 2026): on until turned off here. */}
        <Card>
          <View style={styles.switchRow}>
            <Text style={[styles.title, styles.switchTitle, { color: c.text }]}>Sounds</Text>
            <Text style={[styles.onOff, { color: soundOn ? c.tone.good : c.text3 }]}>{soundOn ? "On" : "Off"}</Text>
            <Switch value={soundOn} onValueChange={setSoundOn} trackColor={{ true: c.accent, false: c.borderStrong }} ios_backgroundColor={c.borderStrong} accessibilityLabel="Sounds" />
          </View>
          <Body muted style={styles.small}>
            A soft hum, a pulse while a review is in progress, a boop when it's done, and zaps and whooshes as you move around. They follow your iPhone's silent switch and volume buttons, play alongside your
            music, and stop when troonooz leaves the screen.
          </Body>
        </Card>

        <View onLayout={(e) => (serverY.current = e.nativeEvent.layout.y)}>
        <Card style={styles.gap}>
          <Text style={[styles.title, { color: c.text }]}>Your troonooz server</Text>
          <Body muted>
            The address of the troonooz server your iPhone reaches through Tailscale. A connect link from whoever runs it fills this in for you; your own server's address is on troonooz's Phone page.
          </Body>
          {server ? null : <LinkLine label="Get Tailscale" then="Sign in, accept the invite to the server if you were sent one, and leave Tailscale on." onPress={openTailscale} style={styles.gap} />}
          <SectionLabel>Address</SectionLabel>
          <TextInput
            value={address}
            onChangeText={setAddress}
            placeholder="https://your-computer.your-tailnet.ts.net"
            placeholderTextColor={c.text3}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            textContentType="URL"
            accessibilityLabel="Server address"
            style={[styles.input, { color: c.text, borderColor: c.borderStrong, backgroundColor: c.surface2 }]}
          />
          <SectionLabel>API token (only if you set one)</SectionLabel>
          <TextInput
            value={tokenInput}
            onChangeText={setTokenInput}
            placeholder={token ? "Saved (type a new one to replace it)" : "Leave empty if troonooz has no token"}
            placeholderTextColor={c.text3}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            textContentType="password"
            accessibilityLabel="API token"
            style={[styles.input, { color: c.text, borderColor: c.borderStrong, backgroundColor: c.surface2 }]}
          />
          <Body muted style={styles.small}>
            Stored in this iPhone's Keychain and only ever sent to this server.
          </Body>
          {token ? <Button title="Remove saved token" kind="plain" onPress={() => void setToken("")} /> : null}
          <Button title="Save and test" onPress={save} busy={testing} style={styles.gap} />
          {status ? (
            <Text style={[styles.status, { color: status.ok ? c.tone.good : c.tone.bad }]} accessibilityRole="alert">
              {status.text}
            </Text>
          ) : null}
        </Card>
        </View>

        <Card style={styles.gap}>
          <Text style={[styles.title, { color: c.text }]}>How thorough</Text>
          <Segmented<CheckMode>
            label="How thorough"
            value={mode}
            onChange={setMode}
            options={[
              { value: "quick", label: "Quick" },
              { value: "thorough", label: "Thorough" },
            ]}
          />
          <Body muted style={styles.small}>
            For screenshots and photos you review from the app.{" "}
            {mode === "quick" ? "Quick uses a lighter model and a few searches: usually under a minute." : "Thorough verifies the key claims with several searches: usually 1–2 minutes."}
            {reduceMotion ? " Reduce Motion is on, so the 3D tree won't turn by itself." : ""}
          </Body>
        </Card>

        <PeopleCard style={styles.gap} />

        <DoubleTapCard style={styles.gap} onConnect={() => page.current?.scrollTo({ y: serverY.current, animated: true })} />

        <UpdatesCard style={styles.gap} />

        <View style={styles.footer}>
          <Text style={{ color: c.text3, fontSize: 13 }}>troonooz {Constants.expoConfig?.version ?? ""}. AI can be wrong: check the cited sources.</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, paddingBottom: 48 },
  title: { fontSize: 18, fontWeight: "700", marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, minHeight: 46, fontSize: 16 },
  small: { fontSize: 14, marginTop: 6 },
  // The Sounds card's top line: its name, and its switch on the right.
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  switchTitle: { marginBottom: 0, flex: 1 },
  onOff: { fontSize: 15, fontWeight: "700" },
  gap: { marginTop: 14 },
  status: { fontSize: 15, marginTop: 10 },
  footer: { marginTop: 18, alignItems: "center" },
});
