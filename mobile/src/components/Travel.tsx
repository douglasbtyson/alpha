import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, StyleSheet, View, type HostInstance } from "react-native";
import { COLLAR_H, Collar, Pipe, pipeMetal } from "./Pipes";
import { withAlpha } from "../lib/glass";
import { useColors } from "../lib/theme";
import { PIPE } from "../lib/tree3d";
import { TRAVEL, armOpacity, armReach, collarLit, courseOf, landingAt, layerAt, litOpacity, sampled, sparkOpacity, zoomAt, type Box, type Trip } from "../lib/travel";

/**
 * The move between My HQ and a scoop, as each screen draws its half of it (lib/travel.ts): its own
 * page and the other screen's stand-in where they sit in the world, both whole, each in a glass frame
 * that shows as the view pulls back, and the level arm between them, lit as the view travels along
 * it. It runs on the phone's own animation thread, so it stays smooth while a screen is opening.
 */

/** Where a view is in the window, in points. */
export interface WindowBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Calls `then` once the view is really on screen (it has a size), or after `limitMs` with the last
 * place found: a screen just opened can be laid out a moment before it's shown, and its half of a
 * move would play unseen. Returns a function that cancels it.
 */
export function whenOnScreen(view: () => HostInstance | null, then: (box: WindowBox | null) => void, limitMs = 700): () => void {
  const start = Date.now();
  let last: WindowBox | null = null;
  let frame: number | null = null;
  let done = false;
  const finish = (box: WindowBox | null) => {
    if (done) return;
    done = true;
    then(box);
  };
  const look = () => {
    frame = null;
    if (done) return;
    const v = view();
    if (!v) return Date.now() - start > limitMs ? finish(last) : void (frame = requestAnimationFrame(look));
    v.measureInWindow((x, y, w, h) => {
      if (done) return;
      last = { x, y, w, h };
      if (w > 0 && h > 0) finish(last);
      else if (Date.now() - start > limitMs) finish(last);
      else frame = requestAnimationFrame(look);
    });
  };
  look();
  return () => {
    done = true;
    if (frame !== null) cancelAnimationFrame(frame);
  };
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
  /** Plays the move to `to` (0–1) in `ms`: true once there, false if it was stopped first. */
  play(to: number, ms?: number): Promise<boolean>;
  /** At rest on this screen: nothing of the move drawn. */
  end(): void;
}

/**
 * A screen's part in moves along the arm: My HQ (`hq`) or a scoop's screen (`scoop`). `first`: a move
 * already on its way here when the screen opens, drawn from its very first frame where the other
 * screen left it.
 */
export function useTravel(side: "hq" | "scoop", first?: () => { trip: Trip; box: Box; at: number } | null): Travel {
  const rest = side === "hq" ? 0 : 1;
  const [initial] = useState(() => first?.() ?? null);
  const [scene, setScene] = useState<Scene | null>(initial ? { trip: initial.trip, box: initial.box } : null);
  const p = useRef(new Animated.Value(initial ? initial.at : rest)).current;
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
    (to: number, ms: number = TRAVEL.halfMs) =>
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
  // Coming back to My HQ, the arm and the scoop's page slide onto the row as it really is.
  const lands = side === "hq" && trip.land !== undefined && Math.abs(trip.land.y - trip.row.y) > 0.5;
  return {
    x: curve((q) => layer(q).x),
    y: curve((q) => layer(q).y),
    scale: curve((q) => layer(q).scale),
    zoom: curve((q) => zoomAt(q, k)),
    other,
    drift: lands ? curve((q) => landingAt(q, trip)) : null,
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
 * them, both pages whole, each in a glass frame that shows as the view pulls back. At rest, just the
 * page, as it is.
 */
export function TravelLayer({ travel, width, other, spark = true, children }: { travel: Travel; width: number; other?: ReactNode; spark?: boolean; children: ReactNode }) {
  const c = useColors();
  const { scene, p, side } = travel;
  const m = useMemo(() => (scene ? motionOf(scene, side, p, width) : null), [scene, side, p, width]);
  const frame = { borderColor: withAlpha(c.text, c.isDark ? 0.34 : 0.28), boxShadow: `0px 0px 24px 4px ${withAlpha(c.hue.blue, c.isDark ? 0.34 : 0.2)}` };
  const fill = withAlpha(c.glass.tint, c.isDark ? 0.42 : 0.5);
  return (
    <Animated.View
      pointerEvents={m ? "none" : "box-none"}
      style={[StyleSheet.absoluteFill, m ? { transform: [{ translateX: m.x }, { translateY: m.y }, { scale: m.scale }] } : null]}
    >
      <View style={[styles.page, m ? styles.framed : null]}>
        {m ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: fill, opacity: m.zoom }]} /> : null}
        {children}
      </View>
      {m ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.frame, frame, { opacity: m.zoom }]} /> : null}
      {m ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.other, { left: m.other.x, top: m.other.y, width, height: m.other.h }, m.drift ? { transform: [{ translateY: m.drift }] } : null]}
        >
          <View style={[StyleSheet.absoluteFill, styles.framed]}>
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: fill, opacity: m.zoom }]} />
            {other}
          </View>
          <Animated.View style={[StyleSheet.absoluteFill, styles.frame, frame, { opacity: m.zoom }]} />
        </Animated.View>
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
          drift={m.drift}
        />
      ) : null}
    </Animated.View>
  );
}

type Anim = Animated.AnimatedInterpolation<number>;

/**
 * The arm: a level 3D pipe from the right end of My HQ's row (`x0`) to the left side of the scoop's
 * screen (`x1`), with a collar at each end. It lights from the end the move starts at, violet to
 * blue (violet where you were, blue where you're going), a light running at its tip.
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
  drift,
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
  drift: Anim | null;
}) {
  const c = useColors();
  const len = x1 - x0;
  if (len < 1) return null;
  const metal = pipeMetal(c);
  const full = len + PIPE;
  const fromHq = to === "scoop";
  // The lit pipe shows through a window that slides along it from the starting end, while the pipe
  // in the window stays put.
  const windowX = reach.interpolate({ inputRange: [0, 1], outputRange: [fromHq ? -full : full, 0] });
  const pipeX = reach.interpolate({ inputRange: [0, 1], outputRange: [fromHq ? full : -full, 0] });
  const tipX = reach.interpolate({ inputRange: [0, 1], outputRange: fromHq ? [x0, x1] : [x1, x0] });
  const hqEnd = { x: x0 + COLLAR_H / 2, y };
  const scoopEnd = { x: x1 - COLLAR_H / 2, y };
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: shown }, drift ? { transform: [{ translateY: drift }] } : null]}>
      <Pipe a={{ x: x0, y }} b={{ x: x1, y }} color={metal} />
      <Animated.View style={[styles.litWindow, { left: x0 - PIPE / 2, top: y - PIPE / 2, width: full, height: PIPE, opacity: lit, transform: [{ translateX: windowX }] }]}>
        <Animated.View style={[styles.litPipe, { width: full, height: PIPE, transform: [{ translateX: pipeX }] }]}>
          <Pipe a={{ x: PIPE / 2, y: PIPE / 2 }} b={{ x: full - PIPE / 2, y: PIPE / 2 }} color={c.hue.blue} along={fromHq ? [c.hue.violet, c.hue.blue] : [c.hue.blue, c.hue.violet]} />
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
