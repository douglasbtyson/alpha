import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { Client } from "../lib/api";
import { askErrorText, chatKey, historyFor, KEPT_MESSAGES, readChat, type ChatMessage } from "../lib/ask";
import { withAlpha } from "../lib/glass";
import { siteName } from "../lib/tree";
import { useColors } from "../lib/theme";

const MAX_QUESTION = 500;

/**
 * Ask AI: a chat about the scoop, on its child screen. Three suggested questions to tap, then the
 * conversation (questions on the right, troonooz's answers on the left with the pages they used, in
 * light blue), and an input box at the bottom. troonooz answers from the scoop's whole report, and
 * searches the web when it needs to. The conversation is kept on the iPhone for each scoop.
 */
export function AskChat({
  reportId,
  client,
  questions,
  onOpenUrl,
  onFocusInput,
}: {
  reportId: string;
  client: Client | null;
  questions: string[];
  onOpenUrl(url: string): void;
  /** The input box was tapped: the page scrolls it into view above the keyboard. */
  onFocusInput?(): void;
}) {
  const c = useColors();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; question: string } | null>(null);
  const loaded = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    void AsyncStorage.getItem(chatKey(reportId))
      .then((raw) => {
        if (alive.current && !loaded.current) setMessages(readChat(raw));
      })
      .catch(() => {})
      .finally(() => {
        loaded.current = true;
      });
    return () => {
      alive.current = false;
    };
  }, [reportId]);

  const keep = (next: ChatMessage[]) => {
    void AsyncStorage.setItem(chatKey(reportId), JSON.stringify(next.slice(-KEPT_MESSAGES))).catch(() => {});
  };

  const ask = async (raw: string) => {
    const question = raw.trim().replace(/\s+/g, " ").slice(0, MAX_QUESTION);
    if (!question || busy || !client) return;
    if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
    loaded.current = true;
    const before = messages;
    const asked = [...before, { role: "user" as const, text: question }];
    setMessages(asked);
    setDraft("");
    setError(null);
    setBusy(true);
    onFocusInput?.();
    try {
      const a = await client.ask(reportId, question, historyFor(before));
      const next = [...asked, { role: "assistant" as const, text: a.answer, links: a.links }];
      // Kept even if Ask AI was closed meanwhile: the answer is there next time it opens.
      keep(next);
      if (!alive.current) return;
      setMessages(next);
      if (Platform.OS === "ios") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (err) {
      if (!alive.current) return;
      // The question comes off the conversation, ready to ask again.
      setMessages(before);
      setError({ text: askErrorText(err), question });
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const clear = () => {
    setMessages([]);
    setError(null);
    void AsyncStorage.removeItem(chatKey(reportId)).catch(() => {});
  };

  const asked = new Set(messages.filter((m) => m.role === "user").map((m) => m.text.toLowerCase()));
  const suggestions = questions.filter((q) => !asked.has(q.toLowerCase()));
  const canSend = Boolean(draft.trim()) && !busy && Boolean(client);

  return (
    <View style={styles.wrap}>
      {messages.length ? (
        <View style={styles.thread}>
          {messages.map((m, i) =>
            m.role === "user" ? (
              <View key={i} style={[styles.mine, { backgroundColor: withAlpha(c.hue.violet, c.isDark ? 0.32 : 0.14), borderColor: withAlpha(c.hue.violet, 0.35) }]}>
                <Text style={[styles.text, { color: c.text }]} selectable>
                  {m.text}
                </Text>
              </View>
            ) : (
              <View key={i} style={styles.theirs}>
                <Text style={[styles.text, { color: c.text }]} selectable>
                  {m.text}
                </Text>
                {m.links?.map((l) => (
                  <Pressable key={l.url} onPress={() => onOpenUrl(l.url)} accessibilityRole="link" accessibilityLabel={`Source: ${l.title}`} hitSlop={4}>
                    <Text style={[styles.link, { color: c.link }]} numberOfLines={1}>
                      {siteName(l.url) || l.title} · {l.title}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ),
          )}
        </View>
      ) : (
        <Text style={[styles.hint, { color: c.text2 }]}>Ask troonooz anything about this scoop. Try one of these:</Text>
      )}

      {busy ? (
        <View style={styles.thinking} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={c.hue.violet} />
          <Text style={[styles.small, { color: c.text3 }]}>troonooz is thinking…</Text>
        </View>
      ) : null}

      {error ? (
        <View style={styles.error}>
          <Text style={[styles.small, { color: c.tone.warn }]}>{error.text}</Text>
          <Pressable onPress={() => void ask(error.question)} accessibilityRole="button" hitSlop={6}>
            <Text style={[styles.retry, { color: c.link }]}>Try again</Text>
          </Pressable>
        </View>
      ) : null}

      {suggestions.length && !busy ? (
        <View style={styles.suggestions}>
          {suggestions.map((q) => (
            <Pressable
              key={q}
              onPress={() => void ask(q)}
              accessibilityRole="button"
              accessibilityHint="Asks troonooz this question"
              style={({ pressed }) => [styles.chip, { borderColor: withAlpha(c.link, 0.55), backgroundColor: withAlpha(c.link, pressed ? 0.22 : 0.1) }]}
            >
              <Text style={[styles.chipText, { color: c.text }]}>{q}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={[styles.inputRow, { borderColor: c.borderStrong, backgroundColor: withAlpha(c.surface, c.isDark ? 0.6 : 0.85) }]}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={client ? "Ask about this scoop…" : "Connect to your troonooz server first"}
          placeholderTextColor={c.text3}
          style={[styles.input, { color: c.text }]}
          multiline
          maxLength={MAX_QUESTION}
          editable={Boolean(client)}
          submitBehavior="submit"
          returnKeyType="send"
          enablesReturnKeyAutomatically
          onSubmitEditing={() => void ask(draft)}
          onFocus={onFocusInput}
          accessibilityLabel="Ask a question about this scoop"
        />
        <Pressable
          onPress={() => void ask(draft)}
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel="Send"
          hitSlop={8}
          style={[styles.send, { backgroundColor: canSend ? c.hue.violet : withAlpha(c.text3, 0.35) }]}
        >
          <Text style={styles.sendText}>↑</Text>
        </Pressable>
      </View>
      {messages.length && !busy ? (
        <Pressable onPress={clear} accessibilityRole="button" accessibilityHint="Clears this conversation" hitSlop={6} style={styles.clear}>
          <Text style={[styles.small, { color: c.text3 }]}>Start over</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 13, paddingTop: 6, paddingBottom: 6, gap: 10 },
  thread: { gap: 10 },
  mine: { alignSelf: "flex-end", maxWidth: "86%", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, borderBottomRightRadius: 5, borderWidth: StyleSheet.hairlineWidth },
  theirs: { alignSelf: "flex-start", maxWidth: "96%", gap: 4 },
  text: { fontSize: 15, lineHeight: 21 },
  link: { fontSize: 13, fontWeight: "600", lineHeight: 18 },
  hint: { fontSize: 14.5, lineHeight: 20 },
  thinking: { flexDirection: "row", alignItems: "center", gap: 8 },
  small: { fontSize: 13, lineHeight: 18 },
  error: { gap: 2 },
  retry: { fontSize: 14, fontWeight: "700" },
  suggestions: { gap: 8 },
  chip: { alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, borderWidth: 1 },
  chipText: { fontSize: 14.5, lineHeight: 19, fontWeight: "600" },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: 8, borderWidth: 1, borderRadius: 20, paddingLeft: 14, paddingRight: 5, paddingVertical: 5 },
  input: { flex: 1, fontSize: 15.5, lineHeight: 20, minHeight: 30, maxHeight: 110, paddingTop: 5, paddingBottom: 5 },
  send: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  sendText: { color: "#ffffff", fontSize: 17, fontWeight: "800", lineHeight: 20 },
  clear: { alignSelf: "center" },
});
