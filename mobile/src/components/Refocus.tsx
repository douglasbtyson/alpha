import * as Haptics from "expo-haptics";
import { useState } from "react";
import { ActivityIndicator, LayoutAnimation, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { Client } from "../lib/api";
import { withAlpha } from "../lib/glass";
import { chosenFocus, MAX_FOCUS, refocusProblem } from "../lib/refocus";
import { useColors } from "../lib/theme";

/**
 * Refocus, under Ask AI on a post or product scoop (the owner asked for it in December 2026): a
 * "Correct the focus of this scoop" button. Tapped, it offers 1–3 other things the scoop might have
 * been meant to be about, to pick one, and a field to write the right focus instead; Refocus then
 * scoops the same screenshot again about that, as a new scoop, which opens (`onStarted`). This
 * scoop stays on My HQ as it is.
 */
export function RefocusPanel({
  reportId,
  client,
  foci,
  reduceMotion,
  onStarted,
  onFocusInput,
}: {
  reportId: string;
  client: Client | null;
  foci: string[];
  reduceMotion: boolean;
  /** The new scoop was started: open it. */
  onStarted(newId: string): void;
  /** The field was tapped: the page scrolls it into view above the keyboard. */
  onFocusInput?(): void;
}) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const [written, setWritten] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const focus = chosenFocus(chosen, written);
  const canSend = Boolean(focus) && !busy && Boolean(client);

  const animate = () => {
    if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.create(180, "easeInEaseOut", "opacity"));
    if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
  };

  const send = async () => {
    if (!canSend || !client) return;
    setBusy(true);
    setProblem(null);
    try {
      const job = await client.refocus(reportId, focus);
      if (Platform.OS === "ios") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setOpen(false);
      setChosen(null);
      setWritten("");
      onStarted(job.id);
    } catch (err) {
      setProblem(refocusProblem(err));
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <View style={styles.wrap}>
        <Pressable
          onPress={() => {
            animate();
            setOpen(true);
          }}
          accessibilityRole="button"
          accessibilityHint="Offers other things this scoop could be about, or lets you write the right one"
          style={({ pressed }) => [styles.button, { borderColor: withAlpha(c.hue.violet, 0.6), backgroundColor: withAlpha(c.hue.violet, pressed ? 0.22 : c.isDark ? 0.14 : 0.08) }]}
        >
          <Text style={styles.buttonIcon}>{"\u{1F3AF}"}</Text>
          <Text style={[styles.buttonText, { color: c.text }]}>Correct the focus of this scoop</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.wrap, styles.panel, { borderColor: withAlpha(c.hue.violet, 0.5), backgroundColor: withAlpha(c.hue.violet, c.isDark ? 0.1 : 0.05) }]}>
      <View style={styles.headRow}>
        <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
          {"\u{1F3AF}"} What should this scoop be about?
        </Text>
        <Pressable
          onPress={() => {
            animate();
            setOpen(false);
            setProblem(null);
          }}
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={10}
        >
          <Text style={[styles.close, { color: c.text3 }]}>✕</Text>
        </Pressable>
      </View>
      {foci.length ? (
        <View style={styles.options} accessibilityRole="radiogroup">
          {foci.map((f) => {
            const on = chosen === f && !written.trim();
            return (
              <Pressable
                key={f}
                onPress={() => {
                  if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
                  setChosen(f);
                  setWritten("");
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={({ pressed }) => [
                  styles.option,
                  {
                    borderColor: on ? c.hue.violet : withAlpha(c.link, 0.45),
                    backgroundColor: on ? withAlpha(c.hue.violet, c.isDark ? 0.3 : 0.14) : withAlpha(c.link, pressed ? 0.18 : 0.07),
                  },
                ]}
              >
                <View style={[styles.radio, { borderColor: on ? c.hue.violet : c.text3 }]}>{on ? <View style={[styles.radioDot, { backgroundColor: c.hue.violet }]} /> : null}</View>
                <Text style={[styles.optionText, { color: c.text }]}>{f}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <TextInput
        value={written}
        onChangeText={(t) => {
          setWritten(t);
          if (t.trim()) setChosen(null);
        }}
        placeholder={foci.length ? "Or write the correct focus…" : "Write the correct focus…"}
        placeholderTextColor={c.text3}
        style={[styles.input, { color: c.text, borderColor: c.borderStrong, backgroundColor: withAlpha(c.surface, c.isDark ? 0.6 : 0.85) }]}
        maxLength={MAX_FOCUS}
        multiline
        submitBehavior="blurAndSubmit"
        returnKeyType="done"
        onFocus={onFocusInput}
        accessibilityLabel="The correct focus of this scoop"
      />
      <Pressable
        onPress={() => void send()}
        disabled={!canSend}
        accessibilityRole="button"
        accessibilityState={{ disabled: !canSend, busy }}
        accessibilityHint="Scoops it again with this focus, as a new scoop"
        style={({ pressed }) => [styles.send, { backgroundColor: canSend ? c.hue.violet : withAlpha(c.text3, 0.35), opacity: pressed ? 0.8 : 1 }]}
      >
        {busy ? <ActivityIndicator size="small" color="#ffffff" /> : null}
        <Text style={styles.sendText}>{busy ? "Starting…" : "Refocus the scoop"}</Text>
      </Pressable>
      <Text style={[styles.note, { color: c.text3 }]}>troonooz scoops it again with this focus, as a new scoop. This one stays on My HQ.</Text>
      {problem ? <Text style={[styles.problem, { color: c.tone.warn }]}>{problem}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: 13, marginTop: 4, marginBottom: 8 },
  button: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 44, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 14 },
  buttonIcon: { fontSize: 16 },
  buttonText: { fontSize: 15.5, fontWeight: "700" },
  panel: { borderWidth: 1.5, borderRadius: 16, padding: 12, gap: 10 },
  headRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  title: { flex: 1, fontSize: 16, fontWeight: "800", lineHeight: 21 },
  close: { fontSize: 16, paddingTop: 1 },
  options: { gap: 8 },
  option: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 13, borderWidth: 1 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  optionText: { flex: 1, fontSize: 15, fontWeight: "600", lineHeight: 20 },
  input: { borderWidth: 1, borderRadius: 13, paddingHorizontal: 12, paddingTop: 9, paddingBottom: 9, fontSize: 15.5, lineHeight: 20, minHeight: 42, maxHeight: 100 },
  send: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 44, borderRadius: 14 },
  sendText: { color: "#ffffff", fontSize: 16, fontWeight: "800" },
  note: { fontSize: 12.5, lineHeight: 17, textAlign: "center" },
  problem: { fontSize: 13.5, lineHeight: 18 },
});
