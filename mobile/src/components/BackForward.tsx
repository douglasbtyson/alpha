import { router, useRootNavigationState, type Href } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NO_VISITS, SKIPPED, arrive, backTo, closeCount, forwardTo, pathOf, placeParams, type Move, type Place } from "../lib/backForward";
import { useColors } from "../lib/theme";

/** The app's screens (as in _layout.tsx), to find its stack in the navigation state. */
const SCREENS = new Set(["index", "report/[id]", "history", "settings", "backtap", "scan", "share"]);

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
 * and, after going back with it, forward (bottom right) to where you came back from. Each shows only
 * when there's somewhere for it to go.
 */
export function BackForward() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const stack = stackOf(useRootNavigationState());
  const here = stack ? stack.places[stack.top] : undefined;
  const hereKey = here ? JSON.stringify([here.name, Object.entries(here.params).sort()]) : "";
  const [visits, setVisits] = useState(NO_VISITS);
  // The arrow just tapped, so the next screen is known to be a step back or forward.
  const move = useRef<Move>(null);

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
  if (!back && !forward) return null;

  const go = (to: Place, m: Move) => {
    move.current = m;
    // Still open underneath: close the screens above it, so it's just as you left it.
    const close = stack ? closeCount(stack.places, stack.top, to) : 0;
    if (close > 0) router.dismiss(close);
    else router.push({ pathname: pathOf(to.name), params: to.params } as unknown as Href);
  };
  const bottom = Math.max(insets.bottom, 10) + 2;
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {back ? (
        <Arrow side="left" color={c.hue.yellow} bottom={bottom} label="Back to the previous screen" onPress={() => go(back, "back")} />
      ) : null}
      {forward ? (
        <Arrow side="right" color={c.hue.yellow} bottom={bottom} label="Forward to the screen you came back from" onPress={() => go(forward, "forward")} />
      ) : null}
    </View>
  );
}

/** A yellow caret, 80% see-through, pointing left (back) or right (forward). */
function Arrow({ side, color, bottom, label, onPress }: { side: "left" | "right"; color: string; bottom: number; label: string; onPress(): void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={10}
      style={({ pressed }) => [styles.arrow, side === "left" ? styles.left : styles.right, { bottom, opacity: pressed ? 0.45 : 0.8 }]}
    >
      {/* Two sides of a square turned a quarter: its corner is the caret's point. */}
      <View style={[styles.caret, { borderColor: color, transform: [{ translateX: side === "left" ? 4 : -4 }, { rotate: side === "left" ? "45deg" : "-135deg" }] }]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  arrow: { position: "absolute", width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  left: { left: 8 },
  right: { right: 8 },
  caret: {
    width: 18,
    height: 18,
    borderLeftWidth: 4,
    borderBottomWidth: 4,
    borderBottomLeftRadius: 2,
    // A soft shadow, so the caret stands out on light screens too.
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 1.5,
    shadowOffset: { width: 0, height: 1 },
  },
});
