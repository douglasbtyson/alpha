import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { useKeepAwake } from "../../lib/keepAwake";
import { holdNotice } from "../../lib/newReviews";
import { wordWidth, type Layout } from "../../lib/troolies/layout";
import { Called, PEOPLE, called, eachOf, hatsOn, lapsFor, madeUp, ownLaps, scores, stakes, toldBy, type Hat, type Play, type Score, type Told, type Turn } from "../../lib/troolies/table";
import type { Claim } from "../../lib/troolies/types";
import { BigType } from "./BigType";
import { feel } from "./feel";
import { GlassButton } from "./Glass";
import { Close } from "./Hud";
import { GOLD, LIE, N, sciFi } from "./look";
import { Stage } from "./Looks";
import { from01, useArrive, useFloat } from "./motion";
import { Oo, OoDressing, hangOf, ooWidth, upOf } from "./Oo";
import { useWantPhotos } from "./photos";
import { Reveal } from "./Reveal";
import { HatTile, Points, useArmed } from "./TableBits";
import { Crowned, LastLap } from "./TableEnd";
import { Secret, Tally, Telling } from "./TableTurn";

/** Where a table is: the phone going to whoever is next, what only they may see, the three things with everybody watching, who fell for it, the true story; and between the laps and at the end. */
type Step = "pass" | "secret" | "telling" | "tally" | "story" | "lap" | "end";

/** A table at play: who's at it, the turns so far and to come, whose it is, and how those told went. */
interface Sitting {
  hats: Hat[];
  play: Play;
  turns: Turn[];
  at: number;
  told: Told[];
  step: Step;
  /** The lie of this turn has burned: everybody knows it now. */
  burned?: boolean;
  /** With two of you, the card that was tapped (null for the fist). */
  pick?: number | null;
  /** A turn being put right, with how it was told the first time. */
  was?: Told;
}

/** One left partway, to go on with: a phone that's passed around gets its ✕ tapped. */
let left: Sitting | null = null;
/** Who sat at the last one: likely the same people again. */
let seats: Hat[] = [];
/** Where a table left partway goes on: with the same turn, unless everybody already knows its lie. */
const goingOn = (s: Sitting | null): Sitting | null => (!s || s.step === "end" ? null : s.step === "secret" || s.step === "telling" ? { ...s, step: s.burned ? "tally" : "pass" } : s);

/**
 * Lie to the Table: a round for a room full of people, with one phone that's passed around
 * (lib/troolies/table.ts). Everybody picks a hat. Whoever has the phone sees which of three things is
 * the lie, and what Oo dares them to do; they read all three out loud, everybody votes with their
 * fingers, and Oo burns the lie. A point for everybody they fooled, and one for everybody they didn't.
 * Then the true story, and the phone goes on. In the last lap there's no script: they lie about
 * themselves, and nobody sees the points until the crown. A table can have just those, too.
 */
export function Table({ l, still, today, deal, onHeard, onHop, onShake, onHome }: { l: Layout; still: boolean; today: string; /** The turns for this many people, each reading so many times. */ deal(people: number, laps: number): Turn[]; /** Stories the table has been told. */ onHeard(claims: readonly Claim[]): void; onHop(times?: number): void; onShake(): void; onHome(): void }) {
  const [sitting, setSitting] = useState<Sitting | null>(() => goingOn(left));
  const [again, setAgain] = useState(Boolean(sitting));
  // A truth on the story's card that's being told as well.
  const [aside, setAside] = useState<{ claim: Claim | null; back: boolean }>({ claim: null, back: false });
  const opened = useRef(0);
  // Nobody touches it while three things are read out loud and argued about.
  useKeepAwake(true, "troolies-table");
  // Nor does the table get to read what its owner has had reviewed: that's announced afterward.
  useEffect(holdNotice, []);
  // The real pictures of the story that's told after this turn and the next, looked up in good time.
  useWantPhotos((sitting?.turns.slice(sitting.at, sitting.at + 2) ?? []).filter((t) => !t.own).map((t) => toldBy(t)));
  const keep = (s: Sitting | null) => {
    left = s;
    setSitting(s);
    setAside({ claim: null, back: false });
    opened.current = Date.now();
  };
  const start = (hats: Hat[], play: Play) => {
    seats = hats;
    const laps = lapsFor(hats.length, play);
    keep({ hats, play, turns: laps.script ? deal(hats.length, laps.script) : ownLaps(hats.length, laps.own, Math.random), at: 0, told: [], step: "pass" });
    setAgain(false);
    onHop(1.2);
  };

  const turn = sitting?.turns[sitting.at];
  if (!sitting || !turn) return <Hats l={l} still={still} all={hatsOn(today)} onStart={start} onLeave={onHome} />;
  const { hats, at, told, step } = sitting;
  const hat = hats[turn.liar]!;
  const each = eachOf(turn, sitting.turns);
  const all = scores(hats.length, told);
  const last = at + 1 >= sitting.turns.length;
  const next = (now: Sitting) => {
    const to: Sitting = { ...now, burned: false, pick: undefined, was: undefined };
    if (!last) keep({ ...to, at: at + 1, step: "pass" });
    else keep({ ...to, step: turn.own ? "end" : "lap" });
    onHop(1.2);
  };
  /** The last turn's count, once more: somebody tapped the wrong hat, or a nine-year-old tapped everything. */
  const putRight = (n: number) => {
    feel.grab();
    keep({ ...sitting, at: n, told: told.slice(0, n), step: "tally", was: told[n] });
  };

  switch (step) {
    case "pass":
      return (
        <Pass
          key={at}
          l={l}
          still={still}
          hats={hats}
          all={all}
          who={turn.liar}
          first={at === 0}
          dark={turn.own}
          news={at === 1 && !turn.own ? "New rule, tell everybody: maybe there’s no lie at all. If you think so, hold up a fist." : turn.own && sitting.turns[at - 1]?.own !== true ? "No script. Get your poker face ready." : null}
          turn={`TURN ${at + 1} OF ${sitting.turns.length}`}
          onReady={() => {
            setAgain(false);
            keep({ ...sitting, step: "secret" });
          }}
          onOver={again ? () => keep(null) : undefined}
          onFix={!again && at > 0 && told.length === at && turn.own ? () => putRight(at - 1) : undefined}
          onLeave={onHome}
        />
      );
    case "secret":
      return <Secret key={at} l={l} still={still} hat={hat} turn={turn} stands={turn.own ? stakes(all, turn.liar, each) : null} others={hats.length - 1} onReady={(as) => keep({ ...sitting, turns: sitting.turns.map((t, i) => (i === at ? as : t)), step: "telling" })} onLeave={onHome} />;
    case "telling":
      return (
        <Telling
          key={at}
          l={l}
          still={still}
          hats={hats}
          turn={turn}
          // (On the first turn with a script there’s always a lie; with their own stories, there may be none from the start.)
          fist={at > 0 || Boolean(turn.own)}
          onShake={onShake}
          // (Kept for coming back to, without drawing this screen anew in the middle of its own show.)
          onBurned={(pick) => (left = { ...sitting, burned: true, pick })}
          onDone={() => keep({ ...sitting, burned: true, pick: left?.pick, step: "tally" })}
          onLeave={onHome}
        />
      );
    case "tally":
      return (
        <Tally
          key={at}
          l={l}
          still={still}
          hats={hats}
          turn={turn}
          each={each}
          was={sitting.was?.fell}
          dared={sitting.was?.dared}
          pick={sitting.pick}
          onTold={(fell, dared) => {
            const t: Told = { liar: turn.liar, fell, ...(dared ? { dared } : {}), ...(each > 1 ? { twice: true } : {}) };
            const now: Sitting = { ...sitting, told: [...told, t], was: undefined };
            if (turn.own) return next(now);
            // (A lie that wasn't read out hasn't been told.)
            onHeard(turn.claims.filter((c) => c.troo || !madeUp(turn, t)));
            keep({ ...now, step: "story" });
          }}
          onLeave={onHome}
        />
      );
    case "story": {
      const n = told[at]?.fell.length ?? 0;
      const everybody = n === hats.length - 1;
      const two = hats.length === 2;
      const own = madeUp(turn, told[at]);
      const how = !n ? `Nobody believed ${called(hat)}.` : two ? `${Called(hat)} got you.` : everybody ? `${Called(hat)} got everybody.` : `${Called(hat)} got ${n === 1 ? "one" : n} of you.`;
      const main = toldBy(turn, own, sitting.pick ?? null);
      const truths = turn.claims.filter((c) => c.troo && c !== main);
      // (Neither goes on at once: the button was under a thumb a moment ago.)
      const unhurried = (go: () => void) => () => {
        if (Date.now() - opened.current < 900) return false;
        go();
      };
      if (aside.claim)
        return (
          <OoDressing.Provider value={{ on: hat.id, won: [] }}>
            <Reveal key={aside.claim.id} l={l} still={still} story={aside.claim} stamp="TROO" ok about={{ text: aside.claim.say, troo: true }} points={0} party next="BACK" onNext={() => setAside({ claim: null, back: true })} />
          </OoDressing.Provider>
        );
      return (
        <OoDressing.Provider value={{ on: hat.id, won: [] }}>
          <Reveal
            l={l}
            still={still || aside.back}
            story={main}
            stamp={!n ? "BUSTED" : two ? "FOOLED YOU" : everybody ? "FOOLED ALL" : `FOOLED ${n}`}
            ok={n > 0}
            word={at === 0 ? `${how}\n${hat.name}, read this out loud:` : how}
            points={0}
            about={{ text: main.say, troo: main.troo, ours: main.ours }}
            party
            next={last ? "WHAT’S NEXT?" : "PASS IT ON"}
            onNext={unhurried(() => next(sitting))}
            extra={(size) => <Truths claims={truths} size={size} onOpen={(claim) => setAside({ claim, back: false })} />}
          />
          <Close l={l} label="Leave the table" onPress={onHome} />
          <Pressable onPress={() => putRight(at)} accessibilityRole="button" hitSlop={10} style={({ pressed }) => [styles.fix, { top: l.hud.y + 7, right: l.w - l.left - l.cw + 16, opacity: pressed ? 0.6 : 1 }]}>
            <Text allowFontScaling={false} style={styles.fixText}>
              Fix the count
            </Text>
          </Pressable>
        </OoDressing.Provider>
      );
    }
    case "lap":
      return (
        <LastLap
          l={l}
          still={still}
          hats={hats}
          all={all}
          onLap={() => {
            feel.gold();
            keep({ ...sitting, turns: [...sitting.turns, ...ownLaps(hats.length, lapsFor(hats.length, "both").own, Math.random)], at: at + 1, step: "pass" });
            onHop(1.2);
          }}
          onCrown={() => {
            keep({ ...sitting, step: "end" });
            onHop(1.2);
          }}
          onLeave={onHome}
        />
      );
    case "end":
      // (Somebody else goes first next time.)
      return <Crowned l={l} still={still} hats={hats} all={all} onAgain={() => start([...hats.slice(1), hats[0]!], sitting.play)} onHome={onHome} />;
  }
}

/** The truths that went with it: tapped, each tells its whole story, punch line and all. */
function Truths({ claims, size, onOpen }: { claims: readonly Claim[]; size: number; onOpen(claim: Claim): void }) {
  return (
    <View style={{ marginTop: 8, gap: 7 }}>
      {claims.map((c) => (
        <Pressable
          key={c.id}
          onPress={() => {
            feel.tap();
            onOpen(c);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Troo: ${c.say}`}
          accessibilityHint="Tells the whole story"
          style={({ pressed }) => [styles.truth, { opacity: pressed ? 0.65 : 1 }]}
        >
          <Text allowFontScaling={false} style={{ fontSize: 19, width: 26, textAlign: "center" }}>
            {c.emoji}
          </Text>
          <Text maxFontSizeMultiplier={1.15} style={{ flex: 1, color: N.text2, fontSize: size, lineHeight: Math.round(size * 1.31) }}>
            {c.say}
            <Text style={{ color: N.link, fontWeight: "800" }}>{"\u00a0"}›</Text>
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Everybody picks a hat: tap one each, and whoever tapped first goes first. Then it's Oo's stories first, or only their own. */
function Hats({ l, still, all, onStart, onLeave }: { l: Layout; still: boolean; all: Hat[]; onStart(hats: Hat[], play: Play): void; onLeave(): void }) {
  const loaded = useSciFi();
  // (One tap too many on "Tap again to start over" lands here, where its link was.)
  const armed = useArmed("hats", 700);
  const [picked, setPicked] = useState<Hat[]>(() => seats.filter((h) => all.some((x) => x.id === h.id)));
  const s = l.small;
  const rise = useArrive(still, 120, 620);
  const size = Math.min(s ? 38 : 47, (l.cw - 60) / wordWidth("THE TABLE"));
  const top = l.hud.y + (s ? 6 : 34);
  const gap = 9;
  const w = (l.cw - 36 - gap * 3) / 4;
  // (Under what's over them, however many lines that takes with larger text.)
  const [over, setOver] = useState(0);
  const grid = top + Math.max(size * 2.5 + (s ? 56 : 84), over + 6);
  const h = Math.min(96, (l.next.y - (s ? 44 : 60) - grid) / 3 - gap, w * 1.12);
  const short = PEOPLE.least - picked.length;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Close l={l} label="Back to the start" onPress={onLeave} />
      <Animated.View pointerEvents="none" onLayout={(e) => setOver(Math.round(e.nativeEvent.layout.height))} style={{ position: "absolute", left: l.left, width: l.cw, top, alignItems: "center", opacity: rise, transform: [{ translateY: from01(rise, 20, 0) }] }}>
        <View accessible accessibilityRole="header" accessibilityLabel="Lie to the Table" style={{ alignItems: "center" }}>
          <BigType text="LIE TO" size={size} color={LIE} silent />
          <BigType text="THE TABLE" size={size} color={N.accent} silent />
        </View>
        <Text maxFontSizeMultiplier={1.15} style={[styles.quiet, { marginTop: s ? 4 : 10 }]}>
          Read three things out loud. One’s a lie.
        </Text>
        <Text allowFontScaling={false} style={[sciFi(loaded, 0.9), { color: GOLD, fontSize: 13, marginTop: s ? 10 : 22 }]}>
          EVERYBODY PICK A HAT
        </Text>
      </Animated.View>
      <View style={{ position: "absolute", left: l.left + 18, width: l.cw - 36, top: grid, flexDirection: "row", flexWrap: "wrap", gap }}>
        {all.map((hat, i) => {
          const n = picked.findIndex((p) => p.id === hat.id);
          return (
            <HatTile
              key={hat.id}
              hat={hat}
              w={w}
              h={h}
              i={i}
              still={still}
              color={n < 0 ? null : GOLD}
              badge={n < 0 ? undefined : String(n + 1)}
              label={n < 0 ? Called(hat) : `${Called(hat)}, number ${n + 1}`}
              onPress={() => {
                if (n < 0 && picked.length >= PEOPLE.most) return feel.grab();
                feel.tap();
                setPicked((p) => (n < 0 ? [...p, hat] : p.filter((x) => x.id !== hat.id)));
              }}
            />
          );
        })}
      </View>
      <Animated.View style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.next.y, opacity: rise }}>
        <GlassButton title={short > 0 ? `PICK ${short === PEOPLE.least ? "TWO OR MORE" : "ONE MORE"}` : `DEAL ${picked.length} OF US IN`} disabled={short > 0} onPress={() => (armed ? onStart(picked, "both") : undefined)} />
      </Animated.View>
      {short > 0 ? null : (
        <Link l={l} title="Or only lies about ourselves" onPress={() => (armed ? onStart(picked, "own") : undefined)} />
      )}
    </View>
  );
}

/** The quieter thing to do, over the button. */
function Link({ l, title, onPress }: { l: Layout; title: string; onPress(): void }) {
  return (
    <Pressable
      onPress={() => {
        feel.tap();
        onPress();
      }}
      accessibilityRole="button"
      hitSlop={8}
      style={({ pressed }) => ({ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.next.y - 36, height: 28, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
    >
      <Text maxFontSizeMultiplier={1.1} numberOfLines={1} style={{ color: N.link, fontSize: 15.5, fontWeight: "700" }}>
        {title} ›
      </Text>
    </Pressable>
  );
}

/** Whose turn it is: Oo stands there in their hat until the phone has reached them, with everybody's points underneath, or, on the last lap, only what there is to win. */
function Pass({ l, still, hats, all, who, first, news, dark, turn, onReady, onOver, onFix, onLeave }: { l: Layout; still: boolean; hats: readonly Hat[]; all: readonly Score[]; who: number; first: boolean; /** Something new from this turn on. */ news: string | null; /** The points are out of sight. */ dark?: boolean; turn: string; onReady(): void; /** The table was left partway: it can start over. */ onOver?(): void; /** The last turn's count can be put right. */ onFix?(): void; onLeave(): void }) {
  const loaded = useSciFi();
  const s = l.small;
  const hat = hats[who]!;
  const come = useArrive(still, 80, 700, true);
  const rest = useArrive(still, 420, 520);
  const bob = useFloat(still, 3200);
  const armed = useArmed("pass", 700);
  // Starting over takes a second tap: it's right over the button everybody's thumb is after.
  const [sure, setSure] = useState(false);
  const eye = s ? 70 : 92;
  const board = first || dark ? 0 : s ? 62 : 72;
  const link = onOver || onFix ? 34 : 0;
  const mid = l.top + (l.next.y - board - l.top) * 0.45;
  const name = Called(hat).toUpperCase();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Close l={l} label="Leave the table" onPress={onLeave} />
      <Text allowFontScaling={false} style={[sciFi(loaded, 0.8), styles.count, { top: l.hud.y + 17, right: l.w - l.left - l.cw + 20 }]}>
        {turn}
      </Text>
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left, width: l.cw, top: mid - eye * (0.62 + upOf(hat.id)) - (s ? 46 : 62), alignItems: "center", opacity: rest }}>
        <Text allowFontScaling={false} style={[sciFi(loaded, 1), { color: N.text, fontSize: s ? 15 : 17 }]}>
          {first ? "FIRST UP" : "PASS THE PHONE TO"}
        </Text>
      </Animated.View>
      <Stage x={l.cx} y={mid + eye * 0.5} wide={ooWidth(eye) * 1.15} color={N.accent} />
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.cx - ooWidth(eye) / 2, top: mid - eye * 0.62, opacity: from01(come, 0, 1), transform: [{ translateY: Animated.add(from01(come, -160, 0, true), bob.interpolate({ inputRange: [0, 1], outputRange: [-5, 5] })) }] }}>
        <Oo size={eye} still={still} wear={hat.id} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left + 20, width: l.cw - 40, top: mid + eye * (0.86 + hangOf(hat.id)) + (s ? 8 : 16), alignItems: "center", opacity: rest }}>
        <BigType text={name} size={Math.min(s ? 38 : 46, (l.cw - 44) / wordWidth(name))} color={GOLD} />
        <Text maxFontSizeMultiplier={1.1} style={[styles.quiet, { marginTop: s ? 7 : 12 }, news ? { color: "#ffffff" } : null]}>
          {news ?? "Everybody else, no peeking."}
        </Text>
      </Animated.View>
      {first || dark ? null : (
        <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left + 12, top: l.next.y - link - board - (s ? 8 : 18), opacity: rest }}>
          <Points hats={hats} all={all} now={who} width={l.cw - 24} small={s} />
        </Animated.View>
      )}
      <Animated.View style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.next.y, opacity: rest }}>
        <GlassButton
          title="THAT’S ME"
          disabled={!armed}
          onPress={() => {
            feel.tap();
            onReady();
          }}
        />
      </Animated.View>
      {link && armed ? <Link l={l} title={onOver ? (sure ? "Tap again to start over" : "Start a new table") : "Fix the last count"} onPress={() => (onOver && !sure ? setSure(true) : (onOver ?? onFix)?.())} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  quiet: { color: N.text2, fontSize: 15.5, lineHeight: 21, fontWeight: "600", textAlign: "center" },
  count: { position: "absolute", color: N.text2, fontSize: 12 },
  fix: { position: "absolute", height: 32, borderRadius: 16, borderWidth: 1.2, borderColor: "rgba(148, 163, 184, 0.55)", backgroundColor: "rgba(11, 18, 32, 0.7)", paddingHorizontal: 13, justifyContent: "center" },
  fixText: { color: N.text, fontSize: 13.5, fontWeight: "700" },
  truth: { flexDirection: "row", alignItems: "center", gap: 8 },
});
