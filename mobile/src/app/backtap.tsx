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
import { shortcutLink, shortcutToAdd, type SetupStep, type StepId } from "../lib/setup";
import { openAppSettings, openNotificationSettings, openShortcut } from "../lib/setupActions";
import { useSettings } from "../lib/settings";
import { useSetupStatus } from "../lib/setupStatus";
import { shareAvailable } from "../lib/share";
import { useColors } from "../lib/theme";

/**
 * Setting up a double-tap on the back of the iPhone to review what's on screen, as close to one tap
 * per step as iOS allows. Apps can't change their own banner style, turn on Back Tap, or add a
 * shortcut by themselves, so each step has a link that does what an app can (ask for notifications,
 * open troonooz's notification settings, open the shared shortcut so Shortcuts offers Add Shortcut,
 * open the iPhone's Settings) and says what's left to tap (the owner asked for a link for each step
 * in December 2026). At the top, a checklist says which steps are done, and links to each one that
 * isn't. Opened with `?step=banners`, it goes straight to that step.
 */
export default function BackTapSetup() {
  const c = useColors();
  const { server, client } = useSettings();
  const params = useLocalSearchParams<{ step?: string }>();
  const status = useSetupStatus();
  const byId = Object.fromEntries(status.steps.map((s) => [s.id, s])) as Record<StepId, SetupStep>;
  const done = (id: StepId) => byId[id].state === "done";
  const banners = status.check?.facts.banners ?? null;
  // Until notifications are allowed (step 1), there's no banner style to choose in Settings.
  const permission = status.check?.facts.permission ?? null;
  const notAllowedYet = permission === "denied" || permission === "undetermined";
  // The link step 3's button opens: the shortcut that opens troonooz, which the owner made and saved on the server. Null until then.
  const saved = status.check?.shortcutUrl ?? null;
  const link = shortcutToAdd(saved);
  // Setup adds the shortcut that opens troonooz (it works with or without Tailscale).
  const builtIn = true;
  const owner = useIsOwner(client);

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
        Double-tap to review
      </Text>
      {notificationsAvailable ? (
        <>
          {builtIn ? (
            <Body muted>
              Double-tap the back of your iPhone in any app: troonooz opens and reviews what's on screen. Once it has started you can go back to what you were doing: a notification shows
              each step, then the verdict. Four steps, most of them one tap.
            </Body>
          ) : (
            <Body muted>
              Double-tap the back of your iPhone in any app and keep scrolling. troonooz reviews what's on screen: a notification says "Tap for troonooz review" at once, shows each step, then
              the verdict. Tap it any time to watch the review in troonooz. Four steps, most of them one tap.
            </Body>
          )}

          <Card style={styles.card}>
            <View style={styles.statusHead}>
              <Text style={[styles.stepTitle, { color: c.text }]} accessibilityRole="header">
                Your setup
              </Text>
              <Text style={[styles.summary, { color: status.summary.done === status.summary.total ? c.tone.good : c.text2 }]} accessibilityLiveRegion="polite">
                {status.summary.text}
              </Text>
            </View>
            <SetupChecklist steps={status.steps} onGo={(step) => goTo(step.id)} />
          </Card>

          <Step n={1} title="Turn on notifications" done={done("notifications")} onLayout={placed("notifications")}>
            <NotificationsCard bare onChange={status.refresh} />
          </Step>

          <Step n={2} title="Keep banners on screen" done={done("banners")} onLayout={placed("banners")}>
            {banners === "persistent" ? (
              <Body muted>Done. troonooz's banner stays at the top until you swipe it away or the next step replaces it.</Body>
            ) : notAllowedYet ? (
              <Body muted>Turn on notifications first (step 1). Then this step is one button and two taps.</Body>
            ) : (
              <>
                <Body>So each step of a review stays at the top of the screen until the next one replaces it.</Body>
                <Button title="Open notification settings" kind="secondary" onPress={openNotificationSettings} style={styles.gap} />
                <Body muted style={styles.small}>
                  Then tap Banner Style → Persistent{banners === "off" ? " (turn on Banners first)" : ""}, and come back here. If Settings opens on troonooz's main page instead, tap Notifications first.
                </Body>
              </>
            )}
          </Step>

          <Step n={3} title="Add the shortcut" done={done("shortcut")} onLayout={placed("shortcut")}>
            {done("shortcut") ? (
              <Body muted>{byId.shortcut.detail}</Body>
            ) : !link ? (
              <>
                <Body>{byId.shortcut.state === "todo" ? `${byId.shortcut.detail} ` : ""}Make it once in the Shortcuts app; it takes a minute:</Body>
                <OpenAppShortcut />
              </>
            ) : (
              <>
                <Body>{byId.shortcut.state === "todo" && status.check?.facts.shortcutUsedAt ? `${byId.shortcut.detail} ` : ""}Tap the button, then tap Add Shortcut in the Shortcuts app. There's nothing to make by hand.</Body>
                <Button title="Add the troonooz shortcut" onPress={() => openShortcut(link)} style={styles.gap} />
                <Body muted style={styles.small}>
                  {builtIn ? "It takes a screenshot and opens troonooz, which reviews it. " : ""}Already added it? Go on to step 4, then double-tap to try it: this step turns green once the shortcut sends a
                  review.
                </Body>
              </>
            )}
            {builtIn ? <PasteTip used={done("shortcut")} /> : null}
            {client && owner && status.check?.serverAnswered ? <SaveShortcut client={client} url={saved} onSaved={status.setShortcutUrl} /> : null}
          </Step>

          <Step n={4} title="Turn on Back Tap" done={done("backtap")} onLayout={placed("backtap")}>
            {done("backtap") ? <Body muted>{byId.backtap.detail}</Body> : null}
            <BackTapPath />
          </Step>
        </>
      ) : (
        <>
          <Body muted>Double-tap the back of your iPhone in any app and troonooz reviews what's on screen. Setup takes about two minutes.</Body>
          <Step n={1} title="Add the shortcut">
            {link ? (
              <>
                <Body>Tap the button, then tap Add Shortcut in the Shortcuts app.</Body>
                <Button title="Add the troonooz shortcut" onPress={() => openShortcut(link)} style={styles.gap} />
              </>
            ) : (
              <OpenAppShortcut />
            )}
          </Step>
          <Step n={2} title="Turn on Back Tap">
            <BackTapPath />
          </Step>
        </>
      )}

      <Card style={styles.card}>
        <SectionLabel>Other ways to review</SectionLabel>
        {shareAvailable ? (
          <Bullet>Take a screenshot (side button + volume up), tap the preview, then Share → Audit with troonooz. This also works for links in Safari and photos.</Bullet>
        ) : null}
        <Bullet>Already have the older shortcut that sends screenshots straight to your server? It only works while Tailscale is on: it can't carry your key. The one that opens troonooz works anywhere.</Bullet>
      </Card>

      <Text style={[styles.subtitle, { color: c.text }]} accessibilityRole="header">
        Or make the shortcut by hand
      </Text>
      <Card style={styles.card}>
        <SectionLabel>The one that opens troonooz</SectionLabel>
        <OpenAppShortcut />
        <Body muted style={styles.small}>
          Stay in troonooz until the review has started: leaving while it's still sending the screenshot can stop it.
        </Body>
      </Card>
      {notificationsAvailable ? (
        <Card style={styles.card}>
          <SectionLabel>The one that keeps you scrolling</SectionLabel>
          <ShortcutSteps server={server} />
        </Card>
      ) : null}
    </ScrollView>
  );
}

/**
 * Whether this iPhone is the owner's, or someone's the owner shares troonooz with: null until the
 * server has said, and the owner's when it doesn't say (a server from before people were kept apart).
 */
function useIsOwner(client: Client | null): boolean | null {
  const [owner, setOwner] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    if (!client) return;
    client
      .health()
      .then((h) => {
        if (alive) setOwner(h.you?.owner ?? true);
      })
      .catch(() => {
        // Not reachable just now: the part only the owner sees stays hidden.
      });
    return () => {
      alive = false;
    };
  }, [client]);
  return owner;
}

/**
 * troonooz's own shortcut copies the screenshot and troonooz pastes it, which iOS asks about on every
 * double-tap until Paste from Other Apps is set to Allow. That setting only appears in troonooz's
 * page in Settings once troonooz has pasted, so the button comes after the first double-tap (`used`).
 */
function PasteTip({ used }: { used: boolean }) {
  if (!used) {
    return (
      <Body muted style={styles.small}>
        The first time you double-tap, iOS asks whether troonooz may paste from Shortcuts: tap Allow Paste.
      </Body>
    );
  }
  return (
    <>
      <Body muted style={styles.small}>
        If iOS asks to Allow Paste on every double-tap: tap the button, then Paste from Other Apps → Allow.
      </Body>
      <Button title="Open troonooz settings" kind="secondary" onPress={openAppSettings} style={styles.gap} />
    </>
  );
}

/** Making the keep-scrolling shortcut by hand. It sends the screenshot straight to your server, so troonooz doesn't need to open. */
function ShortcutSteps({ server }: { server: string | null }) {
  return (
    <>
      <Body>
        This one only works while Tailscale is on (it can't carry your key). It sends the screenshot straight to your troonooz server, so troonooz doesn't open: a notification says "Tap for troonooz review" at once, shows each step, then the verdict. In the
        Shortcuts app, make a shortcut named Review with troonooz with these two actions, in order:
      </Body>
      <View style={styles.gap}>
        <Bullet mark="1.">Take Screenshot</Bullet>
        <Bullet mark="2.">Get Contents of URL, with this address. Tap the arrow and set Method to POST and Request Body to File (the screenshot):</Bullet>
      </View>
      {server ? <CopyRow value={`${server}/api/scan?mode=quick`} /> : <Body muted>Connect to your troonooz server in Settings first; its address appears here.</Body>}
      <Body muted style={styles.gap}>
        Don't add a Show Notification action: troonooz sends its own "Tap for troonooz review" notification as soon as the screenshot starts uploading, and tapping that opens the review here (a Shortcut's notification opens the Shortcuts app instead).
      </Body>
      <Button title="Open Shortcuts" kind="secondary" onPress={() => void Linking.openURL("shortcuts://create-shortcut").catch(() => {})} style={styles.gap} />
    </>
  );
}

/**
 * For the owner: has step 3's button add a shortcut of their own (say, the keep-scrolling one made
 * by hand) in place of the one that comes with troonooz, on every iPhone connected to their server,
 * or goes back to troonooz's own. The link is kept on the server; once one is saved, only the owner can change it.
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
      setNote({ ok: true, text: "Saved. On every iPhone connected to your troonooz server, adding the shortcut is now one tap." });
    } catch (err) {
      setNote({ ok: false, text: err instanceof ApiError ? err.message : "Couldn't save the link. Try again." });
    } finally {
      setBusy(false);
    }
  };

  const forget = async () => {
    setBusy(true);
    setNote(null);
    try {
      await client.saveSetup(null);
      onSaved(null);
      setNote({ ok: true, text: "Done. The saved link is forgotten." });
    } catch (err) {
      setNote({ ok: false, text: err instanceof ApiError ? err.message : "Couldn't change it. Try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.save, { borderTopColor: c.border }]}>
      <Text style={[styles.saveTitle, { color: c.text }]}>{url ? "The shortcut everyone gets" : "Make adding it one tap, for everyone"}</Text>
      <Body muted style={styles.small}>
        {url
          ? "The button above adds the shortcut whose link you saved, on every iPhone connected to your troonooz server. To change it, copy the new link (in Shortcuts: touch and hold the shortcut, Share, Copy iCloud Link), then tap the button."
          : "iOS adds a shortcut only from a link made on an iPhone, so this takes you once: make the shortcut that opens troonooz (its three actions are at the end of this page), then in Shortcuts touch and hold it, tap Share, then Copy iCloud Link. Come back and tap the button. From then on, everyone connected to your troonooz server adds it with one tap."}
      </Body>
      <Button title={url ? "Replace with the copied link" : "Save the copied link"} kind={url ? "plain" : "secondary"} busy={busy} onPress={() => void save()} style={styles.gap} />
      {url ? <Button title="Forget the saved link" kind="plain" disabled={busy} onPress={() => void forget()} /> : null}
      {note ? (
        <Text style={[styles.note, { color: note.ok ? c.tone.good : c.tone.warn }]} accessibilityLiveRegion="polite">
          {note.text}
        </Text>
      ) : null}
    </View>
  );
}

/** The shortcut that opens troonooz, which sends the screenshot itself: what the button in step 3 adds, for making by hand. */
function OpenAppShortcut() {
  return (
    <>
      <Body>In the Shortcuts app, make a shortcut named Review with troonooz with these three actions, in order:</Body>
      <View style={styles.gap}>
        <Bullet mark="1.">Take Screenshot</Bullet>
        <Bullet mark="2.">Copy to Clipboard</Bullet>
        <Bullet mark="3.">Open URLs, with this address:</Bullet>
      </View>
      <CopyRow value={SCAN_URL} />
      <Body muted style={styles.small}>
        For thorough reviews instead of quick ones, use {SCAN_URL}?mode=thorough
      </Body>
      <Body muted style={styles.small}>
        The first time, iOS asks whether troonooz may paste from Shortcuts: tap Allow Paste. To stop it asking, set Paste from Other Apps to Allow in troonooz's settings.
      </Body>
      <Button title="Open troonooz settings" kind="secondary" onPress={openAppSettings} style={styles.gap} />
    </>
  );
}

/**
 * iOS doesn't let apps open or change the Back Tap setting (there is no link to its screen), so
 * this step opens the iPhone's Settings, as near as an app can get, and says where to tap from there.
 */
function BackTapPath() {
  return (
    <>
      <Body>iOS has no link straight to Back Tap, so this step takes a few taps in the iPhone's Settings:</Body>
      <View style={styles.gap}>
        <Bullet mark="1.">Tap the button below. It opens troonooz's page in Settings: go back from there to the main Settings list.</Bullet>
        <Bullet mark="2.">Tap Accessibility → Touch → Back Tap → Double Tap. (Or search Settings for Back Tap.)</Bullet>
        <Bullet mark="3.">Choose the troonooz shortcut, under Shortcuts near the bottom of the list.</Bullet>
      </View>
      <Button title="Open Settings" kind="secondary" onPress={openAppSettings} style={styles.gap} />
      <Body muted style={styles.small}>
        On iPhone 15 Pro and later you can use the Action Button instead: Settings → Action Button → Shortcut.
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
