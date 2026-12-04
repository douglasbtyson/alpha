import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Animated, Easing, PanResponder, Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import { useColors } from "../lib/theme";
import { GEOMETRY, angleDiff, faceYaw, layoutTree3D, project, rotate, type Projected } from "../lib/tree3d";

export interface Branch3D {
  id: string;
  title: string;
  badge?: string;
  icon: string;
  /** The colour of the branch's links. */
  color: string;
  /** One dot per finding, in its own colour (the text is in the panel underneath). */
  leaves: { color: string }[];
  /** Draw attention to this branch (the step a running check is on). */
  glow?: boolean;
}

export interface Root3D {
  value: string;
  label: string;
  color: string;
  soft: string;
  /** A check still running: the root pulses. */
  working?: boolean;
}

interface Props {
  root: Root3D;
  branches: Branch3D[];
  selected: string | null;
  onSelect(id: string | null): void;
  /** "intro" turns the tree for a few seconds; "always" keeps it turning (a running check). */
  spin: "intro" | "always";
  reduceMotion: boolean;
  height: number;
}

const DRAG = 0.0095; // radians per point dragged
const PITCH = 0.3; // looking a little down on the tree
const DISTANCE = 900;
const SPIN = 0.00032; // radians per millisecond
const INTRO_MS = 9000;
const RESUME_MS = 3500;
const PAD_TOP = 44;
const PAD_BOTTOM = 34;
const ROOT_D = 60;
const LABEL_W = 136;
const START_YAW = -0.25;

function Line({ a, b, color, width, opacity }: { a: Projected; b: Projected; color: string; width: number; opacity: number }) {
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
        backgroundColor: color,
        opacity,
        transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
      }}
    />
  );
}

/**
 * The evidence tree in 3D: the verdict at the top of a trunk, a coloured branch for each part of the
 * check spiralling round it, and each branch's findings hanging below it. Drag sideways to turn it;
 * tap a branch to bring it round to the front.
 */
export function Tree3D({ root, branches, selected, onSelect, spin, reduceMotion, height }: Props) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [touched, setTouched] = useState(false);
  const shape = branches.map((b) => `${b.id}:${b.leaves.length}`).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const scene = useMemo(() => layoutTree3D(branches.map((b) => ({ id: b.id, leaves: b.leaves.length }))), [shape]);
  const byId = useMemo(() => new Map(branches.map((b) => [b.id, b])), [branches]);

  const cam = useRef({
    yaw: START_YAW,
    vyaw: 0,
    target: null as number | null,
    dragging: false,
    auto: !reduceMotion,
    until: spin === "always" ? Number.POSITIVE_INFINITY : Date.now() + INTRO_MS,
    pauseUntil: 0,
  });
  const frame = useRef<number | null>(null);
  const last = useRef(0);

  const step = useCallback((t: number) => {
    const s = cam.current;
    const dt = Math.min(48, last.current ? t - last.current : 16);
    last.current = t;
    const now = Date.now();
    let moving = false;
    if (!s.dragging) {
      if (s.target !== null) {
        const d = angleDiff(s.yaw, s.target);
        s.yaw += d * (1 - Math.exp(-dt / 170));
        if (Math.abs(d) < 0.002) s.target = null;
        moving = true;
      } else if (Math.abs(s.vyaw) > 1e-5) {
        s.yaw += s.vyaw * dt;
        s.vyaw *= Math.exp(-dt / 450);
        moving = true;
      } else if (s.auto && now < s.until && now > s.pauseUntil) {
        s.yaw += SPIN * dt;
        moving = true;
      }
    }
    if (moving) redraw();
    // Keep the loop alive while a paused spin may resume.
    const waiting = s.auto && now < s.until;
    if (moving || waiting || s.dragging) frame.current = requestAnimationFrame(step);
    else {
      frame.current = null;
      last.current = 0;
    }
  }, []);

  const kick = useCallback(() => {
    if (frame.current === null) frame.current = requestAnimationFrame(step);
  }, [step]);

  useEffect(() => {
    const s = cam.current;
    s.auto = !reduceMotion;
    s.until = spin === "always" ? Number.POSITIVE_INFINITY : Date.now() + INTRO_MS;
    kick();
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, [kick, reduceMotion, spin]);

  // Bring the chosen branch round to the front.
  useEffect(() => {
    if (!selected) return;
    const node = scene.nodes.find((n) => n.id === `branch-${selected}`);
    if (!node || node.angle === undefined) return;
    const s = cam.current;
    s.auto = spin === "always" && !reduceMotion;
    s.pauseUntil = Date.now() + RESUME_MS;
    s.vyaw = 0;
    const goal = s.yaw + angleDiff(s.yaw, faceYaw(node.angle));
    if (reduceMotion) {
      s.yaw = goal;
      redraw();
    } else {
      s.target = goal;
      kick();
    }
  }, [selected, scene, kick, reduceMotion, spin]);

  const choose = useCallback(
    (id: string | null) => {
      if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
      setTouched(true);
      onSelect(id);
    },
    [onSelect],
  );

  const gesture = useRef(0);
  const pan = useMemo(() => {
    const sideways = (_e: unknown, g: { dx: number; dy: number }) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy);
    return PanResponder.create({
      onMoveShouldSetPanResponder: sideways,
      onMoveShouldSetPanResponderCapture: sideways,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const s = cam.current;
        s.dragging = true;
        s.target = null;
        s.vyaw = 0;
        s.pauseUntil = Number.POSITIVE_INFINITY;
        if (spin !== "always") s.auto = false;
        gesture.current = s.yaw;
        setTouched(true);
        kick();
      },
      onPanResponderMove: (_e, g) => {
        cam.current.yaw = gesture.current + g.dx * DRAG;
        redraw();
      },
      onPanResponderRelease: (_e, g) => {
        const s = cam.current;
        s.dragging = false;
        s.pauseUntil = Date.now() + RESUME_MS;
        if (!reduceMotion) s.vyaw = g.vx * DRAG;
        kick();
      },
      onPanResponderTerminate: () => {
        const s = cam.current;
        s.dragging = false;
        s.pauseUntil = Date.now() + RESUME_MS;
      },
    });
  }, [kick, reduceMotion, spin]);

  // ---- Place the scene for this frame ----
  const { yaw } = cam.current;
  // Tipping the tree brings the front of the lowest branches further down, and perspective
  // enlarges them a little: leave room for both.
  const sway = GEOMETRY.radius * Math.sin(PITCH);
  const fit = Math.min(1, (height - PAD_TOP - PAD_BOTTOM) / Math.max(1, (scene.bottom + sway) * 1.08));
  const view = { cx: width / 2, top: PAD_TOP, fit, distance: DISTANCE, pivotY: scene.bottom / 2, reach: GEOMETRY.radius * 1.25 };
  const at = new Map<string, Projected>();
  if (width) for (const n of scene.nodes) at.set(n.id, project(rotate(n.pos, yaw, PITCH, view.pivotY), view));

  const dim = (branch: string | null) => (selected && branch && branch !== selected ? 0.4 : 1);
  const edges = width
    ? scene.edges
        .map((e) => ({ e, a: at.get(e.from)!, b: at.get(e.to)! }))
        .sort((p, q) => p.a.depth + p.b.depth - (q.a.depth + q.b.depth))
    : [];
  const nodes = width ? scene.nodes.filter((n) => n.kind !== "joint" && n.kind !== "root").sort((a, b) => at.get(a.id)!.depth - at.get(b.id)!.depth) : [];
  const rootAt = at.get("root");

  return (
    <View
      style={[styles.stage, { height, backgroundColor: c.bg, borderBottomColor: c.border }]}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      {...pan.panHandlers}
    >
      {edges.map(({ e, a, b }, i) => {
        if (e.kind === "trunk") return <Line key={i} a={a} b={b} color={c.borderStrong} width={4} opacity={1} />;
        const br = byId.get(e.branch ?? "");
        const depth = (a.depth + b.depth) / 2;
        return (
          <Line
            key={i}
            a={a}
            b={b}
            color={br?.color ?? c.tone.neutral}
            width={(e.kind === "branch" ? 3.2 : 2.2) * Math.min(1.15, (a.scale + b.scale) / 2) * Math.max(0.7, fit)}
            opacity={(0.3 + 0.7 * depth) * dim(e.branch)}
          />
        );
      })}

      {nodes.map((n) => {
        const p = at.get(n.id)!;
        const br = byId.get(n.branch ?? "");
        if (!br) return null;
        const o = (0.3 + 0.7 * p.depth) * dim(n.branch);
        const s = Math.min(1.15, p.scale) * Math.max(0.75, fit);
        const isSel = selected === n.branch;
        const right = p.x >= view.cx;
        if (n.kind === "more") {
          return (
            <Text key={n.id} pointerEvents="none" style={[styles.more, { left: p.x - 20, top: p.y - 8, color: br.color, opacity: o }]}>
              +{n.hidden}
            </Text>
          );
        }
        if (n.kind === "leaf") {
          const d = (isSel ? 11 : 9) * s;
          const leaf = br.leaves[Number(n.id.split("-").pop())];
          return (
            <View
              key={n.id}
              pointerEvents="none"
              style={[styles.dot, { left: p.x - d / 2, top: p.y - d / 2, width: d, height: d, borderRadius: d / 2, backgroundColor: leaf?.color ?? br.color, opacity: o }]}
            />
          );
        }
        // A branch: its icon bubble, and its name beside it.
        const d = (isSel ? 36 : 30) * s;
        const roomRight = width - (p.x + d / 2 + 6);
        const roomLeft = p.x - d / 2 - 6;
        const onRight = right ? roomRight >= 96 || roomRight >= roomLeft : roomLeft < 96 && roomRight > roomLeft;
        const labelW = Math.min(LABEL_W, onRight ? roomRight : roomLeft);
        const showLabel = isSel || p.depth > 0.32;
        return (
          <View key={n.id} pointerEvents="box-none" style={StyleSheet.absoluteFill}>
            <Pressable
              onPress={() => choose(isSel ? null : br.id)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={`${br.title}${br.badge ? `, ${br.badge}` : ""}`}
              accessibilityState={{ selected: isSel }}
              style={[
                styles.bubble,
                {
                  left: p.x - d / 2,
                  top: p.y - d / 2,
                  width: d,
                  height: d,
                  borderRadius: d / 2,
                  borderColor: br.color,
                  borderWidth: isSel || br.glow ? 3 : 2,
                  backgroundColor: br.glow ? c.toneSoft.caution : c.surface,
                  opacity: Math.max(o, isSel ? 1 : 0),
                },
              ]}
            >
              <Text style={{ fontSize: 14 * s }}>{br.icon}</Text>
            </Pressable>
            {showLabel ? (
              <Pressable
                onPress={() => choose(isSel ? null : br.id)}
                hitSlop={4}
                importantForAccessibility="no"
                accessibilityElementsHidden
                style={[
                  styles.label,
                  onRight ? { left: p.x + d / 2 + 6 } : { left: p.x - d / 2 - 6 - labelW },
                  { top: p.y - 17 * s, width: labelW, alignItems: onRight ? "flex-start" : "flex-end", opacity: isSel ? 1 : Math.min(1, o + 0.1) },
                ]}
              >
                <Text numberOfLines={1} style={[styles.title, { fontSize: 14 * Math.min(1.08, s), color: c.text, textAlign: onRight ? "left" : "right" }]}>
                  {br.title}
                </Text>
                {br.badge ? (
                  <Text numberOfLines={1} style={[styles.badge, { fontSize: 12 * Math.min(1.08, s), color: br.color, textAlign: onRight ? "left" : "right" }]}>
                    {br.badge}
                  </Text>
                ) : null}
              </Pressable>
            ) : null}
          </View>
        );
      })}

      {rootAt ? <RootNode root={root} x={rootAt.x} y={rootAt.y} reduceMotion={reduceMotion} onPress={() => choose(null)} /> : null}

      {!touched && branches.length ? (
        <Text pointerEvents="none" style={[styles.hint, { color: c.text3 }]}>
          Drag sideways to turn the tree · tap a branch to open it
        </Text>
      ) : null}
    </View>
  );
}

function RootNode({ root, x, y, reduceMotion, onPress }: { root: Root3D; x: number; y: number; reduceMotion: boolean; onPress(): void }) {
  const c = useColors();
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!root.working || reduceMotion) return;
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [pulse, root.working, reduceMotion]);
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {root.working && !reduceMotion ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.ring,
            {
              left: x - ROOT_D / 2,
              top: y - ROOT_D / 2,
              borderColor: root.color,
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
              transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }],
            },
          ]}
        />
      ) : null}
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${root.label}${root.value && root.value !== "–" ? `, ${root.value}` : ""}`}
        style={[styles.root, { left: x - ROOT_D / 2, top: y - ROOT_D / 2, borderColor: root.color, backgroundColor: root.soft }]}
      >
        <Text style={[styles.rootValue, { color: root.color }]} numberOfLines={1} adjustsFontSizeToFit>
          {root.value}
        </Text>
      </Pressable>
      <Text pointerEvents="none" numberOfLines={1} style={[styles.rootLabel, { left: x + ROOT_D / 2 + 8, top: y - 10, color: root.color }]}>
        {root.label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { overflow: "hidden", borderBottomWidth: StyleSheet.hairlineWidth },
  dot: { position: "absolute" },
  bubble: { position: "absolute", alignItems: "center", justifyContent: "center" },
  label: { position: "absolute" },
  title: { fontWeight: "700" },
  badge: { fontWeight: "600", marginTop: 1 },
  more: { position: "absolute", width: 40, textAlign: "center", fontSize: 11, fontWeight: "700" },
  root: { position: "absolute", width: ROOT_D, height: ROOT_D, borderRadius: ROOT_D / 2, borderWidth: 3, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  ring: { position: "absolute", width: ROOT_D, height: ROOT_D, borderRadius: ROOT_D / 2, borderWidth: 3 },
  rootValue: { fontSize: 22, fontWeight: "800", fontVariant: ["tabular-nums"] },
  rootLabel: { position: "absolute", fontSize: 17, fontWeight: "800", maxWidth: 170 },
  hint: { position: "absolute", bottom: 8, left: 0, right: 0, textAlign: "center", fontSize: 12.5 },
});
