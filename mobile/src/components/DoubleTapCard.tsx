import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { SetupChecklist } from "./SetupChecklist";
import { Body, Button, Card } from "./ui";
import { notificationsAvailable } from "../lib/notifications";
import { useSetupStatus } from "../lib/setupStatus";
import { useColors } from "../lib/theme";

/**
 * Settings' Double-tap scoop card: whether each step (notifications, banners, the shortcut, Back
 * Tap) is set up, with a link to every step that isn't, and a button to the Double-tap scoop page.
 */
export function DoubleTapCard({ style }: { style?: object }) {
  const c = useColors();
  const status = useSetupStatus();
  const allSet = status.summary.done === status.summary.total;

  if (!notificationsAvailable) {
    return <Button title="Set up double-tap scoop" kind="secondary" onPress={() => router.push("/backtap")} style={style} />;
  }
  return (
    <Card style={style}>
      <View style={styles.head}>
        <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
          Double-tap scoop
        </Text>
        <Text style={[styles.summary, { color: allSet ? c.tone.good : c.text2 }]} accessibilityLiveRegion="polite">
          {status.summary.text}
        </Text>
      </View>
      <Body muted style={styles.small}>
        Double-tap the back of your iPhone to get the scoop on what's on screen.
      </Body>
      <SetupChecklist steps={status.steps} onGo={(step) => router.push({ pathname: "/backtap", params: { step } })} />
      <Button title={allSet ? "Open Double-tap scoop" : "Finish setting up"} kind="secondary" onPress={() => router.push("/backtap")} style={styles.gap} />
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 2 },
  title: { fontSize: 18, fontWeight: "700", flex: 1 },
  summary: { fontSize: 15, fontWeight: "700" },
  small: { fontSize: 14, marginBottom: 6 },
  gap: { marginTop: 14 },
});
