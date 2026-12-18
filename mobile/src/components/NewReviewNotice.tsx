import { router } from "expo-router";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SECTION_BAR_HEIGHT } from "./TopBar";
import { withAlpha } from "../lib/glass";
import { NOTICE, dismissNotice, newReviews, noticeGroups, noticeSaid, onNotice, plainNote } from "../lib/newReviews";
import { useSettings } from "../lib/settings";
import { tap } from "../lib/tap";
import { useColors } from "../lib/theme";

/**
 * The notice for a review that finished while you were reading another one (the owner asked for it
 * in December 2026; lib/newReviews.ts): a glass card under the spheres saying "New post review" or
 * "New product review" and its title. Tap it to open that review; its ✕, or a few seconds, takes
 * it away. Drawn once, over every page, by app/_layout.tsx.
 */
export function NewReviewNotice() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useSettings();
  const items = useSyncExternalStore(onNotice, newReviews, newReviews);
  // A plain line with nothing to open: "Review irrelevant", when one was stopped with nothing to verify.
  const note = useSyncExternalStore(onNotice, plainNote, plainNote);
  // What it last said stays drawn while it fades away.
  const [drawn, setDrawn] = useState(items);
  const [said, setSaid] = useState(note);
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (items.length || note !== null) {
      setDrawn(items);
      setSaid(note);
      Animated.timing(t, { toValue: 1, duration: reduceMotion ? 0 : NOTICE.fadeMs, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      const timer = setTimeout(dismissNotice, NOTICE.showMs);
      return () => clearTimeout(timer);
    }
    Animated.timing(t, { toValue: 0, duration: reduceMotion ? 0 : NOTICE.fadeMs, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(({ finished }) => {
      if (finished) {
        setDrawn([]);
        setSaid(null);
      }
    });
    return undefined;
  }, [items, note, t, reduceMotion]);
  if (!drawn.length && said === null) return null;
  const groups = noticeGroups(drawn);
  const first = drawn[0];
  // With no review to name, the card is gray, like a row with nothing to verify.
  const hue = !first ? c.text3 : first.kind === "products" ? c.hue.violet : c.hue.sky;
  const kind = !first ? { bg: c.surface, border: c.border } : first.kind === "products" ? c.kind.products : c.kind.posts;
  const open = () => {
    tap(null);
    dismissNotice();
    if (first) router.push({ pathname: "/report/[id]", params: { id: first.id } });
  };
  return (
    <Animated.View
      pointerEvents={items.length || note !== null ? "box-none" : "none"}
      style={[styles.wrap, { top: insets.top + SECTION_BAR_HEIGHT + 4, opacity: t, transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) }] }]}
    >
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={[said, noticeSaid(drawn)].filter(Boolean).join(". ")}
        accessibilityHint={first ? "Opens the review" : "Dismisses this"}
        style={({ pressed }) => [
          styles.card,
          { backgroundColor: first ? withAlpha(kind.bg, c.isDark ? 0.94 : 0.97) : kind.bg, borderColor: kind.border, boxShadow: `0px 0px 18px 3px ${withAlpha(hue, c.isDark ? 0.45 : 0.3)}`, opacity: pressed ? 0.8 : 1 },
        ]}
      >
        <View style={styles.words}>
          {said !== null ? (
            <Text style={[styles.title, { color: c.text2 }]} maxFontSizeMultiplier={1.3}>
              {said}
            </Text>
          ) : null}
          {groups.map((g) => (
            <View key={g.kind} style={styles.group}>
              <Text style={[styles.heading, { color: g.kind === "products" ? c.hue.violet : c.hue.sky }]} maxFontSizeMultiplier={1.3}>
                {g.heading}
              </Text>
              {g.titles.map((title, i) => (
                <Text key={i} style={[styles.title, { color: c.text }]} numberOfLines={2} maxFontSizeMultiplier={1.3}>
                  {title}
                </Text>
              ))}
            </View>
          ))}
        </View>
        <Pressable onPress={dismissNotice} accessibilityRole="button" accessibilityLabel="Dismiss" hitSlop={12} style={styles.x}>
          <Text style={[styles.xText, { color: c.text2 }]}>✕</Text>
        </Pressable>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 10, right: 10, zIndex: 20 },
  card: { flexDirection: "row", alignItems: "flex-start", borderRadius: 14, borderWidth: 1.5, paddingVertical: 10, paddingLeft: 14, paddingRight: 8, gap: 8 },
  words: { flex: 1, gap: 8 },
  group: { gap: 2 },
  heading: { fontSize: 13, fontWeight: "800", letterSpacing: 0.4, textTransform: "uppercase" },
  title: { fontSize: 16, fontWeight: "700", lineHeight: 21 },
  x: { paddingHorizontal: 6, paddingVertical: 2 },
  xText: { fontSize: 16, fontWeight: "700" },
});
