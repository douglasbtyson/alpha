import { useMemo, useRef } from "react";
import { Animated, View } from "react-native";
import { withAlpha } from "../../lib/glass";
import type { Layout } from "../../lib/troolies/layout";

/** How far a page has been scrolled, for the fade over it: `onScroll` goes on its Animated.ScrollView. */
export function useScrolled() {
  const y = useRef(new Animated.Value(0)).current;
  return useMemo(() => ({ y, onScroll: Animated.event([{ nativeEvent: { contentOffset: { y } } }], { useNativeDriver: true }), scrollEventThrottle: 16 }), [y]);
}

/** The dark a page scrolls up into, behind the ✕ at the top, so nothing on it is ever under the ✕. Not there until it has been scrolled. */
export function TopFade({ l, y }: { l: Layout; y: Animated.Value }) {
  const solid = l.hud.y + l.hud.h * 0.8;
  const h = solid + 24;
  const dark = "#070b16";
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: 0,
        height: h,
        backgroundImage: `linear-gradient(180deg, ${withAlpha(dark, 0.97)} 0%, ${withAlpha(dark, 0.94)} ${Math.round((solid / h) * 100)}%, ${withAlpha(dark, 0)} 100%)`,
        opacity: y.interpolate({ inputRange: [6, 44], outputRange: [0, 1], extrapolate: "clamp" }),
      }}
    />
  );
}

/** The dark a page scrolls down into, behind the buttons that stay put along the bottom, and `over` them. */
export function BottomFade({ l, over = 0 }: { l: Layout; over?: number }) {
  const h = l.h - l.next.y + 40 + over;
  const dark = "#0a0a1c";
  return <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: h, backgroundImage: `linear-gradient(180deg, ${withAlpha(dark, 0)} 0%, ${withAlpha(dark, 0.9)} ${Math.round((34 / h) * 100)}%, ${withAlpha(dark, 0.96)} 100%)` }} />;
}
