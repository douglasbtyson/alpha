import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { useKeepAwake } from "../../lib/keepAwake";
import { holdNotice } from "../../lib/newReviews";
import { echoed } from "../../lib/troolies/bend";
import { lineWidth, linesSize, wordWidth, type Layout } from "../../lib/troolies/layout";
import { TURNS, asCaught, behind, framed, grilled, howItWent, kingFor, kingOf, lastLiar, nextHat, other, pointsOf, remark, triesLeft, triesOf, twoHats, unquoted, unsaid, wentAs, worthOf, type Guess, type Lie, type PassTurn, type Seat } from "../../lib/troolies/pass";
import { Called, hatsOn, type Hat, type Told } from "../../lib/troolies/table";
import type { Claim, Part } from "../../lib/troolies/types";
import { BigType } from "./BigType";
import { feel } from "./feel";
import { useOnceLifted } from "./hand";
import { GlassButton } from "./Glass";
import { Close } from "./Hud";
import { GOLD, KIND_COLOR, LIE, MAX_TEXT, N, glassOf, sciFi, useGrown } from "./look";
import { Stage } from "./Looks";
import { from01, useArrive, useFloat } from "./motion";
import { Oo, OoDressing, hangOf, ooWidth, upOf } from "./Oo";
import { Pass } from "./Pass";
import { Frames } from "./PassFrame";
import { Bending, Finding } from "./PassTurn";
import { useWantPhotos } from "./photos";
import { Reveal } from "./Reveal";
import { Pop, Tally, useArmed } from "./TableBits";
import { Crowned } from "./TableEnd";

/** Where a turn is: nobody else looking, the bending, the phone going across, the finding, the true story; and at the end, the crown. */
type Step = "cover" | "bend" | "hand" | "find" | "story" | "end";

/** Two people at play: their hats, the turns, whose it is, the lies so far (`null`: it was left all true), and how those told went. */
interface Sitting {
  hats: [Hat, Hat];
  turns: PassTurn[];
  at: number;
  step: Step;
  lies: (Lie | null)[];
  told: Told[];
  /** What the other one has said already that the lie isn't, on this turn. */
  tried?: readonly Guess[];
}

/** One left partway, to go on with; who sat at the last one, and what they had. */
let left: Sitting | null = null;
let seats: Hat[] = [];
let before: PassTurn[] = [];
/** Where one left partway goes on: whatever only one of them may see is covered again first. */
const goingOn = (s: Sitting | null): Sitting | null => (!s || s.step === "end" ? null : s.step === "bend" ? { ...s, step: "cover" } : s.step === "find" ? { ...s, step: s.told.length > s.at ? "story" : "hand" } : s);

/** How a turn came out, in a word, said in turn: the lie was found, or it got by; there was none and they knew, or they burned what was true. */
const STAMPS = { found: ["BUSTED", "GOTCHA", "CAUGHT"], missed: ["FOOLED YOU", "GOT YOU", "SOLD!"], honest: ["NO FOOL", "SHARP EARS"], doubted: ["TOO CLEVER", "OVERTHOUGHT"] } as const;

/**
 * Pass the Lie: a round for two people with one phone (lib/troolies/pass.ts). One of them bends a bit of
 * a true sentence and passes the phone; the other looks them in the eye, picks the bit they don't
 * believe, and has Oo burn it. The true story is told, and it's the other one's turn to lie: with one of
 * Oo's lies, in their own words, or not at all. And after three laps, whoever is behind tells one last
 * lie, for the crown.
 */
export function PassTheLie({ l, still, today, deal, onHeard, onHop, onShake, onHome }: { l: Layout; still: boolean; today: string; deal(before: readonly PassTurn[]): PassTurn[]; /** Stories the two of them have been told. */ onHeard(claims: readonly Claim[]): void; onHop(times?: number): void; onShake(): void; onHome(): void }) {
  const [sitting, setSitting] = useState<Sitting | null>(() => goingOn(left));
  const [again, setAgain] = useState(Boolean(sitting));
  const opened = useRef(0);
  const onceLifted = useOnceLifted();
  // Nobody touches it while somebody's being stared at.
  useKeepAwake(true, "troolies-pass");
  // Nor does the other one get to read what the phone's owner has had reviewed: that's announced afterward.
  useEffect(holdNotice, []);
  useWantPhotos((sitting?.turns.slice(sitting.at, sitting.at + 2) ?? []).map((t) => t.story));
  const keep = (s: Sitting | null) => {
    left = s;
    setSitting(s);
    opened.current = Date.now();
  };
  const start = (hats: [Hat, Hat]) => {
    seats = hats;
    const turns = deal(before);
    keep({ hats, turns, at: 0, step: "cover", lies: [], told: [] });
    setAgain(false);
    onHop(1.2);
  };
  const turn = sitting?.turns[sitting.at];
  const telling = sitting?.step === "story" ? turn?.story.of : undefined;
  useEffect(() => {
    // (With the punch line it's told with here, which a few have from their other telling.)
    if (telling && turn) onHeard([{ ...telling, punch: turn.story.punch }]);
  }, [telling]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!sitting || !turn) return <Start l={l} still={still} all={hatsOn(today)} onStart={start} onLeave={onHome} />;
  const { hats, at, told, step, lies, turns } = sitting;
  const lie = lies[at] ?? null;
  const liar = hats[turn.liar];
  const them = hats[other(turn.liar)];
  const all = pointsOf(told);
  const last = at === TURNS;
  const count = last ? "ONE LAST LIE" : `TURN ${at + 1} OF ${TURNS}`;
  const tries = last ? triesOf(told.slice(0, TURNS)) : 1;
  const cover = { l, still, hats, all, first: !told.length, turn: count, onOver: again ? () => keep(null) : undefined, onLeave: onHome };

  switch (step) {
    case "cover": {
      // (The very first time, it's plain.)
      const away = at || before.length ? turn.away.replace("{}", them.name) : `${them.name}, look away.`;
      const news = last ? `${behind(told) ? "" : "Dead even. Oo tossed a coin: it’s you.\n"}Get this one by, and the crown’s yours.${tries > 1 ? `\n${Called(them)} gets ${triesLeft(tries).toLowerCase()}.` : ""}` : turn.own ? LAST : null;
      return (
        <Pass
          key={`cover${at}`}
          {...cover}
          who={turn.liar}
          news={news && `${news}\n${away}`}
          says={{ over: last ? "ONE LAST LIE" : at ? "YOUR TURN TO LIE" : "FIRST LIAR", under: away, go: "NOBODY’S LOOKING" }}
          onReady={() => {
            setAgain(false);
            keep({ ...sitting, step: "bend" });
          }}
        />
      );
    }
    case "bend":
      return (
        <Bending
          key={at}
          l={l}
          still={still}
          hat={liar}
          them={them}
          turn={turn}
          count={count}
          onTold={(what) => {
            feel.hop();
            keep({ ...sitting, lies: [...lies.slice(0, at), what], tried: [], step: "hand" });
          }}
          onLeave={onHome}
        />
      );
    case "hand":
      return (
        <Pass
          key={`hand${at}`}
          {...cover}
          who={other(turn.liar)}
          news={!at ? `${Called(liar)} bent one bit of a true story.\nOr didn’t. Your call.` : last ? `See through this one, and the crown’s yours.\n${tries > 1 ? `You’re ahead, so you get ${triesLeft(tries).toLowerCase()}.` : "You get one try."}` : null}
          says={{ over: "PASS THE PHONE TO", under: grilled(turn.handed, liar), go: "THAT’S ME" }}
          onReady={() => {
            setAgain(false);
            keep({ ...sitting, step: "find" });
          }}
        />
      );
    case "find":
      return (
        <Finding
          key={at}
          l={l}
          still={still}
          hat={them}
          liar={liar}
          turn={turn}
          lie={lie}
          count={count}
          tries={tries}
          tried={sitting.tried ?? []}
          onTried={(tried) => (left = { ...sitting, tried })}
          onShake={onShake}
          // (Kept for coming back to, without drawing this screen anew in the middle of its own show.)
          onBurned={(found) => (left = { ...sitting, told: [...told, wentAs(turn, found)] })}
          onDone={() => keep({ ...left!, step: "story" })}
          onLeave={onHome}
        />
      );
    case "story": {
      const found = !told[at]!.fell.length;
      const more = { title: "Oo’s unused lies", body: (size: number) => <Unsaid all={unsaid(turn, lie)} size={size} /> };
      return (
        <OoDressing.Provider value={{ on: them.id, won: [] }}>
          <Reveal
            key={at}
            l={l}
            still={still}
            story={turn.story}
            stamp={lie ? STAMPS[found ? "found" : "missed"][at % 3]! : STAMPS[found ? "honest" : "doubted"][at % 2]!}
            ok={found}
            word={howItWent(liar, lie, found, at)}
            // (Whose they are is told at the top.)
            points={0}
            about={{ text: turn.story.say, parts: asCaught(turn.story.parts, lie) }}
            oo={remark(turn, lie, found, at)}
            party
            // (On a small iPhone it's folded away under its title: the picture is what they came for.)
            more={l.small ? more : undefined}
            extra={
              l.small
                ? undefined
                : (size) => (
                    <View style={{ marginTop: 9 }}>
                      <Text maxFontSizeMultiplier={MAX_TEXT} style={styles.could}>
                        {more.title}
                      </Text>
                      {more.body(size)}
                    </View>
                  )
            }
            next={last ? "THE CROWN, PLEASE" : at + 1 === TURNS ? "ONE LAST LIE" : "MY TURN TO LIE"}
            // (Not at once: a tap for the sentence isn't one for this.)
            onNext={() => {
              if (Date.now() - opened.current < 900) return false;
              if (last) before = turns;
              // (A card flicked up is on its way with the finger still on it.)
              onceLifted(() => {
                // (Who tells the last one is known only now.)
                keep(last ? { ...sitting, step: "end" } : { ...sitting, turns: at + 1 === TURNS ? [...turns.slice(0, TURNS), { ...turns[TURNS]!, liar: lastLiar(turns, told) }] : turns, at: at + 1, step: "cover" });
                onHop(1.2);
              });
            }}
          />
          <Close l={l} label="Leave the round" onPress={onHome} />
          {last ? null : <Tally key={`tally${at}`} l={l} still={still} hats={hats} all={all} to={found ? other(turn.liar) : turn.liar} by={worthOf(found)} />}
        </OoDressing.Provider>
      );
    }
    case "end": {
      const frames = framed(turns, lies, told);
      // (The other one lies first next time, unless they'd rather not; and there are other hats.)
      const over = () => {
        seats = [hats[1], hats[0]];
        keep(null);
        onHop(1.2);
      };
      return <Crowned l={l} still={still} hats={hats} all={all} two won={{ king: kingOf(told)!, by: kingFor(told) }} foot={frames.length ? (y, h) => <Frames l={l} still={still} y={y} h={h} all={frames} hats={hats} /> : undefined} onAgain={over} onHome={onHome} />;
    }
  }
}

/** Oo's lies that weren't told, each with what it would have stood in for, and as Oo takes them: "cups of water → NACHOS? Finally, an AI I understand." */
function Unsaid({ all, size }: { all: readonly Part[]; size: number }) {
  return (
    <View style={{ gap: 3, marginTop: 3 }}>
      {all.map((p) => (
        <Text key={p.fib} maxFontSizeMultiplier={MAX_TEXT} style={{ color: "#ffffff", fontWeight: "600", fontSize: size, lineHeight: size * 1.36 }}>
          <Text style={{ color: N.text2 }}>{`${unquoted(p.text)} →\u00a0`}</Text>
          <Text style={{ color: mix(LIE, "#ffffff", 0.3), fontWeight: "900" }}>{echoed(p.fib!, false)} </Text>
          {p.oo}
        </Text>
      ))}
    </View>
  );
}

/** Who's playing: two hats, face to face. Tap one for the next (or on its left, for the one before it), or have them trade places: the one on the left lies first. */
function Start({ l, still, all, onStart, onLeave }: { l: Layout; still: boolean; all: Hat[]; onStart(hats: [Hat, Hat]): void; onLeave(): void }) {
  const loaded = useSciFi();
  const grown = useGrown(1.1);
  const armed = useArmed("two", 700);
  const [hats, setHats] = useState(() => twoHats(all, seats, Math.random));
  const s = l.small;
  const rise = useArrive(still, 120, 620);
  const rest = useArrive(still, 420, 520);
  const bob = useFloat(still, 2300);
  const size = Math.min(s ? 42 : 54, (l.cw - 60) / wordWidth("THE LIE"));
  const top = l.hud.y + (s ? 6 : 34);
  const eye = Math.min(s ? 56 : 72, (l.cw / 2 - 24) / ooWidth(1.1));
  // (Under what's over them, however many lines that takes with larger text.)
  const [over, setOver] = useState(0);
  const from = top + Math.max(size * 2.5 + (s ? 50 : 70), over);
  const mid = from + (l.next.y - from) * (s ? 0.44 : 0.42);
  // Each has an eye on the other.
  const [looks] = useState(() => [new Animated.Value(0.75), new Animated.Value(-0.75)] as const);
  const title = `${hats[0].name.toUpperCase()} LIES FIRST`;
  // (Their names are level, whatever hangs down under one of them.)
  const hang = Math.max(...hats.map((h) => hangOf(h.id)));
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Close l={l} label="Back to the start" onPress={onLeave} />
      <Animated.View pointerEvents="none" onLayout={(e) => setOver(Math.round(e.nativeEvent.layout.height))} style={{ position: "absolute", left: l.left + 20, width: l.cw - 40, top, alignItems: "center", opacity: rise, transform: [{ translateY: from01(rise, 20, 0) }] }}>
        <View accessible accessibilityRole="header" accessibilityLabel="Pass the Lie" style={{ alignItems: "center" }}>
          <BigType text="PASS" size={size} color={KIND_COLOR.bend} silent />
          <BigType text="THE LIE" size={size} color={LIE} silent />
        </View>
        <Text maxFontSizeMultiplier={1.1} style={[styles.quiet, { marginTop: s ? 6 : 14, fontSize: linesSize(RULES, (l.cw - 40) / grown, 15.5, 12) }]}>
          {RULES}
        </Text>
      </Animated.View>
      {([0, 1] as const).map((seat: Seat) => {
        const hat = hats[seat];
        const x = l.cx + (seat ? 1 : -1) * l.cw * 0.245;
        const w = l.cw * 0.46;
        const high = eye * (upOf(hat.id) + 0.62);
        return (
          <Animated.View key={seat} style={{ position: "absolute", left: x - w / 2, width: w, top: mid - high - 12, height: high + eye * 1.6 + 46, opacity: rise }}>
            <Stage x={w / 2} y={high + 12 + eye * 0.52} wide={ooWidth(eye) * 1.12} color={seat ? LIE : KIND_COLOR.bend} />
            {(["‹", "›"] as const).map((sign, back) => (
              <Text key={sign} accessible={false} allowFontScaling={false} style={[styles.turn, { top: high + 12 - eye * 0.42 }, back ? { right: 0 } : { left: 0 }]}>
                {sign}
              </Text>
            ))}
            <Pressable
              onPress={(e) => {
                const back = e.nativeEvent.pageX < x - w * 0.2;
                feel.tap();
                setHats((h) => (seat ? [h[0], nextHat(all, h, 1, back)] : [nextHat(all, h, 0, back), h[1]]));
              }}
              accessibilityRole="button"
              accessibilityLabel={Called(hat)}
              accessibilityHint="Changes hats"
              style={({ pressed }) => ({ flex: 1, alignItems: "center", transform: [{ scale: pressed ? 0.96 : 1 }] })}
            >
              <Animated.View style={{ marginTop: high + 12 - eye * 0.62, transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: seat ? [4, -4] : [-4, 4] }) }] }}>
                <Pop key={hat.id} still={still}>
                  <Oo size={eye} still={still} wear={hat.id} mood={seat ? "calm" : "wink"} look={{ x: looks[seat], y: ZERO }} />
                </Pop>
              </Animated.View>
              <Text allowFontScaling={false} numberOfLines={1} style={{ color: "#ffffff", fontSize: Math.min(s ? 17 : 19, (w - 4) / lineWidth(Called(hat))), fontWeight: "800", marginTop: eye * (0.42 + hang) + 6 }}>
                {Called(hat)}
              </Text>
            </Pressable>
          </Animated.View>
        );
      })}
      <Animated.View style={{ position: "absolute", left: l.cx - SWAP / 2, top: mid - eye * 1.2 - SWAP / 2, opacity: rest }}>
        <Pressable
          onPress={() => {
            feel.tap();
            setHats((h) => [h[1], h[0]]);
          }}
          accessibilityRole="button"
          accessibilityLabel="Trade places"
          accessibilityHint={`${Called(hats[1])} lies first then`}
          hitSlop={6}
          style={({ pressed }) => [styles.swap, { transform: [{ scale: pressed ? 0.92 : 1 }] }]}
        >
          <Text allowFontScaling={false} style={styles.arrows}>
            ⇄
          </Text>
        </Pressable>
      </Animated.View>
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left, width: l.cw, top: l.next.y - (s ? 40 : 62), alignItems: "center", opacity: rest }}>
        <Text allowFontScaling={false} style={[sciFi(loaded, 0.8), { color: GOLD, fontSize: 12.5 }]}>
          TAP A FACE TO CHANGE IT
        </Text>
      </Animated.View>
      <Animated.View style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.next.y, opacity: rest }}>
        <GlassButton title={title} disabled={!armed} onPress={() => onStart(hats)} />
      </Animated.View>
    </View>
  );
}
/** The whole game, in three lines; and what's new on the last lap. */
const RULES = "Bend one bit of a true story. Or don’t.\nSold: 2 points. Busted: 1 for them.\nThen one last lie can steal the crown.";
const LAST = "Last lap: your very own lie, or none.";
const ZERO = new Animated.Value(0.1);
/** The button between them (points). */
const SWAP = 38;

const styles = StyleSheet.create({
  quiet: { color: N.text2, fontSize: 15.5, lineHeight: 21, fontWeight: "600", textAlign: "center" },
  could: { color: mix(N.hue.violet, "#ffffff", 0.45), fontSize: 15, fontWeight: "700" },
  swap: { width: SWAP, height: SWAP, borderRadius: SWAP / 2, borderWidth: 1.3, borderColor: withAlpha(N.accent, 0.7), backgroundColor: glassOf(N.accent, 0.16), alignItems: "center", justifyContent: "center" },
  turn: { position: "absolute", width: 22, textAlign: "center", color: withAlpha("#ffffff", 0.5), fontSize: 26, lineHeight: 34, fontWeight: "700" },
  arrows: { color: "#ffffff", fontSize: 19, lineHeight: 24, fontWeight: "800", textAlign: "center" },
});
