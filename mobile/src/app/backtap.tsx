import * as Clipboard from "expo-clipboard";
import * as Linking from "expo-linking";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent, type ScrollViewInstance } from "react-native";
import { NotificationsCard } from "../components/NotificationsCard";
import { SetupChecklist } from "../components/SetupChecklist";
import { Body, Bullet, Button, Card, SectionLabel } from "../components/ui";
import { ApiError, type Client } from "../lib/api";
import { SCAN_URL } from "../lib/incoming";
import { notificationsAvailable } from "../lib/notifications";
import { shortcutLink, type SetupStep, type StepId } from "../lib/setup";
import { useSettings } from "../lib/settings";
import { useSetupStatus } from "../lib/setupStatus";
import { shareAvailable } from "../lib/share";
import { useColors } from "../lib/theme";

/**
 * Setting up a double-tap on the back of the iPhone to scoop what's on screen, as close to one tap
 * per step as iOS allows. Apps can't change their own banner style, turn on Back Tap, or add a
 * shortcut by themselves, so each step does what an app can (ask for notifications, open troonooz's
 * page in Settings, open a shared shortcut so Shortcuts offers Add Shortcut) and says where to tap.
 * At the top, a checklist says which steps are done, and links to each one that isn't. Opened with
 * `?step=banners` (from Settings), it goes straight to that step.
 */
export default function BackTapSetup() {
  const c = useColors();
  const { server, client } = useSettings();
  const params = useLocalSearchParams<{ step?: string }>();
  const status = useSetupStatus();
  const byId = Object.fromEntries(status.steps.map((s) => [s.id, s])) as Record<StepId, SetupStep>;
  const done = (id: StepId) => byId[id].state === "done";
  const banners = status.check?.facts.banners ?? null;
  const link = status.check?.shortcutUrl ?? null;

  // Where each step's card is on the page, so the checklist can scroll to it.
  const scroll = useRef<ScrollViewInstance>(null);
  const tops = useRef<Partial<Record<StepId, number>>>({});
  const goTo = useCallback((id: StepId) => {
    const y = tops.current[id];
    if (y !== undefined) scroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
  }, []);
  const placed = (id: StepId) => (e: LayoutChangeEvent) => {
    tops.current[id] = e.nativeEvent.layout.y;
  };
  // Opened at a step: go there once the checklist has filled in (it changes the page's height).
  const wanted = useRef(params.step);
  const checked = status.check !== null;
  useEffect(() => {
    const id = wanted.current as StepId | undefined;
    if (!checked || !id || !(id in byId)) return;
    wanted.current = undefined;
    const timer = setTimeout(() => goTo(id), 250);
    return () => clearTimeout(timer);
  }, [checked]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <ScrollView ref={scroll} contentContainerStyle={styles.page}>
      <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
        Double-tap to scoop
      </Text>
      {notificationsAvailable ? (
        <>
          <Body muted>
            Double-tap the back of your iPhone in any app and keep scrolling. troonooz gets the scoop on what's on screen: a notification says "Tap for troonooz review" at once, shows each step, then
            the verdict. Tap it any time to watch the scoop in troonooz. Four steps, most of them one tap.
          </Body>

          <Card style={styles.card}>
            <View style={styles.statusHead}>
              <Text style={[styles.stepTitle, { color: c.text }]} accessibilityRole="header">
                Your setup
              </Text>
              <Text style={[styles.summary, { color: status.summary.done === status.summary.total ? c.tone.good : c.text2 }]} accessibilityLiveRegion="polite">
                {status.summary.text}
              </Text>
            </View>
            <SetupChecklist steps={status.steps} onGo={goTo} />
          </Card>

          <Step n={1} title="Turn on notifications" done={done("notifications")} onLayout={placed("notifications")}>
            <NotificationsCard bare onChange={status.refresh} />
          </Step>

          <Step n={2} title="Keep banners on screen" done={done("banners")} onLayout={placed("banners")}>
            {banners === "persistent" ? (
              <Body muted>Done. troonooz's banner stays at the top until you swipe it away or the next step replaces it.</Body>
            ) : (
              <>
                <Body>So each step of a scoop stays at the top of the screen until the next one replaces it.</Body>
                <Button title="Open troonooz in Settings" kind="secondary" onPress={() => void Linking.openSettings()} style={styles.gap} />
                <Body muted style={styles.small}>
                  Then tap Notifications → Banner Style → Persistent{banners === "off" ? " (turn on Banners first)" : ""}, and come back here.
                </Body>
              </>
            )}
          </Step>

          <Step n={3} title="Add the shortcut" done={done("shortcut")} onLayout={placed("shortcut")}>
            {done("shortcut") ? (
              <Body muted>{byId.shortcut.detail}</Body>
            ) : link ? (
              <>
                <Body>Tap the button, then tap Add Shortcut in the Shortcuts app.</Body>
                <Button title="Add the troonooz shortcut" onPress={() => void Linking.openURL(link).catch(() => {})} style={styles.gap} />
                <Body muted style={styles.small}>
                  Already added it? Go on to step 4, then double-tap to try it: this step turns green once the shortcut sends a scoop.
                </Body>
              </>
            ) : (
              <ShortcutSteps server={server} />
            )}
            {client && status.check?.serverAnswered ? <SaveShortcut client={client} url={link} onSaved={status.setShortcutUrl} /> : null}
          </Step>

          <Step n={4} title="Turn on Back Tap" done={done("backtap")} onLayout={placed("backtap")}>
            {done("backtap") ? <Body muted>{byId.backtap.detail}</Body> : null}
            <BackTapPath />
          </Step>
        </>
      ) : (
        <>
          <Body muted>Double-tap the back of your iPhone in any app and troonooz gets the scoop on what's on screen. Setup takes about two minutes.</Body>
          <Step n={1} title="Add the shortcut">
            <OpenAppShortcut />
          </Step>
          <Step n={2} title="Turn on Back Tap">
            <BackTapPath />
          </Step>
        </>
      )}

      <Card style={styles.card}>
        <SectionLabel>Other ways to scoop</SectionLabel>
        {shareAvailable ? (
          <Bullet>Take a screenshot (side button + volume up), tap the preview, then Share → Audit with troonooz. This also works for links in Safari and photos.</Bullet>
        ) : null}
        <Bullet>Already have the older shortcut that sends screenshots straight to your computer? It keeps working. To open its results in this app, change the key in its Get Dictionary Value action from open_url to app_url.</Bullet>
      </Card>

      {notificationsAvailable ? (
        <>
          <Text style={[styles.subtitle, { color: c.text }]} accessibilityRole="header">
            Or: open troonooz and watch the scoop live
          </Text>
          <Card style={styles.card}>
            <OpenAppShortcut />
            <Body muted style={styles.small}>
              Stay in troonooz until the scoop has started: leaving while it's still sending the screenshot can stop it.
            </Body>
          </Card>
        </>
      ) : null}
    </ScrollView>
  );
}

/** Making the shortcut by hand. It sends the screenshot straight to your server, so troonooz doesn't need to open. */
function ShortcutSteps({ server }: { server: string | null }) {
  return (
    <>
      <Body>In the Shortcuts app, make a shortcut named Scoop with troonooz with these two actions, in order:</Body>
      <View style={styles.gap}>
        <Bullet mark="1.">Take Screenshot</Bullet>
        <Bullet mark="2.">Get Contents of URL, with this address. Tap the arrow and set Method to POST and Request Body to File (the screenshot):</Bullet>
      </View>
      {server ? <CopyRow value={`${server}/api/scan?mode=quick`} /> : <Body muted>Connect to your troonooz server in Settings first; its address appears here.</Body>}
      <Body muted style={styles.gap}>
        Don't add a Show Notification action: troonooz sends its own "Tap for troonooz review" notification as soon as the screenshot starts uploading, and tapping that opens the scoop here (a Shortcut's notification opens the Shortcuts app instead).
      </Body>
      <Button title="Open Shortcuts" kind="secondary" onPress={() => void Linking.openURL("shortcuts://create-shortcut").catch(() => {})} style={styles.gap} />
    </>
  );
}

/**
 * Saves the shared shortcut's iCloud link on your troonooz server, so step 3 is one tap on any iPhone
 * connected to it (a new phone, or after reinstalling).
 */
function SaveShortcut({ client, url, onSaved }: { client: Client; url: string | null; onSaved(url: string | null): void }) {
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const save = async () => {
    setBusy(true);
    setNote(null);
    try {
      const copied = shortcutLink(await Clipboard.getStringAsync());
      if (!copied) {
        setNote({
          ok: false,
          text: "No shortcut link on the clipboard (or troonooz wasn't allowed to paste). In Shortcuts, touch and hold your troonooz shortcut, tap Share, then Copy iCloud Link, and try again.",
        });
        return;
      }
      const info = await client.saveSetup(copied);
      onSaved(shortcutLink(info?.shortcut_url) ?? copied);
      setNote({ ok: true, text: "Saved. On any iPhone connected to your troonooz server, step 3 is now one tap." });
    } catch (err) {
      setNote({ ok: false, text: err instanceof ApiError ? err.message : "Couldn't save the link. Try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.save, { borderTopColor: c.border }]}>
      <Text style={[styles.saveTitle, { color: c.text }]}>{url ? "Saved for one-tap setup" : "Make it one tap next time"}</Text>
      <Body muted style={styles.small}>
        {url
          ? "To change it, copy the new link (in Shortcuts: touch and hold the shortcut, Share, Copy iCloud Link), then tap the button."
          : "Once your shortcut works: in Shortcuts, touch and hold it, tap Share, then Copy iCloud Link. Come back and tap the button. Anyone with the link can see the shortcut, including your server's address."}
      </Body>
      <Button title={url ? "Replace with the copied link" : "Save the copied link"} kind={url ? "plain" : "secondary"} busy={busy} onPress={() => void save()} style={styles.gap} />
      {note ? (
        <Text style={[styles.note, { color: note.ok ? c.tone.good : c.tone.warn }]} accessibilityLiveRegion="polite">
          {note.text}
        </Text>
      ) : null}
    </View>
  );
}

/** The shortcut that opens troonooz, which sends the screenshot itself and shows the check live. */
function OpenAppShortcut() {
  return (
    <>
      <Body>In the Shortcuts app, make a shortcut with these three actions, in order:</Body>
      <View style={styles.gap}>
        <Bullet mark="1.">Take Screenshot</Bullet>
        <Bullet mark="2.">Copy to Clipboard</Bullet>
        <Bullet mark="3.">Open URLs, with this address:</Bullet>
      </View>
      <CopyRow value={SCAN_URL} />
      <Body muted style={styles.small}>
        For thorough scoops instead of quick ones, use {SCAN_URL}?mode=thorough
      </Body>
      <Body muted style={styles.small}>
        The first time, iOS asks whether troonooz may paste from Shortcuts: tap Allow Paste. To stop it asking, set Paste from Other Apps to Allow in troonooz's settings.
      </Body>
      <Button title="Open troonooz settings" kind="secondary" onPress={() => void Linking.openSettings()} style={styles.gap} />
    </>
  );
}

/** iOS doesn't let apps open or change the Back Tap setting, so this step can only say where it is. */
function BackTapPath() {
  return (
    <>
      <Body>Open Settings → Accessibility → Touch → Back Tap → Double Tap, and choose your troonooz shortcut.</Body>
      <Body muted style={styles.small}>
        iOS doesn't let apps open or change this setting, so this one is up to you. On iPhone 15 Pro and later you can use the Action Button instead: Settings → Action Button →
        Shortcut.
      </Body>
    </>
  );
}

function Step({ n, title, done, onLayout, children }: { n: number; title: string; done?: boolean; onLayout?(e: LayoutChangeEvent): void; children: ReactNode }) {
  const c = useColors();
  return (
    <View onLayout={onLayout}>
      <Card style={styles.card}>
        <View style={styles.stepHead}>
          <View style={[styles.stepNum, { backgroundColor: done ? c.tone.good : c.accent }]}>
            <Text style={{ color: done ? "#ffffff" : c.onAccent, fontWeight: "800" }}>{done ? "✓" : n}</Text>
          </View>
          <Text style={[styles.stepTitle, { color: c.text }]} accessibilityRole="header" accessibilityLabel={`Step ${n}${done ? ", done" : ""}: ${title}`}>
            {title}
          </Text>
        </View>
        {children}
      </Card>
    </View>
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
  statusHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  summary: { fontSize: 15, fontWeight: "700" },
  gap: { marginTop: 8 },
  small: { fontSize: 14, lineHeight: 20 },
  save: { marginTop: 10, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, gap: 4 },
  saveTitle: { fontSize: 16, fontWeight: "700" },
  note: { fontSize: 15, lineHeight: 21, marginTop: 8 },
  copyRow: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, padding: 10, marginTop: 4 },
  code: { flex: 1, fontSize: 15, fontFamily: "Menlo" },
  copyButton: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
});
