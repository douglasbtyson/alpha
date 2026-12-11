import { router, useRootNavigationState, type Href } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NO_VISITS, SKIPPED, arrive, backTo, closeCount, forwardTo, pathOf, placeParams, setOpenStack, type Move, type Place } from "../lib/backForward";
import { isScoopScreen, leaverOf, type Trip } from "../lib/travel";
import { useColors } from "../lib/theme";

/** The app's screens (as in _layout.tsx), to find its stack in the navigation state. */
const SCREENS = new Set(["index", "report/[id]", "history", "settings", "backtap", "connect", "scan", "share"]);

interface NavState {
  index?: number;
  routes?: { name: string; params?: unknown; state?: NavState }[];
}

/** The app's stack of open screens, bottom first, and which one is on top. */
function stackOf(root: unknown): { places: Place[]; top: number } | null {
  let s = root as NavState | undefined;
  for (let depth = 0; s?.routes?.length && depth < 4; depth++) {
    const top = s.index ?? s.routes.length - 1;
    const focused = s.routes[top];
    if (!focused) return null;
    if (SCREENS.has(focused.name)) return { places: s.routes.map((r) => ({ name: r.name, params: placeParams(r.params) })), top };
    s = focused.state;
  }
  return null;
}

/**
 * The yellow arrows at the bottom of the screen: back (bottom left) to the screen you were on before,
 * and, after going back with it, forward (bottom right) to where you came back from. Both always
 * show, at 60% opacity when there's somewhere to go and faded to 10% (and doing nothing) when there
 * isn't (the owner asked for this in December 2026).
 */
export function BackForward() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const stack = stackOf(useRootNavigationState());
  setOpenStack(stack);
  const here = stack ? stack.places[stack.top] : undefined;
  const hereKey = here ? JSON.stringify([here.name, Object.entries(here.params).sort()]) : "";
  const [visits, setVisits] = useState(NO_VISITS);
  // The arrow just tapped, so the next screen is known to be a step back or forward.
  const move = useRef<Move>(null);
  // While a move along My HQ's arm plays, the arrows wait for it.
  const busy = useRef(false);

  useEffect(() => {
    if (!here) return;
    const m = move.current;
    move.current = null;
    setVisits((v) => arrive(v, here, m));
    // `here` is new whenever the state is; its key says when it's really another place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hereKey]);

  if (!here || SKIPPED.has(here.name)) return null;
  const back = backTo(visits);
  const forward = forwardTo(visits);

  const go = async (to: Place, m: Move) => {
    if (busy.current) return;
    busy.current = true;
    try {
      // Still open underneath: close the screens above it, so it's just as you left it.
      const close = stack ? closeCount(stack.places, stack.top, to) : 0;
      // Between a scoop and My HQ (on its left), the view moves along the arm joining them (lib/travel.ts).
      let trip: Trip | null = null;
      if (isScoopScreen(here.name) && to.name === "history") trip = (await leaverOf("scoop")?.({ id: null, fresh: close === 0 })) ?? null;
      else if (here.name === "history" && isScoopScreen(to.name)) trip = (await leaverOf("hq")?.({ id: to.params.id ?? null, fresh: close === 0 })) ?? null;
      move.current = m;
      if (close > 0) router.dismiss(close);
      else router.push({ pathname: pathOf(to.name), params: trip ? { ...to.params, via: "arm" } : to.params } as unknown as Href);
    } finally {
      busy.current = false;
    }
  };
  // The arrows grew around their centers, which stay where they were.
  const bottom = Math.max(insets.bottom, 10) + 2 - (48 * ARROW_SCALE - 48) / 2;
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <Arrow side="left" color={c.hue.yellow} bottom={bottom} label="Back to the previous screen" onPress={back ? () => void go(back, "back") : undefined} />
      <Arrow side="right" color={c.hue.yellow} bottom={bottom} label="Forward to the screen you came back from" onPress={forward ? () => void go(forward, "forward") : undefined} />
    </View>
  );
}

/** How see-through the arrows are: with somewhere to go, pressed, and with nowhere to go. */
export const ARROW_OPACITY = { on: 0.6, pressed: 0.35, off: 0.1 };

/**
 * A yellow caret pointing left (back) or right (forward), at 60% opacity; with nowhere to go (no
 * `onPress`), faded to 10% and doing nothing.
 */
function Arrow({ side, color, bottom, label, onPress }: { side: "left" | "right"; color: string; bottom: number; label: string; onPress?: () => void }) {
  const off = !onPress;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off }}
      hitSlop={10}
      style={({ pressed }) => [
        styles.arrow,
        side === "left" ? styles.left : styles.right,
        { bottom, opacity: off ? ARROW_OPACITY.off : pressed ? ARROW_OPACITY.pressed : ARROW_OPACITY.on },
      ]}
    >
      {/* Two sides of a square turned a quarter: its corner is the caret's point. */}
      <View style={[styles.caret, { borderColor: color, transform: [{ translateX: side === "left" ? 6 : -6 }, { rotate: side === "left" ? "45deg" : "-135deg" }] }]} />
    </Pressable>
  );
}

/** The arrows are 50% larger than they first were (an 18-point caret in a 48-point touch area); the owner asked for this in December 2026. */
export const ARROW_SCALE = 1.5;

const styles = StyleSheet.create({
  arrow: { position: "absolute", width: 48 * ARROW_SCALE, height: 48 * ARROW_SCALE, alignItems: "center", justifyContent: "center" },
  left: { left: 4 },
  right: { right: 4 },
  caret: {
    width: 18 * ARROW_SCALE,
    height: 18 * ARROW_SCALE,
    borderLeftWidth: 4 * ARROW_SCALE,
    borderBottomWidth: 4 * ARROW_SCALE,
    borderBottomLeftRadius: 2 * ARROW_SCALE,
    // A soft shadow, so the caret stands out on light screens too.
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 1.5,
    shadowOffset: { width: 0, height: 1 },
  },
});
