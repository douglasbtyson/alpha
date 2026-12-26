import { useMemo, useRef } from "react";
import { Animated, Easing, PanResponder } from "react-native";
import type { Layout } from "../../lib/troolies/layout";
import { flickAhead, flickSide, leanOf } from "../../lib/troolies/space";
import { feel } from "./feel";
import { useTail } from "./Heat";
import { bounce, from01, glide, useFloat, useLater } from "./motion";

/** How long the bubble flies to where it's thrown, and back when it's thrown back (ms); how much of the way it gets when it's stopped short, and for how long it hangs there. */
export const THROW = { flyMs: 360, backMs: 430, rim: 0.74, hangMs: 130 };

/** How long it all takes to be thrown, stopped, and thrown back (ms), with a moment to land. */
export const BUMP_MS = THROW.flyMs + THROW.hangMs + THROW.backMs + 160;

interface Throwing {
  l: Layout;
  still: boolean;
  /** Where the room it can be dragged from starts: down to the bottom of the screen, all of it. */
  zone: number;
  /** Whether it can be picked up now. */
  ready(): boolean;
  /** Thrown: at the left (-1) or the right (1). */
  onThrow(side: -1 | 1): void;
  /** Thrown straight ahead, where there's something to hit there too. */
  onAhead?(): void;
  /** The words on either side of it can be tapped as well. */
  words?: boolean;
  /** Which way letting go throws it, 0 for not at all. */
  pick?(dx: number, dy: number, vx: number, vy: number): -1 | 0 | 1;
  /** Hot enough for a tail of light behind it. */
  burning: boolean;
}

/**
 * The bubble in its dock, and the throwing of it: it follows your finger, and a flick sends it off
 * (docs/troolies.md). `handlers` go on the view it can be dragged from, `style` on the bubble, and
 * `aims` say what it would hit if it were let go now (0 to 1: the left, straight ahead, the right). It
 * can be sent somewhere (`fly`), stopped just before it gets there (`bump`), thrown back head over heels
 * (`back`), and put in its dock anew (`fresh`).
 */
export function useFlick(how: Throwing) {
  const now = useRef(how);
  now.current = how;
  const later = useLater();
  const x = useRef(new Animated.Value(0)).current;
  const y = useRef(new Animated.Value(0)).current;
  /** How far it leans toward a side, -1 to 1. */
  const lean = useRef(new Animated.Value(0)).current;
  const held = useRef(new Animated.Value(0)).current;
  const gone = useRef(new Animated.Value(0)).current;
  const tumble = useRef(new Animated.Value(0)).current;
  const aims = useRef({ [-1]: new Animated.Value(0), [0]: new Animated.Value(0), [1]: new Animated.Value(0) }).current;
  const tail = useTail(how.burning && !how.still);
  const bob = useFloat(how.still, 2400);
  const trail = useRef(tail);
  trail.current = tail;

  const moves = useMemo(() => {
    /** What it's headed for lights up, and the others go dark (null: all of them). */
    const aim = (at: number | null) => {
      for (const side of [-1, 0, 1] as const) glide(aims[side], side === at ? 1 : 0, 150).start();
    };
    const home = () => {
      aim(null);
      Animated.parallel([bounce(x, 0, 6, 80), bounce(y, 0, 6, 80), bounce(lean, 0, 6, 80), glide(held, 0, 200)]).start();
      trail.current.home();
    };
    /** Thrown back to its dock from wherever it is, where it lands with a bounce. */
    const back = (side: number) => {
      aim(null);
      trail.current.home();
      tumble.setValue(0);
      Animated.parallel([
        glide(gone, 0, 140),
        glide(x, 0, THROW.backMs, Easing.linear),
        glide(y, 0, THROW.backMs, Easing.in(Easing.quad)),
        glide(tumble, side, THROW.backMs, Easing.linear),
        glide(held, 0, 200),
        bounce(lean, 0, 5, 60),
      ]).start();
      later(() => {
        feel.grab();
        y.setValue(9);
        bounce(y, 0, 3, 130).start();
      }, THROW.backMs);
    };
    return {
      aim,
      home,
      back,
      /** Off to (`to`), but stopped at its rim, where it hangs for a moment before it's thrown back. `then`: as it's stopped. It's in its dock again after `BUMP_MS`. */
      bump(to: { x: number; y: number }, side: number, then: () => void) {
        const { bubble } = now.current.l;
        const [dx, dy] = [(to.x - bubble.x) * THROW.rim, (to.y - bubble.y) * THROW.rim];
        Animated.parallel([glide(x, dx, THROW.flyMs, Easing.out(Easing.quad)), glide(y, dy, THROW.flyMs, Easing.inOut(Easing.quad)), glide(gone, 0.25, THROW.flyMs), glide(lean, side, THROW.flyMs * 0.6)]).start();
        trail.current.send(dx, dy, THROW.flyMs);
        later(then, THROW.flyMs);
        later(() => back(side), THROW.flyMs + THROW.hangMs);
      },
      /** Off to (`to`) on the screen, shrinking into it; `side`: which way everything leans. */
      fly(to: { x: number; y: number }, side: number, ms: number) {
        const { bubble } = now.current.l;
        const [dx, dy] = [to.x - bubble.x, to.y - bubble.y];
        aim(side);
        Animated.parallel([
          glide(x, dx, ms, Easing.out(Easing.quad)),
          glide(y, dy, ms, Easing.inOut(Easing.quad)),
          glide(gone, 1, ms, Easing.in(Easing.cubic)),
          glide(lean, side, ms * 0.6),
        ]).start();
        trail.current.send(dx, dy, ms);
      },
      /** In its dock, as if nothing had happened. */
      fresh() {
        for (const v of [x, y, lean, held, gone, tumble, ...Object.values(aims)]) {
          v.stopAnimation();
          v.setValue(0);
        }
      },
    };
  }, [x, y, lean, held, gone, tumble, aims, later]);

  const handlers = useMemo(() => {
    /** What it would hit if it were let go now. */
    let at: -1 | 0 | 1 | null = null;
    let quiet: ReturnType<typeof setTimeout> | null = null;
    let over = false;
    // Where the finger came down, against the bubble: its words beside it can be tapped too.
    let down = { x: 0, y: 99 };
    const wait = () => {
      if (quiet) clearTimeout(quiet);
      // Should the iPhone never say the finger was lifted, the bubble goes back by itself.
      quiet = setTimeout(() => {
        over = true;
        if (now.current.ready()) moves.home();
      }, 6000);
    };
    const stop = () => {
      if (quiet) clearTimeout(quiet);
      quiet = null;
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => now.current.ready(),
      onMoveShouldSetPanResponder: (_e, g) => now.current.ready() && Math.abs(g.dx) + Math.abs(g.dy) > 6,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const { bubble } = now.current.l;
        over = false;
        at = null;
        down = { x: e.nativeEvent.locationX - bubble.x, y: e.nativeEvent.locationY + now.current.zone - bubble.y };
        trail.current.grab();
        x.stopAnimation();
        y.stopAnimation();
        lean.stopAnimation();
        glide(held, 1, 140).start();
        feel.grab();
        wait();
      },
      onPanResponderMove: (_e, g) => {
        if (over || !now.current.ready()) return;
        x.setValue(g.dx);
        y.setValue(g.dy);
        trail.current.move(g.dx, g.dy);
        lean.setValue(leanOf(g.dx));
        const { pick = flickSide, onAhead } = now.current;
        // (Hardly moved, it isn't headed anywhere yet, though letting go of it may count as a tap.)
        const to = Math.abs(g.dx) + Math.abs(g.dy) < 12 ? null : onAhead && flickAhead(g.dx, g.dy, 0, 0) ? 0 : pick(g.dx, g.dy, 0, 0) || null;
        if (to !== at) {
          at = to;
          moves.aim(at);
          if (at !== null) feel.tick();
        }
        wait();
      },
      onPanResponderRelease: (_e, g) => {
        stop();
        if (over || !now.current.ready()) return;
        const { l, words, pick = flickSide, onAhead } = now.current;
        if (onAhead && flickAhead(g.dx, g.dy, g.vx, g.vy)) return onAhead();
        const beside = Math.abs(down.x) - l.bubble.size / 2;
        const word = words && Math.abs(g.dx) + Math.abs(g.dy) < 12 && Math.abs(down.y) < 32 && beside > 12 && beside < 96 ? (down.x < 0 ? -1 : 1) : 0;
        const to = word || pick(g.dx, g.dy, g.vx, g.vy);
        if (to) now.current.onThrow(to);
        else moves.home();
      },
      onPanResponderTerminate: () => {
        stop();
        if (now.current.ready()) moves.home();
      },
    }).panHandlers;
  }, [x, y, lean, held, moves]);

  const style = useMemo(
    () => ({
      opacity: gone.interpolate({ inputRange: [0, 0.96, 1], outputRange: [1, 1, 0] }),
      transform: [
        { translateX: x },
        { translateY: Animated.add(y, bob.interpolate({ inputRange: [0, 1], outputRange: [-3.5, 3.5] })) },
        { rotate: x.interpolate({ inputRange: [-200, 200], outputRange: ["-26deg", "26deg"] }) },
        { rotate: tumble.interpolate({ inputRange: [-1, 1], outputRange: ["720deg", "-720deg"] }) },
        { scale: Animated.multiply(gone.interpolate({ inputRange: [0, 1], outputRange: [1, 0.2] }), from01(held, 1, 1.1)) },
      ],
    }),
    [x, y, gone, bob, held, tumble],
  );

  return { x, y, lean, held, gone, aims, tail, handlers, style, ...moves };
}
