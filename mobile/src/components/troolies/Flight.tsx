import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { afterAnswer, answer, extra, landed, type Run } from "../../lib/troolies/game";
import type { Layout } from "../../lib/troolies/layout";
import type { StopKind, Story } from "../../lib/troolies/types";
import { ACT, Act } from "./Act";
import { BossRound } from "./BossRound";
import { ClaimRound } from "./ClaimRound";
import { feel } from "./feel";
import { Hud } from "./Hud";
import { GOLD, sciFi } from "./look";
import { glide, useArrive, useLater } from "./motion";
import { TrioRound } from "./TrioRound";
import { WarpRound } from "./WarpRound";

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
  /** The run after each answer, to pick it up again if it's left; `told`: the story it uncovered, once its stop is answered. */
  onKeep(run: Run, told: { story: Story; ok: boolean } | null): void;
  onHop(kind: StopKind | null): void;
  onShake(): void;
  onLand(run: Run): void;
  onLeave(): void;
}) {
  const [run, setRun] = useState(first);
  const live = useRef(first);
  const [leaving, setLeaving] = useState(false);
  const [fly, setFly] = useState<{ n: number; points: number; times: number; x: number; y: number }[]>([]);
  const later = useLater();
  const met = useRef(hints);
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
  const flyPoints = (points: number, times: number, at: { x: number; y: number }) => {
    if (points > 0) setFly((all) => [...all.slice(-2), { n: ++flown.current, points, times, ...at }]);
  };

  const story = run.stops[run.at];
  const props = useMemo(
    () => ({
      l,
      still,
      last: run.at === run.stops.length - 1,
      onAnswer: (ok: boolean, worth: number, at: { x: number; y: number }, off?: number) => {
        const s = live.current.stops[live.current.at];
        const out = answer(live.current, ok, worth);
        keep(out.run);
        flyPoints(out.points, out.times, at);
        const next = afterAnswer(out.run, ok, out.points, off);
        const mark = next.marks[out.run.at];
        past.current = mark ? next : null;
        onKeep(next, s && mark ? { story: s, ok: mark.ok } : null);
        return out;
      },
      onExtra: (points: number, at: { x: number; y: number }) => {
        keep(extra(live.current, points));
        flyPoints(points, 1, at);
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
            setLeaving(false);
            if (landed(next)) onLand(next);
          },
          still ? 210 : ACT.outMs + 40,
        );
      },
    }),
    [l, still, run.at, run.stops.length], // eslint-disable-line react-hooks/exhaustive-deps
  );

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {story ? (
        <Act key={story.id} l={l} leaving={leaving} still={still}>
          <Round story={story} hint={!met.current[story.kind]} part={first.at === run.at ? first.part : null} {...props} />
        </Act>
      ) : null}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: top }]} pointerEvents="box-none">
        <Hud
          l={l}
          run={run}
          still={still}
          onClose={() => {
            left.current = true;
            onLeave();
          }}
        />
      </Animated.View>
      {fly.map((f) => (
        <Points key={f.n} {...f} x={Math.max(l.left + 74, Math.min(l.left + l.cw - 74, f.x))} to={{ x: l.left + l.cw - 42, y: l.hud.y + 20 }} still={still} />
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

/** Points just earned: they swell up where they were won and fly to the score. */
export function Points({ points, times, x, y, to, still }: { points: number; times: number; x: number; y: number; to: { x: number; y: number }; still: boolean }) {
  const loaded = useSciFi();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    glide(t, 1, still ? 700 : 1150, Easing.inOut(Easing.quad)).start();
  }, [t, still]);
  const big = times >= 3;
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
      <Text allowFontScaling={false} style={[sciFi(loaded, 0.5), { color: GOLD, fontSize: 27, textShadowColor: "rgba(0, 0, 0, 0.9)", textShadowRadius: 8, textShadowOffset: { width: 0, height: 2 } }]}>
        +{points}
      </Text>
      {times > 1 ? (
        <Text allowFontScaling={false} style={[sciFi(loaded, 0.5), { color: "#ffffff", fontSize: 13, marginTop: 2, textShadowColor: "rgba(0, 0, 0, 0.9)", textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } }]}>
          ×{times} STREAK
        </Text>
      ) : null}
    </Animated.View>
  );
}

