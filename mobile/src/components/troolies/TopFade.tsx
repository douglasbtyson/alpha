import { useCallback, useMemo, useRef, type RefObject } from "react";
import { Animated, View, type HostInstance, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from "react-native";
import { withAlpha } from "../../lib/glass";
import type { Layout } from "../../lib/troolies/layout";
import { useLater } from "./motion";

/** How far a page has been scrolled, for the fade over it (`y`) and as a number (`at`): `onScroll` goes on its Animated.ScrollView. */
export function useScrolled() {
  const y = useRef(new Animated.Value(0)).current;
  const at = useRef(0);
  return useMemo(
    () => ({
      y,
      at,
      onScroll: Animated.event([{ nativeEvent: { contentOffset: { y } } }], { useNativeDriver: true, listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => (at.current = e.nativeEvent.contentOffset.y) }),
      scrollEventThrottle: 16,
    }),
    [y],
  );
}

/**
 * For a page of stories that open where they are: brings one that was just opened into view, up over
 * whatever stays put along the page's foot (from `bottom` down), but never so far that its top is over
 * `top`. `frame`: the page itself, which doesn't scroll.
 */
export function useBringUp({ frame, page, at, top, bottom, calm }: { frame: RefObject<HostInstance | null>; page: RefObject<ScrollViewInstance | null>; at: RefObject<number>; top: number; bottom: number; calm: boolean }): (row: HostInstance | null) => void {
  const later = useLater();
  return useCallback(
    (row) =>
      // (Once it has opened, and the page is as long as it gets.)
      later(() => {
        frame.current?.measureInWindow((_x, from) =>
          row?.measureInWindow((_left, y, _w, h) => {
            const by = Math.min(y - from - top, y - from + h - bottom);
            if (by > 4) page.current?.scrollTo({ y: at.current + by, animated: !calm });
          }),
        );
      }, 90),
    [frame, page, at, top, bottom, calm, later],
  );
}

/** The dark a page scrolls up into, behind the ✕ at the top (and `more` below it, for a heading that reaches lower), so nothing on it is ever under them. Not there until it has been scrolled. */
export function TopFade({ l, y, more = 0 }: { l: Layout; y: Animated.Value; more?: number }) {
  const solid = l.hud.y + l.hud.h * 0.8 + more;
  const h = solid + (l.page.y > 0 ? 90 : 24);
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

/** How much slower the dark along a page's foot comes on where the sky's glow goes on beside the page (an iPad), so there's no edge to see in it. What's to be read stays that much further off the foot. */
export const slowly = (l: Layout): number => (l.page.y > 0 ? 96 : 0);

/** The dark a page scrolls down into, behind the buttons that stay put along the bottom, and `over` them. */
export function BottomFade({ l, over = 0 }: { l: Layout; over?: number }) {
  const soft = 34 + slowly(l);
  const h = l.h - l.next.y + 6 + soft + over;
  const dark = "#0a0a1c";
  const at = (points: number) => `${Math.round((points / h) * 100)}%`;
  return <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: h, backgroundImage: `linear-gradient(180deg, ${withAlpha(dark, 0)} 0%, ${l.page.y > 0 ? `${withAlpha(dark, 0.3)} ${at(soft * 0.5)}, ` : ""}${withAlpha(dark, 1)} ${at(soft)}, ${withAlpha(dark, 1)} 100%)` }} />;
}
