import { Pressable, StyleSheet, Text, View } from "react-native";
import type { SetupStep } from "../lib/setup";
import { useColors } from "../lib/theme";

/**
 * Each step of the double-tap review setup with a mark (✓ done, ! needs doing, ? can't tell) and
 * what it's doing. With `direct` (Settings' card and the reminder as troonooz opens), every step
 * that isn't done shows its own link under it ("Add the troonooz shortcut ›") and what's left to
 * tap after: one tap on the row does the step, or as much of it as iOS lets an app do (the owner
 * asked for a link for each step in December 2026). Without it (the top of the Double-tap review
 * page), each step that isn't done has a "Go to step" link to its card further down that page.
 */
export function SetupChecklist({ steps, onGo, direct }: { steps: SetupStep[]; onGo(step: SetupStep): void; direct?: boolean }) {
  const c = useColors();
  return (
    <View style={styles.list}>
      {steps.map((step, i) => {
        const done = step.state === "done";
        const color = done ? c.tone.good : step.state === "todo" ? c.tone.warn : c.tone.neutral;
        const mark = done ? "✓" : step.state === "todo" ? "!" : "?";
        const said = done ? "done" : step.state === "todo" ? "needs setting up" : "not sure";
        // The step's own link, when it has one (none while troonooz is still checking).
        const link = !done && direct ? (step.link ?? null) : null;
        const tappable = !done && (direct ? link !== null : true);
        const label = `Step ${i + 1}, ${step.title}: ${said}. ${step.detail}`;
        const row = (
          <>
            <View style={[styles.mark, { backgroundColor: color }]}>
              <Text style={styles.markText}>{mark}</Text>
            </View>
            <View style={styles.words}>
              <Text style={[styles.title, { color: c.text }]}>
                {i + 1}. {step.title}
              </Text>
              <Text style={[styles.detail, { color: c.text2 }]}>{step.detail}</Text>
              {link ? <Text style={[styles.act, { color: c.accent }]}>{link.label} ›</Text> : null}
              {link?.then ? <Text style={[styles.then, { color: c.text3 }]}>{link.then}</Text> : null}
            </View>
            {tappable && !direct ? <Text style={[styles.go, { color: c.accent }]}>Go to step ›</Text> : null}
          </>
        );
        return tappable ? (
          <Pressable
            key={step.id}
            style={({ pressed }) => [styles.row, direct ? styles.top : null, pressed ? { opacity: 0.6 } : null]}
            onPress={() => onGo(step)}
            accessibilityRole={direct ? "button" : "link"}
            accessibilityLabel={label}
            accessibilityHint={link ? [link.label, link.then].filter(Boolean).join(". ") : "Goes to this step"}
          >
            {row}
          </Pressable>
        ) : (
          <View key={step.id} style={[styles.row, direct ? styles.top : null]} accessible accessibilityLabel={label}>
            {row}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12, marginTop: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  // With a link and what to tap after under a step, its mark sits by its title, not halfway down.
  top: { alignItems: "flex-start" },
  mark: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  markText: { color: "#ffffff", fontWeight: "800", fontSize: 14 },
  words: { flex: 1, gap: 2 },
  title: { fontSize: 16, fontWeight: "700" },
  detail: { fontSize: 14, lineHeight: 19 },
  act: { fontSize: 15, fontWeight: "700", marginTop: 2 },
  then: { fontSize: 14, lineHeight: 19 },
  go: { fontSize: 14, fontWeight: "700" },
});
