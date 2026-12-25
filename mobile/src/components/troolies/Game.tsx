import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { seeded } from "../../lib/stars";
import { BUILT_IN, storiesOf, storyOf } from "../../lib/troolies/deck";
import { NO_FRESH, untold, withFresh, type Fresh } from "../../lib/troolies/fresh";
import { planetOf, type PlanetId } from "../../lib/troolies/days";
import { comingUp, dailyFlight, dayOf, fliesOn, firstFlight, freeFlight, freePlanet, gently, nextFlight, quarry, rushClaims, seedOf, steered, whoseFlight } from "../../lib/troolies/flight";
import { canRush, startRun, tipsFor, type Mode, type Run, type RushRun } from "../../lib/troolies/game";
import { layoutFor, type Frame } from "../../lib/troolies/layout";
import { dressed, type LookId } from "../../lib/troolies/looks";
import { afterFlight, afterRush, afterStop, givenUp, landLeft, landedOn, resumed, withOpen, type Progress } from "../../lib/troolies/progress";
import { currentProgress, keepProgress, loadProgress, useProgress } from "../../lib/troolies/store";
import { dealTable, heardAtATable, withHeard } from "../../lib/troolies/table";
import type { Claim, Story, Topic, Trick } from "../../lib/troolies/types";
import { ACT, Act } from "./Act";
import type { Next } from "./Coming";
import { feel } from "./feel";
import { Flight } from "./Flight";
import { Home } from "./Home";
import { Landing } from "./Landing";
import type { Mood } from "./look";
import { Looks } from "./Looks";
import { useLater } from "./motion";
import { MySky } from "./MySky";
import { Rush } from "./Rush";
import { Table } from "./Table";
import { WarpSky, type SkyHandle } from "./WarpSky";

/** The places in the game, all in the one sky. */
type Place =
  | { name: "home" }
  | { name: "flight"; run: Run }
  | { name: "landing"; run: Run; before: Progress; again?: boolean }
  | { name: "rush"; claims: Claim[]; hint: boolean }
  | { name: "table" }
  | { name: "sky" }
  | { name: "looks" };

/**
 * Troolies, whole: one sky, and the places in it. You fly from one to the next (Act.tsx), the stars
 * streaking past, and nothing ever slides or cuts. Everything uncovered, scored or left partway is
 * kept as it happens (lib/troolies/store.ts), so leaving at any moment loses nothing.
 */
export function Game({ frame, still, fresh: found, leaving: left, onClose }: { frame: Frame; still: boolean; fresh: Fresh; /** You're backing out of it, into Settings. */ leaving: boolean; onClose(): void }) {
  const { w, h, top, bottom } = frame;
  const l = useMemo(() => layoutFor({ w, h, top, bottom }), [w, h, top, bottom]);
  const progress = useProgress();
  const fresh = useMemo(() => untold(BUILT_IN, found), [found]);
  const deck = useMemo(() => withFresh(BUILT_IN, fresh, progress.kept), [fresh, progress.kept]);
  const [place, setPlace] = useState<Place>({ name: "home" });
  const [n, setN] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [mood, setMood] = useState<Mood>("home");
  const sky = useRef<SkyHandle>(null);
  const later = useLater();

  const find = (id: string): Story | null => storyOf(deck, id);
  const today = dayOf(new Date());
  const month = Number(today.slice(5, 7));
  const dealtToday = useMemo(() => dailyFlight(BUILT_IN, today, fresh, progress.met), [today, fresh, progress.met]);
  const open = useMemo(() => resumed(progress, "daily", today, find), [progress, today, deck]); // eslint-disable-line react-hooks/exhaustive-deps
  const openFree = useMemo(() => resumed(progress, "free", today, find), [progress, today, deck]); // eslint-disable-line react-hooks/exhaustive-deps
  const flown = Boolean(progress.days[today]);
  // Today's flight: as it was flown, once it has been. The very first is picked by hand (and only one of the two is, when both are left partway).
  const daily = useMemo(() => open?.stops ?? landedOn(progress, today, find)?.stops ?? (progress.flights || openFree ? dealtToday : firstFlight(BUILT_IN)), [open, openFree, progress, today, dealtToday]); // eslint-disable-line react-hooks/exhaustive-deps
  /** The stories on today's flight, those still ahead on a free one left partway, and the ones coming up, and how soon: a Rush, a free flight or the table doesn't spoil them. */
  const soon = () => new Map([...comingUp(BUILT_IN, today, currentProgress().met), ...[...daily, ...(openFree?.stops.slice(openFree.at) ?? [])].map((s) => [s.id, 0] as const)]);

  // Everything but the sky shakes when a lie gets through.
  const shake = useRef(new Animated.Value(0)).current;
  const jolt = () => {
    if (still) return;
    shake.setValue(1);
    Animated.spring(shake, { toValue: 0, friction: 3.2, tension: 260, useNativeDriver: true }).start();
  };

  const moodOf = (p: Place): Mood => (p.name === "flight" ? (p.run.stops[p.run.at]?.kind ?? "landing") : p.name);
  /** Flies on to another place: what's here rushes past, and the next comes out of the distance. */
  const busy = useRef(false);
  const go = (next: Place, hops = 1) => {
    if (busy.current) return;
    busy.current = true;
    setLeaving(true);
    feel.hop();
    sky.current?.hop(hops);
    setMood(moodOf(next));
    later(
      () => {
        busy.current = false;
        setPlace(next);
        setN((k) => k + 1);
        setLeaving(false);
      },
      still ? 210 : ACT.outMs + 40,
    );
  };
  const home = () => go({ name: "home" });
  const looks = () => go({ name: "looks" });
  const wear = useCallback((id: LookId | "none" | null) => keepProgress((p) => dressed(p, id)), []);

  const flyDaily = () => {
    if (flown) {
      const run = landedOn(progress, today, find);
      if (run) go({ name: "landing", run, before: progress, again: true });
      else flyFree();
      return;
    }
    fly(open ?? depart("daily", daily, planetOf(today).id, seeded(seedOf(`tips:${today}`))));
  };
  /** Off on a flight. (Where it goes is remembered, so the next free one goes somewhere else.) */
  const been = useRef<PlanetId | null | undefined>(undefined);
  const fly = (run: Run) => {
    been.current = run.planet;
    go({ name: "flight", run }, 1.6);
  };
  /**
   * A flight about to leave, with Oo's tips on it (`rand` settles where: for the day's, the same for
   * everyone). The very first is the game at its plainest: no gold star yet, nothing different about
   * the planet, and Oo's one tip is a bluff.
   */
  const depart = (mode: Mode, stops: Story[], planet: PlanetId | null, rand: () => number): Run => {
    if (currentProgress().flights) return startRun(mode, today, stops, planet, tipsFor(stops, planet, rand));
    const plain = gently(stops);
    return startRun(mode, today, plain, null, tipsFor(plain, null, rand, true), 0);
  };
  /** The next flight, after the one of `flown`: tomorrow's, or today's when that one landed past midnight. */
  const ahead = useRef(new Map<string, string | null>()).current;
  const coming = (flown: string): Next => {
    const day = nextFlight(flown, today);
    // (Dealing a flight is some work, and this is asked each time the screen is drawn.)
    if (!ahead.has(day)) {
      const end = dailyFlight(BUILT_IN, day, null, currentProgress().met).at(-1);
      ahead.set(day, end?.kind === "boss" ? end.title : null);
    }
    return { planet: planetOf(day), boss: ahead.get(day)!, today: day === today };
  };
  /** A free flight: back to a planet you've flown on its day, or into open space. `hidden`: a story you're after, somewhere along the way. */
  const free = (hidden?: Story) => {
    const { days, met, flights } = currentProgress();
    if (!flights && !hidden && !open) return depart("free", firstFlight(BUILT_IN), null, Math.random);
    const planet = freePlanet(days, Math.random, been.current);
    return depart("free", freeFlight(deck, { met, month, rand: Math.random, soon: soon(), planet, day: today, hidden }), planet, Math.random);
  };
  const flyFree = () => fly(openFree ?? free());
  /** Off on a new free flight, always from its start: one left partway is given up for it, though what that had earned still counts. */
  const flyNew = (run: Run) => {
    keepProgress(givenUp);
    fly(run);
  };
  /** Whose flight a story you haven't met is on this week, if it's on one of them; and off to find it. */
  const whose = (story: Story): string | null => {
    const day = !flown && daily.some((s) => s.id === story.id) ? today : fliesOn(BUILT_IN, story.id, today, currentProgress().met);
    return day && whoseFlight(day, today);
  };
  const flyTo = (story: Story) => {
    if (!flown && daily.some((s) => s.id === story.id)) flyDaily();
    else flyThere(story.topic, story);
  };
  /** Off to one corner of the sky: a flight all about it, as far as there are stories, with `story` on it if you're out to find that one. */
  const flyThere = (topic: Topic, story?: Story) => {
    const how = { met: currentProgress().met, month, rand: Math.random, soon: soon() };
    const stops = steered(freeFlight(deck, { ...how, hidden: story }), deck, topic, how);
    flyNew({ ...depart("free", stops, null, Math.random), topic });
  };
  /** Off after one more lie of a kind, for the look it earns: on a flight with one hidden on it. Null when there's none to find. */
  const hunt = (trick: Trick): (() => void) | null => {
    const story = quarry(deck, trick, { met: progress.met, month, rand: Math.random, soon: soon() });
    return story && (() => flyNew({ ...free(story), hunt: trick }));
  };
  const rush = () => go({ name: "rush", hint: !currentProgress().hints.rush, claims: rushClaims(deck, { met: currentProgress().met, month, rand: Math.random, soon: soon() }) }, 1.6);

  const at = (
    <Act key={n} l={l} leaving={leaving} still={still} here={place.name === "flight"}>
      {place.name === "home" ? (
        <Home
          l={l}
          still={still}
          leaving={left}
          progress={progress}
          today={today}
          daily={daily}
          open={open}
          openFree={openFree}
          next={flown ? coming(today) : null}
          uncovered={storiesOf(deck).filter((s) => progress.met[s.id]).length}
          total={storiesOf(deck).length}
          rush={canRush(deck)}
          onDaily={flyDaily}
          onFree={flyFree}
          onRush={rush}
          onSky={() => go({ name: "sky" })}
          onTable={() => go({ name: "table" }, 1.6)}
          onLooks={looks}
          onClose={onClose}
        />
      ) : place.name === "flight" ? (
        <Flight
          l={l}
          first={place.run}
          still={still}
          hints={progress.hints}
          onKeep={(run, told) =>
            keepProgress((p) => {
              const next = withOpen(p, run);
              return told ? { ...afterStop(next, told.story, told.ok, today, told), hints: { ...p.hints, [told.story.kind]: true } } : next;
            })
          }
          onHop={(kind) => {
            sky.current?.hop();
            setMood(kind ?? "landing");
          }}
          onShake={jolt}
          onLand={(run) => {
            const before = currentProgress();
            keepProgress((p) => afterFlight(p, run, dayOf(new Date())));
            setPlace({ name: "landing", run, before });
            setN((k) => k + 1);
          }}
          onLeave={() => {
            // Left on the last story, with everything answered: it has landed all the same.
            keepProgress((p) => landLeft(p, find, dayOf(new Date())));
            home();
          }}
        />
      ) : place.name === "landing" ? (
        <Landing l={l} still={still} run={place.run} before={place.before} progress={progress} again={place.again} coming={place.run.mode === "daily" ? coming(place.run.day) : null} onAgain={flyFree} onHunt={hunt} onLooks={looks} onHome={home} />
      ) : place.name === "rush" ? (
        <Rush
          l={l}
          still={still}
          hint={place.hint}
          claims={place.claims}
          best={progress.best.rush}
          onHop={(times) => sky.current?.hop(times)}
          onShake={jolt}
          onOver={(r: RushRun) => keepProgress((p) => afterRush(p, r, find, today))}
          onAgain={rush}
          onLooks={looks}
          onHome={home}
          find={find}
        />
      ) : place.name === "table" ? (
        <Table
          l={l}
          still={still}
          today={today}
          deal={(people, laps) => dealTable(deck, people, laps, { met: currentProgress().met, month, rand: Math.random, soon: soon() }, heardAtATable(currentProgress().met))}
          onHeard={(claims) => keepProgress((p) => withHeard(p, claims, today))}
          onHop={(times) => sky.current?.hop(times)}
          onShake={jolt}
          onHome={home}
        />
      ) : place.name === "looks" ? (
        <Looks l={l} still={still} progress={progress} today={today} onHunt={hunt} onWear={wear} onSeen={() => keepProgress((p) => (p.seen === p.looks.length ? p : { ...p, seen: p.looks.length }))} onHome={home} />
      ) : (
        <MySky l={l} still={still} stories={storiesOf(deck)} progress={progress} whose={whose} onHome={home} onFly={flyTo} onFlyThere={flyThere} />
      )}
    </Act>
  );

  // A flight the iPhone closed the app on, with only its landing left, lands now.
  useEffect(() => {
    void loadProgress().then(() => keepProgress((p) => landLeft(p, (id) => storyOf(withFresh(BUILT_IN, NO_FRESH, p.kept), id), dayOf(new Date()))));
  }, []);

  // The first time in, the stars are already moving. And backing out of the game, they fall back into the distance.
  useEffect(() => {
    const t = setTimeout(() => sky.current?.hop(left ? -1.2 : 1.4), left ? 0 : 60);
    return () => clearTimeout(t);
  }, [left]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <WarpSky ref={sky} w={w} h={h} far={l.far} mood={mood} still={still} />
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { transform: [{ translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-13, 13] }) }, { rotate: shake.interpolate({ inputRange: [-1, 1], outputRange: ["-0.7deg", "0.7deg"] }) }] },
        ]}
        pointerEvents="box-none"
      >
        {at}
      </Animated.View>
    </View>
  );
}
