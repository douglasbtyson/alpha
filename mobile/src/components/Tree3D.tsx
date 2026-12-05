import * as Haptics from "expo-haptics";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Image, PanResponder, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { GLASS, fanOf, glassLook, panePose, withAlpha, type PanePose } from "../lib/glass";
import { swayAt } from "../lib/sway";
import { useColors } from "../lib/theme";
import { PARENTS, RING, STEER, angleDiff, cardWidth, edgePoint, frontSpin, parentShift, parentSpots, project, ringAngle, ringPoint, rotate, stageLayout, steerFor, type Vec3 } from "../lib/tree3d";

export interface Branch3D {
  id: string;
  title: string;
  badge?: string;
  icon: string;
  /** The color of the branch and its screen's edge. */
  color: string;
  /** Draw attention to this branch (the step a running audit is on). */
  glow?: boolean;
  /**
   * Shown on the card under its name instead of the badge: a few scores side by side, or a few short
   * lines, with an optional line in the branch's color above them (Insight: "Mixed · 55").
   */
  summary?: { kind: "scores" | "lines"; head?: string; items: { label: string; value?: string; color: string }[] };
  /** On a parent's list, gray words before the badge: when the audit ran, or why it's alike. */
  meta?: string;
}

export interface Head3D {
  /** In the circle: the score, or "…" while auditing. */
  value: string;
  color: string;
  soft: string;
  /** What was audited. */
  subject: string;
  /** A small line under the subject (while auditing: how long it has taken; once done: the verdict in words). */
  sub?: string;
  /** The small line's color, when it isn't gray (the verdict's color). */
  subColor?: string;
  thumbnail?: string;
  /** Tapping the picture opens what was audited, full size. */
  onOpenImage?(): void;
  /** Read out for the score, e.g. "Trust score 72, Mostly trustworthy". */
  label: string;
  /** An audit still running: the score pulses. */
  working?: boolean;
}

/**
 * A parent of the audit above its screen (Recent Audits, Similar Audits). Tap it and its audits
 * show as a list of screens under the audit, hanging from it.
 */
export interface Parent3D {
  id: string;
  title: string;
  color: string;
  /** Read out after the name, e.g. "Shows the latest audits under this one". */
  hint?: string;
  onPress(): void;
  /**
   * Its audits are the branches now, as a list under the audit, each hanging from it by an arm; its
   * arm to this audit is the way you just came: violet (at this audit) to blue (at it).
   */
  chosen?: boolean;
  /** Faded to 30%, with its arm: the other parent, while one is chosen. */
  dim?: boolean;
  /** The way you came here: its arm goes from violet (at the parent) to blue (at this audit). */
  trail?: boolean;
}

interface Props {
  head: Head3D;
  /** Shown above the subject's screen, joined to it by diagonal arms. */
  parents?: Parent3D[];
  branches: Branch3D[];
  selected: string | null;
  onSelect(id: string | null): void;
  reduceMotion: boolean;
  width: number;
  /** The open branch's details: shown on that branch's own screen, under its title, once it has turned to the front. */
  detail?: ReactNode;
  /**
   * Everything about the audit, on the subject's own screen under its title (a finished audit: its
   * briefing, with the full audit folded under it). Given at all (even null, while a parent's audits
   * show), there is no trunk or ring: the subject's screen is as wide as the phone allows and hangs
   * from its top edge.
   */
  inside?: ReactNode;
  /** Told when a drag starts turning the tree and when it ends, so the page doesn't scroll meanwhile. */
  onSteering?(steering: boolean): void;
  /** False: sideways drags don't turn the tree (a new audit's screen). It still sways. */
  steerable?: boolean;
  /** Tapping the subject's screen with no branch open (e.g. to go back from a parent's audits to this audit's own branches). */
  onHead?(): void;
  /**
   * Told how the tree is turned whenever it moves: `turn` is the ring's turn plus any drag and sway
   * (radians, positive brings the front rightward), `tip` how far it is tipped (radians, positive
   * brings the front down). The starry sky turns with it.
   */
  onTurn?(turn: number, tip: number): void;
}

const PAD_TOP = 14;
/** Room under the front screens. */
const BELOW = 18;
/** With everything on the subject's screen: its distance from the sides of the phone. */
const FLAT_X = 14;
const ROOT_D = 46;
/** Redraw the sway about 30 times a second: it moves a few points a second. */
const FRAME_MS = 33;
const DEG = Math.PI / 180;
/** A drag that goes this far sideways (points) before it goes as far up or down turns the tree; others scroll the page. */
const GRAB = 8;
/** How far past the limits a drag still counts, so letting go starts the turn back at once. */
const OVERDRAG = 2.2;
/** How quickly branches settle into place and grow out from the trunk (ms). */
const GROW_MS = 320;
/** Turning a branch to the front takes this long, plus this long for each radian it turns (ms). */
const TURN_MS = 220;
const TURN_MS_PER_RAD = 130;
/** Once an opening branch has turned this close to the front (radians), its screen starts to grow. */
const NEAR_FRONT = 0.06;
/**
 * How long an open screen takes to grow and to shrink back, and to fit its details when they change
 * (ms). It widens first, then grows down to fit its details; closing, it does the reverse.
 */
const OPEN_MS = 420;
const CLOSE_MS = 220;
const FIT_MS = 90;
/** An open screen's distance from the sides of the phone, and its corners. */
const OPEN_X = 12;
const OPEN_RADIUS = 18;
/** Screens behind an open screen fade to this share of their opacity, so its words stay easy to read. */
const BEHIND = 0.25;
/** Room under an open screen, for its thickness and for the little it moves when the tree is dragged. */
const OPEN_BELOW = 24;
/**
 * Choosing a parent (or going back): the branches there were fade out over this long (ms); a moment
 * later the new ones fade in where they belong, over this long. New branches that turn up within
 * SWAP_WINDOW of that fade in too, rather than growing out from the trunk.
 */
const SWAP_OUT_MS = 300;
const SWAP_IN_DELAY = 150;
const SWAP_IN_MS = 450;
const SWAP_WINDOW = 1200;
/** The other parent while one is chosen, and its arm; and how long a parent takes to fade or light up (ms). */
const DIM = 0.3;
const PARENT_MS = 300;

/**
 * A parent's audits, as a list of screens under the subject's screen (points): each screen's height,
 * the room between them and above the first; how much narrower than the subject's screen they are,
 * on the side the rail comes down; how far outside the subject's screen the rail runs; how far in from
 * the parent's outer corner the rail starts; and how far in front of the trunk they sit, so they
 * shift the other way from the parents when the tree turns.
 */
const LIST = { h: 54, gap: 10, top: 24, inset: 12, rail: 7, corner: 14, front: 40 };

/** A branch that has just been replaced (choosing a parent, or going back), fading out where it was. */
interface Ghost {
  b: Branch3D;
  /** Where it was around the ring (radians, with the ring's turn), and how far out (share of the ring's radius). */
  angle: number;
  rf: number;
  /** Its card's width before it is sized for its distance. */
  w: number;
  /** On a parent's list: its place in the list (-1 on the ring). */
  i: number;
  /** The parent whose list it was on, or null for the ring. */
  from: string | null;
  /** Its opacity, 1 down to 0. */
  o: number;
}

/** From a to b, t of the way (exactly b once there, so a still screen gets no updates). */
const lerp = (a: number, b: number, t: number) => (t >= 1 ? b : t <= 0 ? a : a + (b - a) * t);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2);
const cardSize = (scale: number) => Math.max(RING.minCardScale, Math.min(RING.maxCardScale, scale));

/** A branch's card is taller when it shows a few scores or flags under its name. */
const cardH = (b: Branch3D) => (b.summary?.items.length ? RING.tallCardH : RING.cardH);

/** The flat transforms that turn a screen in 3D (see lib/glass.ts). */
function turn(pose: PanePose) {
  return [{ skewY: `${pose.skewY.toFixed(3)}deg` }, { scaleX: pose.scaleX }, { scaleY: pose.scaleY }];
}

/** A straight line from a to b; with `gradient`, its color goes from the first (at a) to the second (at b). */
function Line({
  a,
  b,
  color,
  width,
  opacity = 1,
  gradient,
}: {
  a: { x: number; y: number };
  b: { x: number; y: number };
  color: string;
  width: number;
  opacity?: number;
  gradient?: [string, string];
}) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) return null;
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: (a.x + b.x) / 2 - len / 2,
        top: (a.y + b.y) / 2 - width / 2,
        width: len,
        height: width,
        borderRadius: width / 2,
        backgroundColor: gradient ? "transparent" : color,
        backgroundImage: gradient ? `linear-gradient(to right, ${gradient[0]}, ${gradient[1]})` : undefined,
        opacity,
        transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
      }}
    />
  );
}

/**
 * A screen's thickness: its outline stepping back behind it, the way its back faces, as the back
 * edges of clear glass show through it. The back face is faintly tinted.
 */
function Edge({
  left,
  top,
  width,
  height,
  radius,
  line,
  pose,
  color,
  back,
  opacity = 1,
  origin,
}: {
  left: number;
  top: number;
  width: number;
  height: number;
  radius: number;
  line: number;
  pose: PanePose;
  color: string;
  back: string;
  opacity?: number;
  origin?: string;
}) {
  return (
    <>
      {Array.from({ length: GLASS.slices }, (_, i) => {
        const f = (i + 1) / GLASS.slices;
        return (
          <View
            key={i}
            pointerEvents="none"
            style={{
              position: "absolute",
              left: left + pose.edgeX * f,
              top: top + pose.edgeY * f,
              width,
              height,
              borderRadius: radius,
              borderWidth: line,
              borderColor: color,
              backgroundColor: i === GLASS.slices - 1 ? back : "transparent",
              opacity,
              transform: turn(pose),
              transformOrigin: origin,
            }}
          />
        );
      })}
    </>
  );
}

/** The ring's turn: easing from `from` to `to` (radians) over `ms`, `t` of the way there (0–1). */
interface Spin {
  shown: number;
  from: number;
  to: number;
  t: number;
  ms: number;
  /** The turn that brings the chosen branch to the front. */
  target: number;
}

/**
 * The audit in 3D: what was audited on a glass screen at the top of a trunk, and every branch on a
 * glass screen of its own, spreading out in a ring at the same height underneath it. The screens
 * are see-through and have a little thickness, and they turn in 3D with the tree. On its own the
 * tree sways very slightly and slowly (never more than 5°). Drag it sideways to turn it and up or
 * down to tip it, within strict limits (it never spins round): the subject screen stays put at the
 * top, in the middle, and shortly after you let go the tree turns back to face you.
 *
 * Tap a branch and the ring turns to bring it to the front and center; then its screen grows
 * across the phone, with its details on that same screen, under its title. The open screen holds
 * still while the tree sways behind it, and turns a little when the tree is dragged. Tap its title
 * (or the subject) to close it. New branches grow out from the trunk.
 *
 * Tap a parent above the subject and the subject stays put while its branches fade out and the
 * parent's audits fade in below it as a list, the newest or most alike at the top, each on its own
 * screen with an arm to a rail that comes down from the parent; the other parent fades to 30%. Tap
 * one of them to open it (the caller does that), or the parent again (or the subject) to go back.
 *
 * A finished audit has no trunk or ring (`inside`): everything about it is on the subject's own
 * screen, under its title, and that screen hangs from its top edge below the parents.
 */
export function Tree3D({ head, parents = [], branches, selected, onSelect, reduceMotion, width, detail, inside, onSteering, steerable = true, onTurn, onHead }: Props) {
  const c = useColors();
  const [boxH, setBoxH] = useState(70);
  const [openH, setOpenH] = useState(0);
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  const n = branches.length;
  // Everything on the subject's own screen: no trunk and no ring.
  const flat = inside !== undefined;
  // The parent whose audits are the branches, shown as a list under the subject (null: this audit's
  // own branches, in a ring). The ring keeps its shape meanwhile, so the audit's own branches fade out
  // and back in where they were.
  const hang = parents.find((pa) => pa.chosen)?.id ?? null;
  const ringShape = useRef({ n, tallest: RING.cardH });
  if (!hang) ringShape.current = { n, tallest: Math.max(RING.cardH, ...branches.map(cardH)) };
  const cardW = cardWidth(ringShape.current.n);
  const tallest = ringShape.current.tallest;
  // The parents, when there are any, sit above the subject's screen, with room under them for the arms.
  const padTop = PAD_TOP + (parents.length ? PARENTS.h + PARENTS.arm : 0);
  const layout = stageLayout(width, boxH, padTop, BELOW, cardW, tallest);
  const { radius: R, trunk: L } = layout;

  // Each branch eases to its place around the ring, and grows out from the trunk when it first appears
  // (or, just after a parent is chosen or you go back, fades in where it belongs: `o`, after `wait` ms).
  const anim = useRef(new Map<string, { a: number; r: number; o: number; wait: number }>());
  const targets = useRef<{ id: string; a: number }[]>([]);
  targets.current = branches.map((b, i) => ({ id: b.id, a: ringAngle(i, n) }));
  const radiusRef = useRef(R);
  radiusRef.current = R;
  const clock = useRef({ t: 0, last: 0, drawn: 0 });
  const frame = useRef<number | null>(null);
  const focused = useRef(true);
  const motion = useRef(!reduceMotion);
  motion.current = !reduceMotion;

  // Opening a branch turns the whole ring, as one, to bring that branch to the front and center.
  // The ring stays turned after it closes.
  const selIndex = selected ? branches.findIndex((b) => b.id === selected) : -1;
  const spin = useRef<Spin | null>(null);
  if (!spin.current) {
    const start = selIndex >= 0 ? frontSpin(selIndex, n) : 0;
    spin.current = { shown: start, from: start, to: start, t: 1, ms: TURN_MS, target: start };
  }
  if (selIndex >= 0) spin.current.target = frontSpin(selIndex, n);
  // Which branch's screen is open (or opening, or closing), and how far open it is (0–1).
  const open = useRef<{ id: string | null; t: number }>({ id: null, t: 0 });

  // When the chosen parent changes, the branches there were fade out where they are, the ring turns
  // back to face you, and the new branches fade in. `hangAt` is how far the trunk has faded away (1: gone).
  const hangWant = useRef(hang);
  hangWant.current = hang;
  const hangAt = useRef(hang ? 1 : 0);
  const ghosts = useRef<Ghost[]>([]);
  const swapAt = useRef(-Infinity);
  const lastPlaced = useRef<Ghost[]>([]);
  const hangSeen = useRef(hang);
  if (hangSeen.current !== hang) {
    const from = hangSeen.current;
    hangSeen.current = hang;
    ghosts.current = lastPlaced.current.map((g) => ({ ...g, from }));
    swapAt.current = clock.current.t;
    anim.current.clear();
    open.current = { id: null, t: 0 };
    // The ring turns back to face you (the old branches stay where they were as they fade).
    spin.current.target = selIndex >= 0 ? frontSpin(selIndex, n) : 0;
  }
  // Each parent's opacity (the other one fades to 30% while one is chosen) and how lit up it is (chosen: 1).
  const parentAnim = useRef(new Map<string, { o: number; on: number }>());
  const parentGoals = useRef<{ id: string; o: number; on: number }[]>([]);
  parentGoals.current = parents.map((pa) => ({ id: pa.id, o: pa.dim ? DIM : 1, on: pa.chosen ? 1 : 0 }));
  for (const g of parentGoals.current) if (!parentAnim.current.has(g.id)) parentAnim.current.set(g.id, { o: g.o, on: g.on });
  const want = useRef(selected);
  want.current = selected;
  // How tall the open screen is: it follows its details when they get longer or shorter.
  const goalH = useRef(openH);
  goalH.current = openH;
  const fit = useRef(openH);

  // Dragging: how far the tree has been turned and tipped by hand, in degrees before the limits.
  const steer = useRef({ yaw: 0, pitch: 0 });
  const grab = useRef<{ yaw: number; pitch: number; dx: number; dy: number } | null>(null);
  const letGo = useRef(0);
  const dragged = useRef(false);
  const steering = useRef(onSteering);
  steering.current = onSteering;
  const canSteer = useRef(steerable);
  canSteer.current = steerable;


  const settle = useCallback((dt: number) => {
    const still = !motion.current;
    const kGrow = still ? 1 : 1 - Math.exp(-dt / GROW_MS);
    const r0 = radiusRef.current;
    let moving = false;
    const seen = new Set<string>();
    for (const t of targets.current) {
      seen.add(t.id);
      let s = anim.current.get(t.id);
      if (!s) {
        // A parent's audits (and this audit's own branches, just after going back) fade in where they belong.
        const fadeIn = !still && (hangWant.current !== null || clock.current.t - swapAt.current < SWAP_WINDOW);
        s = fadeIn ? { a: t.a, r: r0, o: 0, wait: SWAP_IN_DELAY } : { a: t.a, r: still ? r0 : 0, o: 1, wait: 0 };
        anim.current.set(t.id, s);
      }
      if (s.o < 1) {
        if (still) s.o = 1;
        else if (s.wait > 0) s.wait -= dt;
        else s.o = Math.min(1, s.o + dt / SWAP_IN_MS);
        moving = true;
      }
      const da = angleDiff(s.a, t.a);
      const dr = r0 - s.r;
      if (Math.abs(da) > 1e-3 || Math.abs(dr) > 0.3) {
        s.a += da * kGrow;
        s.r += dr * kGrow;
        moving = true;
      } else {
        s.a = t.a;
        s.r = r0;
      }
    }
    for (const id of [...anim.current.keys()]) if (!seen.has(id)) anim.current.delete(id);

    // The ring turns as one, the shortest way round, easing in and out.
    const sp = spin.current!;
    if (Math.abs(angleDiff(sp.to, sp.target)) > 1e-4) {
      sp.from = sp.shown;
      sp.to = sp.shown + angleDiff(sp.shown, sp.target);
      sp.t = 0;
      sp.ms = TURN_MS + TURN_MS_PER_RAD * Math.abs(sp.to - sp.from);
    }
    if (sp.t < 1) {
      sp.t = still ? 1 : Math.min(1, sp.t + dt / sp.ms);
      sp.shown = lerp(sp.from, sp.to, easeInOut(sp.t));
      moving = true;
    }

    // A screen that is no longer wanted shrinks back first; then the chosen branch's screen grows,
    // once the ring has brought it to the front.
    const o = open.current;
    const chosen = want.current;
    if (o.id !== chosen) {
      if (o.t > 0) {
        o.t = still ? 0 : Math.max(0, o.t - dt / CLOSE_MS);
        moving = true;
      }
      if (o.t <= 0) o.id = chosen;
    }
    if (o.id && o.id === chosen && o.t < 1) {
      const s = anim.current.get(o.id);
      if (s && Math.abs(angleDiff(s.a + sp.shown, 0)) < NEAR_FRONT) o.t = still ? 1 : Math.min(1, o.t + dt / OPEN_MS);
      moving = true;
    }

    // Choosing a parent: the branches there were fade out, the trunk fades away (or back), and the
    // parents fade and light up.
    if (ghosts.current.length) {
      for (const g of ghosts.current) g.o = still ? 0 : g.o - dt / SWAP_OUT_MS;
      ghosts.current = ghosts.current.filter((g) => g.o > 0);
      moving = true;
    }
    const goal = hangWant.current ? 1 : 0;
    if (hangAt.current !== goal) {
      const d = still ? 1 : dt / SWAP_IN_MS;
      hangAt.current = goal ? Math.min(1, hangAt.current + d) : Math.max(0, hangAt.current - d);
      moving = true;
    }
    for (const g of parentGoals.current) {
      const pa = parentAnim.current.get(g.id);
      if (!pa || (pa.o === g.o && pa.on === g.on)) continue;
      const d = still ? 1 : dt / PARENT_MS;
      pa.o = g.o > pa.o ? Math.min(g.o, pa.o + d) : Math.max(g.o, pa.o - d);
      pa.on = g.on > pa.on ? Math.min(g.on, pa.on + d) : Math.max(g.on, pa.on - d);
      moving = true;
    }

    // The open screen fits its details: straight away while it opens, smoothly when they change after.
    const fitTo = goalH.current;
    if (Math.abs(fitTo - fit.current) > 0.5) {
      fit.current = still || o.t < 1 ? fitTo : fit.current + (fitTo - fit.current) * (1 - Math.exp(-dt / FIT_MS));
      moving = true;
    } else fit.current = fitTo;
    return moving;
  }, []);

  /** After a drag, holds the tree still for a moment, then eases it back to face you. */
  const turnBack = useCallback((dt: number): "idle" | "holding" | "turning" => {
    const r = steer.current;
    if (grab.current) return "holding";
    if (!r.yaw && !r.pitch) return "idle";
    if (clock.current.t - letGo.current < STEER.holdMs) return "holding";
    const k = motion.current ? Math.exp(-dt / STEER.returnMs) : 0;
    r.yaw *= k;
    r.pitch *= k;
    if (Math.abs(r.yaw) < 0.05 && Math.abs(r.pitch) < 0.05) {
      r.yaw = 0;
      r.pitch = 0;
    }
    return "turning";
  }, []);

  const step = useCallback(
    (t: number) => {
      const s = clock.current;
      const dt = s.last ? Math.min(64, t - s.last) : 16;
      s.last = t;
      s.t += dt;
      const moving = settle(dt);
      const back = turnBack(dt);
      const byHand = dragged.current;
      dragged.current = false;
      if (moving || byHand || back === "turning" || (motion.current && t - s.drawn >= FRAME_MS)) {
        s.drawn = t;
        redraw();
      }
      if (focused.current && (motion.current || moving || back !== "idle")) frame.current = requestAnimationFrame(step);
      else {
        frame.current = null;
        s.last = 0;
      }
    },
    [settle, turnBack],
  );

  const kick = useCallback(() => {
    if (frame.current === null) frame.current = requestAnimationFrame(step);
  }, [step]);
  const kickRef = useRef(kick);
  kickRef.current = kick;

  const [pan] = useState(() => {
    const release = () => {
      if (!grab.current) return;
      grab.current = null;
      letGo.current = clock.current.t;
      steering.current?.(false);
      kickRef.current();
    };
    const most = (limit: number) => limit * OVERDRAG;
    return PanResponder.create({
      // A drag that starts out sideways turns the tree (and tips it as you go up or down); one that
      // starts out up or down scrolls the page as usual. Taps still go to the screens.
      onMoveShouldSetPanResponder: (_e, g) => canSteer.current && Math.abs(g.dx) > GRAB && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderGrant: (_e, g) => {
        grab.current = { ...steer.current, dx: g.dx, dy: g.dy };
        steering.current?.(true);
        kickRef.current();
      },
      onPanResponderMove: (_e, g) => {
        const from = grab.current;
        if (!from) return;
        const yaw = from.yaw + (g.dx - from.dx) * STEER.yawPerPoint;
        const pitch = from.pitch + (g.dy - from.dy) * STEER.pitchPerPoint;
        steer.current = {
          yaw: Math.max(-most(STEER.yaw), Math.min(most(STEER.yaw), yaw)),
          pitch: Math.max(-most(STEER.pitchDown), Math.min(most(STEER.pitchUp), pitch)),
        };
        dragged.current = true;
        kickRef.current();
      },
      onPanResponderRelease: release,
      onPanResponderTerminate: release,
      // Keep turning the tree even if the page would like to scroll.
      onPanResponderTerminationRequest: () => false,
    });
  });

  const ids = branches.map((b) => b.id).join("|");
  const looks = parents.map((pa) => `${pa.id}:${pa.dim ? 1 : 0}${pa.chosen ? 1 : 0}`).join("|");
  useEffect(() => {
    kick();
  }, [kick, ids, R, reduceMotion, selected, openH, looks]);
  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
      if (grab.current) steering.current?.(false);
    },
    [],
  );
  // Only sway while the tree is on screen.
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      kick();
      return () => {
        focused.current = false;
      };
    }, [kick]),
  );

  const choose = useCallback(
    (id: string | null) => {
      if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
      onSelect(id);
    },
    [onSelect],
  );

  // The open screen keeps showing its own details while it shrinks back, even once another branch is chosen.
  const shown = useRef<{ id: string; node: ReactNode } | null>(null);
  if (selected && detail && open.current.id === selected) shown.current = { id: selected, node: detail };

  // ---- Place the scene for this frame ----
  const sway = reduceMotion ? { yaw: 0, pitch: 0 } : swayAt(clock.current.t / 1000);
  const hand = steerFor(steer.current);
  const yawDeg = sway.yaw + hand.yaw;
  const pitchDeg = sway.pitch + hand.pitch;
  const yaw = yawDeg * DEG;
  const pitch = RING.pitch + pitchDeg * DEG;
  const { view } = layout;
  const seenAt = (p: Vec3) => project(rotate(p, yaw, pitch, L), view);
  // The subject screen stays put at the top, in the middle: the rest of the tree moves under it.
  const lift = layout.rootY - seenAt({ x: 0, y: 0, z: 0 }).y;
  const at = (p: Vec3) => {
    const q = seenAt(p);
    return { ...q, y: q.y + lift };
  };
  // Screen sizes come from the tree at rest, so text doesn't change size as it sways or is dragged.
  const rest = (p: Vec3) => project(rotate(p, 0, RING.pitch, L), view);
  const root = at({ x: 0, y: 0, z: 0 });
  const hub = at({ x: 0, y: L, z: 0 });
  const front = at(ringPoint(0, R, L));
  const back = at(ringPoint(Math.PI, R, L));
  // Screens turn and tip with the tree (a share of it, so they stay easy to read) and lean back a little.
  const screenYaw = GLASS.follow * yawDeg;
  const screenPitch = GLASS.follow * pitchDeg - GLASS.leanBack;
  const boxW = flat ? width - 2 * FLAT_X : Math.min(width - 40, 340);

  // Every branch's screen, where it is around the ring now.
  const turned = spin.current.shown;
  // The starry sky turns with the tree (after each frame is drawn).
  const tellTurn = useRef(onTurn);
  tellTurn.current = onTurn;
  const turnNow = turned + yaw;
  const tipNow = pitchDeg * DEG;
  useEffect(() => {
    tellTurn.current?.(turnNow, tipNow);
  }, [turnNow, tipNow]);
  // Just after choosing a parent or going back, new branches fade in where they belong.
  const fresh = hang !== null || clock.current.t - swapAt.current < SWAP_WINDOW;
  const animOf = (b: Branch3D) => anim.current.get(b.id) ?? { a: targets.current.find((t) => t.id === b.id)?.a ?? 0, r: reduceMotion || fresh ? R : 0, o: reduceMotion || !fresh ? 1 : 0, wait: 0 };
  const placed = (hang ? [] : branches).map((b) => {
    const s = animOf(b);
    const angle = s.a + turned;
    const world = ringPoint(angle, s.r, L);
    const r = rest(world);
    const k = cardSize(r.scale) * Math.max(0.35, s.r / R);
    return { b, angle, rf: s.r / R, fade: s.o, p: at(world), near: r.depth, k, w: cardW * k, h: cardH(b) * k, pose: panePose(screenYaw + fanOf(angle), screenPitch, GLASS.depth * k) };
  });
  // A parent's audits, in order: the newest (or most alike) at the top.
  const listed = (hang ? branches : []).map((b, i) => ({ b, i, fade: animOf(b).o }));
  // Kept for the next frame: if a parent is chosen (or you go back) meanwhile, these fade out where they are.
  lastPlaced.current = hang
    ? listed.map((q) => ({ b: q.b, angle: 0, rf: 1, w: 0, i: q.i, from: hang, o: q.fade }))
    : placed.map((q) => ({ b: q.b, angle: q.angle, rf: q.rf, w: cardW, i: -1, from: null, o: q.fade }));

  // ---- The parents ----
  // Above the subject's screen, each on a diagonal arm from the middle of its top edge. They turn and
  // lean like the subject's screen, face a little outward, and sit a little behind it.
  const subjectYaw = GLASS.subjectFollow * yawDeg;
  const subjectPitch = GLASS.subjectFollow * pitchDeg - GLASS.leanBack;
  const subjectPose = panePose(subjectYaw, subjectPitch);
  // The arms meet the middle of its top edge (a full screen hangs from it; otherwise it stands on the trunk).
  const crown = { x: root.x, y: flat ? layout.rootY - boxH : layout.rootY - boxH * subjectPose.scaleY };
  const spots = parentSpots(width, parents.length);
  const parentAt = new Map<string, { x: number; bottom: number; w: number; pose: PanePose; end: { x: number; y: number } }>();
  parents.forEach((pa, i) => {
    const spot = spots[i]!;
    const side = Math.sign(spot.x - root.x);
    const x = parentShift(spot.x, root.x, GLASS.subjectFollow * yaw);
    const bottom = PAD_TOP + PARENTS.h;
    const pose = panePose(subjectYaw + side * GLASS.fan * 0.5, subjectPitch, GLASS.depth * 0.6);
    // The arms meet the parent's bottom edge a little in from its middle, toward the trunk.
    const off = (root.x - x) * PARENTS.attach * pose.scaleX;
    parentAt.set(pa.id, { x, bottom, w: spot.w, pose, end: { x: x + off, y: bottom + off * Math.tan(pose.skewY * DEG) } });
  });
  // The trunk and the ring fade away while a parent's audits show (and there are none with everything on the subject's screen).
  const trunkO = flat ? 0 : 1 - hangAt.current;

  // ---- A parent's audits, as a list ----
  // Under the subject's screen and nearly as wide, each on a glass screen of its own that turns and
  // leans like it and sits a little in front of the trunk, so the list shifts the other way from the
  // parents when the tree turns. A rail comes down from the parent's outer corner, past the side of
  // the subject's screen and down beside the list, with an arm from it to each screen.
  const listYaw = GLASS.subjectFollow * yaw;
  const shiftList = (x: number) => root.x + (x - root.x) * Math.cos(listYaw) + LIST.front * Math.sin(listYaw);
  const listPose = panePose(subjectYaw, subjectPitch, GLASS.depth * 0.8);
  const listW = boxW - LIST.inset;
  const sideOf = (pid: string) => ((parentAt.get(pid)?.x ?? root.x) < root.x ? -1 : 1);
  const rowY = (i: number) => layout.rootY + LIST.top + i * (LIST.h + LIST.gap) + LIST.h / 2;
  const listSpot = (i: number, pid: string) => {
    const side = sideOf(pid);
    return {
      p: { x: shiftList(root.x - (side * LIST.inset) / 2), y: rowY(i), scale: 1, depth: 0.6 + i * 0.001 },
      k: 1,
      w: listW,
      h: LIST.h,
      pose: listPose,
    };
  };
  const railOf = (pid: string) => {
    const g = parentAt.get(pid)!;
    const side = sideOf(pid);
    const off = side * (g.w / 2 - LIST.corner) * g.pose.scaleX;
    const x = shiftList(root.x + side * (boxW / 2 + LIST.rail));
    return { side, x, start: { x: g.x + off, y: g.bottom + off * Math.tan(g.pose.skewY * DEG) }, bend: { x, y: layout.rootY + LIST.top / 2 } };
  };
  const listBottom = (count: number) => layout.rootY + LIST.top + count * (LIST.h + LIST.gap) - LIST.gap + BELOW;

  // The open branch's screen grows from its place at the front of the ring into a screen across the
  // phone. Open, it holds still while the tree sways, and only turns a little when it is dragged.
  const o = open.current;
  const opening = o.id && o.t > 0 ? (placed.find((q) => q.b.id === o.id) ?? null) : null;
  let sheet: { left: number; top: number; w: number; h: number; corner: number; pose: PanePose; e: number; t: number } | null = null;
  // The stage holds the ring (or the list), and whatever is still fading out.
  let stageH = hang ? listBottom(listed.length) : flat ? layout.rootY + BELOW : layout.height;
  for (const g of ghosts.current) stageH = Math.max(stageH, g.from ? listBottom(g.i + 1) : layout.height);
  if (opening) {
    const e = easeInOut(clamp01(o.t / 0.55));
    const eDown = easeInOut(clamp01((o.t - 0.25) / 0.75));
    const home = rest(ringPoint(0, R, L));
    const homeH = cardH(opening.b) * cardSize(home.scale);
    const top = lerp(opening.p.y - opening.h / 2, home.y - homeH / 2, e);
    const h = lerp(opening.h, Math.max(homeH, fit.current), eDown);
    sheet = {
      e,
      t: o.t,
      left: lerp(opening.p.x - opening.w / 2, OPEN_X, e),
      top,
      w: lerp(opening.w, width - 2 * OPEN_X, e),
      h,
      corner: lerp(12 * opening.k, OPEN_RADIUS, e),
      pose: panePose(
        lerp(screenYaw + fanOf(opening.angle), GLASS.subjectFollow * hand.yaw, e),
        lerp(screenPitch, GLASS.subjectFollow * hand.pitch - GLASS.leanBack, e),
        lerp(GLASS.depth * opening.k, GLASS.depth, e),
      ),
    };
    stageH = Math.max(stageH, top + h * Math.cos(GLASS.leanBack * DEG) + OPEN_BELOW);
  }
  // Where the open screen covers the stage, as seen (it turns about the middle of its top edge).
  const cover = sheet
    ? {
        l: sheet.left + (sheet.w * (1 - sheet.pose.scaleX)) / 2,
        r: sheet.left + (sheet.w * (1 + sheet.pose.scaleX)) / 2,
        t: sheet.top,
        b: sheet.top + sheet.h * sheet.pose.scaleY,
      }
    : null;

  const layers: { depth: number; node: ReactNode }[] = [];
  // The ring the branches sit on.
  const rx = R * hub.scale;
  const ry = Math.max(1, (front.y - back.y) / 2);
  if (trunkO > 0.01)
  layers.push({
    depth: -1,
    node: (
      <View
        key="ring"
        pointerEvents="none"
        style={[
          styles.ring,
          { left: hub.x - rx, top: (front.y + back.y) / 2 - rx, width: rx * 2, height: rx * 2, borderRadius: rx, borderColor: c.border, opacity: trunkO, transform: [{ scaleY: ry / rx }] },
        ]}
      />
    ),
  });
  if (trunkO > 0.01) {
    layers.push({ depth: 0.5, node: <Line key="trunk" a={root} b={hub} color={c.borderStrong} width={4} opacity={trunkO} /> });
    layers.push({
      depth: 0.5,
      node: <View key="hub" pointerEvents="none" style={[styles.hub, { left: hub.x - 6, top: hub.y - 6, backgroundColor: c.borderStrong, opacity: trunkO }]} />,
    });
  }

  /**
   * A branch's screen, and the line it hangs from: to the hub, on the ring; or on a parent's list,
   * an arm from the rail (`list`, in the parent's color).
   */
  const pushCard = (
    key: string,
    q: { b: Branch3D; p: { x: number; y: number; depth: number }; k: number; w: number; h: number; pose: PanePose },
    o: number,
    lineO: number,
    from: { x: number; y: number },
    isSel: boolean,
    onPress?: () => void,
    list?: { color: string },
  ) => {
    const { b, p, k, w: cw, h: ch, pose } = q;
    const radius = (list ? 14 : 12) * k;
    const look = glassLook(b.color, c.glass, isSel || b.glow ? "strong" : "normal");
    // The line stops where it meets the screen, so it doesn't show through the glass.
    const joint = edgePoint(from, p, cw * pose.scaleX, ch * pose.scaleY);
    layers.push({ depth: p.depth - 0.0002, node: <Line key={`${key}spoke`} a={from} b={joint} color={list?.color ?? b.color} width={(list ? 2.2 : 2.6) * k} opacity={lineO} /> });
    layers.push({
      depth: p.depth - 0.00015,
      node: (
        <View
          key={`${key}joint`}
          pointerEvents="none"
          style={[styles.joint, { left: joint.x - 3.5 * k, top: joint.y - 3.5 * k, width: 7 * k, height: 7 * k, borderRadius: 3.5 * k, backgroundColor: b.color, opacity: isSel ? lineO : o }]}
        />
      ),
    });
    layers.push({
      depth: p.depth - 0.0001,
      node: <Edge key={`${key}edge`} left={p.x - cw / 2} top={p.y - ch / 2} width={cw} height={ch} radius={radius} line={1.5 * k} pose={pose} color={look.edge} back={look.back} opacity={o} />,
    });
    layers.push({
      depth: p.depth,
      node: (
        <Pressable
          key={`${key}card`}
          onPress={onPress}
          disabled={!onPress}
          pointerEvents={onPress ? "auto" : "none"}
          accessibilityElementsHidden={!onPress}
          importantForAccessibility={onPress ? "auto" : "no-hide-descendants"}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={spoken(b)}
          accessibilityState={{ expanded: isSel }}
          accessibilityHint={list ? "Opens this audit" : isSel ? "Hides the details" : "Turns it to the front and shows its details"}
          style={[
            styles.card,
            {
              left: p.x - cw / 2,
              top: p.y - ch / 2,
              width: cw,
              height: ch,
              borderRadius: radius,
              paddingHorizontal: (list ? 12 : 7) * k,
              paddingVertical: b.summary ? 5 * k : 0,
              borderColor: look.border,
              borderWidth: isSel || b.glow ? 2.5 : 1.5,
              backgroundColor: look.fill,
              backgroundImage: look.sheen,
              boxShadow: look.shadow,
              opacity: o,
              transform: turn(pose),
            },
          ]}
        >
          {list ? <ListText branch={b} /> : <CardText branch={b} k={k} />}
        </Pressable>
      ),
    });
  };

  for (const q of placed) {
    const { b, p, k, w: cw, h: ch } = q;
    const isSel = selected === b.id;

    if (q === opening && sheet && cover) {
      // The branch fades away as its screen opens: no line joins the open screen to the tree.
      const fade = 1 - sheet.e;
      if (fade > 0.02) {
        const joint = edgePoint(hub, { x: (cover.l + cover.r) / 2, y: (cover.t + cover.b) / 2 }, cover.r - cover.l, cover.b - cover.t);
        layers.push({ depth: p.depth - 0.0002, node: <Line key={`b-${b.id}-spoke`} a={hub} b={joint} color={b.color} width={2.6 * k} opacity={fade} /> });
        layers.push({
          depth: p.depth - 0.00015,
          node: (
            <View
              key={`b-${b.id}-joint`}
              pointerEvents="none"
              style={[styles.joint, { left: joint.x - 3.5 * k, top: joint.y - 3.5 * k, width: 7 * k, height: 7 * k, borderRadius: 3.5 * k, backgroundColor: b.color, opacity: fade }]}
            />
          ),
        });
      }
      continue;
    }

    // Screens behind the open screen fade, so its words stay easy to read.
    let behind = 0;
    if (sheet && cover) {
      const across = clamp01((Math.min(p.x + cw / 2, cover.r) - Math.max(p.x - cw / 2, cover.l)) / cw);
      const down = clamp01((Math.min(p.y + ch / 2, cover.b) - Math.max(p.y - ch / 2, cover.t)) / ch);
      behind = across * down * sheet.e;
    }
    const o = (isSel ? 1 : selected ? 0.55 : 0.72 + 0.28 * q.near) * (1 - (1 - BEHIND) * behind) * q.fade;
    pushCard(`b-${b.id}-`, q, o, isSel ? q.fade : 0.85 * o, hub, isSel, () => choose(isSel ? null : b.id));
  }

  // A parent's audits: each screen in the list, with its arm to the rail, and the rail itself, from
  // the parent's outer corner down to the last screen. Those fading out keep their own rail.
  const colorOf = (pid: string) => parents.find((pa) => pa.id === pid)?.color ?? c.borderStrong;
  const rails = new Map<string, { last: number; o: number }>();
  const pushRow = (key: string, b: Branch3D, i: number, pid: string, o: number, onPress?: () => void) => {
    const rail = railOf(pid);
    const q = { b, ...listSpot(i, pid) };
    pushCard(key, q, o, 0.8 * o, { x: rail.x, y: q.p.y }, false, onPress, { color: colorOf(pid) });
    const r = rails.get(pid) ?? { last: 0, o: 0 };
    rails.set(pid, { last: Math.max(r.last, q.p.y), o: Math.max(r.o, o) });
  };
  if (hang) for (const q of listed) pushRow(`l-${q.b.id}-`, q.b, q.i, hang, q.fade, () => choose(q.b.id));

  // The branches there were before a parent was chosen (or before going back), fading out where they were.
  for (const g of ghosts.current) {
    if (g.from) {
      if (parentAt.has(g.from)) pushRow(`gl-${g.from}-${g.b.id}-`, g.b, g.i, g.from, g.o);
      continue;
    }
    const world = ringPoint(g.angle, g.rf * R, L);
    const r = rest(world);
    const k = cardSize(r.scale) * Math.max(0.35, g.rf);
    const q = { b: g.b, p: at(world), k, w: g.w * k, h: cardH(g.b) * k, pose: panePose(screenYaw + fanOf(g.angle), screenPitch, GLASS.depth * k) };
    const o = (0.72 + 0.28 * r.depth) * g.o;
    pushCard(`g-${g.b.id}-`, q, o, 0.85 * o, hub, false);
  }
  for (const [pid, r] of rails) {
    const rail = railOf(pid);
    const color = colorOf(pid);
    const o = 0.8 * r.o;
    layers.push({ depth: 0.55, node: <Line key={`rail-${pid}-top`} a={rail.start} b={rail.bend} color={color} width={2.6} opacity={o} /> });
    layers.push({ depth: 0.55, node: <Line key={`rail-${pid}`} a={rail.bend} b={{ x: rail.x, y: r.last }} color={color} width={2.6} opacity={o} /> });
    layers.push({
      depth: 0.55,
      node: <View key={`rail-${pid}-bend`} pointerEvents="none" style={[styles.joint, { left: rail.bend.x - 1.3, top: rail.bend.y - 1.3, width: 2.6, height: 2.6, borderRadius: 1.3, backgroundColor: color, opacity: o }]} />,
    });
    layers.push({
      depth: 0.55,
      node: <View key={`rail-${pid}-start`} pointerEvents="none" style={[styles.joint, { left: rail.start.x - 4, top: rail.start.y - 4, width: 8, height: 8, borderRadius: 4, backgroundColor: color, opacity: r.o }]} />,
    });
  }

  layers.sort((p, q) => p.depth - q.depth);

  let sheetNode: ReactNode = null;
  if (opening && sheet) {
    const { b, k, w: cw, h: ch } = opening;
    const { left, top, w, h, corner, pose, e, t } = sheet;
    const look = glassLook(b.color, c.glass, "strong");
    // The card's title fades out as the screen widens, and the details fade in as it grows down.
    const closedFade = 1 - clamp01(t / 0.3);
    const openFade = clamp01((t - 0.5) / 0.4);
    const content = shown.current?.id === b.id ? shown.current.node : null;
    const origin = "50% 0%";
    sheetNode = (
      <>
        <Edge left={left} top={top} width={w} height={h} radius={corner} line={1.5} pose={pose} color={look.edge} back={look.back} origin={origin} />
        <View
          style={[
            styles.sheet,
            { left, top, width: w, height: h, borderRadius: corner, backgroundColor: look.fill, backgroundImage: look.sheen, boxShadow: look.shadow, transform: turn(pose), transformOrigin: origin },
          ]}
        >
          <View style={[styles.clip, { borderRadius: corner }]}>
            {/* Smoked glass behind the words, so a screen full of text stays easy to read. */}
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(c.glass.tint, 0.55), opacity: e }]} />
            {closedFade > 0 ? (
              <Pressable
                onPress={() => choose(null)}
                accessibilityRole="button"
                accessibilityLabel={spoken(b)}
                accessibilityState={{ expanded: true }}
                accessibilityHint="Hides the details"
                style={[styles.closedCard, { width: cw, height: ch, paddingHorizontal: 7 * k + 2.5, paddingVertical: b.summary ? 5 * k : 0, opacity: closedFade }]}
              >
                <CardText branch={b} k={k} />
              </Pressable>
            ) : null}
            <View
              pointerEvents={openFade < 0.99 ? "none" : "box-none"}
              style={[styles.details, { width: width - 2 * OPEN_X, opacity: openFade }]}
              onLayout={(ev) => {
                const next = Math.ceil(ev.nativeEvent.layout.height);
                if (Math.abs(next - openH) > 1) setOpenH(next);
              }}
            >
              {content}
            </View>
          </View>
          {/* The edge is drawn over the details, so their own padding alone sets where they sit. */}
          <View pointerEvents="none" style={[styles.sheetBorder, { borderRadius: corner, borderColor: look.border, borderWidth: lerp(2.5, 2, e) }]} />
        </View>
      </>
    );
  }

  // The parents, on their arms. The chosen one lights up, and its arm is the way you just came:
  // violet at this audit, blue at the parent; the other one and its arm fade to 30%. On an audit you
  // came to from a parent, that parent's arm goes the other way: violet at the parent, blue here.
  const armNodes: ReactNode[] = [];
  const parentNodes: ReactNode[] = [];
  if (parents.length) {
    let crownO = 0;
    let crownColor = c.borderStrong;
    for (const pa of parents) {
      const g = parentAt.get(pa.id)!;
      const { o, on } = parentAnim.current.get(pa.id) ?? { o: pa.dim ? DIM : 1, on: pa.chosen ? 1 : 0 };
      if (on < 1)
        armNodes.push(
          <Line key={`arm-${pa.id}`} a={crown} b={g.end} color={c.borderStrong} width={4} opacity={o * (1 - on)} gradient={pa.trail ? [c.hue.blue, c.hue.violet] : undefined} />,
        );
      if (on > 0) armNodes.push(<Line key={`path-${pa.id}`} a={crown} b={g.end} color={c.hue.blue} width={4} opacity={o * on} gradient={[c.hue.violet, c.hue.blue]} />);
      armNodes.push(
        <View
          key={`armjoint-${pa.id}`}
          pointerEvents="none"
          style={[styles.joint, { left: g.end.x - 4, top: g.end.y - 4, width: 8, height: 8, borderRadius: 4, backgroundColor: on > 0.5 ? c.hue.blue : pa.trail ? c.hue.violet : c.borderStrong, opacity: o }]}
        />,
      );
      parentNodes.push(<ParentBox key={`parent-${pa.id}`} parent={pa} x={g.x} bottom={g.bottom} width={g.w} height={PARENTS.h} pose={g.pose} opacity={o} on={on} />);
      crownO = Math.max(crownO, o);
      if (on > 0.5) crownColor = c.hue.violet;
      else if (pa.trail && crownColor === c.borderStrong) crownColor = c.hue.blue;
    }
    armNodes.push(<View key="crown" pointerEvents="none" style={[styles.hub, { left: crown.x - 6, top: crown.y - 6, backgroundColor: crownColor, opacity: crownO }]} />);
  }

  return (
    <View style={[styles.stage, { height: Math.ceil(stageH) }]} {...pan.panHandlers}>
      {layers.map((l) => l.node)}
      {armNodes}
      {parentNodes}
      {sheetNode}
      <SubjectBox
        head={head}
        x={root.x}
        bottom={layout.rootY}
        width={boxW}
        pose={subjectPose}
        hangs={flat}
        inside={inside}
        insideOpacity={1 - hangAt.current}
        reduceMotion={reduceMotion}
        onHeight={setBoxH}
        onPress={() => {
          if (selected || !onHead) return choose(null);
          if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
          onHead();
        }}
      />
    </View>
  );
}

/** What VoiceOver reads for a branch: its name, then its scores or flags (or its badge). */
function spoken(b: Branch3D): string {
  const items = b.summary?.items.map((x) => (x.value ? `${x.label} ${x.value}` : x.label)) ?? [];
  const more = b.summary?.head || items.length ? [b.summary?.head, ...items].filter(Boolean).join(", ") : b.badge;
  return `${b.title}${more ? `, ${more}` : ""}`;
}

/** A branch's name on its screen, and under it its badge, or a few scores or flags. */
function CardText({ branch: b, k }: { branch: Branch3D; k: number }) {
  const c = useColors();
  const sum = b.summary?.items.length || b.summary?.head ? b.summary! : null;
  return (
    <>
      <Text
        style={[styles.cardTitle, { fontSize: 12.5 * k, lineHeight: 15 * k, color: c.text }]}
        numberOfLines={sum ? 1 : b.badge ? 2 : 3}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        maxFontSizeMultiplier={1.15}
      >
        {b.icon} {b.title}
      </Text>
      {sum ? (
        <>
          {sum.head ? (
            <Text style={[styles.cardBadge, { fontSize: 11 * k, lineHeight: 14 * k, color: b.color }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={1.15}>
              {sum.head}
            </Text>
          ) : null}
          {!sum.items.length ? null : sum.kind === "scores" ? (
            <View style={[styles.scores, { columnGap: 7 * k, rowGap: 1 * k, marginTop: 3 * k }]}>
              {sum.items.map((x) => (
                <Text key={x.label} style={[styles.scoreItem, { fontSize: 10.5 * k, lineHeight: 13.5 * k, color: c.text2 }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>
                  {x.label} <Text style={[styles.scoreValue, { color: x.color }]}>{x.value}</Text>
                </Text>
              ))}
            </View>
          ) : (
            <View style={{ marginTop: (sum.head ? 1 : 2) * k, gap: 1 * k }}>
              {sum.items.map((x, i) => (
                <View key={`${i}-${x.label}`} style={styles.flagLine}>
                  <View style={[styles.flagDot, { width: 5 * k, height: 5 * k, borderRadius: 2.5 * k, marginRight: 3.5 * k, backgroundColor: x.color }]} />
                  <Text style={[styles.flagText, { fontSize: 10 * k, lineHeight: 13.5 * k, color: c.text2 }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>
                    {x.label}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </>
      ) : b.badge ? (
        <Text style={[styles.cardBadge, { fontSize: 11 * k, color: b.color }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>
          {b.badge}
        </Text>
      ) : null}
    </>
  );
}

/** A parent's audit on its screen in the list: its name, then when it ran (or why it's alike) and its verdict. */
function ListText({ branch: b }: { branch: Branch3D }) {
  const c = useColors();
  return (
    <>
      <Text style={[styles.listTitle, { color: c.text }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>
        {b.icon} {b.title}
      </Text>
      <Text style={[styles.listMeta, { color: c.text3 }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>
        {b.meta ? `${b.meta} · ` : ""}
        <Text style={[styles.listBadge, { color: b.color }]}>{b.badge}</Text>
      </Text>
    </>
  );
}

/**
 * A parent of the audit (Recent Audits or Similar Audits) on a small glass screen above it, with just
 * its name. It stands on its arm, so it turns and leans about its bottom edge, like the subject's
 * screen. Chosen (`on`, 0–1), it lights up: brighter glass and a thicker edge.
 */
function ParentBox({
  parent: pa,
  x,
  bottom,
  width,
  height,
  pose,
  opacity = 1,
  on = 0,
}: {
  parent: Parent3D;
  x: number;
  bottom: number;
  width: number;
  height: number;
  pose: PanePose;
  opacity?: number;
  on?: number;
}) {
  const c = useColors();
  const look = glassLook(pa.color, c.glass, on > 0.5 ? "strong" : "normal");
  const left = x - width / 2;
  const top = bottom - height;
  const origin = "50% 100%";
  return (
    <>
      <Edge left={left} top={top} width={width} height={height} radius={13} line={1.5} pose={pose} color={look.edge} back={look.back} origin={origin} opacity={opacity} />
      <Pressable
        onPress={pa.onPress}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={pa.title}
        accessibilityHint={pa.hint}
        accessibilityState={{ selected: Boolean(pa.chosen) }}
        style={({ pressed }) => [
          styles.parent,
          {
            left,
            top,
            width,
            height,
            backgroundColor: look.fill,
            backgroundImage: look.sheen,
            borderColor: look.border,
            borderWidth: lerp(1.5, 2.5, on),
            boxShadow: look.shadow,
            opacity: pressed ? 0.7 * opacity : opacity,
            transform: turn(pose),
            transformOrigin: origin,
          },
        ]}
      >
        <Text style={[styles.parentTitle, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15}>
          {pa.title}
        </Text>
      </Pressable>
    </>
  );
}

/** The top of the tree: what was audited, with its score, on a glass screen that stays put. */
function SubjectBox({
  head,
  x,
  bottom,
  width,
  pose,
  hangs,
  inside,
  insideOpacity,
  reduceMotion,
  onHeight,
  onPress,
}: {
  head: Head3D;
  x: number;
  bottom: number;
  width: number;
  pose: PanePose;
  /** A full screen (everything on it) hangs from its top edge; otherwise it stands on the trunk. */
  hangs: boolean;
  /** Everything about the audit, under its title. */
  inside?: ReactNode;
  insideOpacity: number;
  reduceMotion: boolean;
  onHeight(h: number): void;
  onPress(): void;
}) {
  const c = useColors();
  const [h, setH] = useState(70);
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!head.working || reduceMotion) return;
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [pulse, head.working, reduceMotion]);
  const look = glassLook(head.color, c.glass, head.working ? "strong" : "normal");
  const left = x - width / 2;
  const top = bottom - h;
  // It stands on the trunk, so it turns and leans about its bottom edge; a full screen hangs from its top edge.
  const origin = hangs ? "50% 0%" : "50% 100%";
  return (
    <>
      <Edge left={left} top={top} width={width} height={h} radius={16} line={1.5} pose={pose} color={look.edge} back={look.back} origin={origin} />
      <View
        onLayout={(e) => {
          const next = Math.round(e.nativeEvent.layout.height);
          if (Math.abs(next - h) > 1) {
            setH(next);
            onHeight(next);
          }
        }}
        style={[
          styles.box,
          {
            left,
            top,
            width,
            backgroundColor: look.fill,
            backgroundImage: look.sheen,
            borderColor: look.border,
            boxShadow: look.shadow,
            transform: turn(pose),
            transformOrigin: origin,
          },
        ]}
      >
      <Pressable onPress={onPress} accessible={false} style={styles.boxRow}>
        {head.thumbnail ? (
          <Pressable
            onPress={head.onOpenImage}
            disabled={!head.onOpenImage}
            hitSlop={6}
            accessibilityRole="imagebutton"
            accessibilityLabel="What was audited"
            accessibilityHint={head.onOpenImage ? "Opens it full size" : undefined}
          >
            <Image source={{ uri: head.thumbnail }} style={[styles.thumb, { backgroundColor: c.surface2 }]} />
          </Pressable>
        ) : null}
        <View style={styles.boxText}>
          <Text style={[styles.subject, { color: c.text }]} accessibilityRole="header" numberOfLines={3} maxFontSizeMultiplier={1.3}>
            {head.subject}
          </Text>
          {head.sub ? (
            <Text style={[styles.sub, head.subColor ? styles.subStrong : null, { color: head.subColor ?? c.text3 }]} accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3}>
              {head.sub}
            </Text>
          ) : null}
        </View>
        <View style={styles.scoreBox}>
          {head.working && !reduceMotion ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.score,
                styles.scoreRing,
                {
                  borderColor: head.color,
                  opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
                  transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) }],
                },
              ]}
            />
          ) : null}
          <View
            style={[styles.score, { borderColor: head.color, backgroundColor: head.soft, boxShadow: `0px 0px 12px ${withAlpha(head.color, 0.45)}` }]}
            accessible
            accessibilityLabel={head.label}
          >
            <Text style={[styles.scoreText, { color: head.color }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
              {head.value}
            </Text>
          </View>
        </View>
      </Pressable>
      {/* Everything about the audit, under its title on this same screen. */}
      {inside ? <View style={[styles.inside, { borderTopColor: look.border, opacity: insideOpacity }]}>{inside}</View> : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  stage: { overflow: "hidden" },
  ring: { position: "absolute", borderWidth: 1.5, borderStyle: "dashed" },
  hub: { position: "absolute", width: 12, height: 12, borderRadius: 6 },
  joint: { position: "absolute" },
  card: { position: "absolute", justifyContent: "center" },
  cardTitle: { fontWeight: "700" },
  cardBadge: { fontWeight: "700", marginTop: 1 },
  listTitle: { fontSize: 15, fontWeight: "700", lineHeight: 19 },
  listMeta: { fontSize: 12.5, fontWeight: "600", lineHeight: 16, marginTop: 2 },
  listBadge: { fontWeight: "700" },
  scores: { flexDirection: "row", flexWrap: "wrap" },
  scoreItem: { fontWeight: "600" },
  scoreValue: { fontWeight: "800", fontVariant: ["tabular-nums"] },
  flagLine: { flexDirection: "row", alignItems: "center" },
  flagDot: {},
  flagText: { flex: 1, fontWeight: "600" },
  // An open screen: the glass; inside it, a layer that keeps the details within its corners as it grows; and its edge on top.
  sheet: { position: "absolute" },
  clip: { position: "absolute", left: 0, top: 0, right: 0, bottom: 0, overflow: "hidden" },
  closedCard: { position: "absolute", left: 0, top: 0, justifyContent: "center" },
  details: { position: "absolute", left: 0, top: 0 },
  sheetBorder: { position: "absolute", left: 0, top: 0, right: 0, bottom: 0 },
  box: { position: "absolute", borderRadius: 16, borderWidth: 1.5 },
  boxRow: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10 },
  inside: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 2 },
  parent: { position: "absolute", justifyContent: "center", paddingHorizontal: 12, borderRadius: 13 },
  parentTitle: { fontSize: 14.5, fontWeight: "800", lineHeight: 19 },
  flex: { flex: 1 },
  thumb: { width: 44, height: 44, borderRadius: 8 },
  boxText: { flex: 1, gap: 2 },
  subject: { fontSize: 16, fontWeight: "800", lineHeight: 21 },
  sub: { fontSize: 12.5, lineHeight: 16 },
  subStrong: { fontSize: 13, fontWeight: "700" },
  scoreBox: { width: ROOT_D, height: ROOT_D },
  score: { position: "absolute", left: 0, top: 0, width: ROOT_D, height: ROOT_D, borderRadius: ROOT_D / 2, borderWidth: 3, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  scoreRing: { backgroundColor: "transparent" },
  scoreText: { fontSize: 17, fontWeight: "800", fontVariant: ["tabular-nums"] },
});
