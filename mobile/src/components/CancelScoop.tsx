import { useCallback } from "react";
import { Alert, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useActiveChecks } from "../lib/activeChecks";
import { ApiError } from "../lib/api";
import { glassLook } from "../lib/glass";
import { dropCancelled, keepCancelled } from "../lib/marksStore";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";

/**
 * Cancelling a review in progress from HQ (the owner asked for this in December 2026): an orange ✕
 * at the left of the in-progress line asks "Cancel Review?" with one button, Yes (tap outside to keep
 * it). Cancelled, the review stops on your troonooz server and the same line says "Cancelled review"
 * until its ✕ is tapped again (lib/marksStore.ts keeps it on the iPhone). The ✕ and the popup are
 * orange (`c.hue.orange`; the owner asked for orange in place of red in December 2026).
 */

/**
 * A deeper orange for the popup's Yes button, so its white word stays easy to read in dark mode
 * too, where the ✕'s own orange is lighter.
 */
const YES_ORANGE = "#ea580c";

/** The orange ✕ at the left of HQ's in-progress line, while a review is in progress or cancelled. Without `onPress`, it's only drawn (a stand-in). */
export function CancelX({ label, onPress }: { label: string; onPress?(): void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 6 }}
      style={({ pressed }) => [styles.x, { opacity: pressed ? 0.5 : 1 }]}
    >
      <Text style={[styles.xText, { color: c.hue.orange }]}>✕</Text>
    </Pressable>
  );
}

/** "Cancel Review?" with one button, Yes (the owner asked for exactly this), in orange; tapping outside it closes it, keeping the review. */
export function CancelPopup({ visible, onYes, onClose }: { visible: boolean; onYes(): void; onClose(): void }) {
  const c = useColors();
  const look = glassLook(c.hue.orange, c.glass, "strong");
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable
        style={[styles.backdrop, { backgroundColor: c.isDark ? "rgba(2, 4, 12, 0.72)" : "rgba(15, 23, 42, 0.45)" }]}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Keep the review"
      >
        <View
          style={[styles.pane, { backgroundColor: c.surface, backgroundImage: look.sheen, borderColor: look.border, boxShadow: look.shadow }]}
          onStartShouldSetResponder={() => true}
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
        >
          <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
            Cancel Review?
          </Text>
          <Pressable onPress={onYes} accessibilityRole="button" style={({ pressed }) => [styles.yes, { backgroundColor: YES_ORANGE, opacity: pressed ? 0.8 : 1 }]}>
            <Text style={styles.yesText}>Yes</Text>
          </Pressable>
        </View>
      </Pressable>
    </Modal>
  );
}

/**
 * Cancels a review in progress: the line says "Cancelled review" at once, and your troonooz server stops
 * it. One that finished first just moves into the list instead.
 */
export function useCancelScoop(): (id: string, title: string | null) => Promise<void> {
  const { client } = useSettings();
  const { refresh, dismiss } = useActiveChecks();
  return useCallback(
    async (id: string, title: string | null) => {
      if (!client) return;
      keepCancelled({ id, title });
      try {
        await client.cancel(id);
        // The status banner on other screens doesn't announce it as a review that didn't finish.
        dismiss(id);
      } catch (err) {
        dropCancelled(id);
        const api = err instanceof ApiError ? err : null;
        // It finished first: it moves into the list instead.
        if (api?.status === 409) return;
        const old = api?.status === 404 && /unknown api route/i.test(api.message);
        Alert.alert(
          "Couldn't cancel the review",
          old ? "Your troonooz server learns to cancel reviews with its next update, usually within 20 minutes. Try again soon." : (api?.message ?? "Try again."),
        );
      } finally {
        refresh();
      }
    },
    [client, refresh, dismiss],
  );
}

const styles = StyleSheet.create({
  x: { width: 20, height: 24, alignItems: "center", justifyContent: "center" },
  xText: { fontSize: 17, lineHeight: 21, fontWeight: "800" },
  backdrop: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  pane: { width: "100%", maxWidth: 320, borderRadius: 22, borderWidth: 1.5, paddingHorizontal: 22, paddingTop: 22, paddingBottom: 18, gap: 18, alignItems: "stretch" },
  title: { fontSize: 21, fontWeight: "800", textAlign: "center" },
  yes: { minHeight: 48, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  yesText: { fontSize: 17, fontWeight: "800", color: "#ffffff" },
});
