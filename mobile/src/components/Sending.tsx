import { router } from "expo-router";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Body, Button, Card } from "./ui";
import { useColors } from "../lib/theme";

export type SendState =
  | { phase: "working"; message: string }
  | { phase: "problem"; title: string; message: string; detail?: string; action?: { title: string; onPress(): void } };

/** What the Back Tap and Share screens show while they hand content to the server, or why they couldn't. */
export function Sending({ state }: { state: SendState }) {
  const c = useColors();
  if (state.phase === "working") {
    return (
      <View style={[styles.page, styles.center]} accessibilityLiveRegion="polite">
        <ActivityIndicator size="large" color={c.accent} />
        <Text style={[styles.working, { color: c.text2 }]}>{state.message}</Text>
      </View>
    );
  }
  return (
    <View style={styles.page}>
      <Card>
        <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
          {state.title}
        </Text>
        <Body muted style={{ marginTop: 6 }}>
          {state.message}
        </Body>
        {state.detail ? (
          <Text style={[styles.detail, { color: c.text3 }]} selectable>
            Details: {state.detail}
          </Text>
        ) : null}
        {state.action ? <Button title={state.action.title} onPress={state.action.onPress} style={{ marginTop: 14 }} /> : null}
        <Button title="Go to troonooz home" kind="plain" onPress={() => router.replace("/")} style={{ marginTop: 4 }} />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: 16 },
  center: { alignItems: "center", justifyContent: "center", gap: 14 },
  working: { fontSize: 17 },
  title: { fontSize: 20, fontWeight: "800" },
  detail: { fontSize: 13, marginTop: 8 },
});
