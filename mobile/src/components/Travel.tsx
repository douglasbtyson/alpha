import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { headOnly } from "./Tree3D";
import { glassLook, withAlpha } from "../lib/glass";
import { POP, frameAt, headRect, hqAt, rowRect, scoopAt } from "../lib/pop";
import { keptLayout } from "../lib/scoopCache";
import { useColors } from "../lib/theme";
import { sampled, scoopLook, type Box, type Trip } from "../lib/travel";

/**
 * The move between HQ and a review, as the screen it starts on draws it: since mid-December 2026
 * the review pops out of its row and goes back into it (lib/pop.ts), in place of the view traveling
 * along a level arm (lib/travel.ts still hands the move from one screen to the other). It runs on
 * the phone's own animation thread, so nothing else the phone is doing can hold it up.
 */

/** How long a screen opened along the arm may take to finish opening before its usual slide comes back anyway (ms). */
const OPENING_MS = 1200;

/** What `slideOnceOpen` needs of a screen's navigation object: setting its options, and hearing when it has finished opening. */
interface Opening {
  setOptions(options: { animation: "default" | "slide_from_left" }): void;
  addListener?(type: "transitionEnd", listener: () => void): () => void;
}

/**
 * A screen opened along the arm opens with no slide of its own (the move is its animation). This
 * gives it its usual slide back once it has finished opening, so a swipe back slides as usual. Set
 * any sooner, while the phone is still opening the screen, the opening itself slides: HQ slid in
 * from the left over its own stand-in that way (the owner saw it in December 2026). Returns a
 * function that cancels it (leaving before then, or leaving along the arm, which sets no slide).
 */
export function slideOnceOpen(navigation: unknown, animation: "default" | "slide_from_left"): () => void {
  const nav = navigation as Opening;
  let done = false;
  let unsubscribe: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    done = true;
    unsubscribe?.();
    if (timer !== undefined) clearTimeout(timer);
  };
  const restore = () => {
    if (done) return;
    stop();
    nav.setOptions({ animation });
  };
  unsubscribe = nav.addListener?.("transitionEnd", restore);
  timer = setTimeout(restore, OPENING_MS);
  return stop;
}

/**
 * The other screen's stand-in, drawn only if it can be: a drawing that fails leaves the move without
 * it, rather than stopping the app (one did, in December 2026: tapping HQ's in-progress line drew
 * the review in progress from what wasn't a review yet, and the app closed).
 */
class Quietly extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** A move along the arm as one screen draws it: the move, and where this screen's page is in the window. */
export interface Scene {
  trip: Trip;
  box: Box;
}

/** One screen's part in moves along the arm (`useTravel`). */
export interface Travel {
  side: "hq" | "scoop";
  /** The move being drawn, or null at rest. */
  scene: Scene | null;
  /** How far through the move the view is (0: on HQ, 1: on the review), on the phone's animation thread. */
  p: Animated.Value;
  /** Draws the move at `at` (0–1), without moving. */
  start(trip: Trip, box: Box, at: number): void;
  /** Plays the move to `to` (0–1) in `ms`, at a steady rate (the view's easing is in lib/travel.ts): true once there, false if it was stopped first. */
  play(to: number, ms?: number): Promise<boolean>;
  /** At rest on this screen: nothing of the move drawn. */
  end(): void;
}

/** A screen's part in moves along the arm, away from it: HQ (`hq`) or a review's screen (`scoop`). */
export function useTravel(side: "hq" | "scoop"): Travel {
  const rest = side === "hq" ? 0 : 1;
  const [scene, setScene] = useState<Scene | null>(null);
  const p = useRef(new Animated.Value(rest)).current;
  useEffect(() => () => p.stopAnimation(), [p]);
  const start = useCallback(
    (trip: Trip, box: Box, at: number) => {
      p.stopAnimation();
      p.setValue(at);
      setScene({ trip, box });
    },
    [p],
  );
  const play = useCallback(
    (to: number, ms: number = to >= 0.5 ? POP.openMs : POP.closeMs) =>
      new Promise<boolean>((resolve) => {
        Animated.timing(p, { toValue: to, duration: ms, easing: Easing.linear, useNativeDriver: true }).start(({ finished }) => resolve(finished));
      }),
    [p],
  );
  const end = useCallback(() => {
    p.stopAnimation();
    p.setValue(rest);
    setScene(null);
  }, [p, rest]);
  return useMemo(() => ({ side, scene, p, start, play, end }), [side, scene, p, start, play, end]);
}

/** Everything that moves in a scene, worked out once per move and run on the phone's animation thread. */
function motionOf(scene: Scene, side: "hq" | "scoop", p: Animated.Value, width: number) {
  const { trip, box } = scene;
  const curve = (f: (q: number) => number) => p.interpolate({ ...sampled(f, 32), extrapolate: "clamp" });
  const from = rowRect(trip, width);
  // Where the review's screen sits, folded to its headline (as tall as it was last measured, if it has been seen).
  const to = headRect(trip.scoop, width, headOnly(keptLayout(trip.id ?? scoopLook("main")?.id))?.boxH);
  // The other screen's page, in this page's own points.
  const there = side === "hq" ? trip.scoop : trip.hq;
  return {
    hq: { opacity: curve((q) => hqAt(q).opacity), transform: [{ scale: curve((q) => hqAt(q).scale) }] },
    scoop: { opacity: curve((q) => scoopAt(q).opacity) },
    other: { top: there.top - box.top, h: there.h },
    frameBox: { left: to.x, top: to.y - box.top, width: to.w, height: to.h },
    frame: {
      opacity: curve((q) => frameAt(q, from, to).opacity),
      transform: [
        { translateX: curve((q) => frameAt(q, from, to).x) },
        { translateY: curve((q) => frameAt(q, from, to).y) },
        { scaleX: curve((q) => frameAt(q, from, to).scaleX) },
        { scaleY: curve((q) => frameAt(q, from, to).scaleY) },
      ],
    },
  };
}

/**
 * A screen's page, drawn while a review pops out of its row on HQ or goes back into it (the owner
 * asked for this in mid-December 2026, in place of the view traveling along an arm between them,
 * and then for it to match a story's popup more closely; lib/pop.ts): the page itself (`children`)
 * and the other screen's stand-in (`other`), each where it sits on the phone. As with a story on
 * HQ's feed: the review's glass screen, the color of its row (blue for a post review, purple for
 * a product review), grows out of the row to its place at the top of the page while the list
 * behind pulls back a little and dims, what it holds fades in over the last part of the growing,
 * and the review then unfolds. Going back runs it backward. At rest, just the page, as it is.
 */
export function TravelLayer({
  travel,
  width,
  other,
  behind,
  children,
}: {
  travel: Travel;
  width: number;
  other?: ReactNode;
  spark?: boolean;
  /** On a review's page: where HQ's stand-in sits at rest, in the page's points. It stays behind the open review, pulled back and dimmed, as the list stays behind an open story. */
  behind?: { top: number; h: number } | null;
  children: ReactNode;
}) {
  const c = useColors();
  const { scene, p, side } = travel;
  const m = useMemo(() => (scene ? motionOf(scene, side, p, width) : null), [scene, side, p, width]);
  const kind = scene?.trip.side === 1 ? c.kind.products : c.kind.posts;
  // The same glass as the review's own screen (Tree3D's SubjectBox), so one becomes the other.
  const look = glassLook(kind.border, c.glass, "normal");
  const fill = withAlpha(kind.bg, POP.solid);
  const stand = m ? (
    <Animated.View key="other" pointerEvents="none" style={[styles.other, { top: m.other.top, width, height: m.other.h }, side === "hq" ? m.scoop : m.hq]}>
      <Quietly>{other}</Quietly>
    </Animated.View>
  ) : behind && side === "scoop" ? (
    <Animated.View key="other" pointerEvents="none" style={[styles.other, { top: behind.top, width, height: behind.h, opacity: POP.behind, transform: [{ scale: POP.behindScale }] }]}>
      <Quietly>{other}</Quietly>
    </Animated.View>
  ) : null;
  return (
    <View pointerEvents={m ? "none" : "box-none"} style={StyleSheet.absoluteFill}>
      {/* HQ is behind the review: its stand-in is drawn first on a review's page, the review's last on HQ. */}
      {side === "scoop" ? stand : null}
      {/* The same view at rest and moving, so the page itself is never drawn afresh (HQ's list keeps its place). */}
      <Animated.View key="page" pointerEvents="box-none" style={[styles.page, m ? (side === "hq" ? m.hq : m.scoop) : null]}>
        {children}
      </Animated.View>
      {/* The glass screen growing out of the row (under what it holds, which fades in over it). */}
      {m && side === "hq" ? frameOf(m, look, fill) : null}
      {side === "hq" ? stand : null}
      {m && side === "scoop" ? frameOf(m, look, fill) : null}
    </View>
  );
}

function frameOf(m: ReturnType<typeof motionOf>, look: ReturnType<typeof glassLook>, fill: string) {
  return (
    <Animated.View key="frame" pointerEvents="none" style={[styles.other, m.frameBox, m.frame]}>
      <View style={[StyleSheet.absoluteFill, styles.glass, { backgroundColor: fill, backgroundImage: look.sheen, borderColor: look.border, boxShadow: look.shadow }]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  other: { position: "absolute", left: 0 },
  glass: { borderRadius: POP.corner, borderWidth: 1.5 },
});
