import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { useKeepAwake } from "../../lib/keepAwake";
import { lineWidth, sizeIn, wordWidth, type Layout } from "../../lib/troolies/layout";
import { fitted } from "../../lib/troolies/looks";
import { Called, PEOPLE, called, crowns, hatsOn, lapsFor, standings, type Hat, type Told, type Turn } from "../../lib/troolies/table";
import type { Claim } from "../../lib/troolies/types";
import { Beams } from "./Beams";
import { BigType } from "./BigType";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { GlassButton, Pane } from "./Glass";
import { Close } from "./Hud";
import { CAPSULE_COLORS, GOLD, LIE, MAX_TEXT, N, TROO, ball, sciFi } from "./look";
import { Stage } from "./Looks";
import { bounce, from01, glide, useArrive, useFloat, useLater } from "./motion";
import { OO_SHAPE, Oo, OoDressing, hangOf, ooWidth, upOf, type OoMood } from "./Oo";
import { Reveal } from "./Reveal";
import { seedOfId } from "./round";
import { Truths } from "./TrioRound";

/** A table at play: who's at it, the turns there are, whose it is, and how those told so far went. */
interface Sitting {
  hats: Hat[];
  turns: Turn[];
  at: number;
  told: Told[];
}

/** One left partway, to go on with: a phone that's passed around gets its ✕ tapped. */
let left: Sitting | null = null;
/** Where a table left partway goes on: with the next turn, if the last one had been told. */
const goingOn = (s: Sitting | null): Sitting | null => (s && s.told.length > s.at ? (s.at + 1 < s.turns.length ? { ...s, at: s.at + 1 } : null) : s);

/**
 * Lie to the Table: a round for a room full of people, with one phone that's passed around
 * (lib/troolies/table.ts). Everybody picks a hat; then each in turn has three things to read out loud,
 * one of them a lie, and a way to read them. The others vote with their fingers, Oo burns the lie, and
 * whoever fell for it is tapped. The one who fooled the most gets the crown.
 */
export function Table({ l, still, today, deal, onHeard, onHop, onShake, onHome }: { l: Layout; still: boolean; today: string; /** The turns for this many people, each lying so many times. */ deal(people: number, laps: number): Turn[]; /** Stories the table has been told. */ onHeard(claims: readonly Claim[]): void; onHop(times?: number): void; onShake(): void; onHome(): void }) {
  const [sitting, setSitting] = useState<Sitting | null>(() => goingOn(left));
  const [stage, setStage] = useState<"hats" | "pass" | "turn" | "story" | "end">(sitting ? "pass" : "hats");
  const [again, setAgain] = useState(Boolean(sitting));
  // Nobody touches it while three things are read out loud and argued about.
  useKeepAwake(true, "troolies-table");
  const keep = (s: Sitting | null) => {
    left = s;
    setSitting(s);
  };
  const start = (hats: Hat[]) => {
    keep({ hats, turns: deal(hats.length, lapsFor(hats.length)), at: 0, told: [] });
    setAgain(false);
    setStage("pass");
    onHop(1.2);
  };

  const turn = sitting?.turns[sitting.at];
  if (stage === "hats" || !sitting || !turn) return <Hats l={l} still={still} all={hatsOn(today)} was={sitting?.hats ?? []} onStart={start} onLeave={onHome} />;
  const { hats, at, told } = sitting;
  const hat = hats[turn.liar]!;
  const last = at + 1 >= sitting.turns.length;
  if (stage === "pass")
    return (
      <Pass
        key={at}
        l={l}
        still={still}
        hat={hat}
        first={at === 0}
        turn={`TURN ${at + 1} OF ${sitting.turns.length}`}
        onReady={() => {
          setAgain(false);
          setStage("turn");
        }}
        onOver={again ? () => setStage("hats") : undefined}
        onLeave={onHome}
      />
    );
  if (stage === "turn")
    return (
      <Reading
        key={at}
        l={l}
        still={still}
        turn={turn}
        hats={hats}
        onShake={onShake}
        onTold={(fell) => {
          keep({ ...sitting, told: [...told, { liar: turn.liar, fell }] });
          onHeard(turn.claims);
          setStage("story");
        }}
        onLeave={onHome}
      />
    );
  if (stage === "story") {
    const n = told[at]?.fell.length ?? 0;
    const everybody = n === hats.length - 1;
    const two = hats.length === 2;
    const how = !n ? (two ? `Not even close, ${hat.name}.` : `Nobody believed ${called(hat)}.`) : two ? `${Called(hat)} got you.` : everybody ? `${Called(hat)} got everybody.` : `${Called(hat)} got ${n === 1 ? "one" : n} of you.`;
    return (
      <OoDressing.Provider value={{ on: hat.id, won: [] }}>
        <Reveal
          l={l}
          still={still}
          story={turn.story}
          stamp={!n ? "BUSTED" : two ? "FOOLED YOU" : everybody ? "FOOLED ALL" : `FOOLED ${n}`}
          ok={n > 0}
          word={at === 0 ? `${how}\nNow read this out loud:` : how}
          points={0}
          setup={turn.story.says.find((s) => s.lie)!.text}
          trick={turn.story.trick}
          party
          next={last ? "WHO GETS THE CROWN?" : "PASS IT ON"}
          onNext={() => {
            if (last) {
              left = null;
              setStage("end");
            } else {
              keep({ ...sitting, at: at + 1 });
              setStage("pass");
            }
            onHop(1.2);
          }}
          extra={(size) => <Truths story={turn.story} size={size} />}
        />
        <Close l={l} label="Leave the table" onPress={onHome} />
      </OoDressing.Provider>
    );
  }
  return <Crowned l={l} still={still} hats={hats} told={told} stories={told.length * 3} onAgain={() => start(hats)} onHome={onHome} />;
}

/** Everybody picks a hat: tap one each, and whoever tapped first goes first. */
function Hats({ l, still, all, was, onStart, onLeave }: { l: Layout; still: boolean; all: Hat[]; was: Hat[]; onStart(hats: Hat[]): void; onLeave(): void }) {
  const loaded = useSciFi();
  const [picked, setPicked] = useState<Hat[]>(was);
  const s = l.small;
  const rise = useArrive(still, 120, 620);
  const size = Math.min(s ? 38 : 47, (l.cw - 60) / wordWidth("THE TABLE"));
  const top = l.hud.y + (s ? 6 : 34);
  const gap = 9;
  const w = (l.cw - 32 - gap * 3) / 4;
  const grid = top + size * 2.5 + (s ? 56 : 84);
  const h = Math.min(96, (l.next.y - (s ? 26 : 50) - grid) / 3 - gap, w * 1.12);
  const short = PEOPLE.least - picked.length;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Close l={l} label="Back to the start" onPress={onLeave} />
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left, width: l.cw, top, alignItems: "center", opacity: rise, transform: [{ translateY: from01(rise, 20, 0) }] }}>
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
      <View style={{ position: "absolute", left: l.left + 16, width: l.cw - 32, top: grid, flexDirection: "row", flexWrap: "wrap", gap }}>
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
      <Animated.View style={{ position: "absolute", left: l.left + 40, width: l.cw - 80, top: l.next.y, opacity: rise }}>
        <GlassButton title={short > 0 ? `PICK ${short === PEOPLE.least ? "TWO OR MORE" : "ONE MORE"}` : `DEAL ${picked.length} OF US IN`} disabled={short > 0} onPress={() => onStart(picked)} />
      </Animated.View>
    </View>
  );
}

/** Somebody at the table: Oo in their hat, and what they go by. */
function HatTile({ hat, w, h, i, still, color, badge, mood, label, onPress }: { hat: Hat; w: number; h: number; i: number; still: boolean; /** Lit up in it. */ color: string | null; badge?: string; mood?: OoMood; label: string; onPress(): void }) {
  const v = useArrive(still, 260 + i * 45, 520, true);
  const fit = fitted(h * 0.34, upOf(hat.id), h * 0.17);
  return (
    <Animated.View style={{ opacity: from01(v, 0, 1), transform: [{ scale: from01(v, 0.6, 1, true) }] }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ selected: Boolean(color) }}
        accessibilityLabel={label}
        style={({ pressed }) => [styles.tile, { width: w, height: h, borderColor: withAlpha(color ?? N.hue.sky, color ? 1 : 0.4), backgroundColor: withAlpha(mix("#0b1220", color ?? N.hue.sky, color ? 0.24 : 0.1), 0.8), boxShadow: color ? `0px 0px 16px ${withAlpha(color, 0.5)}` : undefined, transform: [{ scale: pressed ? 0.95 : 1 }] }]}
      >
        <View pointerEvents="none" style={{ position: "absolute", left: (w - ooWidth(fit.eye)) / 2 - 1.4, top: h * 0.21 + fit.down }}>
          <Oo size={fit.eye} still thick={false} wear={hat.id} mood={mood} />
        </View>
        <Text allowFontScaling={false} numberOfLines={1} style={[styles.who, { bottom: h * 0.09, fontSize: Math.min(12.5, (w - 6) / lineWidth(hat.name)), color: color ? "#ffffff" : N.text2 }]}>
          {hat.name}
        </Text>
        {badge ? (
          <View pointerEvents="none" style={[styles.badge, { backgroundColor: color ?? GOLD }]}>
            <Text allowFontScaling={false} style={styles.badgeText}>
              {badge}
            </Text>
          </View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

/** Whose turn it is: Oo stands there in their hat until the phone has reached them. */
function Pass({ l, still, hat, first, turn, onReady, onOver, onLeave }: { l: Layout; still: boolean; hat: Hat; first: boolean; turn: string; onReady(): void; /** The table was left partway: it can start over. */ onOver?(): void; onLeave(): void }) {
  const loaded = useSciFi();
  const s = l.small;
  const come = useArrive(still, 80, 700, true);
  const rest = useArrive(still, 420, 520);
  const bob = useFloat(still, 3200);
  const eye = s ? 74 : 96;
  const mid = l.top + (l.next.y - l.top) * 0.47;
  const name = Called(hat).toUpperCase();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Close l={l} label="Leave the table" onPress={onLeave} />
      <Text allowFontScaling={false} style={[sciFi(loaded, 0.8), styles.count, { top: l.hud.y + 17, right: l.w - l.left - l.cw + 20 }]}>
        {turn}
      </Text>
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left, width: l.cw, top: mid - eye * (0.62 + upOf(hat.id)) - (s ? 52 : 66), alignItems: "center", opacity: rest }}>
        <Text allowFontScaling={false} style={[sciFi(loaded, 1), { color: N.text, fontSize: s ? 15 : 17 }]}>
          {first ? "FIRST UP" : "PASS THE PHONE TO"}
        </Text>
      </Animated.View>
      <Stage x={l.cx} y={mid + eye * 0.5} wide={ooWidth(eye) * 1.15} color={N.accent} />
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.cx - ooWidth(eye) / 2, top: mid - eye * 0.62, opacity: from01(come, 0, 1), transform: [{ translateY: Animated.add(from01(come, -160, 0, true), bob.interpolate({ inputRange: [0, 1], outputRange: [-5, 5] })) }] }}>
        <Oo size={eye} still={still} wear={hat.id} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left, width: l.cw, top: mid + eye * (0.86 + hangOf(hat.id)) + (s ? 10 : 18), alignItems: "center", opacity: rest }}>
        <BigType text={name} size={Math.min(s ? 38 : 46, (l.cw - 44) / wordWidth(name))} color={GOLD} />
        <Text maxFontSizeMultiplier={1.15} style={[styles.quiet, { marginTop: s ? 8 : 12 }]}>
          Everybody else, no peeking.
        </Text>
      </Animated.View>
      <Animated.View style={{ position: "absolute", left: l.left + 40, width: l.cw - 80, top: l.next.y, opacity: rest }}>
        <GlassButton
          title="THAT’S ME"
          onPress={() => {
            feel.tap();
            onReady();
          }}
        />
      </Animated.View>
      {onOver ? (
        <Pressable onPress={onOver} accessibilityRole="button" hitSlop={10} style={({ pressed }) => ({ position: "absolute", left: l.left + 90, width: l.cw - 180, top: l.next.y - 44, height: 28, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
          <Text maxFontSizeMultiplier={1.15} style={{ color: N.link, fontSize: 15.5, fontWeight: "700" }}>
            Start a new table
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** How long each number of the count is up, how long Oo's beams burn, and how long the lie's mark is there before it's asked who fell for it (ms). */
const COUNT = { each: 720, beam: 330, ask: 1050 };

/**
 * A turn: the three lines to read, and under them a button to hold to see which is the lie. Then a
 * count of three, the fingers go up, and Oo burns the lie with everyone watching. Who fell for it is
 * tapped, while the fingers are still there to see.
 */
function Reading({ l, still, turn, hats, onShake, onTold, onLeave }: { l: Layout; still: boolean; turn: Turn; hats: Hat[]; onShake(): void; onTold(fell: number[]): void; onLeave(): void }) {
  const loaded = useSciFi();
  const later = useLater();
  const [phase, setPhase] = useState<"read" | "count" | "vote" | "shown">("read");
  const [peek, setPeek] = useState(false);
  const [peeked, setPeeked] = useState(false);
  const [count, setCount] = useState(3);
  const [hit, setHit] = useState(false);
  const [asking, setAsking] = useState(false);
  const [fell, setFell] = useState<number[]>([]);
  const says = turn.story.says;
  const lie = Math.max(0, says.findIndex((s) => s.lie));
  const hat = hats[turn.liar]!;

  const s = l.small;
  const full = s ? 40 : 50;
  const ooTop = l.hud.y + (s ? 6 : 12);
  const { eye, down } = fitted(full, upOf(hat.id), ooTop - l.top + (s ? 0 : 6));
  const ooY = ooTop + down;
  const sayTop = ooTop + full * (1 + hangOf(hat.id)) + (s ? 7 : 12);
  const sayH = s ? 52 : 64;
  const gap = s ? 12 : 15;
  const first = sayTop + sayH + (s ? 9 : 14);
  // As tall as the hats that come under them once it's told leave room for.
  const others = hats.map((_, i) => i).filter((i) => i !== turn.liar);
  const gapH = 9;
  const rows = Math.ceil(others.length / 4);
  const asked = s ? 34 : 46;
  const h = Math.min(s ? 92 : 104, (l.next.y - (s ? 7 : 12) - rows * (s ? 64 : 76) - (rows - 1) * gapH - asked - first - 2 * gap) / 3);
  const tops = [0, 1, 2].map((i) => first + i * (h + gap));
  const under = tops[2]! + h;
  const orb = s ? 34 : 40;
  const orbX = l.left + 36 + orb / 2;
  const eyes = { x: l.cx - ooWidth(eye) / 2 + eye / 2, y: ooY + eye / 2, apart: eye * OO_SHAPE.apart };

  const vote = () => {
    feel.tap();
    setPhase("count");
    feel.tick();
    [2, 1].forEach((n, i) =>
      later(() => {
        setCount(n);
        feel.tick();
      }, COUNT.each * (i + 1)),
    );
    later(() => {
      setPhase("vote");
      feel.gold();
    }, COUNT.each * 3);
  };
  const show = () => {
    setPhase("shown");
    feel.beam();
    later(
      () => {
        setHit(true);
        feel.burst();
        onShake();
        if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibility(`Number ${lie + 1} was the lie.`);
        later(() => setAsking(true), COUNT.ask);
      },
      still ? 60 : COUNT.beam,
    );
  };
  const hold = (on: boolean) => {
    setPeek(on);
    if (on) feel.grab();
    else setPeeked(true);
  };
  // Double-tapping with VoiceOver on is no hold: it's said instead.
  const tellIt = () => {
    setPeeked(true);
    if (Platform.OS === "web") return;
    void AccessibilityInfo.isScreenReaderEnabled().then((on) => (on ? AccessibilityInfo.announceForAccessibility(`Number ${lie + 1} is the lie.`) : undefined));
  };
  const everybody = fell.length === others.length;
  const marked = peek || hit;
  const big = phase === "count" ? String(count) : phase === "vote" ? "FINGERS UP!" : hit ? `NUMBER ${lie + 1}` : null;
  const word =
    phase === "read"
      ? "All three, out loud. Keep a straight face."
      : phase === "count"
        ? "Turn the phone around."
        : phase === "vote"
          ? "One, two or three: which one’s the lie?"
          : hit
            ? "That one’s the lie."
            : "";

  const tileW = Math.min(92, (l.cw - 32 - gapH * 3) / 4);
  const tileH = Math.min(s ? 72 : 84, (l.next.y - (s ? 7 : 12) - under - asked - (rows - 1) * gapH) / rows);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Close l={l} label="Leave the table" onPress={onLeave} />
      <View pointerEvents="none" style={{ position: "absolute", left: l.cx - ooWidth(eye) / 2, top: ooY }}>
        <Oo size={eye} still={still} wear={hat.id} mood={hit ? "wow" : "calm"} />
      </View>
      <View pointerEvents="none" accessible accessibilityLiveRegion="polite" style={{ position: "absolute", left: l.left + 20, width: l.cw - 40, top: sayTop, height: sayH, alignItems: "center", justifyContent: "center" }}>
        {big ? (
          <Pop key={big} still={still}>
            <BigType text={big} size={Math.min(phase === "count" ? (s ? 38 : 48) : s ? 27 : 33, (l.cw - 40) / wordWidth(big))} color={phase === "shown" ? LIE : GOLD} />
          </Pop>
        ) : phase === "read" ? (
          <Text allowFontScaling={false} numberOfLines={1} style={{ color: GOLD, fontSize: Math.min(s ? 18 : 20, (l.cw - 40) / lineWidth(turn.how)), lineHeight: s ? 23 : 26, fontWeight: "800", textAlign: "center" }}>
            {turn.how}
          </Text>
        ) : null}
        {word ? (
          <Text maxFontSizeMultiplier={1.15} numberOfLines={1} adjustsFontSizeToFit style={[styles.quiet, { marginTop: 3 }]}>
            {word}
          </Text>
        ) : null}
      </View>

      {says.map((x, i) => (
        <Line key={i} n={i + 1} text={x.text} left={l.left + 18} top={tops[i]!} width={l.cw - 36} height={h} orb={orb} still={still} small={s} mark={!marked ? null : i === lie ? "lie" : "troo"} jolt={hit && i === lie} />
      ))}
      {phase === "shown" ? <Beams from={eyes} to={{ x: orbX, y: tops[lie]! + h / 2 }} color={N.accent} still={still} /> : null}
      {hit ? <Burst x={orbX + l.cw * 0.24} y={tops[lie]! + h / 2} reach={190} color={LIE} count={26} rings={3} still={still} seed={seedOfId(turn.story.id)} ms={1100} /> : null}

      {phase === "read" ? (
        <>
          {peeked ? null : (
            <Text pointerEvents="none" maxFontSizeMultiplier={1.15} style={[styles.quiet, { position: "absolute", left: l.left, width: l.cw, top: l.next.y - (s ? 30 : 38) }]}>
              First, only you: which one’s the lie?
            </Text>
          )}
          <View style={{ position: "absolute", left: l.left + (peeked ? 20 : 40), width: l.cw - (peeked ? 40 : 80), top: l.next.y, flexDirection: "row", gap: 12 }}>
            <GlassButton title={peeked ? "PEEK" : peek ? "KEEP A STRAIGHT FACE" : "HOLD TO SEE IT"} label="Hold to see which one is the lie" color={N.hue.rose} quiet={peeked} onPress={tellIt} onHold={hold} style={{ flex: peeked ? 0.62 : 1 }} />
            {peeked ? <GlassButton title="TIME TO VOTE" onPress={vote} style={{ flex: 1 }} /> : null}
          </View>
        </>
      ) : null}
      {phase === "vote" ? (
        <View style={{ position: "absolute", left: l.left + 40, width: l.cw - 80, top: l.next.y }}>
          <GlassButton title="BURN THE LIE" color={N.hue.rose} onPress={show} />
        </View>
      ) : null}
      {asking ? (
        <>
          <Text allowFontScaling={false} style={[sciFi(loaded, 0.8), { position: "absolute", left: l.left, width: l.cw, top: under + (s ? 11 : 17), color: GOLD, fontSize: 13.5, textAlign: "center" }]}>
            {others.length === 1 ? "DID IT WORK?" : "WHO FELL FOR IT?"}
          </Text>
          <View style={{ position: "absolute", left: l.left + 16, width: l.cw - 32, top: under + asked, flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: gapH }}>
            {others.map((p, i) => {
              const got = fell.includes(p);
              return (
                <HatTile
                  key={hats[p]!.id}
                  hat={hats[p]!}
                  w={tileW}
                  h={tileH}
                  i={i - 5}
                  still={still}
                  color={got ? LIE : null}
                  mood={got ? "dizzy" : undefined}
                  label={`${Called(hats[p]!)}${got ? ", fell for it" : ""}`}
                  onPress={() => {
                    feel.tap();
                    setFell((f) => (got ? f.filter((x) => x !== p) : [...f, p]));
                  }}
                />
              );
            })}
          </View>
          <View style={{ position: "absolute", left: l.left + 40, width: l.cw - 80, top: l.next.y }}>
            <GlassButton
              title={others.length === 1 ? (fell.length ? "GOT THEM" : "NOT FOOLED") : !fell.length ? "NOBODY DID" : everybody ? "EVERYBODY DID" : fell.length === 1 ? "JUST THAT ONE" : `THOSE ${fell.length} DID`}
              onPress={() => {
                if (fell.length) feel.right(Math.min(5, fell.length));
                else feel.wrong();
                onTold(fell);
              }}
            />
          </View>
        </>
      ) : null}
    </View>
  );
}

/** Something that's suddenly there. */
function Pop({ still, children }: { still: boolean; children: ReactNode }) {
  const v = useArrive(still, 0, 300, true);
  return <Animated.View style={{ opacity: from01(v, 0.3, 1), transform: [{ scale: from01(v, 1.7, 1, true) }] }}>{children}</Animated.View>;
}

/** One of the three, with the number to hold up for it; and what it is, once that's told. */
function Line({ n, text, left: x, top, width, height, orb, still, small, mark, jolt }: { n: number; text: string; left: number; top: number; width: number; height: number; orb: number; still: boolean; small: boolean; mark: "lie" | "troo" | null; jolt: boolean }) {
  const loaded = useSciFi();
  const come = useArrive(still, 120 + n * 110, 600, true);
  const bob = useFloat(still, 2900 + n * 420, n * 500);
  const kick = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!jolt || still) return;
    kick.setValue(1);
    bounce(kick, 0, 3, 260).start();
  }, [jolt, still, kick]);
  const size = sizeIn(text, width - orb - 50, height - 12, small ? [16, 15, 14, 13] : [17.5, 16.5, 15.5, 14.5]);
  const color = mark ? (mark === "lie" ? LIE : TROO) : CAPSULE_COLORS[(n - 1) % 3]!;
  const style = useMemo(
    () => ({
      opacity: from01(come, 0, 1),
      transform: [{ translateY: Animated.add(from01(come, 60, 0, true), bob.interpolate({ inputRange: [0, 1], outputRange: [-2.5, 2.5] })) }, { translateX: kick.interpolate({ inputRange: [-1, 1], outputRange: [-13, 13] }) }],
    }),
    [come, bob, kick],
  );
  return (
    <Animated.View accessible accessibilityLabel={`${n}. ${text}${mark ? (mark === "lie" ? " The lie." : " Troo.") : ""}`} pointerEvents="none" style={[{ position: "absolute", left: x, top, width, height }, style]}>
      <Pane color={color} pad={0} depth={22} strong={Boolean(mark)} style={StyleSheet.absoluteFill} />
      <View style={styles.row}>
        <View style={{ width: orb, height: orb }}>
          <View style={ball(color, orb)} />
          <Text allowFontScaling={false} style={[mark ? { fontWeight: "900" } : sciFi(loaded, 0), styles.mark, { fontSize: orb * (mark ? 0.56 : 0.48), lineHeight: orb }]}>
            {mark ? (mark === "lie" ? "✕" : "✓") : n}
          </Text>
        </View>
        <Text maxFontSizeMultiplier={1.1} numberOfLines={5} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.say, { fontSize: size, lineHeight: Math.round(size * 1.31) }]}>
          {text}
        </Text>
      </View>
      {mark ? (
        <View style={[styles.tag, { backgroundColor: mix("#0b1220", color, 0.18), borderColor: color }]}>
          <Text allowFontScaling={false} style={[sciFi(loaded, 1), { color: mix(color, "#ffffff", 0.3), fontSize: 12 }]}>
            {mark === "lie" ? "THE LIE" : "TROO"}
          </Text>
        </View>
      ) : null}
    </Animated.View>
  );
}

/** The end of it: a crown for whoever fooled the most, a nod to whoever was hardest to fool, and how everybody did. */
function Crowned({ l, still, hats, told, stories, onAgain, onHome }: { l: Layout; still: boolean; hats: Hat[]; told: readonly Told[]; /** How many stories the table was told. */ stories: number; onAgain(): void; onHome(): void }) {
  const loaded = useSciFi();
  const later = useLater();
  const s = l.small;
  const { liars, sharp } = useMemo(() => crowns(hats.length, told), [hats, told]);
  const all = useMemo(() => standings(hats.length, told), [hats, told]);
  const rest = useArrive(still, still ? 0 : 1250, 620);
  const drop = useRef(new Animated.Value(0)).current;
  const [on, setOn] = useState(still);
  useEffect(() => {
    if (still) {
      drop.setValue(1);
      return;
    }
    glide(drop, 1, 460, Easing.in(Easing.cubic), 420).start();
    later(() => {
      setOn(true);
      if (liars.length) feel.win();
      else feel.wrong();
    }, 880);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // More than three level at the top is no crown at all: they're all as bad as each other.
  const crowned = liars.length > 3 ? [] : liars;
  const eye = (s ? 50 : 66) * (crowned.length > 2 ? 0.7 : crowned.length > 1 ? 0.84 : 1);
  const up = Math.max(0.2, ...crowned.map((i) => upOf(hats[i]!.id)));
  const top = l.hud.y + (s ? 12 : 26);
  const ooY = top + 26 + eye * up + (s ? 26 : 36);
  const apart = Math.min((l.cw - 30) / Math.max(1, crowned.length), ooWidth(eye) * 1.45);
  const names = !liars.length ? "NOBODY" : crowned.length ? crowned.map((i) => Called(hats[i]!).toUpperCase()).join(" & ") : "ALL OF YOU";
  const nameY = ooY + eye * 1.34;
  const nameSize = Math.min(s ? 34 : 42, (l.cw - 40) / wordWidth(names));
  const most = Math.max(...all.map((x) => x.fooled));
  const how = told.length > hats.length ? `you ${most === 1 ? "once" : most === 2 ? "twice" : `${most} times`}` : `${most === 1 ? "one" : most} of you`;
  const word = !liars.length ? "An honest table. How suspicious." : `Fooled ${how}${crowned.length === 1 ? "" : " each"}.`;
  const wise = sharp.length > 2 || sharp.length === hats.length ? null : sharp.map((i) => called(hats[i]!)).join(" and ");
  const list = nameY + nameSize * 1.3 + (s ? 50 : 66);
  const w = (l.cw - 32 - 10) / 2;
  const rowH = Math.min(s ? 46 : 58, (l.next.y - (s ? 36 : 48) - list) / Math.ceil(hats.length / 2) - 8);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Close l={l} label="Back to the start" onPress={onHome} />
      <Text pointerEvents="none" allowFontScaling={false} style={[sciFi(loaded, 1), { position: "absolute", left: l.left, width: l.cw, top: top + 4, color: N.text, fontSize: s ? 13.5 : 15, textAlign: "center" }]}>
        {liars.length ? "THE BIGGEST LIAR" : "THE BIGGEST LIAR IS"}
      </Text>
      {crowned.map((i, k) => {
        const x = l.cx + (k - (crowned.length - 1) / 2) * apart;
        return (
          <View key={i} pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Stage x={x} y={ooY + eye * 1.06} wide={ooWidth(eye) * 1.1} color={GOLD} />
            <View style={{ position: "absolute", left: x - ooWidth(eye) / 2, top: ooY }}>
              <Oo size={eye} still={still} wear={hats[i]!.id} mood={on ? "wink" : "calm"} />
            </View>
            <Animated.Text allowFontScaling={false} style={{ position: "absolute", left: x - 40, width: 80, top: ooY - eye * upOf(hats[i]!.id) - (s ? 31 : 38), fontSize: s ? 33 : 40, lineHeight: s ? 40 : 48, textAlign: "center", opacity: drop.interpolate({ inputRange: [0, 0.2], outputRange: [0, 1], extrapolate: "clamp" }), transform: [{ translateY: from01(drop, -190, 0) }, { rotate: "-6deg" }] }}>
              👑
            </Animated.Text>
          </View>
        );
      })}
      {on && crowned.length ? <Burst x={l.cx} y={ooY + eye * 0.4} reach={s ? 190 : 230} color={GOLD} count={34} rings={3} still={still} seed={told.length * 7 + 5} ms={1500} /> : null}
      {on ? (
        <View pointerEvents="none" style={{ position: "absolute", left: l.left, width: l.cw, top: nameY, alignItems: "center" }}>
          <Pop still={still}>
            <BigType text={names} size={nameSize} color={GOLD} />
          </Pop>
          <Text maxFontSizeMultiplier={1.15} style={[styles.quiet, { color: "#ffffff", marginTop: 5 }]}>
            {word}
          </Text>
          {wise ? (
            <Text allowFontScaling={false} numberOfLines={1} style={[styles.quiet, { marginTop: 2, fontSize: Math.min(15.5, (l.cw - 30) / lineWidth(`Hardest to fool: ${wise}.`)) }]}>
              Hardest to fool: <Text style={{ color: N.accent, fontWeight: "800" }}>{wise}</Text>.
            </Text>
          ) : null}
        </View>
      ) : null}
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left + 16, width: l.cw - 32, top: list, flexDirection: "row", flexWrap: "wrap", gap: 8, columnGap: 10, justifyContent: "center", opacity: rest, transform: [{ translateY: from01(rest, 18, 0) }] }}>
        {hats.map((hat, i) => {
          const fit = fitted(rowH * 0.38, upOf(hat.id), rowH * 0.3);
          return (
            <View key={hat.id} accessible accessibilityLabel={`${Called(hat)}: fooled ${all[i]!.fooled}, fell for ${all[i]!.fell}`} style={[styles.card, { width: w, height: rowH, borderColor: withAlpha(liars.includes(i) ? GOLD : N.hue.sky, liars.includes(i) ? 0.9 : 0.35) }]}>
              {l.cw < 350 ? null : (
                <View style={{ width: ooWidth(rowH * 0.38), height: rowH * 0.38, alignItems: "center", paddingTop: fit.down }}>
                  <Oo size={fit.eye} still thick={false} wear={hat.id} />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text allowFontScaling={false} numberOfLines={1} style={{ color: "#ffffff", fontSize: 13.5, fontWeight: "800" }}>
                  {hat.name}
                </Text>
                <Text allowFontScaling={false} numberOfLines={1} style={{ color: N.text2, fontSize: 12.5, fontWeight: "600" }}>
                  {`Fell for ${all[i]!.fell || "none"}`}
                </Text>
              </View>
              <View style={{ alignItems: "center" }}>
                <Text allowFontScaling={false} style={{ color: GOLD, fontSize: 19, lineHeight: 22, fontWeight: "900" }}>
                  {all[i]!.fooled}
                </Text>
                <Text allowFontScaling={false} style={{ color: N.text2, fontSize: 10.5, lineHeight: 13, fontWeight: "600" }}>
                  fooled
                </Text>
              </View>
            </View>
          );
        })}
      </Animated.View>
      <Animated.View style={{ position: "absolute", left: l.left + 20, width: l.cw - 40, top: l.next.y, flexDirection: "row", gap: 12, opacity: rest }}>
        <GlassButton title="FLY HOME" quiet onPress={onHome} style={{ flex: 0.8 }} />
        <GlassButton title="PLAY AGAIN" onPress={onAgain} style={{ flex: 1 }} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left, width: l.cw, top: l.next.y - (s ? 28 : 36), opacity: rest }}>
        <Text maxFontSizeMultiplier={1.15} style={styles.quiet}>
          {`${stories} stories told. They’re in My Sky now.`}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  quiet: { color: N.text2, fontSize: 15.5, lineHeight: 21, fontWeight: "600", textAlign: "center" },
  count: { position: "absolute", color: N.text2, fontSize: 12 },
  tile: { borderWidth: 1.4, borderRadius: 15 },
  who: { position: "absolute", left: 0, right: 0, fontWeight: "700", textAlign: "center" },
  badge: { position: "absolute", right: -5, top: -7, width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  badgeText: { color: "#1a1405", fontSize: 13, fontWeight: "900" },
  row: { ...StyleSheet.absoluteFill, flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 18 },
  say: { flex: 1, color: "#ffffff", fontWeight: "700" },
  mark: { ...StyleSheet.absoluteFill, textAlign: "center", color: "#06121a" },
  tag: { position: "absolute", right: 14, top: -13, borderWidth: 1.4, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 2.5 },
  card: { flexDirection: "row", alignItems: "center", gap: 7, borderWidth: 1.2, borderRadius: 13, paddingLeft: 9, paddingRight: 8, backgroundColor: withAlpha("#0b1220", 0.72) },
});
