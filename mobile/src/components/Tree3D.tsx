import * as Haptics from "expo-haptics";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Image, PanResponder, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { GLASS, fanOf, glassLook, mix, panePose, withAlpha, type PanePose } from "../lib/glass";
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
}

export interface Head3D {
  /** In the circle: the score, or "…" while auditing. */
  value: string;
  color: string;
  soft: string;
  /** What was audited. */
  subject: string;
  /** A small line under the subject (while auditing: how long it has taken). */
  sub?: string;
  thumbnail?: string;
  /** Tapping the picture opens what was audited, full size. */
  onOpenImage?(): void;
  /** Read out for the score, e.g. "Trust score 72, Mostly trustworthy". */
  label: string;
  /** An audit still running: the score pulses. */
  working?: boolean;
}

/** A parent of the audit above its screen (Recent Audits, Similar Audits): tap it to zoom into that tree. */
export interface Parent3D {
  id: string;
  title: string;
  color: string;
  /** Read out after the name, e.g. "Shows the latest audits as a tree". */
  hint?: string;
  onPress(): void;
  /** Faded to 10%: the other parent, once you've zoomed into one. */
  dim?: boolean;
  /** Not shown, but keeps its place: the parent you've zoomed into, now in the middle. */
  hidden?: boolean;
  /** The way you just came: its arm goes from violet (at the parent) to blue (at this audit). */
  trail?: boolean;
}

/** Zooming into a parent: which one, the branch this audit becomes on its tree, and how many branches that tree has. */
export interface Zoom3D {
  parent: string;
  into: Branch3D;
  count: number;
  /** The line under the parent's name once it's in the middle, e.g. "The last 24 hours". */
  sub?: string;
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
  /** Told when a drag starts turning the tree and when it ends, so the page doesn't scroll meanwhile. */
  onSteering?(steering: boolean): void;
  /** False: sideways drags don't turn the tree (a new audit's screen). It still sways. */
  steerable?: boolean;
  /**
   * Zoom into a parent: it moves to the middle, where this audit was; the other parent and its arm
   * fade to 10%; this audit's branches fade out; and this audit shrinks into the front branch of the
   * parent's tree (`into`). Then `onZoomed` is called, and the caller shows the parent's tree.
   */
  zoom?: Zoom3D | null;
  onZoomed?(): void;
  /** A branch that is at the front and center when it appears, already grown: on a parent's tree, the audit you came from. */
  front?: string | null;
  /** The branch you just came from: the trunk and its arm go from blue (at the top) to violet (at it). */
  trail?: string | null;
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
/** Zooming into a parent takes this long (ms). This audit's branches are gone by this share of it, and it turns into a branch over the end of it. */
const ZOOM_MS = 850;
const KIDS_GONE = 0.55;
const BECOME = 0.45;
const BECOME_END = 0.8;
/** The other parent, once you've zoomed into one, and its arm. */
const DIM = 0.1;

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
  scale = 1,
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
  /** Shrinks it, about `origin` (an audit's screen shrinking into a branch). */
  scale?: number;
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
              left: left + pose.edgeX * f * scale,
              top: top + pose.edgeY * f * scale,
              width,
              height,
              borderRadius: radius,
              borderWidth: line,
              borderColor: color,
              backgroundColor: i === GLASS.slices - 1 ? back : "transparent",
              opacity,
              transform: scale === 1 ? turn(pose) : [...turn(pose), { scale }],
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
 */
export function Tree3D({ head, parents = [], branches, selected, onSelect, reduceMotion, width, detail, onSteering, steerable = true, onTurn, zoom = null, onZoomed, front: frontBranch = null, trail = null }: Props) {
  const c = useColors();
  const [boxH, setBoxH] = useState(70);
  const [openH, setOpenH] = useState(0);
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  const n = branches.length;
  const cardW = cardWidth(n);
  const tallest = Math.max(RING.cardH, ...branches.map(cardH));
  // The parents, when there are any, sit above the subject's screen, with room under them for the arms.
  const padTop = PAD_TOP + (parents.length ? PARENTS.h + PARENTS.arm : 0);
  const layout = stageLayout(width, boxH, padTop, BELOW, cardW, tallest);
  const { radius: R, trunk: L } = layout;

  // Each branch eases to its place around the ring, and grows out from the trunk when it first appears.
  const anim = useRef(new Map<string, { a: number; r: number }>());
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
  // On a parent's tree, the audit you came from starts at the front and center.
  const frontIndex = frontBranch ? branches.findIndex((b) => b.id === frontBranch) : -1;
  const frontKey = frontIndex >= 0 ? `${frontBranch}@${frontIndex}/${n}` : null;
  const frontSeen = useRef<string | null>(null);
  if (frontKey !== frontSeen.current) {
    frontSeen.current = frontKey;
    // Leaving a parent's tree, the audit's own ring starts facing you again.
    if (selIndex < 0) {
      const a = frontKey ? frontSpin(frontIndex, n) : 0;
      spin.current = { shown: a, from: a, to: a, t: 1, ms: TURN_MS, target: a };
    }
  }
  // Which branch's screen is open (or opening, or closing), and how far open it is (0–1).
  const open = useRef<{ id: string | null; t: number }>({ id: null, t: 0 });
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

  // Zooming into a parent: how far along it is (0–1), and whether the caller has been told it's done.
  const zoomAt = useRef<{ parent: string | null; t: number; told: boolean }>({ parent: null, t: 0, told: false });
  const zoomWant = useRef(zoom);
  zoomWant.current = zoom;
  const zoomed = useRef(onZoomed);
  zoomed.current = onZoomed;
  // The branch that appears at the front, already grown (the audit you came from).
  const frontId = useRef(frontBranch);
  frontId.current = frontBranch;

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
        s = { a: t.a, r: still || t.id === frontId.current ? r0 : 0 };
        anim.current.set(t.id, s);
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

    // Zooming into a parent.
    const z = zoomAt.current;
    const zw = zoomWant.current;
    if (!zw) {
      z.parent = null;
      z.t = 0;
      z.told = false;
    } else {
      if (z.parent !== zw.parent) {
        z.parent = zw.parent;
        z.t = 0;
        z.told = false;
      }
      if (z.t < 1) {
        z.t = still ? 1 : Math.min(1, z.t + dt / ZOOM_MS);
        moving = true;
      }
    }

    // The open screen fits its details: straight away while it opens, smoothly when they change after.
    const goal = goalH.current;
    if (Math.abs(goal - fit.current) > 0.5) {
      fit.current = still || o.t < 1 ? goal : fit.current + (goal - fit.current) * (1 - Math.exp(-dt / FIT_MS));
      moving = true;
    } else fit.current = goal;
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
      // Once the zoom has finished, the caller shows the parent's tree.
      const z = zoomAt.current;
      if (z.parent && z.t >= 1 && !z.told) {
        z.told = true;
        zoomed.current?.();
      }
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
  useEffect(() => {
    kick();
  }, [kick, ids, R, reduceMotion, selected, openH, zoom?.parent]);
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
  const boxW = Math.min(width - 40, 340);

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
  const placed = branches.map((b) => {
    const s = anim.current.get(b.id) ?? { a: targets.current.find((t) => t.id === b.id)?.a ?? 0, r: reduceMotion || b.id === frontBranch ? R : 0 };
    const angle = s.a + turned;
    const world = ringPoint(angle, s.r, L);
    const r = rest(world);
    const k = cardSize(r.scale) * Math.max(0.35, s.r / R);
    return { b, angle, p: at(world), near: r.depth, k, w: cardW * k, h: cardH(b) * k, pose: panePose(screenYaw + fanOf(angle), screenPitch, GLASS.depth * k) };
  });

  // ---- Zooming into a parent ----
  // The parent moves to the middle, where this audit was, and grows into its screen; this audit's
  // branches fade out; and this audit's screen shrinks down to the front of the ring, where it is a
  // branch of the parent's tree (sized and placed for that tree), and turns into that branch's card.
  const subjectYaw = GLASS.subjectFollow * yawDeg;
  const subjectPitch = GLASS.subjectFollow * pitchDeg - GLASS.leanBack;
  const subjectPose = panePose(subjectYaw, subjectPitch);
  const z = zoomAt.current;
  const zooming = zoom && z.parent === zoom.parent ? zoom : null;
  const ze = zooming ? easeInOut(z.t) : 0;
  const kidsFade = zooming ? 1 - clamp01(z.t / KIDS_GONE) : 1;
  let sub = { x: root.x, bottom: layout.rootY, shrink: 1, pose: subjectPose, fade: 1 };
  let becoming: { x: number; y: number; w: number; h: number; k: number; pose: PanePose; o: number; b: Branch3D } | null = null;
  if (zooming) {
    const cw2 = cardWidth(zooming.count);
    const ch2 = cardH(zooming.into);
    const lay2 = stageLayout(width, boxH, padTop, BELOW, cw2, Math.max(RING.cardH, ch2));
    const L2 = lay2.trunk;
    const spot2 = ringPoint(0, lay2.radius, L2);
    const seen2 = (p: Vec3) => project(rotate(p, yaw, pitch, L2), lay2.view);
    const f2 = seen2(spot2);
    const y2 = f2.y + lay2.rootY - seen2({ x: 0, y: 0, z: 0 }).y;
    const k2 = cardSize(project(rotate(spot2, 0, RING.pitch, L2), lay2.view).scale);
    const w2 = cw2 * k2;
    const h2 = ch2 * k2;
    const swap = clamp01((z.t - BECOME) / (BECOME_END - BECOME));
    const zYaw = lerp(subjectYaw, screenYaw, ze);
    const zPitch = lerp(subjectPitch, screenPitch, ze);
    sub = {
      x: lerp(root.x, f2.x, ze),
      bottom: lerp(layout.rootY, y2 + h2 / 2, ze),
      shrink: lerp(1, w2 / boxW, ze),
      pose: panePose(zYaw, zPitch),
      fade: 1 - swap,
    };
    // The card rides along with the shrinking screen (same width, same bottom edge) while one turns into the other.
    const s2 = (boxW * sub.shrink) / w2;
    becoming = { x: sub.x, y: sub.bottom - (h2 * s2) / 2, w: w2 * s2, h: h2 * s2, k: k2 * s2, pose: panePose(zYaw, zPitch, GLASS.depth * k2 * s2), o: swap, b: zooming.into };
  }

  // The way you just came, on a parent's tree: blue at the top of the trunk, violet at the branch you came from.
  const trailQ = trail ? placed.find((q) => q.b.id === trail) : undefined;
  const trailEnd = trailQ ? edgePoint(hub, trailQ.p, trailQ.w * trailQ.pose.scaleX, trailQ.h * trailQ.pose.scaleY) : null;
  const trailMid = trailEnd ? mix(c.hue.blue, c.hue.violet, Math.hypot(hub.x - root.x, hub.y - root.y) / Math.max(1, Math.hypot(hub.x - root.x, hub.y - root.y) + Math.hypot(trailEnd.x - hub.x, trailEnd.y - hub.y))) : null;

  // The open branch's screen grows from its place at the front of the ring into a screen across the
  // phone. Open, it holds still while the tree sways, and only turns a little when it is dragged.
  const o = open.current;
  const opening = o.id && o.t > 0 ? (placed.find((q) => q.b.id === o.id) ?? null) : null;
  let sheet: { left: number; top: number; w: number; h: number; corner: number; pose: PanePose; e: number; t: number } | null = null;
  let stageH = layout.height;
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
  layers.push({
    depth: -1,
    node: (
      <View
        key="ring"
        pointerEvents="none"
        style={[
          styles.ring,
          { left: hub.x - rx, top: (front.y + back.y) / 2 - rx, width: rx * 2, height: rx * 2, borderRadius: rx, borderColor: c.border, transform: [{ scaleY: ry / rx }] },
        ]}
      />
    ),
  });
  layers.push({ depth: 0.5, node: <Line key="trunk" a={root} b={hub} color={c.borderStrong} width={4} gradient={trailMid ? [c.hue.blue, trailMid] : undefined} /> });
  layers.push({
    depth: 0.5,
    node: <View key="hub" pointerEvents="none" style={[styles.hub, { left: hub.x - 6, top: hub.y - 6, backgroundColor: trailMid ?? c.borderStrong }]} />,
  });

  for (const q of placed) {
    const { b, p, k, w: cw, h: ch, pose } = q;
    const isSel = selected === b.id;

    if (q === opening && sheet && cover) {
      // The branch fades away as its screen opens: no line joins the open screen to the tree.
      const fade = 1 - sheet.e;
      if (fade > 0.02) {
        const joint = edgePoint(hub, { x: (cover.l + cover.r) / 2, y: (cover.t + cover.b) / 2 }, cover.r - cover.l, cover.b - cover.t);
        layers.push({ depth: p.depth - 0.0002, node: <Line key={`spoke-${b.id}`} a={hub} b={joint} color={b.color} width={2.6 * k} opacity={fade} /> });
        layers.push({
          depth: p.depth - 0.00015,
          node: (
            <View
              key={`joint-${b.id}`}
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
    // While zooming into a parent, this audit's branches fade out.
    const o = (isSel ? 1 : selected ? 0.55 : 0.72 + 0.28 * q.near) * (1 - (1 - BEHIND) * behind) * kidsFade;
    const radius = 12 * k;
    const look = glassLook(b.color, c.glass, isSel || b.glow ? "strong" : "normal");
    // The branch stops where it meets its screen, so it doesn't show through the glass.
    const joint = edgePoint(hub, p, cw * pose.scaleX, ch * pose.scaleY);
    const trailed = q === trailQ && trailMid;
    layers.push({
      depth: p.depth - 0.0002,
      node: trailed ? (
        <Line key={`spoke-${b.id}`} a={hub} b={joint} color={b.color} width={4} gradient={[trailMid, c.hue.violet]} />
      ) : (
        <Line key={`spoke-${b.id}`} a={hub} b={joint} color={b.color} width={2.6 * k} opacity={(isSel ? 1 : 0.85 * o) * (isSel ? kidsFade : 1)} />
      ),
    });
    layers.push({
      depth: p.depth - 0.00015,
      node: (
        <View
          key={`joint-${b.id}`}
          pointerEvents="none"
          style={[
            styles.joint,
            { left: joint.x - 3.5 * k, top: joint.y - 3.5 * k, width: 7 * k, height: 7 * k, borderRadius: 3.5 * k, backgroundColor: trailed ? c.hue.violet : b.color, opacity: isSel ? kidsFade : o },
          ]}
        />
      ),
    });
    layers.push({
      depth: p.depth - 0.0001,
      node: (
        <Edge
          key={`edge-${b.id}`}
          left={p.x - cw / 2}
          top={p.y - ch / 2}
          width={cw}
          height={ch}
          radius={radius}
          line={1.5 * k}
          pose={pose}
          color={look.edge}
          back={look.back}
          opacity={o}
        />
      ),
    });
    layers.push({
      depth: p.depth,
      node: (
        <Pressable
          key={`card-${b.id}`}
          onPress={() => choose(isSel ? null : b.id)}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={spoken(b)}
          accessibilityState={{ expanded: isSel }}
          accessibilityHint={isSel ? "Hides the details" : "Turns it to the front and shows its details"}
          style={[
            styles.card,
            {
              left: p.x - cw / 2,
              top: p.y - ch / 2,
              width: cw,
              height: ch,
              borderRadius: radius,
              paddingHorizontal: 7 * k,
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
          <CardText branch={b} k={k} />
        </Pressable>
      ),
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

  // The parents above the subject's screen, each on a diagonal arm from the middle of its top edge.
  // They turn and lean like the subject's screen, face a little outward, and sit a little behind it.
  // While zooming into one, it moves to the middle and grows into the screen there, its arm follows
  // this audit's screen down and turns blue (the parent) to violet (this audit), and the other one
  // and its arm fade to 10%.
  const crown = { x: root.x, y: layout.rootY - boxH * subjectPose.scaleY };
  const subCrown = { x: sub.x, y: sub.bottom - boxH * sub.shrink * sub.pose.scaleY };
  const armNodes: ReactNode[] = [];
  const parentNodes: ReactNode[] = [];
  let grower: ReactNode = null;
  if (parents.some((pa) => !pa.hidden)) {
    const spots = parentSpots(width, parents.length);
    const restBottom = PAD_TOP + PARENTS.h;
    let crownO = 0;
    parents.forEach((pa, i) => {
      if (pa.hidden) return;
      const spot = spots[i]!;
      const side = Math.sign(spot.x - root.x);
      const px = parentShift(spot.x, root.x, GLASS.subjectFollow * yaw);
      const restYaw = subjectYaw + side * GLASS.fan * 0.5;
      const chosen = zooming?.parent === pa.id;
      const opacity = pa.dim ? DIM : zooming && !chosen ? lerp(1, DIM, ze) : 1;
      const x = chosen ? lerp(px, root.x, ze) : px;
      const bottom = chosen ? lerp(restBottom, layout.rootY, ze) : restBottom;
      const pose = panePose(chosen ? lerp(restYaw, subjectYaw, ze) : restYaw, subjectPitch, GLASS.depth * (chosen ? lerp(0.6, 1, ze) : 0.6));
      // The arm meets the parent's bottom edge a little in from its middle, toward the trunk.
      const off = (root.x - x) * PARENTS.attach * pose.scaleX;
      const end = { x: x + off, y: bottom + off * Math.tan(pose.skewY * DEG) };
      if (chosen) {
        armNodes.push(<Line key={`arm-${pa.id}`} a={subCrown} b={end} color={c.borderStrong} width={4} opacity={1 - ze} />);
        armNodes.push(<Line key={`trail-${pa.id}`} a={subCrown} b={end} color={c.hue.blue} width={4} opacity={ze} gradient={[c.hue.violet, c.hue.blue]} />);
        armNodes.push(
          <View key={`armjoint-${pa.id}`} pointerEvents="none" style={[styles.joint, { left: end.x - 4, top: end.y - 4, width: 8, height: 8, borderRadius: 4, backgroundColor: c.borderStrong, opacity: 1 - ze }]} />,
        );
        const height = lerp(PARENTS.h, boxH, ze);
        grower = <ParentBox key={`parent-${pa.id}`} parent={pa} x={x} bottom={bottom} width={lerp(spot.w, boxW, ze)} height={height} pose={pose} grow={ze} sub={zooming?.sub} />;
        crownO = Math.max(crownO, 1 - ze);
        return;
      }
      // The way you just came: violet at the parent, blue at this audit.
      armNodes.push(<Line key={`arm-${pa.id}`} a={crown} b={end} color={c.borderStrong} width={4} opacity={opacity} gradient={pa.trail ? [c.hue.blue, c.hue.violet] : undefined} />);
      armNodes.push(
        <View
          key={`armjoint-${pa.id}`}
          pointerEvents="none"
          style={[styles.joint, { left: end.x - 4, top: end.y - 4, width: 8, height: 8, borderRadius: 4, backgroundColor: pa.trail ? c.hue.violet : c.borderStrong, opacity }]}
        />,
      );
      parentNodes.push(<ParentBox key={`parent-${pa.id}`} parent={pa} x={x} bottom={bottom} width={spot.w} height={PARENTS.h} pose={pose} opacity={opacity} />);
      crownO = Math.max(crownO, opacity);
    });
    const anyTrail = parents.some((pa) => pa.trail && !pa.hidden);
    armNodes.push(
      <View key="crown" pointerEvents="none" style={[styles.hub, { left: crown.x - 6, top: crown.y - 6, backgroundColor: anyTrail ? c.hue.blue : c.borderStrong, opacity: crownO }]} />,
    );
  }

  // The front branch of the parent's tree, which this audit's screen turns into at the end of a zoom.
  let becomingNode: ReactNode = null;
  if (becoming && becoming.o > 0) {
    const { x, y, w, h, k, pose, o, b } = becoming;
    const look = glassLook(b.color, c.glass, "normal");
    becomingNode = (
      <>
        <Edge left={x - w / 2} top={y - h / 2} width={w} height={h} radius={12 * k} line={1.5 * k} pose={pose} color={look.edge} back={look.back} opacity={o} />
        <View
          pointerEvents="none"
          style={[
            styles.card,
            {
              left: x - w / 2,
              top: y - h / 2,
              width: w,
              height: h,
              borderRadius: 12 * k,
              paddingHorizontal: 7 * k,
              paddingVertical: b.summary ? 5 * k : 0,
              borderColor: look.border,
              borderWidth: 1.5,
              backgroundColor: look.fill,
              backgroundImage: look.sheen,
              boxShadow: look.shadow,
              opacity: o,
              transform: turn(pose),
            },
          ]}
        >
          <CardText branch={b} k={k} />
        </View>
      </>
    );
  }

  return (
    <View style={[styles.stage, { height: Math.ceil(stageH) }]} pointerEvents={zooming ? "none" : "auto"} {...pan.panHandlers}>
      {layers.map((l) => l.node)}
      {armNodes}
      {parentNodes}
      {sheetNode}
      <SubjectBox
        head={head}
        x={sub.x}
        bottom={sub.bottom}
        width={boxW}
        pose={sub.pose}
        shrink={sub.shrink}
        fade={sub.fade}
        reduceMotion={reduceMotion}
        onHeight={setBoxH}
        onPress={() => choose(null)}
      />
      {becomingNode}
      {grower}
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

/**
 * A parent of the audit (Recent Audits or Similar Audits) on a small glass screen above it, with just
 * its name. It stands on its arm, so it turns and leans about its bottom edge, like the subject's
 * screen. While you zoom into it, it grows (`grow`, 0–1) into the screen in the middle, and the line
 * under its name there (`sub`) fades in.
 */
function ParentBox({
  parent: pa,
  x,
  bottom,
  width,
  height,
  pose,
  opacity = 1,
  grow = 0,
  sub,
}: {
  parent: Parent3D;
  x: number;
  bottom: number;
  width: number;
  height: number;
  pose: PanePose;
  opacity?: number;
  grow?: number;
  sub?: string;
}) {
  const c = useColors();
  const look = glassLook(pa.color, c.glass, "normal");
  const left = x - width / 2;
  const top = bottom - height;
  const origin = "50% 100%";
  const radius = lerp(13, 16, grow);
  const size = lerp(14.5, 16, grow);
  const subFade = clamp01((grow - 0.5) / 0.5);
  return (
    <>
      <Edge left={left} top={top} width={width} height={height} radius={radius} line={1.5} pose={pose} color={look.edge} back={look.back} origin={origin} opacity={opacity} />
      <Pressable
        onPress={pa.onPress}
        disabled={grow > 0}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={pa.title}
        accessibilityHint={pa.hint}
        style={({ pressed }) => [
          styles.parent,
          {
            left,
            top,
            width,
            height,
            borderRadius: radius,
            paddingHorizontal: lerp(12, 10, grow),
            backgroundColor: look.fill,
            backgroundImage: look.sheen,
            borderColor: look.border,
            boxShadow: look.shadow,
            opacity: pressed ? 0.7 * opacity : opacity,
            transform: turn(pose),
            transformOrigin: origin,
          },
        ]}
      >
        <Text style={[styles.parentTitle, { fontSize: size, lineHeight: size * 1.3, color: c.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15}>
          {pa.title}
        </Text>
        {sub && subFade > 0 ? (
          <Text style={[styles.sub, { color: c.text3, opacity: subFade, marginTop: 2 }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {sub}
          </Text>
        ) : null}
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
  shrink = 1,
  fade = 1,
  reduceMotion,
  onHeight,
  onPress,
}: {
  head: Head3D;
  x: number;
  bottom: number;
  width: number;
  pose: PanePose;
  /** Shrinks it about its bottom edge, and fades it: zooming into a parent, it becomes a branch of the parent's tree. */
  shrink?: number;
  fade?: number;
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
  // It stands on the trunk, so it turns and leans about its bottom edge.
  const origin = "50% 100%";
  return (
    <>
      <Edge left={left} top={top} width={width} height={h} radius={16} line={1.5} pose={pose} color={look.edge} back={look.back} origin={origin} scale={shrink} opacity={fade} />
      <Pressable
        onPress={onPress}
        accessible={false}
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
            opacity: fade,
            transform: shrink === 1 ? turn(pose) : [...turn(pose), { scale: shrink }],
            transformOrigin: origin,
          },
        ]}
      >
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
            <Text style={[styles.sub, { color: c.text3 }]} accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3}>
              {head.sub}
            </Text>
          ) : null}
        </View>
        {/* A parent's tree (Recent Audits, Similar Audits) has no score. */}
        {head.value ? (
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
        ) : null}
      </Pressable>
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
  // The same height whether or not it has a score, so the tree doesn't jump when you zoom into a parent.
  box: { position: "absolute", flexDirection: "row", alignItems: "center", gap: 10, padding: 10, minHeight: ROOT_D + 20, borderRadius: 16, borderWidth: 1.5 },
  parent: { position: "absolute", justifyContent: "center", borderWidth: 1.5 },
  parentTitle: { fontWeight: "800" },
  flex: { flex: 1 },
  thumb: { width: 44, height: 44, borderRadius: 8 },
  boxText: { flex: 1, gap: 2 },
  subject: { fontSize: 16, fontWeight: "800", lineHeight: 21 },
  sub: { fontSize: 12.5, lineHeight: 16 },
  scoreBox: { width: ROOT_D, height: ROOT_D },
  score: { position: "absolute", left: 0, top: 0, width: ROOT_D, height: ROOT_D, borderRadius: ROOT_D / 2, borderWidth: 3, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  scoreRing: { backgroundColor: "transparent" },
  scoreText: { fontSize: 17, fontWeight: "800", fontVariant: ["tabular-nums"] },
});
