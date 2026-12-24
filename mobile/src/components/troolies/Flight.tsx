import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { planetBy, ruleAt } from "../../lib/troolies/days";
import { dayOf, isRematch } from "../../lib/troolies/flight";
import { SCORE, afterAnswer, answer, blown, boom, canStar, isDark, landed, lastStar, multiplier, spheresLit, starWas, starWorth, tipOn, withStar, type Outcome, type Run } from "../../lib/troolies/game";
import type { Layout } from "../../lib/troolies/layout";
import { newLooks, wornOn, type LookId } from "../../lib/troolies/looks";
import { commas } from "../../lib/troolies/share";
import { currentProgress } from "../../lib/troolies/store";
import { TOPICS, TRICKS } from "../../lib/troolies/tricks";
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
import { useWantPhotos } from "./photos";
import type { Spot } from "./round";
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
  // At The Big One it's the bomb that lights them again, until its last question is answered.
  const boss = o.run.part;
  const settled = boss?.asked === SCORE.bossAsks;
  const end = o.run.at === o.run.stops.length - 1;
  if (o.lost !== null && lit === 0) {
    if (settled && end) return { text: "LIGHTS OUT! Brace yourself.", good: false };
    if (boss && !settled) return { text: end ? "LIGHTS OUT! Crack it, or you crash." : "LIGHTS OUT! Crack it to get one back.", good: false };
    return { text: "LIGHTS OUT! Three in a row, or you crash.", good: false };
  }
  if (o.relit !== null && lit === 1) return { text: "Lights back on. Nice flying.", good: true };
  if (!early || (settled && end)) return null;
  if (o.lost !== null) return { text: boss && !settled ? "A light went out. Crack it and it’s back." : "A light went out. Three in a row relights it.", good: false };
  return o.relit !== null ? { text: "Three in a row! A light’s back on.", good: true } : null;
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
  /** The run after each answer, to pick it up again if it's left; `told`: the story it uncovered, once its stop is answered (`off`: for Time Warp, how many years off; `called`: against Oo's bluff). */
  onKeep(run: Run, told: { story: Story; ok: boolean; off?: number; called?: boolean } | null): void;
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
  const flyPoints = ({ x, y, after = 0 }: Spot, won: Omit<Won, "n" | "x" | "y">) => {
    if (won.points > 0) later(() => setFly((all) => [...all.slice(-2), { n: ++flown.current, x, y, ...won }]), still ? 0 : after);
  };
  /** The stop you're at is answered, and what came of it is kept: `next` is past it, or still at it with some of The Big One's questions to go. */
  const settle = (next: Run, called = false) => {
    const at = live.current.at;
    const s = live.current.stops[at];
    const mark = next.marks[at];
    past.current = mark ? next : null;
    const before = currentProgress();
    onKeep(next, s && mark ? { story: s, ok: mark.ok, off: mark.off, called } : null);
    const won = newLooks(before, currentProgress());
    if (won.length) setDressing((d) => ({ ...d, won: [...d.won, ...won] }));
  };
  /** Says something where the route is, for a moment. */
  const say = (says: Omit<Note, "n">, ms = 5200) => {
    const n = ++flown.current;
    setNote({ ...says, n });
    later(() => setNote((x) => (x?.n === n ? null : x)), ms);
  };
  // What it's after or where it's off to, or the planet's rule, as the flight starts, and that again at the one stop it's about.
  const off = useRef(first.hunt ? `HUNTING ${TRICKS[first.hunt].many.toUpperCase()}! One’s on board.` : first.topic ? `OFF TO ${TOPICS[first.topic].sky.toUpperCase()}! Go light some stars.` : null);
  useEffect(() => {
    const kind = run.stops[run.at]?.kind;
    const after = off.current;
    off.current = null;
    // (On the very first flight, what the three spheres are.)
    const rule = kind ? (after ?? ruleAt(run.planet, run.at, kind, run.mode === "free") ?? (run.at === 0 && currentProgress().flights === 0 ? "Three lights, 500 points each. A miss puts one out." : null)) : null;
    if (rule) later(() => say({ text: rule, good: true }), still ? 0 : 900);
  }, [run.at]); // eslint-disable-line react-hooks/exhaustive-deps

  const story = run.stops[run.at];
  // The real pictures of this story and the next, looked up while the question is on.
  useWantPhotos(run.stops.slice(run.at, run.at + 2));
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
      starWas: starWas(live.current),
      heat: multiplier(live.current.streak + 1, live.current.planet),
      planet: live.current.planet,
      dark: isDark(live.current),
      tip: whispered(live.current),
      early,
      rematch: story ? isRematch(currentProgress().met[story.id], run.day) : false,
      knows: knownTricks(),
      onAnswer: (ok: boolean, worth: number, at: Spot, off?: number) => {
        const out = answer(live.current, ok, worth);
        keep(out.run);
        const planet = out.pays > 1 && out.run.planet ? `${planetBy(out.run.planet).place} ×${out.pays}` : null;
        flyPoints(at, { points: out.points, times: out.times, also: [out.gold ? "GOLD STAR" : null, out.called ? "BLUFF CALLED" : null, planet].filter((x) => x !== null) });
        settle(afterAnswer(out.run, ok, out.points, off), out.called);
        const says = noteOn(out, early);
        if (says) say(says);
        return out;
      },
      onBoom: (at: Spot) => {
        // Thrown without the last question, it's the throw that settles it.
        if (!past.current) settle(blown(live.current));
        const b = boom(live.current);
        keep(b.run);
        flyPoints(at, { points: b.points, times: 1, also: ["TRUTH BOMB"] });
        if (b.relit !== null) say({ text: "The blast lit a sphere again!", good: true });
        return b.points;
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
      <Night on={isDark(run)} still={still} />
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

/** What Oo has to say about the stop a run is at. */
function whispered(run: Run): { troo: boolean; bluff: boolean } | null {
  const tip = tipOn(run);
  const s = run.stops[run.at];
  return tip && s?.kind === "claim" ? { troo: s.troo !== tip.bluff, bluff: tip.bluff } : null;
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
  /** What else they're for: the gold star, a bluff called, the planet and how many times over it pays. */
  also: readonly string[];
  x: number;
  y: number;
}

/** Points just earned: they swell up where they were won and fly to the score. */
export function Points({ points, times, also = [], x, y, to, still }: { points: number; times: number; also?: readonly string[]; x: number; y: number; to: { x: number; y: number }; still: boolean }) {
  const loaded = useSciFi();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    glide(t, 1, still ? 700 : 1150, Easing.inOut(Easing.quad)).start();
  }, [t, still]);
  const big = times >= 3 || also.length > 0;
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
      {also.map((what) => (
        <Text key={what} allowFontScaling={false} style={[sciFi(loaded, 0.5), { color: GOLD, fontSize: 13 }, glowText("#000000", 6, 0.9, { down: 1, top: 2 })]}>
          {what}
        </Text>
      ))}
      {times > 1 ? (
        <Text allowFontScaling={false} style={[sciFi(loaded, 0.5), { color: "#ffffff", fontSize: 13 }, glowText("#000000", 6, 0.9, { down: 1, top: 2 })]}>
          {times === 2 ? "DOUBLE" : times === 3 ? "TRIPLE" : `×${times}`} POINTS
        </Text>
      ) : null}
    </Animated.View>
  );
}

