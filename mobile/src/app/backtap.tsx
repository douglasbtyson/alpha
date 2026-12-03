import * as Clipboard from "expo-clipboard";
import Constants from "expo-constants";
import * as Linking from "expo-linking";
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { NotificationsCard } from "../components/NotificationsCard";
import { Body, Bullet, Button, Card, SectionLabel } from "../components/ui";
import { notificationsAvailable } from "../lib/notifications";
import { useSettings } from "../lib/settings";
import { SCAN_URL } from "../lib/incoming";
import { shareAvailable } from "../lib/share";
import { useColors } from "../lib/theme";

/** An iCloud link to a ready-made shortcut, set in app.json (extra.backTapShortcutUrl) once one exists. */
const SHORTCUT_LINK: string | undefined = (Constants.expoConfig?.extra as { backTapShortcutUrl?: string } | undefined)?.backTapShortcutUrl || undefined;

/** Step-by-step setup for double-tapping the back of the iPhone to check what's on screen. */
export default function BackTapSetup() {
  const c = useColors();
  const { server } = useSettings();
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
        Double-tap to check
      </Text>
      <Body muted>Double-tap the back of your iPhone in any app (social media, Safari, messages, anything) and troonooz checks what's on screen. Setup takes about two minutes.</Body>

      <Step n={1} title="Add the shortcut">
        {SHORTCUT_LINK ? (
          <>
            <Body>Tap the button, then tap Add Shortcut in the Shortcuts app.</Body>
            <Button title="Add the troonooz shortcut" onPress={() => void Linking.openURL(SHORTCUT_LINK)} style={styles.gap} />
          </>
        ) : (
          <>
            <Body>In the Shortcuts app, make a new shortcut named Check with troonooz with these three actions, in order:</Body>
            <View style={styles.gap}>
              <Bullet mark="1.">Take Screenshot</Bullet>
              <Bullet mark="2.">Copy to Clipboard</Bullet>
              <Bullet mark="3.">Open URLs, with this address:</Bullet>
            </View>
            <CopyRow value={SCAN_URL} />
            <Body muted style={styles.small}>
              For thorough checks instead of quick ones, use {SCAN_URL}?mode=thorough
            </Body>
            <Button title="Open Shortcuts" kind="secondary" onPress={() => void Linking.openURL("shortcuts://create-shortcut").catch(() => {})} style={styles.gap} />
          </>
        )}
        <Body muted style={styles.small}>
          The shortcut doesn't need your server's address: troonooz already knows it.
        </Body>
      </Step>

      <Step n={2} title="Turn on Back Tap">
        <Body>Open Settings → Accessibility → Touch → Back Tap → Double Tap, and choose Check with troonooz.</Body>
        <Body muted style={styles.small}>
          On iPhone 15 Pro and later you can use the Action Button instead: Settings → Action Button → Shortcut → Check with troonooz.
        </Body>
      </Step>

      <Step n={3} title="Let troonooz read the screenshot">
        <Body>The first time, iOS asks whether troonooz may paste from Shortcuts. Tap Allow Paste.</Body>
        <Body muted style={styles.small}>
          To stop it asking every time, open troonooz's settings and set Paste from Other Apps to Allow.
        </Body>
        <Button title="Open troonooz settings" kind="secondary" onPress={() => void Linking.openSettings()} style={styles.gap} />
      </Step>

      <Step n={4} title="Try it">
        <Body>Open a post, an ad, or a news story in any app, and double-tap the back of your iPhone. troonooz opens and starts checking.</Body>
      </Step>

      {notificationsAvailable ? (
        <>
          <Text style={[styles.subtitle, { color: c.text }]} accessibilityRole="header">
            Or: stay in the app you're in
          </Text>
          <Body muted>
            With this version of the shortcut, troonooz doesn't open. You keep scrolling, and the verdict arrives as a notification when it's ready.
          </Body>
          <Step n={1} title="Turn on notifications">
            <NotificationsCard bare />
          </Step>
          <Step n={2} title="Make the shortcut">
            <Body>In the Shortcuts app, make a shortcut (or edit your existing one) with these three actions:</Body>
            <View style={styles.gap}>
              <Bullet mark="1.">Take Screenshot</Bullet>
              <Bullet mark="2.">Get Contents of URL, with this address. Tap the arrow and set Method to POST and Request Body to File (the screenshot):</Bullet>
            </View>
            {server ? <CopyRow value={`${server}/api/scan?mode=quick`} /> : <Body muted>Connect to your troonooz server in Settings first; its address appears here.</Body>}
            <View style={styles.gap}>
              <Bullet mark="3.">Show Notification, with the text: Checking with troonooz…</Bullet>
            </View>
            <Body muted style={styles.small}>
              Already have the shortcut that sends screenshots to your computer? Just delete its Get Dictionary Value and Open steps, and add Show Notification.
            </Body>
          </Step>
          <Step n={3} title="Point Back Tap at it">
            <Body>Settings → Accessibility → Touch → Back Tap → Double Tap → choose this shortcut.</Body>
          </Step>
        </>
      ) : null}

      <Card style={styles.card}>
        <SectionLabel>Other ways to check</SectionLabel>
        {shareAvailable ? (
          <Bullet>Take a screenshot (side button + volume up), tap the preview, then Share → Check with troonooz. This also works for links in Safari and photos.</Bullet>
        ) : null}
        <Bullet>Already have the older shortcut that sends screenshots straight to your computer? It keeps working. To open its results in this app, change the key in its Get Dictionary Value action from open_url to app_url.</Bullet>
      </Card>
    </ScrollView>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  const c = useColors();
  return (
    <Card style={styles.card}>
      <View style={styles.stepHead}>
        <View style={[styles.stepNum, { backgroundColor: c.accent }]}>
          <Text style={{ color: c.onAccent, fontWeight: "800" }}>{n}</Text>
        </View>
        <Text style={[styles.stepTitle, { color: c.text }]} accessibilityRole="header">
          {title}
        </Text>
      </View>
      {children}
    </Card>
  );
}

function CopyRow({ value }: { value: string }) {
  const c = useColors();
  const [copied, setCopied] = useState(false);
  return (
    <View style={[styles.copyRow, { backgroundColor: c.surface2, borderColor: c.border }]}>
      <Text style={[styles.code, { color: c.text }]} selectable>
        {value}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Copy ${value}`}
        onPress={async () => {
          await Clipboard.setStringAsync(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        hitSlop={8}
        style={[styles.copyButton, { backgroundColor: c.accent }]}
      >
        <Text style={{ color: c.onAccent, fontWeight: "700" }}>{copied ? "Copied" : "Copy"}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, paddingBottom: 48, gap: 12 },
  title: { fontSize: 28, fontWeight: "800", letterSpacing: -0.4 },
  subtitle: { fontSize: 22, fontWeight: "800", marginTop: 12 },
  card: { gap: 8 },
  stepHead: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 2 },
  stepNum: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  stepTitle: { fontSize: 18, fontWeight: "700", flex: 1 },
  gap: { marginTop: 8 },
  small: { fontSize: 14, lineHeight: 20 },
  copyRow: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, padding: 10, marginTop: 4 },
  code: { flex: 1, fontSize: 15, fontFamily: "Menlo" },
  copyButton: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
});
