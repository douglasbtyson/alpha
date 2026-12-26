import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { withAlpha } from "../../lib/glass";
import { tagOn } from "../../lib/troolies/calendar";
import { ruleAt } from "../../lib/troolies/days";
import { answeredOn, dayInText, isRematch, lastTime, punched } from "../../lib/troolies/flight";
import { SCORE, SPHERES, afterAnswer, almost, answer, ask, blown, boom, canAsk, canStar, darkness, earn, homeUnused, isDark, isStarred, landed, lastStar, lockIn, multiplier, relightAfter, spheresLit, starWas, starWorth, tipOn, willAsk, withStar, type Outcome, type Run } from "../../lib/troolies/game";
import type { Layout } from "../../lib/troolies/layout";
import { nextOf, voiceOf } from "../../lib/troolies/lines";
import { newLooks } from "../../lib/troolies/looks";
import { commas } from "../../lib/troolies/share";
import { nowAt } from "../../lib/troolies/snag";
import { currentProgress } from "../../lib/troolies/store";
import { TOPICS } from "../../lib/troolies/tricks";
import type { StopKind, Story, Trick } from "../../lib/troolies/types";
import { ACT, Act } from "./Act";
import { BallparkRound } from "./BallparkRound";
import { BendRound } from "./BendRound";
import { BossRound } from "./BossRound";
import { ClaimRound } from "./ClaimRound";
import { feel } from "./feel";
import { EggRound } from "./EggRound";
import { FibRound } from "./FibRound";
import { FishyRound } from "./FishyRound";
import { TaleRound } from "./TaleRound";
import { TwistedRound } from "./TwistedRound";
import { Hud, type Note } from "./Hud";
import { GOLD, sciFi, numerals, zeros } from "./look";
import { useOnceLifted } from "./hand";
import { glide, useArrive, useLater } from "./motion";
import { Lamp, Night } from "./Night";
import { OoDressing, OoVoice, asItCame } from "./Oo";
import { useWantPhotos } from "./photos";
import type { Spot } from "./round";
import { TrioRound } from "./TrioRound";
import { WarpRound } from "./WarpRound";
import { oathOn, type Told } from "./Whisper";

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
  if (o.held !== null) return { text: "Phew. Your light held on.", good: false };
  const lit = spheresLit(o.run);
  // At The Big One it's the bomb that lights them again, until its last question is answered.
  const boss = o.run.part;
  const settled = boss?.asked === SCORE.bossAsks;
  const end = o.run.at === o.run.stops.length - 1;
  const moon = o.run.planet === "moon";
  // What it takes to get a light back: on the Moon it's fewer while there are fewer on.
  const need = ["One right", "Two in a row", "Three in a row"][relightAfter(o.run.planet, lit) - 1]!;
  if (o.lost !== null && lit === 0) {
    if (settled && end) return { text: "LIGHTS OUT! Brace yourself.", good: false };
    if (boss && !settled) return { text: end ? "LIGHTS OUT! Crack it, or you crash." : "LIGHTS OUT! Crack it to get one back.", good: false };
    return { text: `LIGHTS OUT! ${moon ? "Get one right to light one." : `${need}, or you crash.`}`, good: false };
  }
  if (o.relit !== null && lit === 1) return { text: moon && o.run.marks.every((m) => !m.ok) ? "Let there be light!" : "Lights back on. Nice flying.", good: true };
  if (!early || (settled && end)) return null;
  if (o.lost !== null) return { text: boss && !settled ? "A light went out. Crack it and it’s back." : `A light went out. ${need} and it’s back.`, good: false };
  return o.relit !== null ? { text: moon ? (lit === SPHERES ? "All three on. Hello, everything!" : "Another light on!") : "Three in a row! A light’s back on.", good: true } : null;
}

/**
 * A flight: eight stops, one after another, with the stars rushing by between them. The rounds say
 * what was answered; the rules (lib/troolies/game.ts) say what it's worth; this shows it, and keeps it
 * the moment it's answered.
 */
export function Flight({
  l,
  first,
  today,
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
  /** The day it is, which a free flight may not have begun on. */
  today: string;
  still: boolean;
  /** Kinds of stop met before: only new ones show how they're played. */
  hints: Record<string, boolean>;
  /** The run after each answer, to pick it up again if it's left; `told`: the story it uncovered, once its stop is answered (`off`: for Time Warp, how many years off; `called`: against Oo's bluff). `left`: what it had earned when it was left, if it had been by then, with the answer still in the air; else null. */
  onKeep(run: Run, told: { story: Story; ok: boolean; off?: number; called?: boolean } | null, left: number | null): void;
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
  const onceLifted = useOnceLifted();
  const met = useRef(hints);
  const [early] = useState(() => currentProgress().flights < EARLY);
  // The gold star comes with your second flight, at its second Troo or Lie: a new planet's rule is enough to start with.
  const [newStar] = useState(() => currentProgress().flights === 1);
  // Asking Oo comes partway through your first.
  const [newAsk] = useState(() => currentProgress().flights === 0);
  const [note, setNote] = useState<Note | null>(null);
  // The light a near miss made flicker.
  const [held, setHeld] = useState<{ n: number; i: number } | null>(null);
  // Oo keeps on what it had as the stop began, until its story is told: a look just earned is put on there, to be seen.
  const [dressing, setDressing] = useState(asItCame);
  // On its own days, and in the dark, Oo has something to say on every answer card. (Not on your very first flight.)
  const wasDark = useRef(false);
  const hello = useRef(true);
  const voice = useCallback(
    (ok: boolean) => {
      const kind = newAsk ? null : voiceOf({ planet: live.current.planet, ok, dark: wasDark.current, lit: !isDark(live.current), hello: hello.current });
      hello.current = false;
      return kind ? nextOf(kind) : undefined;
    },
    [newAsk],
  );
  // The run past the stop it's at, once that has been answered: it's kept already, and flown on to when its story has been read.
  const past = useRef<Run | null>(null);
  const [answered, setAnswered] = useState(false);
  // Left with the ✕, perhaps while flying on from a stop: nothing more lands or counts.
  // (What it had earned by then; null until it's left.)
  const left = useRef<number | null>(null);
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
    setAnswered(Boolean(mark));
    const before = currentProgress();
    onKeep(next, s && mark ? { story: s, ok: mark.ok, off: mark.off, called } : null, left.current);
    const won = newLooks(before, currentProgress());
    if (won.length) setDressing((d) => ({ ...d, won: [...d.won, ...won] }));
  };
  /** Says something where the route is, for a moment. */
  const say = (says: Omit<Note, "n">, ms = 5200) => {
    const n = ++flown.current;
    setNote({ ...says, n });
    later(() => setNote((x) => (x?.n === n ? null : x)), ms);
  };
  // Where it's off to, or the planet's rule, as the flight starts, and that again at the one stop it's about.
  const off = useRef(first.payback && first.at === 0 ? "PAYBACK TIME! These all fooled you once." : first.topic ? `OFF TO ${TOPICS[first.topic].sky.toUpperCase()}! Go light some stars.` : null);
  useEffect(() => {
    const kind = run.stops[run.at]?.kind;
    const after = off.current;
    off.current = null;
    // (On the very first flight, what the three lights are.)
    const rule = kind ? (ruleAt(run.planet, run.at, run.stops, run.mode === "free") ?? (run.at === 0 && currentProgress().flights === 0 ? "A miss puts out a light. Land with all three!" : null)) : null;
    const wait = still ? 0 : 900;
    if (after) later(() => say({ text: after, good: true }), wait);
    // (On its way somewhere, it says so first; and then why it's dark, say, if you're still here.)
    // (In white: gold is for having got something right.)
    if (rule) later(() => live.current.at === run.at && say({ text: rule, good: false }), wait + (after ? 5400 : 0));
  }, [run.at]); // eslint-disable-line react-hooks/exhaustive-deps

  const story = run.stops[run.at];
  if (story) nowAt(`${story.kind} ${story.id}`);
  // The real pictures of this story and the next, looked up while the question is on.
  useWantPhotos(run.stops.slice(run.at, run.at + 2));
  // Settled as you get here, before your answer changes what's kept, and by the day it is now: a free flight may have begun on another.
  const [again, heard, shown] = useMemo(() => {
    const { met } = currentProgress();
    const had = story && met[story.id];
    // Whether it's a rematch, and when it got you ("on Dec 28"; nothing says so until you've answered); when you last heard it, on any day before; and as it's told now: not with the same punch line again.
    return [had && isRematch(had, today) ? lastTime(answeredOn(had), today) : null, had && had.last < today ? dayInText(had.last) : null, story && punched(story, met, today)] as const;
  }, [story]); // eslint-disable-line react-hooks/exhaustive-deps
  const starred = isStarred(run);
  const claims = run.stops.slice(0, run.at).filter((s) => s.kind === "claim").length;
  const props = useMemo(
    () => ({
      l,
      still,
      tag: run.mode === "daily" && story ? tagOn(run.day, story.id) : null,
      last: run.at === run.stops.length - 1,
      star: starred ? ("on" as const) : canStar(live.current) && !(newStar && claims === 0) ? ("hand" as const) : null,
      newStar: newStar && claims === 1,
      lastStar: lastStar(live.current),
      onStar: (on: boolean) => {
        if (past.current) return;
        keep(withStar(live.current, on));
        // (Kept at once: with Oo asking, it was kept with the star as it was.)
        onKeep(live.current, null, null);
      },
      starPays: starWorth(live.current),
      // (The first one ever is seen before it's seen to grow.)
      starWas: newStar && claims === 1 ? starWorth(live.current) : starWas(live.current),
      heat: multiplier(live.current.streak + 1),
      planet: live.current.planet,
      gloom: darkness(live.current),
      ask: canAsk(live.current),
      newAsk,
      onAsk: () => {
        if (past.current || !canAsk(live.current)) return;
        keep(ask(live.current));
        // (Kept at once, or leaving and coming back would be a way to be told for nothing.)
        onKeep(live.current, null, null);
      },
      onLock: (n: number, pays?: { worth: number; at: Spot }) => {
        if (past.current) return 0;
        const locked = lockIn(live.current, n);
        const won = pays ? earn(locked, pays.worth) : null;
        if (pays && won) flyPoints(pays.at, { points: won.points, times: won.times, also: [] });
        keep(won?.run ?? locked);
        onKeep(live.current, null, null);
        return won?.points ?? 0;
      },
      gone: () => left.current !== null,
      tip: whispered(live.current),
      sure: willAsk(live.current) && !again,
      early,
      rematch: again,
      had: Boolean(story && currentProgress().met[story.id]),
      heard,
      knows: knownTricks(),
      onAnswer: (ok: boolean, worth: number, at: Spot, off?: number) => {
        wasDark.current = isDark(live.current);
        const out = answer(live.current, ok, worth, almost(live.current, off));
        keep(out.run);
        if (out.held !== null) setHeld({ n: ++flown.current, i: out.held });
        const star = starWorth(live.current);
        flyPoints(at, { points: out.points, times: out.times, also: out.gold ? [`GOLD STAR +${commas(star)}`] : out.called ? ["BLUFF CALLED"] : [] });
        settle(afterAnswer(out.run, ok, out.points, off), out.called);
        const says = noteOn(out, early);
        const unused = homeUnused(out.run);
        if (says) say(says);
        else if (unused) say({ text: unused, good: true });
        // (Whatever was still up there makes room for the points on their way to the score.)
        else setNote(null);
        // (What it had paid before it was over is on its card, too.)
        return { ...out, points: out.points + out.run.earned };
      },
      onBoom: (at: Spot) => {
        // Thrown without the last question, it's the throw that settles it.
        if (!past.current) settle(blown(live.current));
        const b = boom(live.current);
        keep(b.run);
        flyPoints(at, { points: b.points, times: 1, also: ["TRUTH BOMB"] });
        if (b.relit !== null) say({ text: "The blast got a light back on!", good: true });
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
        // (A card flicked up is on its way with the finger still on it.)
        later(
          () =>
            onceLifted(() => {
              if (left.current !== null) return;
              keep(next);
              setAnswered(false);
              setDressing(asItCame());
              setLeaving(false);
              if (landed(next)) onLand(next);
            }),
          still ? 210 : ACT.outMs + 40,
        );
      },
    }),
    [l, still, run.at, run.stops.length, starred, claims, run.asks], // eslint-disable-line react-hooks/exhaustive-deps
  );

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Night dark={darkness(run)} still={still} />
      <Lamp l={l} on={answered ? 0 : darkness(run)} still={still} />
      {shown ? (
        <OoVoice.Provider value={voice}>
          <OoDressing.Provider value={dressing}>
            <Act key={shown.id} l={l} leaving={leaving} still={still}>
              <Round story={shown} hint={!met.current[shown.kind]} part={first.at === run.at ? first.part : null} locked={first.at === run.at ? first.locked : NONE} {...props} />
            </Act>
          </OoDressing.Provider>
        </OoVoice.Provider>
      ) : null}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: top }]} pointerEvents="box-none">
        <Hud
          l={l}
          run={run}
          answered={answered}
          note={note}
          held={held}
          still={still}
          onClose={() => {
            left.current = live.current.score;
            onLeave();
          }}
        />
      </Animated.View>
      {fly.map((f) => (
        <Points key={f.n} {...f} x={Math.max(CHIP_HALF, Math.min(l.w - CHIP_HALF, f.x))} to={{ x: l.left + l.cw - 42, y: l.hud.y + 20 }} still={still} />
      ))}
    </View>
  );
}

const NONE: readonly number[] = [];

/** What Oo said about the stop a run is at, if it was asked. */
function whispered(run: Run): Told | null {
  const tip = tipOn(run);
  const s = run.stops[run.at];
  return tip && s?.kind === "claim" ? { troo: s.troo !== tip.bluff, bluff: tip.bluff, oath: oathOn(run.planet, run.mode === "free") } : null;
}

type RoundCommon = Omit<Parameters<typeof ClaimRound>[0], "story">;
function Round({ story, ...rest }: RoundCommon & { story: Story }) {
  if (story.kind === "claim") return <ClaimRound story={story} {...rest} />;
  if (story.kind === "fib") return <FibRound story={story} {...rest} />;
  if (story.kind === "bend") return <BendRound story={story} {...rest} />;
  if (story.kind === "fishy") return <FishyRound story={story} {...rest} />;
  if (story.kind === "trio") return <TrioRound story={story} {...rest} />;
  if (story.kind === "warp") return <WarpRound story={story} {...rest} />;
  if (story.kind === "guess") return <BallparkRound story={story} {...rest} />;
  if (story.kind === "eggs") return <EggRound story={story} {...rest} />;
  if (story.kind === "tale") return <TaleRound story={story} {...rest} />;
  if (story.kind === "twisted") return <TwistedRound story={story} {...rest} />;
  return <BossRound story={story} {...rest} />;
}

/** Points on their way to the score. */
interface Won {
  n: number;
  points: number;
  times: number;
  /** What else is in them: the gold star's, and a bluff's called. */
  also: readonly string[];
  x: number;
  y: number;
}

const chip = { alignItems: "center", borderRadius: 20, borderWidth: 1.4, borderColor: withAlpha(GOLD, 0.75), backgroundColor: withAlpha("#0b1220", 0.92), paddingHorizontal: 15, paddingTop: 2, paddingBottom: 4, boxShadow: `0px 0px 16px ${withAlpha(GOLD, 0.35)}` } as const;

/** Half of the widest chip at its biggest, and a little air: no nearer than this to the screen's edge. */
const CHIP_HALF = 122;

/** Points just earned: they swell up where they were won and fly to the score, after long enough to read what else is in them. */
export function Points({ points, times, also = [], x, y, to, still }: { points: number; times: number; also?: readonly string[]; x: number; y: number; to: { x: number; y: number }; still: boolean }) {
  const loaded = useSciFi();
  const t = useRef(new Animated.Value(0)).current;
  const more = also.length > 0;
  const off = more ? 0.6 : 0.42;
  useEffect(() => {
    glide(t, 1, (still ? 700 : 1150) + (more ? 700 : 0), Easing.inOut(Easing.quad)).start();
  }, [t, still, more]);
  const big = times >= 3 || more;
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
              // (In a bow, off to the side first: straight across, they'd hide what's being read.)
              { translateX: t.interpolate({ inputRange: [0, off, off + (1 - off) * 0.6, 1], outputRange: [0, 0, (to.x - x) * 0.92, to.x - x] }) },
              { translateY: t.interpolate({ inputRange: [0, off, 1], outputRange: [6, -26, to.y - y] }) },
              { scale: t.interpolate({ inputRange: [0, 0.16, off, 1], outputRange: [0.3, more ? 1.25 : big ? 1.45 : 1.2, 1, 0.42] }) },
            ],
      }}
    >
      {/* On a chip of its own: they come up over whatever was said there. */}
      <View style={chip}>
        <Text allowFontScaling={false} accessibilityLabel={`${commas(points)} points`} style={[sciFi(loaded, 0.5), { color: GOLD, fontSize: 27 }]}>
          +{numerals(points, loaded)}
        </Text>
        {also.map((what) => (
          <Text key={what} allowFontScaling={false} style={[sciFi(loaded, 0.5), { color: GOLD, fontSize: 13 }]}>
            {zeros(what, loaded)}
          </Text>
        ))}
        {times > 1 ? (
          <Text allowFontScaling={false} style={[sciFi(loaded, 0.5), { color: "#ffffff", fontSize: 13 }]}>
            {times === 2 ? "DOUBLE" : times === 3 ? "TRIPLE" : `×${times}`} POINTS
          </Text>
        ) : null}
      </View>
    </Animated.View>
  );
}

