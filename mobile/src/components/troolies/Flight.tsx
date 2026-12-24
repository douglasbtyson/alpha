import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { planetBy, ruleAt } from "../../lib/troolies/days";
import { dayOf, isRematch } from "../../lib/troolies/flight";
import { afterAnswer, answer, canStar, extra, landed, lastStar, multiplier, relightAfter, spheresLit, starWorth, withStar, type Outcome, type Run } from "../../lib/troolies/game";
import type { Layout } from "../../lib/troolies/layout";
import { newLooks, wornOn, type LookId } from "../../lib/troolies/looks";
import { commas } from "../../lib/troolies/share";
import { currentProgress } from "../../lib/troolies/store";
import type { StopKind, Story, Trick } from "../../lib/troolies/types";
import { ACT, Act } from "./Act";
import { BossRound } from "./BossRound";
import { ClaimRound } from "./ClaimRound";
import { feel } from "./feel";
import { Hud, type Note } from "./Hud";
import { GOLD, glowText, sciFi } from "./look";
import { glide, useArrive, useLater } from "./motion";
import { Night } from "./Night";
import { OoDressing } from "./Oo";
import { TrioRound } from "./TrioRound";
import { WarpRound } from "./WarpRound";

/** What Oo has on as a stop begins, and none of it earned there yet. */
const dressed = (): { on: LookId | null; won: readonly LookId[] } => ({ on: wornOn(currentProgress(), dayOf(new Date())), won: [] });

/** How many times a trick is met before how it works isn't told again with every story it's in. */
const KNOWN = 2;
/** Which tricks were known as a stop began. */
const knownTricks = () => {
  const { tricks } = currentProgress();
  return (t: Trick) => {
    const [caught, missed] = tricks[t] ?? [0, 0];
    return caught + missed >= KNOWN;
  };
};

/** How many flights it takes before what the spheres do isn't told anymore. */
const EARLY = 2;
/** What just happened to the spheres, in words, where the route is. Going dark is always told: it isn't the end. */
function noteOn(o: Outcome, early: boolean): Omit<Note, "n"> | null {
  const lit = spheresLit(o.run);
  const row = relightAfter(o.run) === 2 ? "Two" : "Three";
  if (o.lost !== null && lit === 0) return { text: `LIGHTS OUT! ${row} in a row, or you crash.`, good: false };
  if (o.relit !== null && lit === 1) return { text: "Lights back on. Nice flying.", good: true };
  if (!early) return null;
  if (o.lost !== null) return { text: `A light went out. ${row} in a row relights it.`, good: false };
  return o.relit !== null ? { text: `${row} in a row! A light’s back on.`, good: true } : null;
}

/**
 * A flight: eight stops, one after another, with the stars rushing by between them. The rounds say
 * what was answered; the rules (lib/troolies/game.ts) say what it's worth; this shows it, and keeps it
 * the moment it's answered.
 */
export function Flight({
  l,
  first,
  still,
  hints,
  onKeep,
  onHop,
  onShake,
  onLand,
  onLeave,
}: {
  l: Layout;
  /** The run as it starts, or as it was left. */
  first: Run;
  still: boolean;
  /** Kinds of stop met before: only new ones show how they're played. */
  hints: Record<string, boolean>;
  /** The run after each answer, to pick it up again if it's left; `told`: the story it uncovered, once its stop is answered (`off`: for Time Warp, how many years off). */
  onKeep(run: Run, told: { story: Story; ok: boolean; off?: number } | null): void;
  onHop(kind: StopKind | null): void;
  onShake(): void;
  onLand(run: Run): void;
  onLeave(): void;
}) {
  const [run, setRun] = useState(first);
  const live = useRef(first);
  const [leaving, setLeaving] = useState(false);
  const [fly, setFly] = useState<Won[]>([]);
  const later = useLater();
  const met = useRef(hints);
  const [early] = useState(() => currentProgress().flights < EARLY);
  const [note, setNote] = useState<Note | null>(null);
  // Oo keeps on what it had as the stop began, until its story is told: a look just earned is put on there, to be seen.
  const [dressing, setDressing] = useState(dressed);
  // The run past the stop it's at, once that has been answered: it's kept already, and flown on to when its story has been read.
  const past = useRef<Run | null>(null);
  // Left with the ✕, perhaps while flying on from a stop: nothing more lands or counts.
  const left = useRef(false);
  const keep = (r: Run) => {
    live.current = r;
    setRun(r);
  };
  const flown = useRef(0);
  // The top row fades in as the flight starts, and out as it lands.
  const top = useArrive(still, 200, 700);
  const flyPoints = (won: Omit<Won, "n">) => {
    if (won.points > 0) setFly((all) => [...all.slice(-2), { n: ++flown.current, ...won }]);
  };
  /** Says something where the route is, for a moment. */
  const say = (says: Omit<Note, "n">, ms = 5200) => {
    const n = ++flown.current;
    setNote({ ...says, n });
    later(() => setNote((x) => (x?.n === n ? null : x)), ms);
  };
  // The day's rule, as the flight starts, and again at the one stop it's about.
  useEffect(() => {
    const kind = run.stops[run.at]?.kind;
    // (On the very first flight, what the three spheres are.)
    const rule = kind ? (ruleAt(run.planet, run.at, kind) ?? (run.at === 0 && currentProgress().flights === 0 ? "Three lights. Each miss puts one out." : null)) : null;
    if (rule) later(() => say({ text: rule, good: true }), still ? 0 : 900);
  }, [run.at]); // eslint-disable-line react-hooks/exhaustive-deps

  const story = run.stops[run.at];
  const starred = run.star === run.at;
  const props = useMemo(
    () => ({
      l,
      still,
      last: run.at === run.stops.length - 1,
      star: starred ? ("on" as const) : canStar(live.current) ? ("hand" as const) : null,
      lastStar: lastStar(live.current),
      onStar: (on: boolean) => {
        if (!past.current) keep(withStar(live.current, on));
      },
      starPays: starWorth(live.current),
      heat: multiplier(live.current.streak + 1, live.current.planet),
      planet: live.current.planet,
      dark: spheresLit(live.current) === 0,
      early,
      rematch: story ? isRematch(currentProgress().met[story.id], run.day) : false,
      knows: knownTricks(),
      onAnswer: (ok: boolean, worth: number, at: { x: number; y: number }, off?: number) => {
        const s = live.current.stops[live.current.at];
        const out = answer(live.current, ok, worth);
        keep(out.run);
        flyPoints({ points: out.points, times: out.times, gold: out.gold, day: out.pays > 1 && out.run.planet ? `${planetBy(out.run.planet).name} ×${out.pays}` : null, ...at });
        const next = afterAnswer(out.run, ok, out.points, off);
        const mark = next.marks[out.run.at];
        past.current = mark ? next : null;
        const before = currentProgress();
        onKeep(next, s && mark ? { story: s, ok: mark.ok, off: mark.off } : null);
        const won = newLooks(before, currentProgress());
        if (won.length) setDressing((d) => ({ ...d, won: [...d.won, ...won] }));
        const says = noteOn(out, early);
        if (says) say(says);
        return out;
      },
      onExtra: (points: number, at: { x: number; y: number }) => {
        keep(extra(live.current, points));
        flyPoints({ points, times: 1, gold: false, day: null, ...at });
      },
      onShake,
      onDone: () => {
        const s = live.current.stops[live.current.at];
        const next = past.current;
        if (!s || !next) return;
        past.current = null;
        met.current = { ...met.current, [s.kind]: true };
        setLeaving(true);
        feel.hop();
        onHop(next.stops[next.at]?.kind ?? null);
        if (landed(next)) glide(top, 0, 300).start();
        later(
          () => {
            if (left.current) return;
            keep(next);
            setDressing(dressed());
            setLeaving(false);
            if (landed(next)) onLand(next);
          },
          still ? 210 : ACT.outMs + 40,
        );
      },
    }),
    [l, still, run.at, run.stops.length, starred], // eslint-disable-line react-hooks/exhaustive-deps
  );

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Night on={spheresLit(run) === 0} still={still} />
      {story ? (
        <OoDressing.Provider value={dressing}>
          <Act key={story.id} l={l} leaving={leaving} still={still}>
            <Round story={story} hint={!met.current[story.kind]} part={first.at === run.at ? first.part : null} {...props} />
          </Act>
        </OoDressing.Provider>
      ) : null}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: top }]} pointerEvents="box-none">
        <Hud
          l={l}
          run={run}
          note={note}
          still={still}
          onClose={() => {
            left.current = true;
            onLeave();
          }}
        />
      </Animated.View>
      {fly.map((f) => (
        <Points key={f.n} {...f} x={Math.max(l.left + 98, Math.min(l.left + l.cw - 98, f.x))} to={{ x: l.left + l.cw - 42, y: l.hud.y + 20 }} still={still} />
      ))}
    </View>
  );
}

type RoundCommon = Omit<Parameters<typeof ClaimRound>[0], "story">;
function Round({ story, ...rest }: RoundCommon & { story: Story }) {
  if (story.kind === "claim") return <ClaimRound story={story} {...rest} />;
  if (story.kind === "trio") return <TrioRound story={story} {...rest} />;
  if (story.kind === "warp") return <WarpRound story={story} {...rest} />;
  return <BossRound story={story} {...rest} />;
}

/** Points on their way to the score. */
interface Won {
  n: number;
  points: number;
  times: number;
  /** Won with the gold star on it. */
  gold: boolean;
  /** Paid more by the day's planet: its name, and how many times over. */
  day: string | null;
  x: number;
  y: number;
}

/** Points just earned: they swell up where they were won and fly to the score. */
export function Points({ points, times, gold, day, x, y, to, still }: { points: number; times: number; gold?: boolean; day?: string | null; x: number; y: number; to: { x: number; y: number }; still: boolean }) {
  const loaded = useSciFi();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    glide(t, 1, still ? 700 : 1150, Easing.inOut(Easing.quad)).start();
  }, [t, still]);
  const big = times >= 3 || gold;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: x - 90,
        top: y - 24,
        width: 180,
        alignItems: "center",
        opacity: t.interpolate({ inputRange: [0, 0.08, 0.86, 1], outputRange: [0, 1, 1, 0] }),
        transform: still
          ? []
          : [
              { translateX: t.interpolate({ inputRange: [0, 0.42, 1], outputRange: [0, 0, to.x - x] }) },
              { translateY: t.interpolate({ inputRange: [0, 0.42, 1], outputRange: [6, -26, to.y - y] }) },
              { scale: t.interpolate({ inputRange: [0, 0.16, 0.42, 1], outputRange: [0.3, big ? 1.45 : 1.2, 1, 0.42] }) },
            ],
      }}
    >
      <Text allowFontScaling={false} style={[sciFi(loaded, 0.5), { color: GOLD, fontSize: 27 }, glowText("#000000", 8, 0.9, { down: 2 })]}>
        +{commas(points)}
      </Text>
      {gold ? (
        <Text allowFontScaling={false} style={[sciFi(loaded, 0.5), { color: GOLD, fontSize: 13 }, glowText("#000000", 6, 0.9, { down: 1, top: 2 })]}>
          GOLD STAR
        </Text>
      ) : null}
      {day ? (
        <Text allowFontScaling={false} style={[sciFi(loaded, 0.5), { color: GOLD, fontSize: 13 }, glowText("#000000", 6, 0.9, { down: 1, top: 2 })]}>
          {day}
        </Text>
      ) : null}
      {times > 1 ? (
        <Text allowFontScaling={false} style={[sciFi(loaded, 0.5), { color: "#ffffff", fontSize: 13 }, glowText("#000000", 6, 0.9, { down: 1, top: 2 })]}>
          {times === 2 ? "DOUBLE" : times === 3 ? "TRIPLE" : `×${times}`} POINTS
        </Text>
      ) : null}
    </Animated.View>
  );
}

