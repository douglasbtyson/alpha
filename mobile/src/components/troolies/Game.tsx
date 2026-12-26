import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, AppState, StyleSheet, View } from "react-native";
import { seeded } from "../../lib/stars";
import { BUILT_IN, storiesOf, storyOf } from "../../lib/troolies/deck";
import { NO_FRESH, untold, withFresh, type Fresh } from "../../lib/troolies/fresh";
import { planetOf, type PlanetId } from "../../lib/troolies/days";
import { EGGS_FROM, comingUp, dailyFlight, dayAfter, dayOf, fliesOn, firstFlight, flightNumber, fooledYou, freeFlight, freePlanet, gently, known, monthOf, nextFlight, payback, rushClaims, seedOf, steered, toldOn, untoldOf, waitsForItsDay, whoseFlight, withRematch, type Untold } from "../../lib/troolies/flight";
import { canRush, startRun, sureAt, tipsFor, type Mode, type Run, type RushRun } from "../../lib/troolies/game";
import { afterHunt, lineUp, type LineUp } from "../../lib/troolies/hunt";
import { layoutFor, type Frame } from "../../lib/troolies/layout";
import { tagOn } from "../../lib/troolies/calendar";
import { billing } from "../../lib/troolies/lines";
import { dressed, type LookId } from "../../lib/troolies/looks";
import { afterFlight, afterRush, afterStop, givenUp, landLeft, landedOn, resumed, withOpen, withHeard, type Progress } from "../../lib/troolies/progress";
import { nowAt } from "../../lib/troolies/snag";
import { hasFireworks } from "../../lib/troolies/special";
import { currentProgress, keepProgress, keepTurns, loadProgress, useProgress } from "../../lib/troolies/store";
import { strayFor, strayStories } from "../../lib/troolies/strays";
import { useToday } from "../../lib/troolies/useToday";
import { dealFaceOff } from "../../lib/troolies/faceoff";
import { dealPass } from "../../lib/troolies/pass";
import { dealTable, heardAtATable } from "../../lib/troolies/table";
import type { Boss, Claim, Story, Topic, Trick } from "../../lib/troolies/types";
import { dinnerStory, heard, weekToTell, type Told } from "../../lib/troolies/week";
import { ACT, Act } from "./Act";
import type { Next } from "./Coming";
import { feel } from "./feel";
import { FaceOff } from "./FaceOff";
import { Fireworks } from "./Fireworks";
import { Flight } from "./Flight";
import { useOnceLifted } from "./hand";
import { Home } from "./Home";
import { Hunt } from "./Hunt";
import { Landing } from "./Landing";
import type { Mood } from "./look";
import { Looks } from "./Looks";
import { useLater } from "./motion";
import { MySky } from "./MySky";
import { Rush } from "./Rush";
import { PassTheLie } from "./PassTheLie";
import { Table } from "./Table";
import { Together } from "./Together";
import { WarpSky, type SkyHandle } from "./WarpSky";
import { Week } from "./Week";
import { Where } from "./Where";

/** What has drifted by on the title screen since the app was opened (strays.ts): how many, and which stories. */
const drifted = { n: 0, had: new Set<string>() };

/** The places in the game, all in the one sky. */
type Place =
  | { name: "home" }
  | { name: "flight"; run: Run }
  | { name: "landing"; run: Run; before: Progress; again?: boolean }
  | { name: "rush"; claims: Claim[]; hint: boolean }
  /** `back`: where it was set off from. `even`: to get even, with how many got you and how many you've caught since. */
  | { name: "hunt"; trick: Trick; first: LineUp; back: Place; even?: { times: number; back: number } }
  | { name: "together" }
  | { name: "table" }
  | { name: "faceoff" }
  | { name: "pass" }
  /** `news`: how many stories about each topic are new to you. */
  /** `due`: how many stories fooled you and want getting even with; 0 while there aren't enough for a flight. */
  | { name: "where"; news: Untold; due: number }
  | { name: "sky"; /** The corner in front. */ to?: Topic; /** The story it opens on, by its id. */ star?: string }
  /** `story`: the one to tell at dinner. `back`: back from getting even, with this many caught. */
  | { name: "week"; told: Told; story: Claim | null; back?: number }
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
  // What was said since the last answer isn't said again the next time, either.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => (state === "active" ? undefined : keepTurns()));
    return () => {
      sub.remove();
      keepTurns();
    };
  }, []);

  const find = (id: string): Story | null => storyOf(deck, id);
  const today = useToday();
  const month = monthOf(today);
  const dealtToday = useMemo(() => dailyFlight(BUILT_IN, today, fresh, progress.met), [today, fresh, progress.met]);
  const open = useMemo(() => resumed(progress, "daily", today, find), [progress, today, deck]); // eslint-disable-line react-hooks/exhaustive-deps
  const openFree = useMemo(() => resumed(progress, "free", today, find), [progress, today, deck]); // eslint-disable-line react-hooks/exhaustive-deps
  const flown = Boolean(progress.days[today]);
  // Today's flight: as it was flown, once it has been. The very first is picked by hand, until any of it has been answered: left partway, it isn't told from its start again another day.
  const begun = progress.flights > 0 || open !== null || openFree !== null || firstFlight(BUILT_IN).some((s) => progress.met[s.id]);
  const daily = useMemo(() => open?.stops ?? landedOn(progress, today, find)?.stops ?? (begun ? withRematch(known(dealtToday, progress.flights), deck, { met: progress.met, day: today, flights: progress.flights }) : firstFlight(BUILT_IN)), [open, begun, progress, today, dealtToday]); // eslint-disable-line react-hooks/exhaustive-deps
  /** The week's Big Ones still to be flown on a day's flight, today's aside. */
  const newsAhead = () => fresh.bosses.filter((s) => !currentProgress().met[s.id] && !daily.some((x) => x.id === s.id));
  /** The stories on today's flight, those still ahead on a free one left partway, and the ones coming up, and how soon: a Rush, a free flight or the table doesn't spoil them. */
  const soon = () => new Map([...comingUp(BUILT_IN, today, currentProgress().met), ...newsAhead().map((s) => [s.id, 1] as const), ...[...daily, ...(openFree?.stops.slice(openFree.at) ?? [])].map((s) => [s.id, 0] as const)]);

  // Everything but the sky shakes when a lie gets through.
  const shake = useRef(new Animated.Value(0)).current;
  const jolt = () => {
    if (still) return;
    shake.setValue(1);
    Animated.spring(shake, { toValue: 0, friction: 3.2, tension: 260, useNativeDriver: true }).start();
  };

  // (Told with it, if something here fails.)
  nowAt(place.name);

  const moodOf = (p: Place): Mood => (p.name === "flight" ? (p.run.stops[p.run.at]?.kind ?? "landing") : p.name === "hunt" ? "trio" : p.name === "where" ? "sky" : p.name === "week" ? "looks" : p.name === "together" ? "table" : p.name === "pass" ? "bend" : p.name);
  /** Flies on to another place: what's here rushes past, and the next comes out of the distance. */
  const busy = useRef(false);
  const onceLifted = useOnceLifted();
  const go = (next: Place, hops = 1) => {
    if (busy.current) return;
    busy.current = true;
    setLeaving(true);
    feel.hop();
    sky.current?.hop(hops);
    setMood(moodOf(next));
    later(
      () =>
        onceLifted(() => {
          busy.current = false;
          setPlace(next);
          setN((k) => k + 1);
          setLeaving(false);
        }),
      still ? 210 : ACT.outMs + 40,
    );
  };
  const home = () => go({ name: "home" });
  const looks = () => go({ name: "looks" });
  /** The week that's over, until you've been told what kind of flier you were: Saturday's landing leads to it, and so does the title screen. */
  const week = useMemo(() => weekToTell(progress, today), [progress, today]);
  const toWeek = week && (() => go({ name: "week", told: week, story: dinnerStory(storiesOf(deck), currentProgress().met, week.tally.of) }));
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
    const { flights } = currentProgress();
    if (flights) {
      const told = known(stops, flights);
      return startRun(mode, today, told, planet, tipsFor(told, planet, rand), undefined, sureAt(told, planet, rand, flights));
    }
    const plain = gently(stops);
    return startRun(mode, today, plain, null, tipsFor(plain, null, rand, true), 0);
  };
  /** The Big One that ends a day's flight still to come: one from the week's news, if there's one left by then. */
  const ends = useRef(new Map<string, Boss | null>()).current;
  const endOf = (day: string): Boss | null => {
    const bosses = newsAhead();
    // (Dealing a flight is some work, and this is asked each time the screen is drawn.)
    const key = [day, ...bosses.map((s) => s.id)].join();
    if (!ends.has(key)) {
      const flight = dailyFlight(BUILT_IN, day, { claims: [], trios: [], bosses }, currentProgress().met);
      const end = flight[flight.length - 1];
      ends.set(key, end?.kind === "boss" ? end : null);
    }
    return ends.get(key)!;
  };
  /** The next flight, after the one of `flown`: tomorrow's, or today's when that one landed past midnight. */
  const coming = (flown: string): Next => {
    const day = nextFlight(flown, today);
    const end = endOf(day);
    const now = day === today ? day : null;
    return { planet: planetOf(day), boss: end && `${end.first || end.fresh || (now && tagOn(now, end.id)) ? billing(end, now) : ""}${end.title}`, today: Boolean(now) };
  };
  /** What picks the stories, wherever you go between the days' flights. */
  const how = () => ({ met: currentProgress().met, month, rand: Math.random, soon: soon(), today, had: toldOn(deck, currentProgress().met, today) });
  /** A free flight: back to a planet you've flown on its day, or into open space. */
  const free = () => {
    if (!begun) return depart("free", firstFlight(BUILT_IN), null, Math.random);
    const planet = freePlanet(currentProgress().days, Math.random, been.current);
    return depart("free", freeFlight(deck, { ...how(), planet, day: today }), planet, Math.random);
  };
  const flyFree = () => (openFree ? fly(openFree) : flyNew(free()));
  /** Where a free flight goes is yours to pick, once you know what a flight is. */
  const where = () => {
    if (!progress.flights) return flyFree();
    // (Once for all three: it deals three weeks of flights.)
    const by = how();
    go({ name: "where", news: untoldOf(progress.flights < EGGS_FROM ? { ...deck, eggs: [] } : deck, by), due: payback(deck, by) ? fooledYou(deck, by).length : 0 });
  };
  /** Off on a new free flight, always from its start: one left partway is given up for it, though what that had earned still counts. */
  const flyNew = (run: Run) => {
    keepProgress(givenUp);
    fly(run);
  };
  /** What a star says of a story you haven't met, if it's on one of this week's flights or kept for a day of its own; and off to find it. */
  const whose = (story: Story): { says: string; today: boolean } | null => {
    // (Too new for a Chicken or Egg, you won't find one on a day's flight yet.)
    const flies = story.kind !== "eggs" || progress.flights >= EGGS_FROM ? fliesOn(BUILT_IN, story.id, today, currentProgress().met) : null;
    // (Tomorrow's Big One is told on the title screen, so it's told here too.)
    const next = story.kind === "boss" && endOf(dayAfter(today))?.id === story.id ? dayAfter(today) : null;
    const day = !flown && daily.some((s) => s.id === story.id) ? today : (next ?? flies);
    if (day) return { says: `It’s on ${whoseFlight(day, today)} flight.`, today: day === today };
    return waitsForItsDay(story.id, today, soon()) ? { says: "It’s waiting for its day.", today: false } : null;
  };
  const flyTo = (story: Story) => {
    if (!flown && daily.some((s) => s.id === story.id)) flyDaily();
    else flyThere(story.topic, story);
  };
  /** Off to one corner of the sky: a flight all about it, as far as there are stories, with `story` on it if you're out to find that one. */
  const flyThere = (topic: Topic, story?: Story) => {
    const by = how();
    const stops = steered(known(freeFlight(deck, { ...by, hidden: story }), currentProgress().flights), deck, topic, by, currentProgress().flights);
    flyNew({ ...depart("free", stops, null, Math.random), topic });
  };
  /** Off to get even: a flight of what fooled you, and nothing else; or, with too little of that left, off to anywhere. */
  const flyPayback = () => {
    const stops = payback(deck, how());
    if (stops) flyNew({ ...depart("free", stops, null, Math.random), payback: true });
    else flyFree();
  };
  /** Off after one more lie of a kind, for the look it earns, and back to where you were. Null when there's none to find. */
  const hunt = (trick: Trick): (() => void) | null => {
    const first = lineUp(deck, trick, how());
    const back: Place = place.name === "landing" ? { ...place, again: true } : place.name === "week" ? place : { name: "looks" };
    const even = place.name === "week" && place.told.trick ? { times: place.told.trick.times, back: place.back ?? 0 } : undefined;
    return first && (() => go({ name: "hunt", trick, first, back, even }));
  };
  const rush = () => go({ name: "rush", hint: !currentProgress().hints.rush, claims: rushClaims(deck, { ...how(), day: dayOf(new Date()) }) }, 1.6);

  /** What drifts by on the title screen next. */
  const stray = (fits: (says: string) => boolean) => {
    const { met } = currentProgress();
    const is = strayFor(drifted.n++, flightNumber(today), strayStories(storiesOf(deck), met, today, soon()), { met, had: drifted.had, fits, rand: Math.random });
    if (is.story) drifted.had.add(is.story.id);
    return is;
  };

  const at = (
    <Act key={n} l={l} leaving={leaving} still={still} here={place.name === "flight" || place.name === "hunt"}>
      {place.name === "home" ? (
        // (A new day comes in on a title screen of its own.)
        <Home
          key={today}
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
          onFree={where}
          onRush={rush}
          onSky={() => go({ name: "sky" })}
          onTogether={() => go({ name: "together" })}
          onLooks={looks}
          onWeek={toWeek}
          stray={stray}
          onStory={(s) => go({ name: "sky", to: s.topic, star: s.id })}
          onClose={onClose}
        />
      ) : place.name === "flight" ? (
        <Flight
          l={l}
          first={place.run}
          today={today}
          still={still}
          hints={progress.hints}
          onKeep={(run, told, left) =>
            keepProgress((p) => {
              const next = withOpen(p, run);
              const kept = told ? { ...afterStop(next, told.story, told.ok, today, told), hints: { ...p.hints, [told.story.kind]: true } } : next;
              if (left === null) return kept;
              // Its last answer was still in the air when it was left: now it has landed. (What it had earned by then may have been counted as it was left.)
              const counted = p.open[run.mode] ? 0 : left;
              return landLeft({ ...kept, points: kept.points - counted }, find, dayOf(new Date()));
            })
          }
          onHop={(kind) => {
            sky.current?.hop();
            setMood(kind ?? "landing");
          }}
          onShake={jolt}
          onLand={(run) => {
            const before = currentProgress();
            keepProgress((p) => landLeft(afterFlight(p, run, dayOf(new Date())), find, dayOf(new Date())));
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
        <Landing l={l} still={still} run={place.run} before={place.before} progress={progress} again={place.again} coming={place.run.mode === "daily" ? coming(place.run.day) : null} onAgain={place.run.payback ? flyPayback : place.run.topic ? () => flyThere(place.run.topic!) : flyFree} stories={storiesOf(deck)} onHunt={hunt} onLooks={looks} onSky={(to) => go({ name: "sky", to })} onHome={home} onWeek={place.run.mode === "daily" ? toWeek : null} />
      ) : place.name === "week" ? (
        <Week l={l} still={still} told={place.told} story={place.story} back={place.back} met={progress.met} onHunt={hunt} onTold={() => keepProgress((p) => ({ ...p, weeks: heard(p.weeks, place.told) }))} onHome={home} />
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
        />
      ) : place.name === "hunt" ? (
        <Hunt
          l={l}
          still={still}
          trick={place.trick}
          first={place.first}
          even={place.even}
          progress={progress}
          deal={() => lineUp(deck, place.trick, how())}
          onTold={(line, ok) => keepProgress((p) => afterHunt(p, line, ok, today))}
          onHop={() => sky.current?.hop()}
          onShake={jolt}
          onDone={(caught) => go(place.back.name === "week" ? { ...place.back, back: (place.back.back ?? 0) + caught } : place.back)}
        />
      ) : place.name === "where" ? (
        <Where l={l} still={still} news={place.news} due={place.due} open={openFree} onTopic={flyThere} onPayback={flyPayback} onAnywhere={flyFree} onHome={home} />
      ) : place.name === "together" ? (
        <Together l={l} still={still} onTable={() => go({ name: "table" }, 1.6)} onPass={() => go({ name: "pass" }, 1.6)} onFaceOff={() => go({ name: "faceoff" }, 1.6)} onHome={home} />
      ) : place.name === "faceoff" ? (
        <FaceOff
          l={l}
          still={still}
          deal={() => dealFaceOff(deck, how(), heardAtATable(currentProgress().met))}
          onHeard={(claims) => keepProgress((p) => withHeard(p, claims, today))}
          onHop={(times) => sky.current?.hop(times)}
          onShake={jolt}
          onHome={home}
        />
      ) : place.name === "pass" ? (
        <PassTheLie
          l={l}
          still={still}
          today={today}
          deal={(before) => dealPass(deck, how(), heardAtATable(currentProgress().met), before)}
          onHeard={(claims) => keepProgress((p) => withHeard(p, claims, today))}
          onHop={(times) => sky.current?.hop(times)}
          onShake={jolt}
          onHome={home}
        />
      ) : place.name === "table" ? (
        <Table
          l={l}
          still={still}
          today={today}
          deal={(people, laps) => dealTable(deck, people, laps, how(), heardAtATable(currentProgress().met))}
          onHeard={(claims) => keepProgress((p) => withHeard(p, claims, today))}
          onHop={(times) => sky.current?.hop(times)}
          onShake={jolt}
          onHome={home}
        />
      ) : place.name === "looks" ? (
        <Looks l={l} still={still} progress={progress} today={today} onHunt={hunt} onWear={wear} onSeen={() => keepProgress((p) => (p.seen === p.looks.length ? p : { ...p, seen: p.looks.length }))} onHome={home} />
      ) : (
        <MySky l={l} still={still} stories={storiesOf(deck)} progress={progress} to={place.to} star={place.star} whose={whose} onHome={home} onFly={flyTo} onFlyThere={flyThere} />
      )}
    </Act>
  );

  // A flight the iPhone closed the app on, with only its landing left, lands now; and on a new day, yesterday's left partway is over. (Not while it's still being flown: then it's when that ends.)
  const flying = useRef(false);
  flying.current = place.name === "flight";
  useEffect(() => {
    void loadProgress().then(() => (flying.current ? undefined : keepProgress((p) => landLeft(p, (id) => storyOf(withFresh(BUILT_IN, NO_FRESH, p.kept), id), dayOf(new Date())))));
  }, [today]);

  // The first time in, the stars are already moving. And backing out of the game, they fall back into the distance.
  useEffect(() => {
    const t = setTimeout(() => sky.current?.hop(left ? -1.2 : 1.4), left ? 0 : 60);
    return () => clearTimeout(t);
  }, [left]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <WarpSky ref={sky} w={w} h={h} far={l.far} mood={mood} still={still} />
      {hasFireworks(today) && !still && (place.name === "home" || place.name === "landing") ? <Fireworks key={`${today} ${n}`} w={w} h={h} going={leaving || left} /> : null}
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
