import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, PanResponder, Pressable, ScrollView, SectionList, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { dayNamed, planetOf, type DayPlanet } from "../../lib/troolies/days";
import { FIGURES, saidOf, starsIn } from "../../lib/troolies/figures";
import { asHeard, dayInText } from "../../lib/troolies/flight";
import { wordWidth, type Layout } from "../../lib/troolies/layout";
import type { Progress } from "../../lib/troolies/progress";
import { GLOBE, cornerOf, cornerPose, overTurn, starAt, starNear, turnToFront } from "../../lib/troolies/space";
import { TOPICS, TOPIC_IDS } from "../../lib/troolies/tricks";
import { headlineOf, type Story, type Topic } from "../../lib/troolies/types";
import { CLOUD, Drawing } from "./Drawing";
import { feel } from "./feel";
import { GlassButton, Pane } from "./Glass";
import { Close } from "./Hud";
import { GOLD, LOST, MAX_TEXT, N, WON, girth, sciFi } from "./look";
import { from01, glide, useArrive, useFloat } from "./motion";
import { Oo } from "./Oo";
import { SmallPlanet } from "./Planet";
import { StoryBody, StoryRow, verdictOf } from "./StoryRow";
import { Stunt } from "./Stunt";

/** What a star is: one you knew is gold, one that got past you violet until you catch it another time, and one only told at the table neither. */
const HEARD = "#e0f2fe";
const starColor = (ok: boolean | null) => (ok === null ? HEARD : ok ? WON : LOST);
const TAU = Math.PI * 2;
/** How long the globe holds still after it was last touched (ms). */
const REST_MS = 4500;

interface Star {
  story: Story;
  /** Uncovered, and whether it was right more often than not: null when it was only told at the table. */
  met: boolean;
  ok: boolean | null;
  /** A Big One that was cracked: a planet, the one of the day it last was (`day`). */
  planet: DayPlanet | null;
  day: string | null;
  corner: { lon: number; lat: number };
  spot: { u: number; v: number };
}

/** Each topic's corner of the sky, its stories the stars in its picture (figures.ts): the uncovered ones from the middle outward, in the order they were uncovered, then the ones still hidden. */
export function cornersOf(stories: readonly Story[], met: Progress["met"]): { topic: Topic; stars: Star[]; lit: number }[] {
  const order = new Map(Object.keys(met).map((id, i) => [id, i]));
  return TOPIC_IDS.map((topic) => {
    const corner = cornerOf(topic);
    const mine = stories.filter((s) => s.topic === topic).sort((a, b) => (order.get(a.id) ?? 1e9) - (order.get(b.id) ?? 1e9) || (a.id < b.id ? -1 : 1));
    const { at } = starsIn(topic, mine.length);
    const stars = mine.map((story, i) => {
      const m = met[story.id];
      const ok = m?.n ? m.ok * 2 >= m.n : null;
      const day = m ? (m.won ?? m.last) : null;
      return { story, met: Boolean(m), ok, planet: story.kind === "boss" && day && ok ? planetOf(day) : null, day, corner, spot: { u: at[i]![0] * GLOBE.wide, v: at[i]![1] * GLOBE.wide } };
    });
    return { topic, stars, lit: stars.filter((s) => s.met).length };
  });
}

/**
 * My Sky: a globe of stars to spin with a finger, one for each story, in ten corners by topic, each a
 * picture as on an old star map (figures.ts). The ones you've uncovered shine, and each draws a little more
 * of its picture; the rest are faint dust, in faint lines. A
 * Big One you cracked is a planet, the one of the day it happened, and one still hidden has a faint ring.
 * Tap a star for its true story, or a constellation's name to see it come alive, and to fly there. Each corner is a flat patch laid on the sphere with our own math
 * (`cornerPose`), so the whole globe turns on the phone's animation thread.
 */
export function MySky({ l, still, stories, progress, to, star, whose, onHome, onFly, onFlyThere }: { l: Layout; still: boolean; stories: Story[]; progress: Progress; /** The corner it opens on; the one of the story uncovered last, unless it's said. */ to?: Topic; /** The story it opens on, by its id, if there's one: its star is picked. */ star?: string; /** What a hidden story's star says if a flight has it coming up ("It's on Saturday's flight."), and whether that's today's; null when none has. */ whose(story: Story): { says: string; today: boolean } | null; onHome(): void; /** Off to find a hidden story: on today's flight if it's there, else on one to its corner of the sky. */ onFly(story: Story): void; /** Off to one corner of the sky: a flight all about it. */ onFlyThere(topic: Topic): void }) {
  const loaded = useSciFi();
  const corners = useMemo(() => cornersOf(stories, progress.met), [stories, progress.met]);
  const all = useMemo(() => corners.flatMap((c) => c.stars), [corners]);
  const lit = all.filter((s) => s.met).length;
  const heard = all.some((s) => s.met && s.ok === null);
  // (Opened on one story, its star is picked already, with the punch line it had when you last heard it.)
  const [picked, setPicked] = useState<Star | null>(() => {
    const it = star ? all.find((s) => s.met && s.story.id === star) : undefined;
    return it ? { ...it, story: asHeard(it.story, progress.met[star!]!) } : null;
  });
  const [named, setNamed] = useState<Topic | null>(null);
  const [list, setList] = useState(false);

  const top = l.hud.y + (l.small ? 44 : 56);
  const bottom = l.next.y - (l.small ? 46 : 58);
  const R = Math.min(l.cw * 0.455, (bottom - top) / 2 - 4);
  const mid = { x: l.cx, y: (top + bottom) / 2 };

  // How far it has turned, in turns. It opens on what you uncovered last, and after a while drifts around by itself until you touch it, and again a while after.
  const newest = useMemo(() => newestOf(stories, progress.met), []); // eslint-disable-line react-hooks/exhaustive-deps
  const front = to ?? newest?.topic ?? "space";
  const start = useMemo(() => turnToFront(cornerOf(front), 0) + 1, [front]);
  // Which picture comes alive (Stunt.tsx): the one in front once it's drawn, if there's any of it yet, then each whose name is tapped, once it's in front.
  const [alive, setAlive] = useState(() => ({ topic: front, n: lit ? 1 : 0, after: PEN.after + PEN.ms + 250 }));
  const turn = useRef(new Animated.Value(start)).current;
  const at = useRef(start);
  const drift = () => {
    if (still) return;
    turn.stopAnimation();
    const lap = () => {
      const to = at.current - 1;
      glide(turn, to, GLOBE.turnMs, Easing.linear).start(({ finished }) => {
        if (!finished) return;
        at.current = to;
        lap();
      });
    };
    lap();
  };
  const driftRef = useRef(drift);
  driftRef.current = drift;
  useEffect(() => {
    const id = turn.addListener(({ value }) => {
      at.current = value;
    });
    rest(REST_MS);
    return () => {
      turn.removeListener(id);
      turn.stopAnimation();
      if (resting.current) clearTimeout(resting.current);
    };
  }, [turn]); // eslint-disable-line react-hooks/exhaustive-deps
  const resting = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hold = () => {
    if (resting.current) clearTimeout(resting.current);
    resting.current = null;
  };
  const rest = (ms: number) => {
    hold();
    resting.current = setTimeout(() => {
      if (!live.current.picked && !live.current.named) driftRef.current();
    }, ms);
  };

  /** A corner of the sky, brought around to the front; how long that takes (ms). */
  const face = (corner: { lon: number }): number => {
    feel.tap();
    hold();
    turn.stopAnimation();
    const to = turnToFront(corner, at.current);
    const ms = still || Math.abs(to - at.current) < 0.004 ? 1 : 750;
    glide(turn, to, ms, Easing.inOut(Easing.cubic)).start(({ finished }) => {
      if (finished) at.current = to;
    });
    return ms;
  };
  const pick = (s: Star | null) => {
    setNamed(null);
    setPicked(s);
    if (s) face(s.corner);
    else rest(REST_MS);
  };
  const name = (topic: Topic) => {
    setPicked(null);
    setNamed(topic);
    const after = face(cornerOf(topic)) + 60;
    setAlive(({ n }) => ({ topic, n: n + 1, after }));
  };
  /** The constellation whose name is at (`x`, `y`), in shares of the globe's radius. */
  const nameAt = (x: number, y: number): Topic | null => {
    const near = corners.find(({ topic }) => {
      const p = starAt(cornerOf(topic), { u: 0, v: -(nameDown(topic, R) + 9) / R }, at.current * TAU);
      return p.z > 0.3 && Math.abs(x - p.x) * R < (wordWidth(TOPICS[topic].sky.toUpperCase()) * nameSize(R)) / 2 + 14 && Math.abs(y - p.y) * R < 17;
    });
    return near?.topic ?? null;
  };
  const live = useRef({ all, pick, picked, name, named, nameAt, hold, rest });
  live.current = { all, pick, picked, name, named, nameAt, hold, rest };

  const pan = useMemo(() => {
    let from = 0;
    let moved = false;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 4,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        live.current.hold();
        moved = false;
        from = at.current;
        // (Where it really stopped comes a moment later, from the phone's animation thread.)
        turn.stopAnimation((v) => {
          at.current = v;
          if (!moved) from = v;
        });
      },
      onPanResponderMove: (_e, g) => {
        if (Math.abs(g.dx) > 5) moved = true;
        if (!moved) return;
        const v = from + g.dx / (TAU * R);
        at.current = v;
        turn.setValue(v);
      },
      onPanResponderRelease: (e, g) => {
        if (moved) {
          if (still) return;
          // It keeps spinning, slows down, and after a while drifts on.
          Animated.decay(turn, { velocity: g.vx / (TAU * R), deceleration: 0.9965, useNativeDriver: true }).start(({ finished }) => {
            if (finished) live.current.rest(REST_MS);
          });
          return;
        }
        const x = (e.nativeEvent.pageX - mid.x) / R;
        const y = (e.nativeEvent.pageY - mid.y) / R;
        const topic = live.current.nameAt(x, y);
        if (topic) return live.current.name(topic);
        const near = (list: readonly Star[], reach: number) => starNear(list, x, y, at.current * TAU, reach);
        // A star that shines, if there's one about there; else the nearest, hidden or not.
        live.current.pick(near(live.current.all.filter((s) => s.met), 0.12) ?? near(live.current.all, 0.15));
      },
      onPanResponderTerminate: () => live.current.rest(REST_MS),
    });
  }, [turn, R, mid.x, mid.y, still]);

  const rise = useArrive(still, 120, 700);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Close l={l} label="Back to the start" onPress={onHome} />
      <View pointerEvents="none" style={{ position: "absolute", left: l.left + 60, width: l.cw - 120, top: l.hud.y, height: l.hud.h, alignItems: "center", justifyContent: "center" }}>
        <Text accessibilityRole="header" allowFontScaling={false} style={[sciFi(loaded, 2), { color: "#ffffff", fontSize: 17 }]}>
          MY SKY
        </Text>
        <Text maxFontSizeMultiplier={1.15} style={{ color: N.text2, fontSize: 13.5, marginTop: 2 }}>
          {lit} of {all.length} uncovered
        </Text>
      </View>

      {list ? (
        <SkyList l={l} corners={corners} onFlyThere={onFlyThere} />
      ) : (
        <>
          <Animated.View style={{ position: "absolute", left: mid.x - R, top: mid.y - R, width: R * 2, height: R * 2, opacity: rise, transform: [{ scale: from01(rise, 0.8, 1) }] }}>
            <Globe R={R} />
            {corners.map((c) => (
              <Corner key={c.topic} {...c} R={R} turn={turn} still={still} newest={newest?.topic === c.topic ? newest.id : null} draws={front === c.topic} alive={alive.topic === c.topic ? alive.n : 0} after={alive.after} picked={picked?.story.topic === c.topic ? picked.story.id : null} named={named === c.topic} />
            ))}
          </Animated.View>
          {/* A finger anywhere around the globe spins it. */}
          <View
            {...pan.panHandlers}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={`A globe of ${all.length} stars, ${lit} of them uncovered. Use the list button to read them.`}
            style={{ position: "absolute", left: 0, right: 0, top: top - 20, height: bottom - top + 40 }}
          />
          {/* (It stands on the button, so what needs a second line, on a narrow phone or with larger text, takes it upward.) */}
          <View pointerEvents="none" style={{ position: "absolute", left: l.left + 16, width: l.cw - 32, top: l.next.y - 90, height: 90 - (l.small ? 13 : 19), flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignContent: "flex-end", alignItems: "flex-end", columnGap: 16, rowGap: 3, opacity: picked || named ? 0 : 1 }}>
            {lit ? (
              <>
                <Key color={WON} text="You knew it" />
                <Key color={LOST} text="It got you" />
                {heard ? <Key color={HEARD} text="Only heard it" /> : null}
                <Text maxFontSizeMultiplier={1.15} style={[styles.key, { color: mix(GOLD, "#ffffff", 0.3) }]}>
                  Tap a name to fly
                </Text>
              </>
            ) : (
              <Text maxFontSizeMultiplier={1.15} style={styles.key}>
                Every story lights a star and draws a line.
              </Text>
            )}
          </View>
        </>
      )}

      {picked && !list ? <Picked key={picked.story.id} star={picked} l={l} still={still} whose={picked.met ? null : whose(picked.story)} onClose={() => pick(null)} onFly={() => onFly(picked.story)} /> : null}
      {named && !list ? <There key={named} {...corners.find((c) => c.topic === named)!} l={l} still={still} onClose={() => pick(null)} onFly={() => onFlyThere(named)} /> : null}
      {(picked || named) && !list ? null : (
        <View style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.next.y }}>
          <GlassButton
            title={list ? "BACK TO THE GLOBE" : "SEE THE LIST"}
            quiet
            color={N.hue.violet}
            onPress={() => {
              feel.tap();
              setPicked(null);
              setNamed(null);
              // (Back from the list, the globe is drawn anew: the picture that came alive last doesn't do it again by itself.)
              setAlive({ ...alive, n: 0 });
              setList(!list);
              // (Out of sight, the globe stops turning, and it takes this to set it off again.)
              if (list) rest(REST_MS);
              else hold();
            }}
          />
        </View>
      )}
    </View>
  );
}

function Key({ color, text }: { color: string; text: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: mix(color, "#ffffff", 0.35), boxShadow: `0px 0px 6px ${color}` }} />
      <Text maxFontSizeMultiplier={1.15} style={styles.key}>
        {text}
      </Text>
    </View>
  );
}

/** The globe's glass: a faint round shine with three rings around it, seen from a little above. */
function Globe({ R }: { R: number }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: R,
            borderWidth: 1,
            borderColor: withAlpha(N.hue.violet, 0.35),
            backgroundImage: `radial-gradient(circle at 34% 24%, ${withAlpha("#c7d2fe", 0.3)} 0%, ${withAlpha("#4f46e5", 0.24)} 32%, ${withAlpha("#141a45", 0.5)} 74%, ${withAlpha("#818cf8", 0.42)} 100%)`,
            boxShadow: `0px 0px ${Math.round(R * 0.36)}px ${withAlpha("#6366f1", 0.5)}`,
          },
        ]}
      />
      {[0.85, 0, -0.85].map((lat) => {
        const a = Math.cos(lat) * R;
        return <View key={lat} style={{ position: "absolute", left: R - a, top: R - Math.sin(lat) * Math.cos(GLOBE.tilt) * R - a, width: a * 2, height: a * 2, borderRadius: a, borderWidth: 1.5, borderColor: withAlpha("#a5b4fc", lat ? 0.16 : 0.24), transform: [{ scaleY: Math.sin(GLOBE.tilt) }] }} />;
      })}
    </View>
  );
}

/** How far under a corner's middle its name is, just under its picture, and how big its letters are, on a globe of radius `R` (points). */
const nameDown = (topic: Topic, R: number) => -Math.min(...FIGURES[topic].outline.map(([, y]) => y)) * GLOBE.wide * R + 8;
const nameSize = (R: number) => Math.max(11, Math.min(15, R * 0.08));
/** A cracked Big One's planet (points across). */
const PLANET = 17;

/** The story uncovered last. */
export function newestOf(stories: readonly Story[], met: Progress["met"]): Story | null {
  const by = new Map(stories.map((s) => [s.id, s]));
  return Object.keys(met).reduceRight<Story | null>((found, id) => found ?? by.get(id) ?? null, null);
}

/** How long the picture in front takes to be drawn as the sky opens, and how long it waits for that (ms). */
const PEN = { ms: 1500, after: 650 };

/** One topic's corner, laid flat on the globe: all its stars turn as one. */
function Corner({ topic, stars, lit, R, turn, still, newest, draws, alive, after, picked, named }: { topic: Topic; stars: Star[]; lit: number; R: number; turn: Animated.Value; still: boolean; /** The star uncovered last, if it's here: it twinkles. */ newest: string | null; /** In front as the sky opens: its picture is drawn as you watch. */ draws: boolean; /** Its picture comes alive each time this goes up, `after` ms from then. */ alive: number; after: number; picked: string | null; /** Its name was tapped. */ named: boolean }) {
  const loaded = useSciFi();
  const corner = cornerOf(topic);
  const pose = useMemo(() => {
    const p = Animated.modulo(turn, 1);
    const num = (f: (p: ReturnType<typeof cornerPose>) => number) => p.interpolate(overTurn((yaw) => f(cornerPose(corner, yaw))));
    const deg = (f: (p: ReturnType<typeof cornerPose>) => number) => {
      const o = overTurn((yaw) => f(cornerPose(corner, yaw)));
      return p.interpolate({ inputRange: o.inputRange, outputRange: o.outputRange.map((v) => `${((v * 180) / Math.PI).toFixed(3)}deg`) });
    };
    const near = (z: number) => 0.86 + 0.14 * Math.max(0, z);
    return {
      opacity: num((q) => Math.max(0, Math.min(1, (q.z - 0.2) / 0.34))),
      transform: [
        { translateX: num((q) => q.x * R) },
        { translateY: num((q) => q.y * R) },
        { rotate: deg((q) => (q.z > 0 ? q.turn : 0)) },
        { skewX: deg((q) => (q.z > 0 ? Math.max(-1.2, Math.min(1.2, q.skew)) : 0)) },
        { scaleX: num((q) => Math.max(0.03, q.sx) * near(q.z)) },
        { scaleY: num((q) => Math.max(0.03, Math.abs(q.sy)) * near(q.z)) },
      ],
    };
  }, [turn, R, corner.lon, corner.lat]); // eslint-disable-line react-hooks/exhaustive-deps
  const pen = useRef(draws && !still ? new Animated.Value(0) : null).current;
  useEffect(() => {
    if (pen) glide(pen, 1, PEN.ms, Easing.inOut(Easing.quad), PEN.after).start();
  }, [pen]);
  // Room for its stars, and its name just under them.
  const reach = nameDown(topic, R) + 2;
  const box = Math.max(reach * 2, R * GLOBE.wide * 2.1);
  const c = box / 2;
  const full = lit === stars.length && lit > 0;
  const cloud = CLOUD[topic];
  const glow = 0.2 + 0.42 * Math.sqrt(lit / Math.max(1, stars.length));
  // (A star has the room its neighbors leave it.)
  const room = starsIn(topic, stars.length).apart * GLOBE.wide * R;
  const wide = Math.max(4.5, Math.min(8, room * 0.84));
  const halo = Math.min(13, room * 1.15 + 1);
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", left: R - c, top: R - c, width: box, height: box, opacity: pose.opacity, transform: pose.transform }}>
      <View style={{ position: "absolute", left: c - reach * 1.35, top: c - reach * 1.35, width: reach * 2.7, height: reach * 2.7, borderRadius: reach * 1.35, backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha(cloud, glow)} 0%, ${withAlpha(cloud, glow * 0.55)} 30%, ${withAlpha(cloud, 0)} 70%)` }} />
      <Stunt topic={topic} unit={GLOBE.wide * R} cue={alive} after={after} still={still}>
        <Drawing topic={topic} share={lit / Math.max(1, stars.length)} x={c} y={c} unit={GLOBE.wide * R} pen={pen} />
        {/* (Its planets last, over the stars next to them.) */}
        {[...stars.filter((s) => !s.planet), ...stars.filter((s) => s.planet)].map((s) => {
          const size = s.met ? wide : 2.4;
          const own = starColor(s.ok);
          const x = c + s.spot.u * R;
          const y = c - s.spot.v * R;
          const me = picked === s.story.id;
          if (s.planet)
            return (
              <View key={s.story.id} style={{ position: "absolute", left: x - 16, top: y - 16, width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: me ? withAlpha(N.hue.violet, 0.4) : undefined, borderWidth: me ? 1.5 : 0, borderColor: "#ffffff" }}>
                <SmallPlanet id={s.planet.id} size={PLANET} plain />
              </View>
            );
          return (
            <View key={s.story.id} style={{ position: "absolute", left: x - 9, top: y - 9, width: 18, height: 18, alignItems: "center", justifyContent: "center" }}>
              {s.story.kind === "boss" && !s.met ? <View style={{ position: "absolute", left: 2, top: 2, width: 14, height: 14, borderRadius: 7, borderWidth: 1.4, borderColor: withAlpha("#c7d2fe", 0.5), transform: [{ rotate: "-15deg" }, { scaleY: 0.34 }] }} /> : null}
              {s.met ? <View style={{ position: "absolute", left: 9 - halo, top: 9 - halo, width: halo * 2, height: halo * 2, borderRadius: halo, backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha(own, 0.75)} 0%, ${withAlpha(own, 0.3)} 40%, ${withAlpha(own, 0)} 70%)` }} /> : null}
              {me ? <View style={{ position: "absolute", left: -3, top: -3, right: -3, bottom: -3, borderRadius: 12, backgroundColor: withAlpha(s.met ? own : "#a5b4fc", 0.3), borderWidth: 1.5, borderColor: "#ffffff" }} /> : null}
              {newest === s.story.id ? <Newest color={own} still={still} /> : null}
              <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: s.met ? mix(own, "#ffffff", 0.35) : withAlpha("#c7d2fe", 0.62) }} />
            </View>
          );
        })}
      </Stunt>
      <Text allowFontScaling={false} numberOfLines={1} style={[sciFi(loaded, 1), { position: "absolute", left: -20, right: -20, top: c + reach - 2, textAlign: "center", color: named ? "#ffffff" : withAlpha(full ? GOLD : lit ? "#e0e7ff" : "#a5b4fc", lit ? 0.95 : 0.6), fontSize: nameSize(R) }]}>
        {TOPICS[topic].sky.toUpperCase()}
      </Text>
    </Animated.View>
  );
}

/** The star uncovered last, sparkling: four points of light, brighter and dimmer. */
function Newest({ color, still }: { color: string; still: boolean }) {
  const beat = useFloat(still, 900);
  const point = (turned: string) => <View style={{ position: "absolute", left: 7.9, top: -8, width: 2.2, height: 34, borderRadius: 1.1, transform: [{ rotate: turned }], backgroundImage: `linear-gradient(180deg, ${withAlpha(color, 0)} 0%, #ffffff 50%, ${withAlpha(color, 0)} 100%)` }} />;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: from01(beat, 0.45, 1), transform: [{ scale: from01(beat, 0.75, 1.1) }] }]}>
      {point("0deg")}
      {point("90deg")}
    </Animated.View>
  );
}

/** A constellation's name tapped: how much of it is uncovered, and a flight there. */
function There({ topic, stars, lit, l, still, onClose, onFly }: ReturnType<typeof cornersOf>[number] & { l: Layout; still: boolean; onClose(): void; onFly(): void }) {
  const loaded = useSciFi();
  const v = useArrive(still, 60, 420);
  const all = lit === stars.length;
  const color = all ? GOLD : N.hue.violet;
  const name = TOPICS[topic].sky.toUpperCase();
  return (
    <Animated.View style={{ position: "absolute", left: l.left + 14, width: l.cw - 28, bottom: Math.max(l.bottom, 12) + 4, opacity: from01(v, 0, 1), transform: [{ translateY: from01(v, 60, 0) }] }}>
      <Pane color={color} solid={0.93} pad={16}>
        <Text accessibilityRole="header" allowFontScaling={false} style={[sciFi(loaded, 1.5), { color: "#ffffff", fontSize: 21 }]}>
          {name}
        </Text>
        <Text maxFontSizeMultiplier={MAX_TEXT} style={{ color: N.text2, fontSize: 15, lineHeight: 20, marginTop: 5 }}>
          {all ? `All ${stars.length} stories uncovered.` : `${lit} of ${stars.length} stories uncovered.`} {lit ? saidOf(FIGURES[topic], lit, stars.length) : null}
        </Text>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: withAlpha("#ffffff", 0.12), marginTop: 10, marginBottom: 16, overflow: "hidden" }}>
          <View style={{ width: `${(100 * lit) / stars.length}%`, height: 8, borderRadius: 4, backgroundColor: all ? GOLD : mix(N.hue.violet, "#ffffff", 0.3) }} />
        </View>
        <GlassButton title={all ? "FLY THERE AGAIN" : "FLY THERE"} label={`Fly to ${TOPICS[topic].sky}`} onPress={onFly} />
      </Pane>
      <Shut onClose={onClose} label="Close this" />
    </Animated.View>
  );
}

/** The ✕ on a card. */
function Shut({ onClose, label }: { onClose(): void; label: string }) {
  return (
    <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={label} hitSlop={14} style={({ pressed }) => ({ position: "absolute", right: 12, top: 10, opacity: pressed ? 0.5 : 1, padding: 4 })}>
      <Text allowFontScaling={false} style={{ color: N.text2, fontSize: 16, fontWeight: "800" }}>
        ✕
      </Text>
    </Pressable>
  );
}

/** The star tapped: its true story, or, while it's still hidden, only what it's about and how to get to it. */
function Picked({ star, l, still, whose, onClose, onFly }: { star: Star; l: Layout; still: boolean; whose: { says: string; today: boolean } | null; onClose(): void; onFly(): void }) {
  const v = useArrive(still, 60, 420);
  const { story } = star;
  const verdict = verdictOf(story);
  const bottom = Math.max(l.bottom, 12) + 4;
  return (
    <Animated.View style={{ position: "absolute", left: l.left + 14, width: l.cw - 28, bottom, opacity: from01(v, 0, 1), transform: [{ translateY: from01(v, 60, 0) }] }}>
      <Pane color={!star.met || star.ok === null ? N.hue.sky : starColor(star.ok)} solid={0.93} pad={star.met ? 0 : 16}>
        {star.met ? (
          // (A long story with its picture is taller than a small iPhone has room for: it scrolls then.)
          <ScrollView style={{ maxHeight: l.h - bottom - l.hud.y - l.hud.h - 14 }} contentContainerStyle={{ padding: 16 }} bounces={false} indicatorStyle="white">
            <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start", marginBottom: 8, paddingRight: 26 }}>
              <Text allowFontScaling={false} style={[{ fontSize: 26 }, girth(story)]}>
                {story.emoji}
              </Text>
              <View style={{ flex: 1 }}>
                <Text maxFontSizeMultiplier={MAX_TEXT} style={{ color: N.text2, fontSize: 15, lineHeight: 20 }}>
                  {headlineOf(story)} <Text style={{ color: verdict.color, fontWeight: "800" }}>{verdict.text}</Text>
                </Text>
                {star.planet && star.day ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 11, marginTop: 6, marginLeft: 6 }}>
                    <SmallPlanet id={star.planet.id} size={16} plain />
                    <Text maxFontSizeMultiplier={MAX_TEXT} style={{ flex: 1, color: mix(GOLD, "#ffffff", 0.3), fontSize: 14, lineHeight: 19, fontWeight: "600" }}>
                      Cracked on {dayNamed(star.planet)}, {dayInText(star.day)}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
            <StoryBody story={story} />
          </ScrollView>
        ) : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingRight: 26 }}>
            <Oo size={30} still={still} mood="wow" />
            <Text maxFontSizeMultiplier={MAX_TEXT} style={{ flex: 1, color: "#ffffff", fontSize: 16.5, lineHeight: 22, fontWeight: "700" }}>
              Still hidden: {story.kind === "boss" ? "a Big One" : "a story"} about {TOPICS[story.topic].name.toLowerCase() === "ai" ? "AI" : TOPICS[story.topic].name.toLowerCase()}.{whose ? ` ${whose.says}` : ""}{story.kind === "boss" ? " Crack it, and it’s a planet." : ""}
            </Text>
          </View>
        )}
        {star.met || (whose && !whose.today) ? null : <GlassButton title={whose ? "FLY TODAY’S FLIGHT" : "FLY TO FIND IT"} onPress={onFly} style={{ marginTop: 14 }} />}
      </Pane>
      <Shut onClose={onClose} label="Close this story" />
    </Animated.View>
  );
}

/** With no more stories uncovered than this, the list has them all open. */
const FEW = 14;

/** The same stories as a list, by topic: to read down, and for VoiceOver. With more than a few, it's the ten topics, and a tap opens one. */
function SkyList({ l, corners, onFlyThere }: { l: Layout; corners: ReturnType<typeof cornersOf>; onFlyThere(topic: Topic): void }) {
  const loaded = useSciFi();
  const [open, setOpen] = useState<readonly Topic[]>(() => (corners.reduce((n, c) => n + c.lit, 0) > FEW ? [] : TOPIC_IDS));
  const fold = (topic: Topic) => {
    feel.tick();
    setOpen((all) => (all.includes(topic) ? all.filter((t) => t !== topic) : [...all, topic]));
  };
  const sections = corners.map((c) => ({ key: c.topic, topic: c.topic, lit: c.lit, of: c.stars.length, data: open.includes(c.topic) ? c.stars.filter((s) => s.met) : [] })).filter((s) => s.of);
  return (
    <SectionList
      style={{ position: "absolute", left: l.left, width: l.cw, top: l.hud.y + l.hud.h + 6, height: l.next.y - l.hud.y - l.hud.h - 16 }}
      contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }}
      sections={sections}
      keyExtractor={(s) => s.story.id}
      stickySectionHeadersEnabled={false}
      initialNumToRender={12}
      showsVerticalScrollIndicator={false}
      renderSectionHeader={({ section }) => (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginTop: 20 }}>
          <Pressable
            onPress={() => fold(section.topic)}
            disabled={!section.lit}
            accessibilityRole="button"
            accessibilityState={{ expanded: open.includes(section.topic), disabled: !section.lit }}
            accessibilityLabel={`${TOPICS[section.topic].name}: ${section.lit} of ${section.of} uncovered`}
            hitSlop={{ top: 9, bottom: 9 }}
            style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.6 : 1 })}
          >
            <Text maxFontSizeMultiplier={1.15} style={[sciFi(loaded, 1), { color: "#e0e7ff", fontSize: 13.5 }]}>
              {TOPICS[section.topic].name.toUpperCase()}
              {section.lit ? <Text style={styles.caret}>{open.includes(section.topic) ? "  ▴" : "  ▾"}</Text> : null}
            </Text>
            <Text maxFontSizeMultiplier={1.15} style={{ color: N.text2, fontSize: 14, marginTop: 2 }}>
              {section.lit} of {section.of} uncovered
            </Text>
          </Pressable>
          <Pressable onPress={() => onFlyThere(section.topic)} accessibilityRole="button" accessibilityLabel={`Fly to ${TOPICS[section.topic].sky}`} hitSlop={8} style={({ pressed }) => [styles.there, { opacity: pressed ? 0.6 : 1 }]}>
            <Text maxFontSizeMultiplier={1.15} style={{ color: mix(N.hue.violet, "#ffffff", 0.6), fontSize: 14.5, fontWeight: "700" }}>
              Fly there
            </Text>
          </Pressable>
        </View>
      )}
      renderItem={({ item }) => <StoryRow story={item.story} ok={item.ok} />}
      renderSectionFooter={({ section }) =>
        section.lit ? null : (
          <Text maxFontSizeMultiplier={MAX_TEXT} style={{ color: N.text3, fontSize: 15, marginTop: 8 }}>
            Nothing uncovered here yet.
          </Text>
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  key: { color: N.text2, fontSize: 13.5, fontWeight: "600" },
  caret: { color: mix(N.hue.violet, "#ffffff", 0.45), fontFamily: "System", fontSize: 14, letterSpacing: 0 },
  there: { borderRadius: 14, borderWidth: 1.2, borderColor: withAlpha(N.hue.violet, 0.75), backgroundColor: withAlpha(N.hue.violet, 0.16), paddingHorizontal: 12, height: 32, alignItems: "center", justifyContent: "center" },
});
