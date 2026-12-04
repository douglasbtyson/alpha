import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { CheckView } from "../../components/CheckView";
import { Body, Button, Card } from "../../components/ui";
import { hostOf } from "../../lib/labels";
import { incomingServer, normalizeServer } from "../../lib/server";
import { useSettings } from "../../lib/settings";
import { useColors } from "../../lib/theme";

export default function ReportScreen() {
  const c = useColors();
  // `via`: the parent tree (recent or similar) it was opened from.
  const params = useLocalSearchParams<{ id: string; server?: string; via?: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const settings = useSettings();
  const [switchTo, setSwitchTo] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);

  // A link from the shortcut names the server that ran the audit (troonooz://report/<id>?server=…).
  useEffect(() => {
    if (!settings.ready) return;
    const inc = incomingServer(params.server, settings.server);
    if (inc.action === "adopt" && inc.server) void settings.setServer(inc.server);
    else if (inc.action === "confirm") setSwitchTo(inc.server);
  }, [settings.ready, params.server]); // eslint-disable-line react-hooks/exhaustive-deps

  const waiting = !settings.ready || Boolean(switchTo);

  if (switchTo) {
    return (
      <View style={styles.page}>
        <Card>
          <Text style={[styles.title, { color: c.text }]}>Switch troonooz server?</Text>
          <Body muted style={{ marginTop: 6 }}>
            This audit ran on {hostOf(switchTo)}, but the app is set up for {settings.server ? hostOf(settings.server) : "another server"}. Only switch if {hostOf(switchTo)} is your own troonooz server.
          </Body>
          <Button
            title={`Switch to ${hostOf(switchTo)}`}
            style={{ marginTop: 14 }}
            onPress={async () => {
              await settings.setServer(switchTo);
              setSwitchTo(null);
            }}
          />
          <Button
            title="Keep my current server"
            kind="plain"
            onPress={() => {
              setSwitchTo(null);
              setDeclined(true);
            }}
          />
        </Card>
      </View>
    );
  }

  // While a server named by the link is being saved, keep showing the spinner below.
  if (settings.ready && !settings.server && !normalizeServer(params.server)) {
    return (
      <View style={styles.page}>
        <Card>
          <Text style={[styles.title, { color: c.text }]}>Connect to your troonooz server first</Text>
          <Button title="Open Settings" style={{ marginTop: 14 }} onPress={() => router.push("/settings")} />
        </Card>
      </View>
    );
  }

  if (waiting || !id) {
    return (
      <View style={[styles.page, styles.center]}>
        <ActivityIndicator color={c.accent} size="large" />
      </View>
    );
  }

  return (
    <CheckView
      key={`${settings.server}|${id}`}
      id={id}
      client={settings.client}
      via={typeof params.via === "string" ? params.via : undefined}
      note={declined ? "This audit is on a different troonooz server." : undefined}
    />
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: 16 },
  center: { alignItems: "center", justifyContent: "center" },
  title: { fontSize: 20, fontWeight: "800" },
});
