import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { glassLook } from "../lib/glass";
import { useColors } from "../lib/theme";
import { UMBRELLA, type UmbrellaKind } from "../lib/umbrella";

/**
 * Glass buttons that go to the umbrella trees, Recent Audits and Similar Audits. An audit shows them
 * as its two parents above it instead (see Tree3D); an umbrella tree shows the other one under it
 * (`only`), and `replace` swaps the tree in place instead of stacking another screen.
 */
export function UmbrellaLinks({ id, only, replace }: { id: string; only?: UmbrellaKind[]; replace?: boolean }) {
  const c = useColors();
  const kinds = only ?? (["recent", "similar"] as UmbrellaKind[]);
  const look = glassLook(c.accent, c.glass, "normal");
  const go = (kind: UmbrellaKind) => {
    const to = { pathname: "/umbrella/[kind]" as const, params: { kind, id } };
    if (replace) router.replace(to);
    else router.push(to);
  };
  return (
    <View style={styles.row}>
      {kinds.map((kind) => (
        <Pressable
          key={kind}
          onPress={() => go(kind)}
          accessibilityRole="button"
          accessibilityHint={kind === "recent" ? "Shows the latest audits as a tree" : "Shows audits like this one as a tree"}
          style={({ pressed }) => [
            styles.pill,
            { backgroundColor: look.fill, backgroundImage: look.sheen, borderColor: look.border, boxShadow: look.shadow, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Text style={[styles.text, { color: c.text }]} numberOfLines={1}>
            {UMBRELLA[kind].icon} {UMBRELLA[kind].title}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 10, justifyContent: "center" },
  pill: { flex: 1, maxWidth: 220, borderWidth: 1.5, borderRadius: 14, paddingVertical: 11, paddingHorizontal: 10, alignItems: "center" },
  text: { fontSize: 15, fontWeight: "700" },
});
