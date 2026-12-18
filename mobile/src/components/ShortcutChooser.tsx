import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Clipboard from "expo-clipboard";
import * as Linking from "expo-linking";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Body, Button } from "./ui";
import { ApiError } from "../lib/api";
import { deviceModelId, iosVersion } from "../lib/device";
import { SCAN_URL } from "../lib/incoming";
import { useSettings } from "../lib/settings";
import { shortcutLink, shortcutToAdd, staysShortcutFor } from "../lib/setup";
import { openAppSettings, openShortcut } from "../lib/setupActions";
import type { SetupStatus } from "../lib/setupStatus";
import { kindToUse, kindsFor, triggerSteps, triggerToUse, triggersFor, type Choice } from "../lib/shortcuts";
import { tap } from "../lib/tap";
import { useColors } from "../lib/theme";

const KIND_KEY = "troonooz.shortcut.kind";
const TRIGGER_KEY = "troonooz.shortcut.trigger";

/**
 * In Settings' Double-tap review card: choosing the shortcut and what starts it, and doing both
 * with as few taps as iOS allows (the owner asked for this on December 18, 2026). Each choice has a
 * description; only the ways this iPhone has are listed (no Action Button on a model without one);
 * a shortcut that can't work right now is grayed out with the reason. iOS doesn't tell apps what a
 * double tap or the Action Button is already set to, so those can't be grayed out for that: the
 * Settings screen each one leads to shows it.
 */
export function ShortcutChooser({ status }: { status: SetupStatus }) {
  const c = useColors();
  const { server, client } = useSettings();
  const [kindChosen, setKindChosen] = useState<string | null>(null);
  const [triggerChosen, setTriggerChosen] = useState<string | null>(null);
  const [owner, setOwner] = useState(false);

  useEffect(() => {
    AsyncStorage.multiGet([KIND_KEY, TRIGGER_KEY]).then(
      (pairs) => {
        setKindChosen(pairs[0]?.[1] ?? null);
        setTriggerChosen(pairs[1]?.[1] ?? null);
      },
      () => {},
    );
  }, []);
  useEffect(() => {
    let alive = true;
    client
      ?.health()
      .then((h) => {
        if (alive) setOwner(h.you?.owner ?? true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [client]);

  const kinds = useMemo(() => kindsFor({ needsKey: status.check?.facts.needsKey === true }), [status.check?.facts.needsKey]);
  const kind = kindToUse(kindChosen, kinds);
  const triggers = useMemo(() => triggersFor({ modelId: deviceModelId(), ios: iosVersion() }), []);
  const trigger = triggerToUse(triggerChosen, triggers);

  const choose = (key: string, set: (id: string) => void) => (id: string) => {
    tap();
    set(id);
    AsyncStorage.setItem(key, id).catch(() => {});
  };

  const opensLink = shortcutToAdd(status.check?.shortcutUrl);
  const staysLink = staysShortcutFor(server);
  const link = kind === "opens" ? opensLink : staysLink;

  return (
    <View style={[styles.wrap, { borderTopColor: c.border }]}>
      <Text style={[styles.head, { color: c.text }]} accessibilityRole="header">
        Choose your shortcut
      </Text>
      <Options choices={kinds} chosen={kind} onChoose={choose(KIND_KEY, setKindChosen)} />
      {link ? (
        <>
          <Button title="Add this shortcut" onPress={() => openShortcut(link)} style={styles.gap} />
          <Body muted style={styles.small}>
            Then tap Add Shortcut.{kind === "opens" ? " The first time you use it, iOS asks whether troonooz may paste: tap Allow Paste." : ""}
          </Body>
        </>
      ) : kind === "opens" ? (
        <MakeOpens owner={owner} status={status} />
      ) : (
        <Body muted style={styles.small}>
          This one is made by hand: the Double-tap review page has its two actions.
        </Body>
      )}

      {trigger ? (
        <>
          <Text style={[styles.head, styles.second, { color: c.text }]} accessibilityRole="header">
            Choose what starts it
          </Text>
          <Options choices={triggers} chosen={trigger.id} onChoose={choose(TRIGGER_KEY, setTriggerChosen)} />
          <Button title="Open Settings" kind="secondary" onPress={openAppSettings} style={styles.gap} />
          <Body muted style={styles.small}>
            {triggerSteps(trigger)}
          </Body>
        </>
      ) : (
        <Body muted style={styles.small}>
          This device has no Back Tap or Action Button. Use the Share sheet instead: Share → Audit with troonooz.
        </Body>
      )}
    </View>
  );
}

/** One choice to a row: a round mark, its title and its description; grayed out, with the reason, when it can't be chosen. */
function Options<Id extends string>({ choices, chosen, onChoose }: { choices: Choice<Id>[]; chosen: Id; onChoose(id: Id): void }) {
  const c = useColors();
  return (
    <View accessibilityRole="radiogroup" style={styles.options}>
      {choices.map((o) => {
        const on = o.id === chosen;
        return (
          <Pressable
            key={o.id}
            disabled={!o.available}
            onPress={() => onChoose(o.id)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, disabled: !o.available }}
            accessibilityLabel={`${o.title}. ${o.description}${o.why ? ` ${o.why}` : ""}`}
            style={({ pressed }) => [
              styles.option,
              { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.surface2 : "transparent", opacity: !o.available ? 0.45 : pressed ? 0.7 : 1 },
            ]}
          >
            <View style={[styles.dot, { borderColor: on ? c.accent : c.text3 }]}>{on ? <View style={[styles.dotOn, { backgroundColor: c.accent }]} /> : null}</View>
            <View style={styles.words}>
              <Text style={[styles.title, { color: c.text }]}>{o.title}</Text>
              <Text style={[styles.detail, { color: c.text2 }]}>{o.description}</Text>
              {o.why ? <Text style={[styles.detail, { color: c.tone.warn }]}>{o.why}</Text> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Until the owner has shared the shortcut that opens troonooz, there's no link that adds it: iOS
 * makes such a link only on an iPhone. So it's made by hand, three actions; the owner then saves its
 * link here, once, and from then on adding it is one tap for everyone on their troonooz.
 */
function MakeOpens({ owner, status }: { owner: boolean; status: SetupStatus }) {
  const c = useColors();
  const { client } = useSettings();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const save = async () => {
    if (!client) return;
    setBusy(true);
    setNote(null);
    try {
      const link = shortcutLink(await Clipboard.getStringAsync());
      if (!link) {
        setNote({ ok: false, text: "No shortcut link was copied. In Shortcuts, touch and hold the shortcut, tap Share, then Copy iCloud Link, and try again." });
        return;
      }
      const info = await client.saveSetup(link);
      status.setShortcutUrl(shortcutLink(info?.shortcut_url) ?? link);
    } catch (err) {
      setNote({ ok: false, text: err instanceof ApiError ? err.message : "Couldn't save the link. Try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.make}>
      <Body muted style={styles.small}>
        {owner
          ? "One-tap adding isn't ready yet: iOS only lets a shortcut be shared from an iPhone, so you make it once and everyone gets it from then on."
          : "One-tap adding isn't ready yet on this troonooz, so it's made by hand. It takes a minute."}
      </Body>
      <Body style={styles.small}>
        In Shortcuts, tap +, then add these three actions in order: Take Screenshot, Copy to Clipboard, and Open URLs with the address {SCAN_URL}. Name it Review with troonooz.
      </Body>
      <View style={styles.row}>
        <Button
          title={copied ? "Copied" : "Copy the address"}
          kind="secondary"
          onPress={() => {
            void Clipboard.setStringAsync(SCAN_URL).then(() => setCopied(true));
          }}
          style={styles.grow}
        />
        <Button title="Open Shortcuts" kind="secondary" onPress={() => void Linking.openURL("shortcuts://create-shortcut").catch(() => {})} style={styles.grow} />
      </View>
      {owner && status.check?.serverAnswered ? (
        <>
          <Body muted style={styles.small}>
            Then make it one tap for everyone: touch and hold the new shortcut, tap Share, then Copy iCloud Link, and come back.
          </Body>
          <Button title="Save the copied link" busy={busy} onPress={() => void save()} style={styles.gap} />
        </>
      ) : null}
      {note ? (
        <Text style={[styles.detail, { color: note.ok ? c.tone.good : c.tone.warn }]} accessibilityLiveRegion="polite">
          {note.text}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  head: { fontSize: 16, fontWeight: "700", marginBottom: 8 },
  second: { marginTop: 18 },
  options: { gap: 8 },
  option: { flexDirection: "row", alignItems: "flex-start", gap: 10, borderWidth: 1, borderRadius: 12, padding: 10 },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: "center", justifyContent: "center", marginTop: 1 },
  dotOn: { width: 10, height: 10, borderRadius: 5 },
  words: { flex: 1, gap: 2 },
  title: { fontSize: 16, fontWeight: "700" },
  detail: { fontSize: 14, lineHeight: 19 },
  small: { fontSize: 14, lineHeight: 20, marginTop: 6 },
  gap: { marginTop: 10 },
  make: { marginTop: 4 },
  row: { flexDirection: "row", gap: 8, marginTop: 10 },
  grow: { flex: 1 },
});
