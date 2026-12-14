import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Image, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { GLASS, fanOf, glassLook, mix, panePose, withAlpha, type PanePose } from "../lib/glass";
import { swayAt } from "../lib/sway";
import { tap } from "../lib/tap";
import type { TreeLayout } from "../lib/scoopCache";
import { TRAVEL, type Side } from "../lib/travel";
import { COLLAR_H, Collar, Joint, Pipe, Spark, pipeMetal } from "./Pipes";
import { useColors } from "../lib/theme";
import {
  CHILDREN,
  PIPE,
  RING,
  STEER,
  angleDiff,
  cardWidth,
  childShift,
  childSpots,
  edgePoint,
  elbowPath,
  frontSpin,
  pathPieces,
  pathUpTo,
  project,
  ringAngle,
  ringPoint,
  rotate,
  stageLayout,
  steerFor,
  type Vec3,
} from "../lib/tree3d";

export interface Branch3D {
  id: string;
  title: string;
  badge?: string;
  icon: string;
  /** The color of the branch and its screen's edge. */
  color: string;
  /** Draw attention to this branch (the step a running scoop is on). */
  glow?: boolean;
  /**
   * Shown on the card under its name instead of the badge: a few scores side by side, or a few short
   * lines, with an optional line in the branch's color above them (Insight: "Mixed · 55").
   */
  summary?: { kind: "scores" | "lines"; head?: string; items: { label: string; value?: string; color: string }[] };
}

export interface Head3D {
  /** Next to the title, with no circle: the score, or "…" while scooping. */
  value: string;
  color: string;
  soft: string;
  /** What was scooped. */
  subject: string;
  /** A small line under the subject (while scooping: how long it has taken; once done: the verdict in words). */
  sub?: string;
  /** The small line's color, when it isn't gray (the verdict's color). */
  subColor?: string;
  /** A gray line under that, once done: how sure, and when the scoop ran ("High confidence · Dec 5, 3:42 PM"). */
  dateline?: string;
  thumbnail?: string;
  /** The picture from the server's list (with its key), for a headline drawn before the scoop has loaded. */
  thumbnailSource?: { uri: string; headers?: Record<string, string> };
  /**
   * The scoop's portrait, from your troonooz server: the upright picture of its subject (the
   * product's or post's own picture, or the screenshot cropped to it; the owner asked for this in
   * December 2026). Shown at the top left in place of the small picture of the whole screenshot.
   */
  portrait?: { uri: string; headers?: Record<string, string> };
  /** Tapping the picture opens what was scooped, full size. */
  onOpenImage?(): void;
  /** Read out for the score, e.g. "Trust score 72, Mostly trustworthy". */
  label: string;
  /** A scoop still running: the score pulses. */
  working?: boolean;
}

/**
 * A child screen under a finished scoop's screen: Ask AI, or its alternatives (Similar Products,
 * Trending Posts). Tap it and the next screen grows out of it, underneath, with
 * what it holds.
 */
export interface Kid3D {
  id: string;
  title: string;
  /** The color of its screen's edge. */
  color: string;
}

interface Props {
  head: Head3D;
  branches: Branch3D[];
  selected: string | null;
  onSelect(id: string | null): void;
  reduceMotion: boolean;
  width: number;
  /** The open branch's details: shown on that branch's own screen, under its title, once it has turned to the front. */
  detail?: ReactNode;
  /**
   * Everything about the scoop, on the subject's own screen under its title (a finished scoop: its
   * briefing). Given at all (even null, while a child's screen is open), there is no trunk or ring:
   * the subject's screen is as wide as the phone allows and hangs from its top edge.
   */
  inside?: ReactNode;
  /** With `inside`: the child screens hanging under the subject's screen, joined to it by pipes. */
  kids?: Kid3D[];
  /** The open child, whose screen has grown out of it, under the children (null: none). */
  kid?: string | null;
  onKid?(id: string | null): void;
  /** The open child's screen: what it holds. */
  kidDetail?: ReactNode;
  /** Told when a drag starts turning the tree and when it ends, so the page doesn't scroll meanwhile. */
  onSteering?(steering: boolean): void;
  /** False: sideways drags don't turn the tree (a new scoop's screen). It still sways. */
  steerable?: boolean;
  /**
   * Set true by the page when a drag that was turning the tree becomes a swipe away to HQ: the tree
   * lets go of the drag then (otherwise it keeps it, even when the page would like to scroll).
   */
  yieldDrag?: { current: boolean };
  /** Tapping the subject's screen with no branch or child open. */
  onHead?(): void;
  /**
   * Told how the tree is turned whenever it moves: `turn` is the ring's turn plus any drag and sway
   * (radians, positive brings the front rightward), `tip` how far it is tipped (radians, positive
   * brings the front down). The starry sky turns with it.
   */
  onTurn?(turn: number, tip: number): void;
  /**
   * A scoop's screen joined to HQ (the owner asked for this in December 2026; lib/travel.ts): the
   * scoop's id, and which side of HQ it sits on (`side`: 1, a product scoop, to the right, with My
   * HQ on its left; -1, a post scoop, to the left, with HQ on its right). A short piece of the arm
   * to HQ shows on the screen's side facing HQ, near the top of its title, always at the same
   * height (`TRAVEL.attach`); the page around it carries the move to and from HQ.
   */
  hq?: { id: string; side?: Side } | null;
  /**
   * Just the headline (the owner asked for this in December 2026, for moving to and from HQ): the
   * briefing folds up into the title and the children fade away, as when a child's screen opens, and
   * unfold again when it's false. "now": folded at once, with no animation (out of sight).
   */
  collapsed?: boolean | "now";
  /** How this scoop's screen was laid out before, so it's right from its first frame (a drawing of it during a move). */
  initialLayout?: TreeLayout | null;
  /** Told how the screen is laid out, once measured. */
  onLayoutKnown?(layout: TreeLayout): void;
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
/** The other child while one is open; how long a child takes to fade or light up (ms). */
const DIM = 0.4;
const KID_MS = 250;
/**
 * Opening a child is one half-second move (the owner asked for this in December 2026): the briefing
 * folds up into the title in FOLD_MS, a light running down the arm as it goes, and the child's own
 * screen grows out of the child in KID_OPEN_MS, starting once the fold is KID_AFTER of the way
 * (0.6 × 250 + 350 = 500 ms), a scan line riding each moving edge. The arms and children hang from
 * the scoop screen's bottom edge the whole way. Closing runs it backward in the same time: the
 * child's screen shrinks away (KID_CLOSE_MS), then the briefing unfolds (FOLD_MS).
 */
export const FOLD_MS = 250;
const KID_AFTER = 0.6;
const KID_OPEN_MS = 350;
export const KID_CLOSE_MS = 250;
/** How long a tap on the open child shows it pressed in (ms). */
const PULSE_MS = 180;
/**
 * Until the subject's screen's parts are measured, the children follow it when it grows or shrinks:
 * about two thirds of the way in this time (ms).
 */
const SLIDE_MS = 110;
/** The subject's screen's border (styles.box), top and bottom. */
const BOX_BORDER = 1.5;

/**
 * How a scoop's screen is laid out with just its headline, its briefing folded away (as it moves to
 * and from HQ), from how it was laid out whole; null until its title has been measured.
 */
export function headOnly(layout: TreeLayout | null): TreeLayout | null {
  const head = layout?.parts?.head;
  return head ? { boxH: 2 * BOX_BORDER + head, parts: { head, inside: 0 } } : null;
}
/** A child's corners, and an open child's screen's distance under the children. */
const KID_RADIUS = 13;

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

/**
 * A scan line: a bright line with a glow, and a faint wash of light above it, riding the bottom edge
 * of whatever holds it (a screen folding away or growing).
 */
function ScanLine({ color, opacity }: { color: string; opacity: number }) {
  return (
    <View pointerEvents="none" style={[styles.scan, { opacity }]}>
      <View style={[styles.scanWash, { backgroundImage: `linear-gradient(to bottom, ${withAlpha(color, 0)}, ${withAlpha(color, 0.24)})` }]} />
      <View style={[styles.scanLine, { backgroundColor: color, boxShadow: `0px 0px 8px 2px ${withAlpha(color, 0.85)}` }]} />
    </View>
  );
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
 * The scoop in 3D: what was scooped on a glass screen at the top of a trunk, and every branch on a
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
 * A finished scoop has no trunk or ring (`inside`): its briefing is on the subject's own screen,
 * under its title, and that screen hangs from its top edge. Under it hang its child screens (`kids`),
 * joined to the middle of its bottom edge by 3D pipes that run only straight down and straight
 * across, like a family tree's lines. Tap one and it lights up, the other
 * fades, and the next screen grows out of it: it slides down under the children and widens across
 * the phone, then grows down to fit what it holds. Tap the child again (or the subject) to close it.
 */
export function Tree3D({
  head,
  branches,
  selected,
  onSelect,
  reduceMotion,
  width,
  detail,
  inside,
  kids = [],
  kid = null,
  onKid,
  kidDetail,
  onSteering,
  steerable = true,
  yieldDrag,
  onTurn,
  onHead,
  hq = null,
  collapsed = false,
  initialLayout = null,
  onLayoutKnown,
}: Props) {
  const c = useColors();
  const [boxH, setBoxH] = useState(initialLayout?.boxH ?? 70);
  const [openH, setOpenH] = useState(0);
  const [kidH, setKidH] = useState(0);
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  const n = branches.length;
  // Everything on the subject's own screen: no trunk and no ring.
  const flat = inside !== undefined;
  const cardW = cardWidth(n);
  const tallest = Math.max(RING.cardH, ...branches.map(cardH));
  const padTop = PAD_TOP;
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
  // Which branch's screen is open (or opening, or closing), and how far open it is (0–1).
  const open = useRef<{ id: string | null; t: number }>({ id: null, t: 0 });
  const want = useRef(selected);
  want.current = selected;
  // How tall the open screen is: it follows its details when they get longer or shorter.
  const goalH = useRef(openH);
  goalH.current = openH;
  const fit = useRef(openH);

  // ---- A finished scoop's children ----
  // Which child's screen is open (or opening, or closing), and how far open it is (0–1).
  const kidWant = useRef(kid);
  kidWant.current = kid;
  const kidOpen = useRef<{ id: string | null; t: number }>({ id: null, t: 0 });
  // Each child's opacity (the other one fades while one is open) and how lit up it is (open: 1).
  const kidAnim = useRef(new Map<string, { o: number; on: number }>());
  const kidGoals = useRef<{ id: string; o: number; on: number }[]>([]);
  // Folded to its headline, the children fade away; otherwise the one not open dims.
  kidGoals.current = kids.map((k) => ({ id: k.id, o: collapsed ? 0 : kid && kid !== k.id ? DIM : 1, on: kid === k.id ? 1 : 0 }));
  const collapsedNow = useRef(collapsed);
  collapsedNow.current = collapsed;
  // Children there from the start show at once; ones that arrive later (when a running scoop
  // finishes, on the same screen) fade in.
  const born = useRef(false);
  for (const g of kidGoals.current) if (!kidAnim.current.has(g.id)) kidAnim.current.set(g.id, { o: born.current && !reduceMotion ? 0 : g.o, on: g.on });
  // How tall the open child's screen is, following what it holds.
  const kidGoalH = useRef(kidH);
  kidGoalH.current = kidH;
  const kidFit = useRef(kidH);
  // The subject's screen's height as the children see it: eased, so they move smoothly when its
  // briefing folds away or comes back (the first height is taken as it is).
  const boxGoal = useRef(boxH);
  boxGoal.current = boxH;
  const shownBoxH = useRef(boxH);
  const measured = useRef(Boolean(initialLayout));
  // How far the briefing has folded away into the title (0–1, eased when drawn), and the measured
  // heights of the title and the briefing, from which the screen's height is worked out each frame.
  const foldAt = useRef(kid || collapsed ? 1 : 0);
  const [parts, setParts] = useState<{ head: number; inside: number } | null>(initialLayout?.parts ?? null);

  // Dragging: how far the tree has been turned and tipped by hand, in degrees before the limits.
  const steer = useRef({ yaw: 0, pitch: 0 });
  const grab = useRef<{ yaw: number; pitch: number; dx: number; dy: number } | null>(null);
  const letGo = useRef(0);
  const dragged = useRef(false);
  const steering = useRef(onSteering);
  steering.current = onSteering;
  const canSteer = useRef(steerable);
  canSteer.current = steerable;
  const yields = useRef(yieldDrag);
  yields.current = yieldDrag;

  const settle = useCallback((dt: number) => {
    const still = !motion.current;
    // Folded to its headline out of sight: at once.
    const atOnce = still || collapsedNow.current === "now";
    const kGrow = still ? 1 : 1 - Math.exp(-dt / GROW_MS);
    const r0 = radiusRef.current;
    let moving = false;
    const seen = new Set<string>();
    for (const t of targets.current) {
      seen.add(t.id);
      let s = anim.current.get(t.id);
      if (!s) {
        s = { a: t.a, r: still ? r0 : 0 };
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

    // The open screen fits its details: straight away while it opens, smoothly when they change after.
    const fitTo = goalH.current;
    if (Math.abs(fitTo - fit.current) > 0.5) {
      fit.current = still || o.t < 1 ? fitTo : fit.current + (fitTo - fit.current) * (1 - Math.exp(-dt / FIT_MS));
      moving = true;
    } else fit.current = fitTo;

    // The children follow the subject's screen as its briefing folds away or comes back.
    const toBox = boxGoal.current;
    if (Math.abs(toBox - shownBoxH.current) > 0.5) {
      shownBoxH.current = still ? toBox : shownBoxH.current + (toBox - shownBoxH.current) * (1 - Math.exp(-dt / SLIDE_MS));
      moving = true;
    } else shownBoxH.current = toBox;

    // A child's screen that is no longer wanted shrinks back into it first. With a child chosen, the
    // briefing folds away and, once it mostly has, the child's screen grows out; with none, the
    // briefing unfolds once the child's screen has gone.
    const ko = kidOpen.current;
    const kw = kidWant.current;
    if (ko.id !== kw) {
      if (ko.t > 0) {
        ko.t = atOnce ? 0 : Math.max(0, ko.t - dt / KID_CLOSE_MS);
        moving = true;
      }
      if (ko.t <= 0) ko.id = kw;
    }
    // The briefing folds away for an open child, or to leave just the headline.
    const foldGoal = kw || collapsedNow.current ? 1 : 0;
    if (foldAt.current !== foldGoal && (foldGoal === 1 || ko.t <= 0)) {
      const by = dt / FOLD_MS;
      foldAt.current = atOnce ? foldGoal : foldGoal > foldAt.current ? Math.min(1, foldAt.current + by) : Math.max(0, foldAt.current - by);
      moving = true;
    }
    if (ko.id && ko.id === kw && ko.t < 1) {
      if (still || foldAt.current >= KID_AFTER) ko.t = still ? 1 : Math.min(1, ko.t + dt / KID_OPEN_MS);
      moving = true;
    }
    const kf = kidGoalH.current;
    if (Math.abs(kf - kidFit.current) > 0.5) {
      kidFit.current = still || ko.t < 1 ? kf : kidFit.current + (kf - kidFit.current) * (1 - Math.exp(-dt / FIT_MS));
      moving = true;
    } else kidFit.current = kf;
    // The children fade and light up; the briefing fades back in once no child is open.
    for (const g of kidGoals.current) {
      const ka = kidAnim.current.get(g.id);
      if (!ka || (ka.o === g.o && ka.on === g.on)) continue;
      const d = atOnce ? 1 : dt / KID_MS;
      ka.o = g.o > ka.o ? Math.min(g.o, ka.o + d) : Math.max(g.o, ka.o - d);
      ka.on = g.on > ka.on ? Math.min(g.on, ka.on + d) : Math.max(g.on, ka.on - d);
      moving = true;
    }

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
      // Keep turning the tree even if the page would like to scroll; let go when the drag has become a swipe away to HQ.
      onPanResponderTerminationRequest: () => yields.current?.current === true,
    });
  });

  const ids = branches.map((b) => b.id).join("|");
  const kidIds = kids.map((k) => k.id).join("|");
  useEffect(() => {
    kick();
  }, [kick, ids, R, reduceMotion, selected, openH, kidIds, kid, kidH, boxH, collapsed]);
  useEffect(() => {
    born.current = true;
  }, []);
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
      tap();
      onSelect(id);
    },
    [onSelect],
  );
  const chooseKid = useCallback(
    (id: string | null) => {
      if (!onKid) return;
      tap();
      onKid(id);
    },
    [onKid],
  );
  // Tapping the child whose screen is open only shows the tap (it presses in, with the same tick),
  // and its screen stays as it is (the owner asked for this in December 2026): its ✕, or the
  // scoop's own screen, closes it.
  const [pulse, setPulse] = useState<string | null>(null);
  const pulseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapOpenKid = useCallback((id: string) => {
    tap();
    // Held pressed in a moment, so even a quick tap shows it.
    setPulse(id);
    if (pulseTimer.current) clearTimeout(pulseTimer.current);
    pulseTimer.current = setTimeout(() => setPulse(null), PULSE_MS);
  }, []);
  useEffect(() => () => {
    if (pulseTimer.current) clearTimeout(pulseTimer.current);
  }, []);

  // The open screen keeps showing its own details while it shrinks back, even once another branch is chosen.
  const shown = useRef<{ id: string; node: ReactNode } | null>(null);
  if (selected && detail && open.current.id === selected) shown.current = { id: selected, node: detail };
  // The same for a child's screen.
  const shownKid = useRef<{ id: string; node: ReactNode } | null>(null);
  if (kid && kidDetail && kidOpen.current.id === kid) shownKid.current = { id: kid, node: kidDetail };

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
  const animOf = (b: Branch3D) => anim.current.get(b.id) ?? { a: targets.current.find((t) => t.id === b.id)?.a ?? 0, r: reduceMotion ? R : 0 };
  const placed = branches.map((b) => {
    const s = animOf(b);
    const angle = s.a + turned;
    const world = ringPoint(angle, s.r, L);
    const r = rest(world);
    const k = cardSize(r.scale) * Math.max(0.35, s.r / R);
    return { b, angle, near: r.depth, p: at(world), k, w: cardW * k, h: cardH(b) * k, pose: panePose(screenYaw + fanOf(angle), screenPitch, GLASS.depth * k) };
  });

  // The subject's screen turns and leans a little less than the rest, about its top edge when it
  // hangs (a finished scoop) and its bottom edge when it stands on the trunk.
  const subjectYaw = GLASS.subjectFollow * yawDeg;
  const subjectPitch = GLASS.subjectFollow * pitchDeg - GLASS.leanBack;
  const subjectPose = panePose(subjectYaw, subjectPitch);
  // There are no trunk and ring with everything on the subject's screen.
  const trunkO = flat ? 0 : 1;

  // ---- The children ----
  // Side by side under the subject's screen, each hanging from the middle of its bottom edge on a
  // pipe (straight down, across, and down). They turn and lean like it, face a little outward, and
  // sit a little in front of it.
  // The subject's screen's height now: its title, and as much of its briefing as hasn't folded away.
  // The arms and children hang from exactly this edge, so they stay joined to it as it folds.
  const foldE = easeInOut(foldAt.current);
  // Folded before its parts are measured (it opened as just its headline), the briefing is hidden
  // from the first frame, and measured where it hangs loose inside the fold.
  const clipH = flat && (parts || foldAt.current > 0) ? (parts?.inside ?? 0) * (1 - foldE) : undefined;
  const boxShown = flat && parts ? 2 * BOX_BORDER + parts.head + clipH! : shownBoxH.current;
  const foot = { x: root.x, y: padTop + boxShown * subjectPose.scaleY };
  const kidTop = padTop + boxShown + CHILDREN.arm;
  const kidRow = flat ? childSpots(width, kids.length) : [];
  const kidAt = (flat ? kids : []).map((k, i) => {
    const spot = kidRow[i]!;
    const side = Math.sign(spot.x - root.x);
    const x = childShift(spot.x, root.x, GLASS.subjectFollow * yaw);
    const yawK = subjectYaw + side * GLASS.fan * 0.5;
    const pose = panePose(yawK, subjectPitch, GLASS.depth * 0.6);
    // Its pipe comes straight down to the middle of its top edge, which stays put as it turns.
    return { k, x, w: spot.w, yaw: yawK, pose, end: { x, y: kidTop } };
  });

  // The open branch's screen grows from its place at the front of the ring into a screen across the
  // phone. Open, it holds still while the tree sways, and only turns a little when it is dragged.
  const o = open.current;
  const opening = o.id && o.t > 0 ? (placed.find((q) => q.b.id === o.id) ?? null) : null;
  let sheet: { left: number; top: number; w: number; h: number; corner: number; pose: PanePose; e: number; t: number } | null = null;
  // The stage holds the ring, or the subject's screen and its children.
  let stageH = flat ? padTop + (parts ? boxShown : Math.max(boxH, boxShown)) + (kidAt.length ? CHILDREN.arm + CHILDREN.h : 0) + BELOW : layout.height;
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

  // An open child's screen grows out of the child: it slides down under the children and widens
  // across the phone, then grows down to fit what it holds. Open, it holds still while the tree sways.
  const ko = kidOpen.current;
  const kidOpening = ko.id && ko.t > 0 ? (kidAt.find((q) => q.k.id === ko.id) ?? null) : null;
  let kidSheet: { left: number; top: number; w: number; h: number; corner: number; pose: PanePose; e: number; t: number; down: number } | null = null;
  if (kidOpening) {
    const e = easeInOut(clamp01(ko.t / 0.55));
    const eDown = easeInOut(clamp01((ko.t - 0.25) / 0.75));
    const top = lerp(kidTop, kidTop + CHILDREN.h + CHILDREN.open, e);
    const h = lerp(CHILDREN.h, Math.max(CHILDREN.h, kidFit.current), eDown);
    kidSheet = {
      e,
      t: ko.t,
      down: eDown,
      left: lerp(kidOpening.x - kidOpening.w / 2, OPEN_X, e),
      top,
      w: lerp(kidOpening.w, width - 2 * OPEN_X, e),
      h,
      corner: lerp(KID_RADIUS, OPEN_RADIUS, e),
      pose: panePose(
        lerp(kidOpening.yaw, GLASS.subjectFollow * hand.yaw, e),
        lerp(subjectPitch, GLASS.subjectFollow * hand.pitch - GLASS.leanBack, e),
        lerp(GLASS.depth * 0.6, GLASS.depth, e),
      ),
    };
    stageH = Math.max(stageH, top + h * Math.cos(GLASS.leanBack * DEG) + OPEN_BELOW);
  }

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

  /** A branch's screen, and the line it hangs from, to the hub. */
  const pushCard = (
    key: string,
    q: { b: Branch3D; p: { x: number; y: number; depth: number }; k: number; w: number; h: number; pose: PanePose },
    o: number,
    lineO: number,
    from: { x: number; y: number },
    isSel: boolean,
    onPress?: () => void,
  ) => {
    const { b, p, k, w: cw, h: ch, pose } = q;
    const radius = 12 * k;
    const look = glassLook(b.color, c.glass, isSel || b.glow ? "strong" : "normal");
    // The line stops where it meets the screen, so it doesn't show through the glass.
    const joint = edgePoint(from, p, cw * pose.scaleX, ch * pose.scaleY);
    layers.push({ depth: p.depth - 0.0002, node: <Line key={`${key}spoke`} a={from} b={joint} color={b.color} width={2.6 * k} opacity={lineO} /> });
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
    const o = (isSel ? 1 : selected ? 0.55 : 0.72 + 0.28 * q.near) * (1 - (1 - BEHIND) * behind);
    pushCard(`b-${b.id}-`, q, o, isSel ? 1 : 0.85 * o, hub, isSel, () => choose(isSel ? null : b.id));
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

  // The children, joined to the scoop's screen by 3D pipes that run straight down and straight
  // across, like a family tree's lines: down from the middle of its bottom edge, across, and down to
  // the middle of each child's top edge. The open one lights up, and its pipe is the way you just
  // came: violet at the subject, blue at the child; the other one and its pipe fade.
  const armNodes: ReactNode[] = [];
  const kidNodes: ReactNode[] = [];
  if (kidAt.length) {
    const metal = pipeMetal(c);
    // Drawn in this order, so joints hide the seams between pipes and the lit pipe lies over the rest.
    const pipes: ReactNode[] = [];
    const joints: ReactNode[] = [];
    const litPipes: ReactNode[] = [];
    const litJoints: ReactNode[] = [];
    const tops: ReactNode[] = [];
    let footColor = metal;
    // The pipe across runs this far down, between the scoop's screen and the children.
    const barY = foot.y + (kidTop - foot.y) * CHILDREN.bar;
    const tee = { x: foot.x, y: barY };
    const routes = kidAt.map((q) => elbowPath(foot, q.end, barY));
    // The pipe down from the scoop's screen is shared, so it's drawn once, at full strength.
    const shared = kidAt.some((q) => Math.abs(q.end.x - foot.x) >= 0.5);
    // The pipe down from the scoop's screen and its collar fade with the children (folded to its headline).
    const kidsO = Math.max(0, ...kidAt.map((q) => kidAnim.current.get(q.k.id)?.o ?? 1));
    if (shared) {
      pipes.push(<Pipe key="trunk" a={foot} b={tee} color={metal} opacity={kidsO} />);
      joints.push(<Joint key="tee" at={tee} color={metal} opacity={kidsO} />);
    }
    // As the briefing folds, the chosen child's pipe lights from the subject's screen down to the
    // child, a light running ahead of it.
    const reach = foldE;
    kidAt.forEach((q, i) => {
      const { o: ko2, on } = kidAnim.current.get(q.k.id) ?? { o: 1, on: 0 };
      const route = routes[i]!;
      const pieces = pathPieces(route);
      // Its own part of the route: from where it leaves the shared pipe down (all of it, when it's straight under the trunk).
      (shared ? pieces.slice(1) : pieces).forEach((piece, n) => pipes.push(<Pipe key={`arm-${q.k.id}-${n}`} a={piece.a} b={piece.b} color={metal} opacity={ko2} />));
      if (route.length > 3) joints.push(<Joint key={`corner-${q.k.id}`} at={route[2]!} color={metal} opacity={ko2} />);
      const lit = on > 0 && reach > 0.01;
      const glow = Math.min(1, on * 2);
      if (lit) {
        const shown = pathUpTo(route, reach);
        shown.pieces.forEach((piece, n) =>
          litPipes.push(
            <Pipe
              key={`path-${q.k.id}-${n}`}
              a={piece.a}
              b={piece.b}
              color={c.hue.blue}
              along={[mix(c.hue.violet, c.hue.blue, piece.from), mix(c.hue.violet, c.hue.blue, piece.to)]}
              opacity={ko2 * glow}
            />,
          ),
        );
        // The corners it has passed light up too.
        route.slice(1, -1).forEach((corner, n) => {
          const at = pieces[n]?.to ?? 1;
          if (at <= reach) litJoints.push(<Joint key={`litcorner-${q.k.id}-${n}`} at={corner} color={mix(c.hue.violet, c.hue.blue, at)} opacity={ko2 * glow} />);
        });
        if (reach < 0.99 && !reduceMotion) tops.push(<Spark key={`spark-${q.k.id}`} at={shown.tip} color={c.hue.blue} opacity={glow * Math.sin(Math.PI * Math.max(0.15, reach))} />);
      }
      // Where the pipe meets the child: a collar on its top edge.
      tops.push(<Collar key={`collar-${q.k.id}`} at={{ x: q.end.x, y: q.end.y - COLLAR_H / 2 }} color={on > 0.5 ? c.hue.blue : metal} opacity={ko2} />);
      kidNodes.push(
        <ChildBox
          key={`kid-${q.k.id}`}
          kid={q.k}
          x={q.x}
          top={kidTop}
          width={q.w}
          height={CHILDREN.h}
          pose={q.pose}
          opacity={ko2}
          on={on}
          pressedIn={pulse === q.k.id}
          onPress={() => (kid === q.k.id ? tapOpenKid(q.k.id) : chooseKid(q.k.id))}
        />,
      );
      if (on > 0.5) footColor = c.hue.violet;
    });
    // Where the pipe leaves the scoop's screen: a collar on its bottom edge.
    tops.push(<Collar key="foot" at={{ x: foot.x, y: foot.y + COLLAR_H / 2 }} color={footColor} opacity={kidsO} />);
    armNodes.push(...pipes, ...joints, ...litPipes, ...litJoints, ...tops);
  }

  // The open child's screen, joined to its child by a short blue pipe, the way you came.
  let kidSheetNode: ReactNode = null;
  if (kidOpening && kidSheet) {
    const q = kidOpening;
    const { left, top, w, h, corner, pose, e, t, down } = kidSheet;
    const look = glassLook(q.k.color, c.glass, "strong");
    const closedFade = 1 - clamp01(t / 0.3);
    const openFade = clamp01((t - 0.5) / 0.4);
    const content = shownKid.current?.id === q.k.id ? shownKid.current.node : null;
    const origin = "50% 0%";
    // The stem, a pipe as wide as the others, runs straight down from the middle of the child's bottom
    // edge to the open screen's top edge (across and down if they don't line up), once there is room.
    const from = { x: q.x, y: kidTop + CHILDREN.h * q.pose.scaleY };
    const toX = Math.max(left + corner + 6, Math.min(left + w - corner - 6, q.x));
    const to = { x: toX, y: top + (toX - (left + w / 2)) * pose.scaleX * Math.tan(pose.skewY * DEG) };
    const stem = to.y - from.y > PIPE ? e : 0;
    const stemRoute = elbowPath(from, to);
    // While it grows (or shrinks): a light runs down the stem, the glass glows at its edges, and a
    // scan line rides its bottom edge down.
    const opening = kid === q.k.id;
    const glow = reduceMotion ? 0 : Math.sin(Math.PI * clamp01(t));
    const scan = reduceMotion ? 0 : Math.sin(Math.PI * down);
    const runner = opening && !reduceMotion && t < 0.5 ? clamp01(t / 0.5) : null;
    kidSheetNode = (
      <>
        {stem > 0.02 ? (
          <>
            {pathPieces(stemRoute).map((piece, n) => (
              <Pipe key={`stem-${n}`} a={piece.a} b={piece.b} color={c.hue.blue} opacity={stem} />
            ))}
            {stemRoute.slice(1, -1).map((p, n) => (
              <Joint key={`stemcorner-${n}`} at={p} color={c.hue.blue} opacity={stem} />
            ))}
            <Collar at={{ x: from.x, y: from.y + COLLAR_H / 2 }} color={c.hue.blue} opacity={stem} />
            <Collar at={{ x: to.x, y: to.y - COLLAR_H / 2 }} color={c.hue.blue} opacity={stem} />
            {runner !== null ? <Spark at={pathUpTo(stemRoute, runner).tip} color={c.hue.blue} opacity={Math.sin(Math.PI * Math.max(0.15, runner))} /> : null}
          </>
        ) : null}
        <Edge left={left} top={top} width={w} height={h} radius={corner} line={1.5} pose={pose} color={look.edge} back={look.back} origin={origin} />
        <View
          style={[
            styles.sheet,
            {
              left,
              top,
              width: w,
              height: h,
              borderRadius: corner,
              backgroundColor: look.fill,
              backgroundImage: look.sheen,
              boxShadow: glow > 0.01 ? `${look.shadow}, 0px 0px ${(24 * glow).toFixed(1)}px ${(3 * glow).toFixed(1)}px ${withAlpha(c.hue.blue, 0.7 * glow)}` : look.shadow,
              transform: turn(pose),
              transformOrigin: origin,
            },
          ]}
        >
          <View style={[styles.clip, { borderRadius: corner }]}>
            {/* Smoked glass behind the words, so a screen full of text stays easy to read. */}
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(c.glass.tint, 0.55), opacity: e }]} />
            {scan > 0.01 ? <ScanLine color={c.hue.blue} opacity={scan} /> : null}
            {closedFade > 0 ? (
              <View pointerEvents="none" style={[styles.closedKid, { width: q.w, height: CHILDREN.h, opacity: closedFade }]}>
                <Text style={[styles.kidTitle, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15}>
                  {q.k.title}
                </Text>
              </View>
            ) : null}
            <View
              pointerEvents={openFade < 0.99 ? "none" : "box-none"}
              style={[styles.details, { width: width - 2 * OPEN_X, opacity: openFade }]}
              onLayout={(ev) => {
                const next = Math.ceil(ev.nativeEvent.layout.height);
                if (Math.abs(next - kidH) > 1) setKidH(next);
              }}
            >
              {content}
            </View>
          </View>
          <View pointerEvents="none" style={[styles.sheetBorder, { borderRadius: corner, borderColor: look.border, borderWidth: lerp(2.5, 2, e) }]} />
        </View>
      </>
    );
  }

  // The arm to HQ (the owner asked for this in December 2026; lib/travel.ts): a short piece of it
  // runs in from the phone's edge on HQ's side (the left for a product scoop, the right for a post
  // scoop) to the subject's screen, meeting it near the top of its title, always at the same height
  // (`TRAVEL.attach`). The page around the stage draws the rest of it while moving to or from HQ.
  const hqId = hq?.id ?? null;
  const hqSide: Side = hq?.side ?? 1;
  const headMid = TRAVEL.attach - padTop;
  const reachX = -hqSide * (boxW / 2) * subjectPose.scaleX;
  const attach = {
    x: root.x + reachX,
    y: padTop + headMid * subjectPose.scaleY + reachX * Math.tan(subjectPose.skewY * DEG),
  };
  // How the screen is laid out, once measured, so a drawing of it is right from its first frame.
  const tellLayout = useRef(onLayoutKnown);
  tellLayout.current = onLayoutKnown;
  useEffect(() => {
    if (flat && parts) tellLayout.current?.({ boxH, parts });
  }, [flat, boxH, parts]);
  let hqNode: ReactNode = null;
  if (hqId && flat) {
    const metal = pipeMetal(c);
    hqNode =
      hqSide === 1 ? (
        <>
          <Pipe a={{ x: -PIPE, y: attach.y }} b={attach} color={metal} />
          <Collar at={{ x: attach.x - COLLAR_H / 2, y: attach.y }} color={metal} upright />
        </>
      ) : (
        <>
          <Pipe a={attach} b={{ x: width + PIPE, y: attach.y }} color={metal} />
          <Collar at={{ x: attach.x + COLLAR_H / 2, y: attach.y }} color={metal} upright />
        </>
      );
  }

  return (
    <View style={[styles.stage, { height: Math.ceil(stageH) }]} {...pan.panHandlers}>
      <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {layers.map((l) => l.node)}
      {armNodes}
      {kidNodes}
      {kidSheetNode}
      {sheetNode}
      <SubjectBox
        head={head}
        x={root.x}
        bottom={layout.rootY}
        width={boxW}
        pose={subjectPose}
        hangs={flat}
        inside={inside}
        insideOpacity={1 - clamp01(foldAt.current / 0.7)}
        clip={clipH}
        fold={reduceMotion ? 0 : foldE}
        hangTop={flat ? padTop : undefined}
        initialH={initialLayout?.boxH}
        initialParts={initialLayout?.parts ?? undefined}
        onParts={(next) => {
          setParts((cur) => (cur && Math.abs(cur.head - next.head) < 0.5 && Math.abs(cur.inside - next.inside) < 0.5 ? cur : next));
        }}
        reduceMotion={reduceMotion}
        onHeight={(h) => {
          // The first height is where the children start; after that they follow it smoothly.
          if (!measured.current) {
            measured.current = true;
            shownBoxH.current = h;
          }
          setBoxH(h);
        }}
        onPress={() => {
          if (selected) return choose(null);
          if (kid) return chooseKid(null);
          if (!onHead) return;
          tap();
          onHead();
        }}
      />
      </View>
      {hqNode}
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
 * A child of a finished scoop (Ask AI, Similar Products, Trending Posts) on a small glass
 * screen under it, with just its name. It hangs on its arm, so it turns and leans about its top edge,
 * like the subject's screen. Open (`on`, 0–1), it lights up: brighter glass and a thicker edge.
 */
function ChildBox({
  kid,
  x,
  top,
  width,
  height,
  pose,
  opacity = 1,
  on = 0,
  pressedIn = false,
  onPress,
}: {
  kid: Kid3D;
  x: number;
  top: number;
  width: number;
  height: number;
  pose: PanePose;
  opacity?: number;
  on?: number;
  /** Shown pressed in, as it is while a finger is on it (after a tap on the open child). */
  pressedIn?: boolean;
  onPress(): void;
}) {
  const c = useColors();
  const look = glassLook(kid.color, c.glass, on > 0.5 ? "strong" : "normal");
  const left = x - width / 2;
  const origin = "50% 0%";
  const open = on > 0.5;
  return (
    <>
      <Edge left={left} top={top} width={width} height={height} radius={KID_RADIUS} line={1.5} pose={pose} color={look.edge} back={look.back} origin={origin} opacity={opacity} />
      <Pressable
        onPress={onPress}
        // Faded away (its scoop folded to just its headline), it can't be tapped or read out.
        disabled={opacity < 0.05}
        importantForAccessibility={opacity < 0.05 ? "no-hide-descendants" : "auto"}
        accessibilityElementsHidden={opacity < 0.05}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={kid.title}
        accessibilityHint={open ? "Its screen is open underneath" : "Opens its screen underneath"}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [
          styles.kid,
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
            opacity: pressed || pressedIn ? 0.7 * opacity : opacity,
            transform: turn(pose),
            transformOrigin: origin,
          },
        ]}
      >
        <Text style={[styles.kidTitle, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15}>
          {kid.title}
        </Text>
      </Pressable>
    </>
  );
}

/** The top of the tree: what was scooped, with its score, on a glass screen that stays put. */
function SubjectBox({
  head,
  x,
  bottom,
  width,
  pose,
  hangs,
  inside,
  insideOpacity,
  clip,
  fold = 0,
  hangTop,
  reduceMotion,
  initialH,
  initialParts,
  onHeight,
  onParts,
  onPress,
}: {
  head: Head3D;
  x: number;
  bottom: number;
  width: number;
  pose: PanePose;
  /** A full screen (everything on it) hangs from its top edge; otherwise it stands on the trunk. */
  hangs: boolean;
  /** Everything about the scoop, under its title. */
  inside?: ReactNode;
  insideOpacity: number;
  /** How much of the briefing shows, as it folds away into the title (all of it when missing). */
  clip?: number;
  /** How far the briefing has folded away (0–1, eased), for the scan line riding its edge. */
  fold?: number;
  /** Where a hanging screen's top edge is (it stays put as the screen folds). */
  hangTop?: number;
  reduceMotion: boolean;
  /** Its height and its parts' heights as measured before (a drawing of the screen during a move), so its first frame is right. */
  initialH?: number;
  initialParts?: { head: number; inside: number };
  onHeight(h: number): void;
  /** The title's and the briefing's own heights, as measured. */
  onParts?(parts: { head: number; inside: number }): void;
  onPress(): void;
}) {
  const c = useColors();
  const [h, setH] = useState(initialH ?? 70);
  // The title's and the briefing's own heights: the screen's height is worked out from them each frame.
  const parts = useRef(initialParts ? { ...initialParts } : { head: 0, inside: 0 });
  const tellParts = useRef(onParts);
  tellParts.current = onParts;
  const measure = (part: "head" | "inside", next: number) => {
    if (Math.abs(next - parts.current[part]) <= 0.5) return;
    parts.current[part] = next;
    if (parts.current.head > 0) tellParts.current?.({ ...parts.current });
  };
  const hasInside = Boolean(inside);
  useEffect(() => {
    if (!hasInside) measure("inside", 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasInside]);
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!head.working || reduceMotion) return;
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [pulse, head.working, reduceMotion]);
  const look = glassLook(head.color, c.glass, head.working ? "strong" : "normal");
  const left = x - width / 2;
  // Folding, its height is worked out (so the arms under it stay on its edge), not waited for.
  const boxH = clip !== undefined && parts.current.head > 0 ? 2 * BOX_BORDER + parts.current.head + clip : h;
  const top = hangs && hangTop !== undefined ? hangTop : bottom - boxH;
  // It stands on the trunk, so it turns and leans about its bottom edge; a full screen hangs from its top edge.
  const origin = hangs ? "50% 0%" : "50% 100%";
  return (
    <>
      <Edge left={left} top={top} width={width} height={boxH} radius={16} line={1.5} pose={pose} color={look.edge} back={look.back} origin={origin} />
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
      <Pressable onPress={onPress} accessible={false} style={styles.boxRow} onLayout={(e) => measure("head", e.nativeEvent.layout.height)}>
        {head.portrait || head.thumbnail || head.thumbnailSource ? (
          <Pressable
            onPress={head.onOpenImage}
            disabled={!head.onOpenImage}
            hitSlop={6}
            accessibilityRole="imagebutton"
            accessibilityLabel="What was scooped"
            accessibilityHint={head.onOpenImage ? "Opens it full size" : undefined}
          >
            <Image source={head.portrait ?? (head.thumbnail ? { uri: head.thumbnail } : head.thumbnailSource!)} style={[styles.thumb, { backgroundColor: c.surface2 }]} resizeMode="cover" />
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
          {head.dateline ? (
            <Text style={[styles.sub, { color: c.text3 }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>
              {head.dateline}
            </Text>
          ) : null}
        </View>
        {/* The score on its own, in the verdict's color, with no circle around it (the owner asked for this in December 2026). It pulses while scooping. */}
        <Animated.View
          style={[styles.scoreBox, head.working && !reduceMotion ? { opacity: pulse.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.4, 1] }) } : null]}
          accessible
          accessibilityLabel={head.label}
        >
          <Text
            style={[styles.scoreText, { color: head.color, textShadowColor: withAlpha(head.color, 0.5) }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.2}
          >
            {head.value}
          </Text>
        </Animated.View>
      </Pressable>
      {/* Everything about the scoop, under its title on this same screen. It folds away into the title
          while a child's screen is open, a scan line riding its edge. */}
      {inside ? (
        <View
          pointerEvents={insideOpacity < 0.99 ? "none" : "box-none"}
          importantForAccessibility={insideOpacity < 0.05 ? "no-hide-descendants" : "auto"}
          accessibilityElementsHidden={insideOpacity < 0.05}
          style={[styles.insideClip, clip !== undefined ? { height: clip } : null]}
        >
          {/* Once its height is known, the briefing hangs loose inside the fold so it always lays out
              full height: on the iPhone, text squeezed into a folded box measures as if it were
              that short, and the briefing then never unfolded again. */}
          <View
            onLayout={(e) => measure("inside", e.nativeEvent.layout.height)}
            style={[styles.inside, clip !== undefined ? styles.insideLoose : null, { borderTopColor: look.border, opacity: insideOpacity }]}
          >
            {inside}
          </View>
          {fold > 0.005 && fold < 0.995 ? <ScanLine color={c.hue.blue} opacity={Math.sin(Math.PI * fold)} /> : null}
        </View>
      ) : null}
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
  boxRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 10 },
  inside: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 2 },
  insideClip: { overflow: "hidden" },
  insideLoose: { position: "absolute", top: 0, left: 0, right: 0 },
  scan: { position: "absolute", left: 0, right: 0, bottom: 0, height: 44 },
  scanWash: { position: "absolute", left: 0, right: 0, bottom: 0, height: 44 },
  scanLine: { position: "absolute", left: 8, right: 8, bottom: 1, height: 2, borderRadius: 1 },
  kid: { position: "absolute", justifyContent: "center", alignItems: "center", paddingHorizontal: 12, borderRadius: KID_RADIUS },
  kidTitle: { fontSize: 14.5, fontWeight: "800", lineHeight: 19, textAlign: "center" },
  closedKid: { position: "absolute", left: 0, top: 0, justifyContent: "center", alignItems: "center", paddingHorizontal: 12 },
  flex: { flex: 1 },
  // The scoop's portrait: upright (3:4), at the top left (the owner asked for this in December 2026).
  thumb: { width: 57, height: 76, borderRadius: 9 },
  boxText: { flex: 1, gap: 2 },
  subject: { fontSize: 16, fontWeight: "800", lineHeight: 21 },
  sub: { fontSize: 12.5, lineHeight: 16 },
  subStrong: { fontSize: 13, fontWeight: "700" },
  scoreBox: { minWidth: ROOT_D, alignItems: "center", justifyContent: "center" },
  scoreText: { fontSize: 30, lineHeight: 36, fontWeight: "800", fontVariant: ["tabular-nums"], textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 10 },
});
