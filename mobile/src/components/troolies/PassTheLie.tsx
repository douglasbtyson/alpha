import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { withAlpha } from "../../lib/glass";
import { useKeepAwake } from "../../lib/keepAwake";
import { holdNotice } from "../../lib/newReviews";
import { lineWidth, linesSize, wordWidth, type Layout } from "../../lib/troolies/layout";
import { TURNS, asCaught, framed, goesOn, howItWent, mayStay, nextHat, other, remark, twoHats, wentAs, worthOf, type Lie, type PassTurn, type Seat } from "../../lib/troolies/pass";
import { Called, hatsOn, scores, type Hat, type Told } from "../../lib/troolies/table";
import type { Claim } from "../../lib/troolies/types";
import { BigType } from "./BigType";
import { feel } from "./feel";
import { GlassButton } from "./Glass";
import { Close } from "./Hud";
import { GOLD, KIND_COLOR, LIE, N, glassOf, sciFi, useGrown } from "./look";
import { Stage } from "./Looks";
import { from01, useArrive, useFloat } from "./motion";
import { Oo, OoDressing, hangOf, ooWidth, upOf } from "./Oo";
import { Pass } from "./Pass";
import { Frame } from "./PassFrame";
import { Bending, Finding } from "./PassTurn";
import { useWantPhotos } from "./photos";
import { Reveal } from "./Reveal";
import { Pop, useArmed } from "./TableBits";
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
 * believe, and has Oo burn it. The true story is told, and it's the other one's turn to lie: with Oo's
 * lies at first, then in their own words if they like, or not at all, and in the end for double.
 */
export function PassTheLie({ l, still, today, deal, onHeard, onHop, onShake, onHome }: { l: Layout; still: boolean; today: string; deal(before: readonly PassTurn[]): PassTurn[]; /** Stories the two of them have been told. */ onHeard(claims: readonly Claim[]): void; onHop(times?: number): void; onShake(): void; onHome(): void }) {
  const [sitting, setSitting] = useState<Sitting | null>(() => goingOn(left));
  const [again, setAgain] = useState(Boolean(sitting));
  const opened = useRef(0);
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
    if (telling) onHeard([telling]);
  }, [telling]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!sitting || !turn) return <Start l={l} still={still} all={hatsOn(today)} onStart={start} onLeave={onHome} />;
  const { hats, at, told, step, lies, turns } = sitting;
  const lie = lies[at] ?? null;
  const liar = hats[turn.liar];
  const them = hats[other(turn.liar)];
  const all = scores(2, told);
  const last = !goesOn(at, told);
  const count = at < TURNS ? `TURN ${at + 1} OF ${TURNS}` : "TIEBREAKER";
  const cover = { l, still, hats, all, first: !told.length, turn: count, onOver: again ? () => keep(null) : undefined, onLeave: onHome };

  switch (step) {
    case "cover": {
      // (The very first time, it's plain.)
      const away = at || before.length ? turn.away.replace("{}", them.name) : `${them.name}, look away.`;
      const was = turns[at - 2]?.lies;
      const news =
        at === TURNS
          ? "Dead even. One more lie each, for double."
          : turn.lies === "either" && was !== "either"
            ? at < 2
              ? "This time, write your own from the start."
              : "New: write your own lie, or tell none."
            : turn.lies === "own" && was !== "own"
              ? "Last lap: only lies of your own, for double."
              : null;
      return (
        <Pass
          key={`cover${at}`}
          {...cover}
          who={turn.liar}
          news={news && `${news}\n${away}`}
          says={{ over: at === TURNS ? "NOBODY WON. YET." : at ? "YOUR TURN TO LIE" : "FIRST LIAR", under: away, go: "NOBODY’S LOOKING" }}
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
          nth={at}
          count={count}
          onTold={(what) => {
            feel.hop();
            keep({ ...sitting, lies: [...lies.slice(0, at), what], step: "hand" });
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
          news={!mayStay(turn) ? (at ? null : `${Called(liar)} bent one bit of a true story.\nFind it.`) : at && !mayStay(turns[at - 1]!) ? "New: there may be no lie in it at all." : null}
          says={{ over: "PASS THE PHONE TO", under: mayStay(turn) ? `${Called(liar)} may have lied. Or not.` : `${Called(liar)} has lied to you.`, go: "THAT’S ME" }}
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
          onShake={onShake}
          // (Kept for coming back to, without drawing this screen anew in the middle of its own show.)
          onBurned={(found) => (left = { ...sitting, told: [...told, wentAs(turn, found)] })}
          onDone={() => keep({ ...left!, step: "story" })}
          onLeave={onHome}
        />
      );
    case "story": {
      const found = !told[at]!.fell.length;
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
            points={found ? worthOf(turn, true) : 0}
            about={{ text: turn.story.say, parts: asCaught(turn.story.parts, lie) }}
            oo={remark(turn, lie, found, at)}
            party
            next={last || at + 1 === TURNS ? "WHO WON?" : "MY TURN TO LIE"}
            // (Not at once: a tap for the sentence isn't one for this.)
            onNext={() => {
              if (Date.now() - opened.current < 900) return false;
              if (last) before = turns;
              keep(last ? { ...sitting, step: "end" } : { ...sitting, at: at + 1, step: "cover" });
              onHop(1.2);
            }}
          />
          <Close l={l} label="Leave the round" onPress={onHome} />
        </OoDressing.Provider>
      );
    }
    case "end": {
      const best = framed(turns, lies, told);
      // (The other one lies first next time.)
      return <Crowned l={l} still={still} hats={hats} all={all} foot={best ? (y, h) => <Frame l={l} still={still} y={y} h={h} what={best} hats={hats} /> : undefined} onAgain={() => start([hats[1], hats[0]])} onHome={onHome} />;
    }
  }
}

/** Who's playing: two hats, face to face. Tap one for the next, or have them trade places: the one on the left lies first. */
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
            <Pressable
              onPress={() => {
                feel.tap();
                setHats((h) => (seat ? [h[0], nextHat(all, h, 1)] : [nextHat(all, h, 0), h[1]]));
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
              <Text allowFontScaling={false} numberOfLines={1} style={{ color: "#ffffff", fontSize: Math.min(s ? 17 : 19, (w - 4) / lineWidth(Called(hat))), fontWeight: "800", marginTop: eye * (0.42 + hangOf(hat.id)) + 6 }}>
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
/** The whole game, in two lines. */
const RULES = "Bend one bit of a true story.\nSold: 2 points. Busted: 1 for them.";
const ZERO = new Animated.Value(0.1);
/** The button between them (points). */
const SWAP = 38;

const styles = StyleSheet.create({
  quiet: { color: N.text2, fontSize: 15.5, lineHeight: 21, fontWeight: "600", textAlign: "center" },
  swap: { width: SWAP, height: SWAP, borderRadius: SWAP / 2, borderWidth: 1.3, borderColor: withAlpha(N.accent, 0.7), backgroundColor: glassOf(N.accent, 0.16), alignItems: "center", justifyContent: "center" },
  arrows: { color: "#ffffff", fontSize: 19, lineHeight: 24, fontWeight: "800", textAlign: "center" },
});
