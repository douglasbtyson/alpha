import { router } from "expo-router";
import { useState } from "react";
import { LayoutAnimation, Pressable, StyleSheet, Text, View } from "react-native";
import { Pictures } from "./ScreenPicture";
import { ShortcutChooser } from "./ShortcutChooser";
import { Button, Card } from "./ui";
import { notificationsAvailable } from "../lib/notifications";
import { useSettings } from "../lib/settings";
import { openSettings } from "../lib/settingsPanel";
import { setupGroups, type GroupId, type SetupStep, type StepGroup, type StepState } from "../lib/setup";
import { runStepLink } from "../lib/setupActions";
import { notificationPictures } from "../lib/setupPictures";
import { useSetupStatus, type SetupStatus } from "../lib/setupStatus";
import { tap } from "../lib/tap";
import { useColors } from "../lib/theme";

/**
 * Settings' Review shortcut card (called Double-tap review until December 18, 2026, when the owner
 * asked for a new name, since a triple tap or the Action Button can start a review too, and for far
 * less to read). Two steps, each folded to one line: a mark for where it stands (✓ done, ! needs
 * doing, ? can't tell), its name, and a caret that opens it. What troonooz can do itself is inside
 * them: **Notifications** holds allowing them and keeping banners on screen; **Shortcut** holds the
 * choice of what starts a review and a short list of what's left to do, each line with its button
 * (`ShortcutChooser`). `onConnect` goes to where the server's address is entered (on this same screen).
 *
 * Once every step is done, the card folds down to one line, "Shortcut setup complete!", with an
 * **Edit** button that opens it again (the owner asked for this, in these words, in December 2026);
 * opened that way, **Close** folds it back.
 */
export function DoubleTapCard({ style, onConnect }: { style?: object; onConnect?(): void }) {
  const c = useColors();
  const { reduceMotion } = useSettings();
  const status = useSetupStatus();
  const groups = setupGroups(status.steps);
  const allSet = groups.every((g) => g.state === "done");
  // All set, it stays folded until Edit is tapped.
  const [editing, setEditing] = useState(false);
  // Every step starts folded.
  const [open, setOpen] = useState<GroupId | null>(null);
  const animate = () => {
    if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.create(400, "easeInEaseOut", "opacity"));
  };
  const fold = (on: boolean) => {
    animate();
    setEditing(on);
  };

  if (!notificationsAvailable) {
    return <Button title="Set up your review shortcut" kind="secondary" onPress={() => router.push("/backtap")} style={style} />;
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
          <SmallButton title="Edit" hint="Opens the review shortcut setup again" onPress={() => fold(true)} />
        </View>
      </Card>
    );
  }
  const connect = onConnect ?? openSettings;
  return (
    <Card style={style}>
      <View style={styles.head}>
        <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
          Review shortcut
        </Text>
        {allSet ? <SmallButton title="Close" hint="Folds the review shortcut setup away" onPress={() => fold(false)} /> : null}
      </View>
      {groups.map((g) => (
        <Step
          key={g.id}
          group={g}
          open={open === g.id}
          onToggle={() => {
            tap();
            animate();
            setOpen(open === g.id ? null : g.id);
          }}
        >
          {g.id === "notifications" ? <NotificationsStep group={g} status={status} connect={connect} /> : <ShortcutStep group={g} status={status} connect={connect} />}
        </Step>
      ))}
    </Card>
  );
}

const MARK: Record<StepState, { mark: string; said: string }> = {
  done: { mark: "✓", said: "done" },
  todo: { mark: "!", said: "needs setting up" },
  unknown: { mark: "?", said: "not confirmed yet" },
};

/** One step: folded to its mark, its name and a caret; tapped, it opens to what's inside. */
function Step({ group, open, onToggle, children }: { group: StepGroup; open: boolean; onToggle(): void; children: React.ReactNode }) {
  const c = useColors();
  const color = group.state === "done" ? c.tone.good : group.state === "todo" ? c.tone.warn : c.tone.neutral;
  return (
    <View style={[styles.step, { borderTopColor: c.border }]}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${group.title}: ${MARK[group.state].said}`}
        accessibilityHint={open ? "Folds this step away" : "Opens this step"}
        style={({ pressed }) => [styles.stepHead, { opacity: pressed ? 0.6 : 1 }]}
      >
        <View style={[styles.mark, { backgroundColor: color }]}>
          <Text style={styles.markText}>{MARK[group.state].mark}</Text>
        </View>
        <Text style={[styles.stepTitle, { color: c.text }]}>{group.title}</Text>
        <Text style={[styles.caret, { color: c.text2, transform: [{ rotate: open ? "90deg" : "0deg" }] }]} importantForAccessibility="no" accessibilityElementsHidden>
          ›
        </Text>
      </Pressable>
      {open ? <View style={styles.inside}>{children}</View> : null}
    </View>
  );
}

/** The first part of a step that isn't done and has something to tap. */
function nextPart(group: StepGroup): SetupStep | null {
  return group.steps.find((s) => s.state !== "done" && s.link) ?? null;
}

/** Notifications: one button does what troonooz can (asks, or opens the right page of Settings); what's left is one line. */
function NotificationsStep({ group, status, connect }: { group: StepGroup; status: SetupStatus; connect(): void }) {
  const c = useColors();
  const part = nextPart(group);
  if (!part?.link) {
    return <Text style={[styles.line, { color: c.text2 }]}>{group.state === "done" ? "On, and banners stay on screen." : "Checking…"}</Text>;
  }
  const left = part.link.action === "ask" ? null : part.link.action === "notifications" ? (part.id === "banners" ? "Then: Banner Style → Persistent" : "Then: turn on Allow Notifications") : null;
  return (
    <>
      <Button title={part.link.label} onPress={() => runStepLink(part, { shortcutUrl: status.check?.shortcutUrl, refresh: status.refresh, connect })} />
      {left ? <Text style={[styles.line, styles.after, { color: c.text2 }]}>{left}</Text> : null}
      <View style={styles.pictures}>
        <Pictures shots={notificationPictures(part.link.action === "ask" ? "ask" : part.id === "banners" ? "banners" : "allow")} />
      </View>
    </>
  );
}

/** Shortcut: not connected, the way to connect; else the choice of what starts a review and what's left to do. */
function ShortcutStep({ group, status, connect }: { group: StepGroup; status: SetupStatus; connect(): void }) {
  const c = useColors();
  const first = group.steps[0];
  if (first?.link?.action === "connect") return <Button title={first.link.label} onPress={connect} />;
  return (
    <>
      {group.state === "done" && first ? <Text style={[styles.line, styles.before, { color: c.text2 }]}>{first.detail}</Text> : null}
      <ShortcutChooser status={status} />
    </>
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
  head: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 },
  // Folded, once every step is done: a check, the words, and Edit.
  done: { flexDirection: "row", alignItems: "center", gap: 10 },
  check: { fontSize: 18, fontWeight: "800" },
  doneTitle: { fontSize: 17, fontWeight: "700", flex: 1 },
  smallButton: { minHeight: 32, paddingHorizontal: 14, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  smallButtonText: { fontSize: 15, fontWeight: "700" },
  title: { fontSize: 18, fontWeight: "700", flex: 1 },
  step: { borderTopWidth: StyleSheet.hairlineWidth },
  stepHead: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
  mark: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  markText: { color: "#fff", fontSize: 14, fontWeight: "800" },
  stepTitle: { flex: 1, fontSize: 17, fontWeight: "600" },
  caret: { fontSize: 24, fontWeight: "600", width: 20, textAlign: "center" },
  inside: { paddingBottom: 12 },
  line: { fontSize: 14, lineHeight: 20 },
  after: { marginTop: 8 },
  before: { marginBottom: 8 },
  pictures: { marginTop: 10, marginLeft: -18 },
});
