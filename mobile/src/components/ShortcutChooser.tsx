import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Clipboard from "expo-clipboard";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Pictures } from "./ScreenPicture";
import { Button } from "./ui";
import { ApiError } from "../lib/api";
import { deviceModelId, iosVersion } from "../lib/device";
import { SCAN_URL } from "../lib/incoming";
import { useSettings } from "../lib/settings";
import { shortcutLink, shortcutToAdd, staysShortcutFor } from "../lib/setup";
import { addPictures, makePictures, sharePictures, shortcutName, triggerPictures, tryPictures, type Shot } from "../lib/setupPictures";
import { openAppSettings, openShortcut } from "../lib/setupActions";
import type { SetupStatus } from "../lib/setupStatus";
import { kindToUse, kindsFor, triggerSteps, triggerToUse, triggersFor, type Choice } from "../lib/shortcuts";
import { tap } from "../lib/tap";
import { useColors } from "../lib/theme";

const KIND_KEY = "troonooz.shortcut.kind";
const TRIGGER_KEY = "troonooz.shortcut.trigger";

/**
 * What Settings' Shortcut step holds once it's opened (the owner asked on December 18, 2026 for the
 * choice to live in that step, and for little to read): what starts a review (a double tap, a
 * triple tap, or the Action Button, only the ones this iPhone has), then a short checklist of what's
 * left for the person to do, each line with its button. With Tailscale in use there's also the
 * choice between the shortcut that opens troonooz and the one that doesn't. iOS doesn't tell apps
 * what a tap or the Action Button is already set to, so none can be grayed out for that.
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

  if (!trigger) {
    return <Text style={[styles.detail, { color: c.text2 }]}>This device has no Back Tap or Action Button. Use Share → Audit with troonooz instead.</Text>;
  }

  const link = kind === "opens" ? shortcutToAdd(status.check?.shortcutUrl) : staysShortcutFor(server);
  // Only worth asking when both can work: with a public address there's just the one that opens troonooz.
  const pickKind = kinds.every((k) => k.available);
  const name = shortcutName(kind);

  return (
    <View>
      <Options choices={triggers} chosen={trigger.id} onChoose={choose(TRIGGER_KEY, setTriggerChosen)} />
      {pickKind ? (
        <>
          <Text style={[styles.label, { color: c.text3 }]}>WHAT IT DOES</Text>
          <Options choices={kinds} chosen={kind} onChoose={choose(KIND_KEY, setKindChosen)} />
        </>
      ) : null}
      <Text style={[styles.label, { color: c.text3 }]}>TO FINISH</Text>
      {link ? (
        <Todo n={1} text="Tap Add, then Add Shortcut" button="Add" onPress={() => openShortcut(link)} pictures={addPictures(name)} />
      ) : kind === "opens" ? (
        <MakeOpens owner={owner} status={status} />
      ) : (
        <Todo n={1} text="Make the shortcut by hand" button="How" onPress={() => router.push("/backtap")} />
      )}
      <Todo n={2} text={triggerSteps(trigger, name)} button="Open" onPress={openAppSettings} pictures={triggerPictures(trigger, name, iosVersion())} />
      <Todo n={3} text={kind === "opens" ? "Try it, and tap Allow Paste" : "Try it"} pictures={tryPictures(kind, iosVersion())} />
    </View>
  );
}

/** One line of what's left to do, with its button when troonooz can open the place it's done. */
function Todo({ n, text, button, onPress, pictures }: { n: number; text: string; button?: string; onPress?: () => void; pictures?: Shot[] }) {
  const c = useColors();
  return (
    <>
      <View style={styles.todo}>
        <Text style={[styles.todoText, { color: c.text }]}>
          {n}. {text}
        </Text>
        {button && onPress ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`${button}: ${text}`} onPress={onPress} hitSlop={8} style={({ pressed }) => [styles.todoButton, { backgroundColor: c.accent, opacity: pressed ? 0.7 : 1 }]}>
            <Text style={[styles.todoButtonText, { color: c.onAccent }]}>{button}</Text>
          </Pressable>
        ) : null}
      </View>
      {pictures ? <Pictures shots={pictures} /> : null}
    </>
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
              <Text style={[styles.detail, { color: o.why ? c.tone.warn : c.text2 }]}>{o.why ?? o.description}</Text>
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
    <>
      <Todo n={1} text={`In Shortcuts, add: Take Screenshot, Copy to Clipboard, Open URLs ${SCAN_URL}`} button="Open" onPress={() => void Linking.openURL("shortcuts://create-shortcut").catch(() => {})} pictures={makePictures()} />
      <View style={styles.row}>
        <Button
          title={copied ? "Copied" : "Copy the address"}
          kind="secondary"
          onPress={() => {
            void Clipboard.setStringAsync(SCAN_URL).then(() => setCopied(true));
          }}
          style={styles.grow}
        />
        {owner && status.check?.serverAnswered ? <Button title="Save its link" kind="secondary" busy={busy} onPress={() => void save()} style={styles.grow} /> : null}
      </View>
      {owner && status.check?.serverAnswered ? (
        <Text style={[styles.detail, { color: c.text3 }]}>Save its link (Share → Copy iCloud Link) and adding it becomes one tap for everyone.</Text>
      ) : null}
      {owner && status.check?.serverAnswered ? <Pictures shots={sharePictures()} /> : null}
      {note ? (
        <Text style={[styles.detail, { color: note.ok ? c.tone.good : c.tone.warn }]} accessibilityLiveRegion="polite">
          {note.text}
        </Text>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 12, fontWeight: "700", letterSpacing: 0.6, marginTop: 14, marginBottom: 6 },
  todo: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 },
  todoText: { flex: 1, fontSize: 15, lineHeight: 20 },
  todoButton: { minHeight: 32, minWidth: 64, paddingHorizontal: 14, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  todoButtonText: { fontSize: 15, fontWeight: "700" },
  options: { gap: 6 },
  option: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10 },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: "center", justifyContent: "center", marginTop: 1 },
  dotOn: { width: 10, height: 10, borderRadius: 5 },
  words: { flex: 1, gap: 2 },
  title: { fontSize: 16, fontWeight: "700" },
  detail: { fontSize: 14, lineHeight: 19 },
  row: { flexDirection: "row", gap: 8, marginTop: 4, marginBottom: 6 },
  grow: { flex: 1 },
});
