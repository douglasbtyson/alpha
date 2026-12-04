import type { NativeStackHeaderProps } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "../lib/theme";

/** Half the height of the standard iOS title bar (44 points), so the tree gets more of the screen. */
export const TOP_BAR_HEIGHT = 22;

/**
 * A compact title bar: the screen's title in the middle, a back button when there's somewhere to
 * go back to, and the screen's own buttons (headerLeft / headerRight) at the sides. Each button
 * keeps a full-size touch area through hitSlop, even though the bar is short.
 */
export function TopBar({ navigation, options, back }: NativeStackHeaderProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const title = typeof options.headerTitle === "string" ? options.headerTitle : (options.title ?? "");
  const item = { tintColor: c.accent, canGoBack: Boolean(back), backgroundColor: c.surface };
  const left = options.headerLeft?.(item);
  const right = options.headerRight?.(item);
  const showBack = Boolean(back) && (!options.headerLeft || options.headerBackVisible) && options.headerBackVisible !== false;
  return (
    <View style={[styles.bar, { paddingTop: insets.top, backgroundColor: c.surface, borderBottomColor: c.border }]}>
      <View style={styles.row}>
        <Text style={[styles.title, { color: c.text }]} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        <View style={styles.side}>
          {showBack ? (
            <Pressable onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Back" hitSlop={{ top: 12, bottom: 12, left: 16, right: 16 }}>
              <Text style={[styles.back, { color: c.accent }]}>‹ Back</Text>
            </Pressable>
          ) : null}
          {left}
        </View>
        <View style={[styles.side, styles.right]}>{right}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderBottomWidth: StyleSheet.hairlineWidth },
  row: { height: TOP_BAR_HEIGHT, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14 },
  title: { position: "absolute", left: 90, right: 90, textAlign: "center", fontSize: 13, fontWeight: "700" },
  side: { flexDirection: "row", alignItems: "center", gap: 12, minWidth: 60 },
  right: { justifyContent: "flex-end" },
  back: { fontSize: 13, fontWeight: "600" },
});
