import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { COLLAR_H, Collar, Pipe, pipeMetal } from "./Pipes";
import { withAlpha } from "../lib/glass";
import { useColors } from "../lib/theme";
import { PIPE } from "../lib/tree3d";
import { TRAVEL, armOpacity, armReach, collarLit, courseOf, layerAt, litOpacity, sampled, sparkOpacity, zoomAt, type Box, type Trip } from "../lib/travel";

/**
 * The move between My HQ and a scoop, as the screen it starts on draws it (lib/travel.ts): its own
 * page and the other screen's stand-in where they sit in the world, both whole, My HQ in a glass
 * frame that shows as the view pulls back and the scoop as just its glass headline, and the level arm
 * between them, lit as the view travels along it. It runs on the phone's own animation thread, so
 * nothing else the phone is doing can hold it up.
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
 * any sooner, while the phone is still opening the screen, the opening itself slides: My HQ slid in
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
 * it, rather than stopping the app (one did, in December 2026: tapping My HQ's in-progress line drew
 * the scoop in progress from what wasn't a scoop yet, and the app closed).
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
  /** How far through the move the view is (0: on My HQ, 1: on the scoop), on the phone's animation thread. */
  p: Animated.Value;
  /** Draws the move at `at` (0–1), without moving. */
  start(trip: Trip, box: Box, at: number): void;
  /** Plays the move to `to` (0–1) in `ms`, at a steady rate (the view's easing is in lib/travel.ts): true once there, false if it was stopped first. */
  play(to: number, ms?: number): Promise<boolean>;
  /** At rest on this screen: nothing of the move drawn. */
  end(): void;
}

/** A screen's part in moves along the arm, away from it: My HQ (`hq`) or a scoop's screen (`scoop`). */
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
    (to: number, ms: number = TRAVEL.ms) =>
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
  const k = courseOf(trip, width);
  // Where this screen's own page sits in the world, from its place at rest.
  const self = side === "hq" ? { x: 0, y: 0 } : k.off;
  const curve = (f: (q: number) => number) => p.interpolate({ ...sampled(f), extrapolate: "clamp" });
  const layer = (q: number) => layerAt(q, k, box, self);
  // The other screen's page, in this page's own points.
  const other = side === "hq" ? { x: k.off.x, y: trip.scoop.top + k.off.y - box.top, h: trip.scoop.h } : { x: -k.off.x, y: trip.hq.top - k.off.y - box.top, h: trip.hq.h };
  return {
    x: curve((q) => layer(q).x),
    y: curve((q) => layer(q).y),
    scale: curve((q) => layer(q).scale),
    zoom: curve((q) => zoomAt(q, k)),
    other,
    arm: { x0: k.arm.x0 - self.x, x1: k.arm.x1 - self.x, y: k.arm.y - self.y - box.top },
    reach: curve((q) => armReach(q, trip.to)),
    lit: curve((q) => litOpacity(q, trip.to)),
    shown: curve(armOpacity),
    spark: curve((q) => sparkOpacity(q, trip.to)),
    hqCollar: curve((q) => collarLit(q, trip.to, "hq")),
    scoopCollar: curve((q) => collarLit(q, trip.to, "scoop")),
  };
}

/**
 * A screen's page, drawn as the view sees it while moving along the arm: the page itself
 * (`children`), the other screen's stand-in where it sits in the world (`other`), and the arm between
 * them, both whole. My HQ shows in a glass frame as the view pulls back; a scoop has none, so it
 * travels as just its glass headline, with no empty screen around it (the owner asked for this in
 * December 2026). At rest, just the page, as it is.
 */
export function TravelLayer({ travel, width, other, spark = true, children }: { travel: Travel; width: number; other?: ReactNode; spark?: boolean; children: ReactNode }) {
  const c = useColors();
  const { scene, p, side } = travel;
  const m = useMemo(() => (scene ? motionOf(scene, side, p, width) : null), [scene, side, p, width]);
  const frame = { borderColor: withAlpha(c.text, c.isDark ? 0.34 : 0.28), boxShadow: `0px 0px 24px 4px ${withAlpha(c.hue.blue, c.isDark ? 0.34 : 0.2)}` };
  const fill = withAlpha(c.glass.tint, c.isDark ? 0.42 : 0.5);
  // Which page is My HQ's, the one in a glass frame: this screen's own (My HQ leaving), or the other.
  const ownFramed = Boolean(m) && side === "hq";
  const otherFramed = Boolean(m) && side === "scoop";
  return (
    <Animated.View
      pointerEvents={m ? "none" : "box-none"}
      style={[StyleSheet.absoluteFill, m ? { transform: [{ translateX: m.x }, { translateY: m.y }, { scale: m.scale }] } : null]}
    >
      {/* The same views at rest and moving, so the page itself is never drawn afresh (My HQ's list keeps its place). */}
      <View style={[styles.page, ownFramed ? styles.framed : null]}>
        {m && ownFramed ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: fill, opacity: m.zoom }]} /> : null}
        {children}
      </View>
      {m && ownFramed ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.frame, frame, { opacity: m.zoom }]} /> : null}
      {m ? (
        <View pointerEvents="none" style={[styles.other, { left: m.other.x, top: m.other.y, width, height: m.other.h }]}>
          <View style={[StyleSheet.absoluteFill, otherFramed ? styles.framed : null]}>
            {otherFramed ? <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: fill, opacity: m.zoom }]} /> : null}
            <Quietly>{other}</Quietly>
          </View>
          {otherFramed ? <Animated.View style={[StyleSheet.absoluteFill, styles.frame, frame, { opacity: m.zoom }]} /> : null}
        </View>
      ) : null}
      {m && scene ? (
        <ArmTrack
          x0={m.arm.x0}
          x1={m.arm.x1}
          y={m.arm.y}
          to={scene.trip.to}
          reach={m.reach}
          lit={m.lit}
          shown={m.shown}
          spark={spark ? m.spark : null}
          hqCollar={m.hqCollar}
          scoopCollar={m.scoopCollar}
        />
      ) : null}
    </Animated.View>
  );
}

type Anim = Animated.AnimatedInterpolation<number>;

/**
 * The arm: a level 3D pipe from the end of My HQ's row (`x0`) to the facing side of the scoop's screen
 * (`x1`): rightward to a product scoop, leftward to a post scoop (`Side` in lib/travel.ts), with a
 * collar at each end. It lights from the end the move starts at, violet to blue (violet where you
 * were, blue where you're going), a light running at its tip.
 */
function ArmTrack({
  x0,
  x1,
  y,
  to,
  reach,
  lit,
  shown,
  spark,
  hqCollar,
  scoopCollar,
}: {
  x0: number;
  x1: number;
  y: number;
  to: "scoop" | "hq";
  reach: Anim;
  lit: Anim;
  shown: Anim;
  spark: Anim | null;
  hqCollar: Anim;
  scoopCollar: Anim;
}) {
  const c = useColors();
  // Rightward to a scoop on the right, leftward to one on the left.
  const dir = x1 >= x0 ? 1 : -1;
  const len = Math.abs(x1 - x0);
  if (len < 1) return null;
  const metal = pipeMetal(c);
  const left = Math.min(x0, x1);
  const full = len + PIPE;
  const fromHq = to === "scoop";
  // The end the move starts at (My HQ's going to a scoop, the scoop's coming back) is on the left?
  const fromLeft = fromHq === (dir === 1);
  // The lit pipe shows through a window that slides along it from the starting end, while the pipe
  // in the window stays put.
  const windowX = reach.interpolate({ inputRange: [0, 1], outputRange: [fromLeft ? -full : full, 0] });
  const pipeX = reach.interpolate({ inputRange: [0, 1], outputRange: [fromLeft ? full : -full, 0] });
  const tipX = reach.interpolate({ inputRange: [0, 1], outputRange: fromHq ? [x0, x1] : [x1, x0] });
  const hqEnd = { x: x0 + (dir * COLLAR_H) / 2, y };
  const scoopEnd = { x: x1 - (dir * COLLAR_H) / 2, y };
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: shown }]}>
      <Pipe a={{ x: left, y }} b={{ x: left + len, y }} color={metal} />
      <Animated.View style={[styles.litWindow, { left: left - PIPE / 2, top: y - PIPE / 2, width: full, height: PIPE, opacity: lit, transform: [{ translateX: windowX }] }]}>
        <Animated.View style={[styles.litPipe, { width: full, height: PIPE, transform: [{ translateX: pipeX }] }]}>
          <Pipe a={{ x: PIPE / 2, y: PIPE / 2 }} b={{ x: full - PIPE / 2, y: PIPE / 2 }} color={c.hue.blue} along={fromLeft ? [c.hue.violet, c.hue.blue] : [c.hue.blue, c.hue.violet]} />
        </Animated.View>
      </Animated.View>
      <Collar at={hqEnd} color={metal} upright />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: hqCollar }]}>
        <Collar at={hqEnd} color={fromHq ? c.hue.violet : c.hue.blue} upright />
      </Animated.View>
      <Collar at={scoopEnd} color={metal} upright />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: scoopCollar }]}>
        <Collar at={scoopEnd} color={fromHq ? c.hue.blue : c.hue.violet} upright />
      </Animated.View>
      {spark ? (
        <Animated.View
          style={[
            styles.spark,
            {
              top: y - 5,
              opacity: spark,
              boxShadow: `0px 0px 8px 3px ${withAlpha(c.hue.blue, 0.95)}, 0px 0px 18px 6px ${withAlpha(c.hue.blue, 0.45)}`,
              transform: [{ translateX: tipX }],
            },
          ]}
        />
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  // While moving, each page is a screen: its corners rounded, nothing showing past its edges.
  framed: { borderRadius: TRAVEL.corner, overflow: "hidden" },
  frame: { borderRadius: TRAVEL.corner, borderWidth: 2.5 },
  other: { position: "absolute" },
  litWindow: { position: "absolute", overflow: "hidden" },
  litPipe: { position: "absolute", left: 0, top: 0 },
  spark: { position: "absolute", left: -5, width: 10, height: 10, borderRadius: 5, backgroundColor: "#ffffff" },
});
