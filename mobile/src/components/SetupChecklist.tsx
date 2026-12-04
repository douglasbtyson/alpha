import { Pressable, StyleSheet, Text, View } from "react-native";
import type { SetupStep, StepId } from "../lib/setup";
import { useColors } from "../lib/theme";

/**
 * Each step of the double-tap audit setup with a mark (✓ done, ! needs doing, ? can't tell), what
 * it's doing, and, for every step that isn't done, a link to it.
 */
export function SetupChecklist({ steps, onGo }: { steps: SetupStep[]; onGo(id: StepId): void }) {
  const c = useColors();
  return (
    <View style={styles.list}>
      {steps.map((step, i) => {
        const done = step.state === "done";
        const color = done ? c.tone.good : step.state === "todo" ? c.tone.warn : c.tone.neutral;
        const mark = done ? "✓" : step.state === "todo" ? "!" : "?";
        const said = done ? "done" : step.state === "todo" ? "needs setting up" : "not sure";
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
            </View>
            {done ? null : <Text style={[styles.go, { color: c.accent }]}>Go to step ›</Text>}
          </>
        );
        return done ? (
          <View key={step.id} style={styles.row} accessible accessibilityLabel={`Step ${i + 1}, ${step.title}: ${said}. ${step.detail}`}>
            {row}
          </View>
        ) : (
          <Pressable
            key={step.id}
            style={({ pressed }) => [styles.row, pressed ? { opacity: 0.6 } : null]}
            onPress={() => onGo(step.id)}
            accessibilityRole="link"
            accessibilityLabel={`Step ${i + 1}, ${step.title}: ${said}. ${step.detail}`}
            accessibilityHint="Goes to this step"
          >
            {row}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12, marginTop: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  mark: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  markText: { color: "#ffffff", fontWeight: "800", fontSize: 14 },
  words: { flex: 1, gap: 2 },
  title: { fontSize: 16, fontWeight: "700" },
  detail: { fontSize: 14, lineHeight: 19 },
  go: { fontSize: 14, fontWeight: "700" },
});
