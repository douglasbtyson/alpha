import { router } from "expo-router";
import { useState } from "react";
import { LayoutAnimation, Pressable, StyleSheet, Text, View } from "react-native";
import { SetupChecklist } from "./SetupChecklist";
import { Body, Button, Card, LinkLine } from "./ui";
import { notificationsAvailable } from "../lib/notifications";
import { useSettings } from "../lib/settings";
import { openSettings } from "../lib/settingsPanel";
import { addsBuiltIn } from "../lib/setup";
import { openAppSettings, runStepLink } from "../lib/setupActions";
import { useSetupStatus } from "../lib/setupStatus";
import { useColors } from "../lib/theme";

/**
 * Settings' Double-tap scoop card: whether each step (notifications, banners, the shortcut, Back
 * Tap) is set up, and under every step that isn't, its own link: one tap asks for notifications,
 * opens troonooz's notification settings, adds the shortcut, or opens the iPhone's Settings for
 * Back Tap (the owner asked for a link for each step in December 2026). A button opens the
 * Double-tap scoop page, which explains each step. `onConnect` goes to where the server's address
 * is entered (on this same screen).
 *
 * Once every step is done, the card folds down to one line, "Shortcut setup complete!", with an
 * **Edit** button that opens it again (the owner asked for this, in these words, in December 2026);
 * opened that way, **Close** folds it back.
 */
export function DoubleTapCard({ style, onConnect }: { style?: object; onConnect?(): void }) {
  const c = useColors();
  const { reduceMotion } = useSettings();
  const status = useSetupStatus();
  const allSet = status.summary.done === status.summary.total;
  // All set, it stays folded until Edit is tapped.
  const [editing, setEditing] = useState(false);
  const fold = (open: boolean) => {
    if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.create(200, "easeInEaseOut", "opacity"));
    setEditing(open);
  };

  if (!notificationsAvailable) {
    return <Button title="Set up double-tap scoop" kind="secondary" onPress={() => router.push("/backtap")} style={style} />;
  }
  if (allSet && !editing) {
    return (
      <Card style={style}>
        <View style={styles.done}>
          <Text style={[styles.check, { color: c.tone.good }]} importantForAccessibility="no" accessibilityElementsHidden>
            ✓
          </Text>
          <Text style={[styles.doneTitle, { color: c.text }]} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            Shortcut setup complete!
          </Text>
          <SmallButton title="Edit" hint="Opens the double-tap scoop setup again" onPress={() => fold(true)} />
        </View>
      </Card>
    );
  }
  const saved = status.check?.shortcutUrl;
  const shortcutWorks = status.steps.some((s) => s.id === "shortcut" && s.state === "done");
  return (
    <Card style={style}>
      <View style={styles.head}>
        <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
          Double-tap scoop
        </Text>
        <Text style={[styles.summary, { color: allSet ? c.tone.good : c.text2 }]} accessibilityLiveRegion="polite">
          {status.summary.text}
        </Text>
        {allSet ? <SmallButton title="Close" hint="Folds the double-tap scoop setup away" onPress={() => fold(false)} /> : null}
      </View>
      <Body muted style={styles.small}>
        Double-tap the back of your iPhone to get the scoop on what's on screen.{allSet ? "" : " Tap a step's link to do it."}
      </Body>
      <SetupChecklist
        steps={status.steps}
        direct
        onGo={(step) => runStepLink(step, { shortcutUrl: saved, refresh: status.refresh, connect: onConnect ?? (openSettings) })}
      />
      {/* The shortcut that comes with troonooz pastes the screenshot, which iOS asks about every time until this is set. Its row in Settings appears after the first double-tap. */}
      {shortcutWorks && addsBuiltIn(saved) ? (
        <LinkLine
          label="Stop the Allow Paste question"
          then="If iOS asks on every double-tap: in troonooz's settings, tap Paste from Other Apps → Allow."
          onPress={openAppSettings}
          style={[styles.extra, { borderTopColor: c.border }]}
        />
      ) : null}
      <Button title={allSet ? "Open Double-tap scoop" : "Finish setting up"} kind="secondary" onPress={() => router.push("/backtap")} style={styles.gap} />
    </Card>
  );
}

/** A small button inside the card's top line: Edit, or Close. */
function SmallButton({ title, hint, onPress }: { title: string; hint: string; onPress(): void }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={hint}
      onPress={onPress}
      hitSlop={10}
      style={({ pressed }) => [styles.smallButton, { backgroundColor: c.surface2, opacity: pressed ? 0.75 : 1 }]}
    >
      <Text style={[styles.smallButtonText, { color: c.accent }]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 2 },
  // Folded, once every step is done: a check, the words, and Edit.
  done: { flexDirection: "row", alignItems: "center", gap: 10 },
  check: { fontSize: 18, fontWeight: "800" },
  doneTitle: { fontSize: 17, fontWeight: "700", flex: 1 },
  smallButton: { minHeight: 32, paddingHorizontal: 14, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  smallButtonText: { fontSize: 15, fontWeight: "700" },
  title: { fontSize: 18, fontWeight: "700", flex: 1 },
  summary: { fontSize: 15, fontWeight: "700" },
  small: { fontSize: 14, marginBottom: 6 },
  extra: { marginTop: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  gap: { marginTop: 14 },
});
