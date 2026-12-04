import * as Haptics from "expo-haptics";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Image, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { swayAt } from "../lib/sway";
import { useColors } from "../lib/theme";
import { RING, angleDiff, cardWidth, project, ringAngle, ringPoint, rotate, stageLayout } from "../lib/tree3d";

export interface Branch3D {
  id: string;
  title: string;
  badge?: string;
  icon: string;
  /** The color of the branch and its card's edge. */
  color: string;
  /** Draw attention to this branch (the step a running check is on). */
  glow?: boolean;
}

export interface Head3D {
  /** In the circle: the score, or "…" while checking. */
  value: string;
  color: string;
  soft: string;
  /** What was checked. */
  subject: string;
  /** A small line under the subject (while checking: how long it has taken). */
  sub?: string;
  thumbnail?: string;
  /** Read out for the score, e.g. "Trust score 72, Mostly trustworthy". */
  label: string;
  /** A check still running: the score pulses. */
  working?: boolean;
}

interface Props {
  head: Head3D;
  branches: Branch3D[];
  selected: string | null;
  onSelect(id: string | null): void;
  reduceMotion: boolean;
  width: number;
  /** Where (across the screen) the open branch's details start, for the line that leads down to them. */
  dropX: number;
}

const PAD_TOP = 14;
/** Room under the front cards for the line down to an open branch's details. */
const BELOW = 30;
const ROOT_D = 46;
const LINE = 2;
/** Redraw the sway about 30 times a second: it moves a few points a second. */
const FRAME_MS = 33;
const DEG = Math.PI / 180;

function Line({ a, b, color, width, opacity = 1 }: { a: { x: number; y: number }; b: { x: number; y: number }; color: string; width: number; opacity?: number }) {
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
 * The check in 3D: what was checked in a box at the top of a trunk, and every branch spreading out
 * in a ring at the same height underneath it. The tree sways very slightly and slowly (never more
 * than 5°) and doesn't turn. New branches grow out from the trunk. Tap a branch to open it: a line
 * runs from it down to its details under the tree.
 */
export function Tree3D({ head, branches, selected, onSelect, reduceMotion, width, dropX }: Props) {
  const c = useColors();
  const [boxH, setBoxH] = useState(70);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const layout = stageLayout(width, boxH, PAD_TOP, BELOW, cardWidth(branches.length));
  const { radius: R, trunk: L } = layout;

  // Each branch eases to its place around the ring, and grows out from the trunk when it first appears.
  const anim = useRef(new Map<string, { a: number; r: number }>());
  const targets = useRef<{ id: string; a: number }[]>([]);
  targets.current = branches.map((b, i) => ({ id: b.id, a: ringAngle(i, branches.length) }));
  const radiusRef = useRef(R);
  radiusRef.current = R;
  const clock = useRef({ t: 0, last: 0, drawn: 0 });
  const frame = useRef<number | null>(null);
  const focused = useRef(true);
  const motion = useRef(!reduceMotion);
  motion.current = !reduceMotion;

  const settle = useCallback((dt: number) => {
    const k = motion.current ? 1 - Math.exp(-dt / 320) : 1;
    const r0 = radiusRef.current;
    let moving = false;
    const seen = new Set<string>();
    for (const t of targets.current) {
      seen.add(t.id);
      let s = anim.current.get(t.id);
      if (!s) {
        s = { a: t.a, r: motion.current ? 0 : r0 };
        anim.current.set(t.id, s);
      }
      const da = angleDiff(s.a, t.a);
      const dr = r0 - s.r;
      if (Math.abs(da) > 1e-3 || Math.abs(dr) > 0.3) {
        s.a += da * k;
        s.r += dr * k;
        moving = true;
      } else {
        s.a = t.a;
        s.r = r0;
      }
    }
    for (const id of [...anim.current.keys()]) if (!seen.has(id)) anim.current.delete(id);
    return moving;
  }, []);

  const step = useCallback(
    (t: number) => {
      const s = clock.current;
      const dt = s.last ? Math.min(64, t - s.last) : 16;
      s.last = t;
      s.t += dt;
      const moving = settle(dt);
      if (moving || (motion.current && t - s.drawn >= FRAME_MS)) {
        s.drawn = t;
        redraw();
      }
      if (focused.current && (motion.current || moving)) frame.current = requestAnimationFrame(step);
      else {
        frame.current = null;
        s.last = 0;
      }
    },
    [settle],
  );

  const kick = useCallback(() => {
    if (frame.current === null) frame.current = requestAnimationFrame(step);
  }, [step]);

  const shape = branches.map((b) => b.id).join("|");
  useEffect(() => {
    kick();
  }, [kick, shape, R, reduceMotion]);
  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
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

  // ---- Place the scene for this frame ----
  const sway = reduceMotion ? { yaw: 0, pitch: 0 } : swayAt(clock.current.t / 1000);
  const yaw = sway.yaw * DEG;
  const pitch = RING.pitch + sway.pitch * DEG;
  const { view } = layout;
  const at = (p: { x: number; y: number; z: number }) => project(rotate(p, yaw, pitch, L), view);
  // Card sizes come from the tree at rest, so text doesn't change size as it sways.
  const rest = (p: { x: number; y: number; z: number }) => project(rotate(p, 0, RING.pitch, L), view);
  const root = at({ x: 0, y: 0, z: 0 });
  const hub = at({ x: 0, y: L, z: 0 });
  const front = at(ringPoint(0, R, L));
  const back = at(ringPoint(Math.PI, R, L));

  const layers: { depth: number; node: ReactNode }[] = [];
  const boxW = Math.min(width - 40, 340);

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
  layers.push({ depth: 0.5, node: <Line key="trunk" a={root} b={hub} color={c.borderStrong} width={4} /> });
  layers.push({
    depth: 0.5,
    node: <View key="hub" pointerEvents="none" style={[styles.hub, { left: hub.x - 6, top: hub.y - 6, backgroundColor: c.borderStrong }]} />,
  });

  branches.forEach((b) => {
    const s = anim.current.get(b.id) ?? { a: targets.current.find((t) => t.id === b.id)?.a ?? 0, r: reduceMotion ? R : 0 };
    const world = ringPoint(s.a, s.r, L);
    const p = at(world);
    const r = rest(world);
    const k = Math.max(RING.minCardScale, Math.min(RING.maxCardScale, r.scale)) * Math.max(0.35, s.r / R);
    const isSel = selected === b.id;
    const o = isSel ? 1 : selected ? 0.5 : 0.7 + 0.3 * r.depth;
    const cw = cardWidth(branches.length) * k;
    const ch = RING.cardH * k;
    layers.push({
      // Just behind its own card, so the card covers the end of it.
      depth: p.depth - 0.0001,
      node: <Line key={`spoke-${b.id}`} a={hub} b={p} color={b.color} width={2.6 * k} opacity={isSel ? 1 : 0.85 * o} />,
    });
    layers.push({
      depth: p.depth,
      node: (
        <Pressable
          key={`card-${b.id}`}
          onPress={() => choose(isSel ? null : b.id)}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={`${b.title}${b.badge ? `, ${b.badge}` : ""}`}
          accessibilityState={{ expanded: isSel }}
          accessibilityHint={isSel ? "Hides the details" : "Shows the details under the tree"}
          style={[
            styles.card,
            styles.lifted,
            {
              left: p.x - cw / 2,
              top: p.y - ch / 2,
              width: cw,
              height: ch,
              borderRadius: 12 * k,
              paddingHorizontal: 7 * k,
              borderColor: b.color,
              borderWidth: isSel || b.glow ? 3 : 2,
              backgroundColor: b.glow ? c.toneSoft.caution : isSel ? c.surface2 : c.surface,
              opacity: o,
            },
          ]}
        >
          <Text
            style={[styles.cardTitle, { fontSize: 12.5 * k, lineHeight: 15 * k, color: c.text }]}
            numberOfLines={b.badge ? 2 : 3}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            maxFontSizeMultiplier={1.15}
          >
            {b.icon} {b.title}
          </Text>
          {b.badge ? (
            <Text style={[styles.cardBadge, { fontSize: 11 * k, color: b.color }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>
              {b.badge}
            </Text>
          ) : null}
        </Pressable>
      ),
    });
    // The line from the open branch down to its details under the tree.
    if (isSel) {
      const y = layout.height - 12;
      const from = { x: p.x, y: p.y + ch / 2 };
      layers.push({
        depth: p.depth + 0.0001,
        node: (
          <View key="drop" pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Line a={from} b={{ x: p.x, y }} color={b.color} width={LINE} />
            <Line a={{ x: p.x, y }} b={{ x: dropX, y }} color={b.color} width={LINE} />
            <Line a={{ x: dropX, y: y - LINE / 2 }} b={{ x: dropX, y: layout.height + 1 }} color={b.color} width={LINE} />
          </View>
        ),
      });
    }
  });

  layers.sort((p, q) => p.depth - q.depth);

  return (
    <View style={[styles.stage, { height: layout.height }]}>
      {layers.map((l) => l.node)}
      <SubjectBox head={head} x={root.x} bottom={root.y} width={boxW} reduceMotion={reduceMotion} onHeight={setBoxH} onPress={() => choose(null)} />
    </View>
  );
}

/** The top of the tree: what was checked, with its score. */
function SubjectBox({
  head,
  x,
  bottom,
  width,
  reduceMotion,
  onHeight,
  onPress,
}: {
  head: Head3D;
  x: number;
  bottom: number;
  width: number;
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
  return (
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
      style={[styles.box, styles.lifted, { left: x - width / 2, top: bottom - h, width, backgroundColor: c.surface, borderColor: head.color }]}
    >
      {head.thumbnail ? <Image source={{ uri: head.thumbnail }} style={[styles.thumb, { backgroundColor: c.surface2 }]} accessibilityLabel="What was checked" /> : null}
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
        <View style={[styles.score, { borderColor: head.color, backgroundColor: head.soft }]} accessible accessibilityLabel={head.label}>
          <Text style={[styles.scoreText, { color: head.color }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
            {head.value}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stage: { overflow: "hidden" },
  ring: { position: "absolute", borderWidth: 1.5, borderStyle: "dashed" },
  hub: { position: "absolute", width: 12, height: 12, borderRadius: 6 },
  // A soft shadow lifts the cards off the page.
  lifted: { boxShadow: "0px 4px 10px rgba(0, 0, 0, 0.18)" },
  card: { position: "absolute", justifyContent: "center" },
  cardTitle: { fontWeight: "700" },
  cardBadge: { fontWeight: "700", marginTop: 1 },
  box: { position: "absolute", flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 16, borderWidth: 1.5 },
  thumb: { width: 44, height: 44, borderRadius: 8 },
  boxText: { flex: 1, gap: 2 },
  subject: { fontSize: 16, fontWeight: "800", lineHeight: 21 },
  sub: { fontSize: 12.5, lineHeight: 16 },
  scoreBox: { width: ROOT_D, height: ROOT_D },
  score: { position: "absolute", left: 0, top: 0, width: ROOT_D, height: ROOT_D, borderRadius: ROOT_D / 2, borderWidth: 3, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  scoreRing: { backgroundColor: "transparent" },
  scoreText: { fontSize: 17, fontWeight: "800", fontVariant: ["tabular-nums"] },
});
