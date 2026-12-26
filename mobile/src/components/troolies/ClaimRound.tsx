import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { withAlpha } from "../../lib/glass";
import { SAID, SCORE, type Outcome } from "../../lib/troolies/game";
import { claimSize } from "../../lib/troolies/layout";
import { nextOf, stampFor, swayed, truthOf } from "../../lib/troolies/lines";
import { PEEK, lookOf } from "../../lib/troolies/looks";
import { commas } from "../../lib/troolies/share";
import type { Claim } from "../../lib/troolies/types";
import { Bubble } from "./Bubble";
import { Burst } from "./Burst";
import { Even } from "./Even";
import { feel } from "./feel";
import { BUMP_MS, THROW, useFlick } from "./flick";
import { Pane } from "./Glass";
import { useMoveOn } from "./hand";
import { Twinkles } from "./GoldStar";
import { Flames, HEAT, Tail } from "./Heat";
import { GOLD, LIE, LOST, N, OO, SPHERE_COLORS, TROO, WON, sciFi } from "./look";
import { bounce, from01, glide, useArrive, useLater } from "./motion";
import { Oo, ooWidth, useWorn } from "./Oo";
import { Poke } from "./Poke";
import { Portal } from "./Portal";
import { Reveal } from "./Reveal";
import { seedOfId, type RoundProps } from "./round";
import { GROWS, StarBadge } from "./StarBadge";
import { AskMe, Hello, Sure, WHISPER, WHISPER_H, Whisper, oosWord, useShifty } from "./Whisper";

/** ("sure": stopped at the portal by Oo, and on its way back to you.) */
type Phase = "ask" | "fly" | "sure" | "hit" | "told";

/**
 * Troo or Lie: a claim floats up on glass with Oo peeking over it, and a bubble waits in its dock
 * below. Flick the bubble into the portal on the left (LIE) or the right (TROO); the glass leans, the
 * portal wakes and Oo's eyes follow as you drag, and a tap on a portal works too. There's no clock. The
 * hotter your streak, the more the bubble burns. Once a flight you can put your gold star on it first, or
 * ask Oo, who whispers which it is for half the points, and may be bluffing (Whisper.tsx). And once a
 * flight, from your second week on, Oo stops your answer at the portal and asks if you're sure, whether you're
 * right or not: throw it again, or switch. Get it wrong and the portal spits the bubble back.
 */
export function ClaimRound({ story, tag, l, still, hint, last, star, newStar, lastStar, starPays, starWas, onStar, heat, planet, gloom, early, rematch: again, had, ask, newAsk, onAsk, tip, sure, locked, onLock, knows, onAnswer, onShake, onDone }: RoundProps<Claim>) {
  const loaded = useSciFi();
  const later = useLater();
  const moveOn = useMoveOn();
  const [phase, setPhase] = useState<Phase>("ask");
  const [result, setResult] = useState<{ side: -1 | 1; ok: boolean; out: Outcome; stamp: string; stuck: boolean | null; word?: string; oo?: string } | null>(null);
  // Wrong: it has been spat back.
  const [spat, setSpat] = useState(false);
  // When it got you, if it's a rematch: as it was when the claim came up, since once it's answered that's no longer kept.
  const [rematch] = useState(again);
  const [retold] = useState(Boolean(story.flipped && had));
  // Its star is worth more here than at the last one: said once its number has grown before your eyes, and not next to the old one.
  const [grown, setGrown] = useState(still || starPays <= starWas);
  useEffect(() => (grown ? undefined : later(() => setGrown(true), GROWS.at + GROWS.ms)), []); // eslint-disable-line react-hooks/exhaustive-deps
  const golden = star === "on" || !!result?.out.gold;
  const [hadStar] = useState(star !== null);
  // Asked, Oo thinks for a moment, and then leans in.
  const asked = tip !== null;
  const [psst, setPsst] = useState(false);
  useEffect(() => (asked ? later(() => setPsst(true), still ? 300 : WHISPER.thinks) : undefined), [asked]); // eslint-disable-line react-hooks/exhaustive-deps
  // What you said before Oo asked if you're sure, once it has. (Also when you left while it was asking.)
  const [said, setSaid] = useState<-1 | 1 | null>(() => (locked[0] === SAID.lie ? -1 : locked[0] === SAID.troo ? 1 : null));
  const [stopped, setStopped] = useState(false);
  const shifty = useShifty({ on: (asked || said !== null) && (phase === "ask" || phase === "sure"), bluff: psst && !!tip?.bluff, truth: story.troo ? 1 : -1, still });
  const phaseRef = useRef<Phase>("ask");
  const go = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };

  const turned = useRef(new Animated.Value(0)).current;
  const after = useRef(new Animated.Value(0)).current;
  const chew = useRef(new Animated.Value(0)).current;
  const portalsIn = useArrive(still, 420, 600, true);
  const bubbleIn = useArrive(still, 560, 600, true);

  const portals = { [-1]: { x: l.portal.lie, y: l.portal.y }, [1]: { x: l.portal.troo, y: l.portal.y } };

  const send = (side: -1 | 1) => {
    if (phaseRef.current !== "ask") return;
    go("fly");
    const to = portals[side];
    if (sure && said === null) {
      // (Kept at once: leaving and coming back isn't a way around the question.)
      onLock(side === 1 ? SAID.troo : SAID.lie);
      const asks = () => {
        feel.hop();
        setSaid(side);
        go("sure");
      };
      if (still) {
        ball.fresh();
        asks();
      } else {
        ball.bump(to, side, () => {
          setStopped(true);
          asks();
        });
      }
      later(() => go("ask"), still ? 450 : BUMP_MS);
      return;
    }
    const ok = (side === 1) === story.troo;
    const stuck = said === null ? null : said === side;
    const ms = still ? 1 : THROW.flyMs;
    ball.fly(to, side, ms);
    later(() => {
      // (Its points come up under the portal, clear of its word.)
      const out = onAnswer(ok, ok ? SCORE.claim : 0, { x: to.x, y: p.y + p.size / 2 + (l.small ? 34 : 42) });
      // (A rematch says that it's one only now.)
      const got = rematch ? `It got you ${rematch.replace(/ (?=\d)/, "\u00a0")}${ok ? "." : ", too."}` : null;
      const told = got && (ok || !retold) ? got : retold ? "Oo turned it around!" : null;
      // (A star that burned is always missed, whatever else there is to say; on a small iPhone there's no room for it.)
      const toast = !ok && out.gold && !l.small ? nextOf("toasted") : null;
      const word = [told, toast].filter(Boolean).join(" ") || undefined;
      const says = tip ? oosWord(tip, ok, planet) : stuck !== null ? nextOf(`${swayed(ok, stuck)}Oo`) : rematch && ok && planet !== "venus" && planet !== "mars" ? nextOf(story.troo ? "forgiven" : "settled") : undefined;
      setResult({ side, ok, out, word, stamp: stampFor({ ok, troo: story.troo, golden: out.gold, rematch: Boolean(rematch), asked: tip, stuck }), stuck, oo: says });
      go("hit");
      if (ok) {
        feel.right(out.times);
        if (out.gold) later(() => feel.gold(), 170);
        glide(after, 1, still ? 120 : 420).start();
      } else if (still) {
        feel.wrong();
        glide(after, 1, 120).start();
      } else {
        // Chewed on for a moment, then spat back where it came from, head over heels.
        glide(chew, 1, SPIT.chewMs, Easing.out(Easing.quad)).start();
        later(() => {
          setSpat(true);
          feel.wrong();
          onShake();
          bounce(chew, 0, 3, 180).start();
          glide(after, 1, 420).start();
          ball.back(side);
        }, SPIT.chewMs + 60);
      }
      moveOn(() => {
        glide(turned, 1, still ? 1 : 200, Easing.in(Easing.quad)).start();
        moveOn(() => go("told"), still ? 20 : 190);
      }, ok ? 620 : still ? 900 : SPIT.chewMs + THROW.backMs + 420);
    }, ms);
  };
  const ball = useFlick({ l, still, zone: l.portal.y + l.portal.size / 2, ready: () => phaseRef.current === "ask", onThrow: send, words: true, burning: heat >= HEAT.tail });
  const { lean, y } = ball;

  const p = l.portal;
  // (On a small iPhone a little higher, with its ring closer around it: the line under it needs the room.)
  const b = l.small ? { ...l.bubble, y: l.bubble.y - 6 } : l.bubble;
  const parts = useMemo(() => {
    const awake = (side: -1 | 1) => lean.interpolate({ inputRange: side === 1 ? [0, 1] : [-1, 0], outputRange: side === 1 ? [0, 1] : [1, 0], extrapolate: "clamp" });
    const rise = (p.y - b.y) * 0.9;
    return {
      lie: awake(-1),
      troo: awake(1),
      look: { x: Animated.add(lean, shifty.x), y: Animated.add(y.interpolate({ inputRange: [rise, 0], outputRange: [-0.8, 0.45], extrapolate: "clamp" }), shifty.y) },
      dock: { opacity: Animated.multiply(from01(bubbleIn, 0, 1), from01(ball.gone, 1, 0)) },
    };
  }, [lean, y, ball.gone, bubbleIn, p.y, b.y, shifty]);

  const letters = claimSize(story.say.length, l.small);
  const eye = l.small ? 38 : 46;
  // Room over Oo for its hat, also as it hops, and enough of Oo showing for what it wears; the glass stays where it was.
  const worn = useWorn();
  const look = worn ? lookOf(worn) : null;
  const over = 18 + (look ? (look.up + 0.15) * eye : 0);
  const shows = (look?.show ?? PEEK) * eye;
  const lift = over - 18 + shows - PEEK * eye;
  // Where Oo's bubble goes: at its left, clear of the glass.
  const beside = { right: (l.cw - 36 + ooWidth(eye)) / 2 + 9, top: shows + over - lift - WHISPER_H + 5 };
  const tight = l.w < 350;
  const roomBeside = (l.cw - ooWidth(eye)) / 2 - 9 - 6 - 2 * (tight ? 8 : 11) - 3;

  // The line under the bubble, when there's something to say: how to play the first time, then what the star does.
  const line = (text: string, gold = false) => ({ text, gold });
  const says = (() => {
    if (hint) return line("Tap LIE or TROO, or flick the bubble");
    if (said !== null) return line(star === "on" ? "Same answer, or switch? The star stays on." : "Same answer, or switch?");
    if (star === "on") return line(`Right: ${commas(starPays)} extra. Wrong: it burns up.`, true);
    if (ask && newAsk) return line("Stuck? Ask Oo. It’s usually honest.");
    if (star && newStar) return line("New: a gold star. Tap it when you’re sure.", true);
    if (star && lastStar) return line(lastStar, true);
    return star && early && grown ? line(starPays > starWas ? "Your star just grew. Use it when you’re sure." : "Sure about this one? Put your star on it.", true) : null;
  })();

  if (phase === "told" && result) {
    return (
      <Reveal
        l={l}
        still={still}
        story={story}
        about={{ text: story.say, troo: story.troo, ours: story.ours }}
        stamp={result.stamp}
        ok={result.ok}
        you={result.ok ? undefined : result.stuck === false ? "You had it the first time." : `You said ${story.troo ? "LIE" : "TROO"}.${result.stuck ? " Twice." : ""}`}
        truth={{ text: truthOf(story.troo), troo: story.troo }}
        word={result.word}
        points={result.out.points}
        trick={story.trick ?? null}
        tip={!result.ok || (story.trick != null && !knows(story.trick))}
        oo={result.oo}
        next={last ? "LAND" : "FLY ON"}
        onNext={onDone}
      />
    );
  }

  const portal = (side: -1 | 1) => {
    const at = portals[side];
    const right = side === 1;
    const chosen = result?.side === side;
    // Once answered, the portal of the truth stays lit and the other one dims.
    const truth = right === story.troo;
    return (
      <Animated.View
        key={side}
        style={{
          position: "absolute",
          left: at.x - p.size / 2,
          top: at.y - p.size / 2,
          // In the dark they only glimmer, until one is right.
          opacity: result ? from01(after, 1 - gloom / 2, truth ? 1 : 0.22) : 1 - gloom / 2,
          transform: [
            { scale: Animated.multiply(from01(portalsIn, 0.1, 1, true), result ? after.interpolate({ inputRange: [0, 0.3, 1], outputRange: [1, chosen && result.ok ? 1.22 : 1, truth ? 1.08 : 0.9] }) : 1) },
            { scale: chosen && !result?.ok ? from01(chew, 1, 1.3, true) : 1 },
          ],
        }}
      >
        <Pressable
          onPress={() => {
            feel.tick();
            send(side);
          }}
          disabled={phase !== "ask"}
          accessibilityRole="button"
          accessibilityLabel={right ? "Troo" : "Lie"}
          accessibilityHint={right ? "Says the claim is true" : "Says the claim is a lie"}
        >
          <Portal size={p.size} color={right ? TROO : LIE} word={right ? "TROO" : "LIE"} mark={right ? "✓" : "✕"} side={side} awake={right ? parts.troo : parts.lie} gold={heat >= HEAT.gold} won={chosen && !!result?.ok} still={still} />
        </Pressable>
      </Animated.View>
    );
  };

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* Anywhere below the portals, the bubble follows your finger. */}
      <View {...ball.handlers} style={{ position: "absolute", left: 0, right: 0, top: p.y + p.size / 2, bottom: 0 }} />
      {portal(-1)}
      {portal(1)}

      <View pointerEvents="box-none" style={{ position: "absolute", left: l.left + 18, width: l.cw - 36, top: l.claim.y - 40, height: l.claim.h + 40, justifyContent: "center" }}>
        <Animated.View pointerEvents="box-none" style={{ transform: [{ scaleX: from01(turned, 1, 0.02) }] }}>
          {/* Oo, peeking over the glass. */}
          <View pointerEvents="box-none" style={{ alignSelf: "center", width: ooWidth(eye) + 60, height: shows + over, marginTop: -lift, marginBottom: -1, alignItems: "center", paddingTop: over }}>
            <Poke still={still} size={eye}>
              {(poked) => (
                <View style={{ height: shows + over, marginTop: -over, paddingTop: over, paddingHorizontal: 30, overflow: "hidden" }}>
                  <Oo size={eye} still={still} look={parts.look} mood={result ? (result.ok ? "wink" : spat ? "dizzy" : "wow") : phase === "sure" ? "wow" : (poked ?? "calm")} />
                </View>
              )}
            </Poke>
          </View>
          <View pointerEvents="none">
            <Pane color={result ? (result.ok ? WON : LOST) : golden ? GOLD : N.hue.sky} lean={lean} pad={l.small ? 16 : 20} strong={gloom > 0.5}>
              {/* (Its topic isn't said: "AI" over a claim about a photo all but gives the answer away.) */}
              {story.fresh || tag ? (
                <Text maxFontSizeMultiplier={1.1} style={[styles.kicker, sciFi(loaded, 1.4)]}>
                  {story.fresh ? "THIS WEEK" : tag}
                </Text>
              ) : null}
              <Even room={l.cw - 38 - 2 * (l.small ? 16 : 20)} size={letters} lead={Math.round(letters * 1.27)}>
                {story.say}
              </Even>
            </Pane>
          </View>
          {(star || (asked && hadStar)) && !hint ? (
            <View pointerEvents="box-none" style={{ position: "absolute", right: 0, top: shows + over - lift - 1 }}>
              <StarBadge on={star === "on"} burnt={!!result && !result.ok && result.out.gold} won={!!result && result.ok && result.out.gold} last={!!lastStar} pays={starPays} was={starWas} shut={phase !== "ask"} out={!star} still={still} onPut={onStar} />
            </View>
          ) : null}
          {said !== null && !result && phase !== "fly" ? (
            <Sure at={beside} said={said === 1 ? "TROO" : "LIE"} star={star === "on"} room={roomBeside} tight={tight} still={still} />
          ) : phase !== "ask" ? null : tip && psst ? (
            <Whisper at={beside} tip={tip} tight={tight} still={still} />
          ) : ask || tip ? (
            <AskMe
              at={beside}
              asked={asked}
              star={star !== null}
              honest={planet === "mars"}
              room={roomBeside}
              tight={tight}
              still={still}
              onAsk={() => {
                feel.tick();
                onAsk();
              }}
            />
          ) : hint ? (
            <Hello at={beside} tight={tight} still={still} />
          ) : null}
        </Animated.View>
      </View>

      {/* The dock, and which way is which. */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, parts.dock]}>
        {hint ? null : <Dock x={b.x} y={b.y} r={b.size / 2 + (l.small ? 6 : 13)} golden={golden} />}
        {golden ? <Twinkles x={b.x} y={b.y} r={b.size / 2 + 27} still={still} /> : null}
        <Text allowFontScaling={false} style={[styles.way, sciFi(loaded, 1.2), { right: l.w - (b.x - b.size / 2 - 26), top: b.y - 9, color: withAlpha(LIE, 0.95) }]}>
          ‹ LIE
        </Text>
        <Text allowFontScaling={false} style={[styles.way, sciFi(loaded, 1.2), { left: b.x + b.size / 2 + 26, top: b.y - 9, color: withAlpha(TROO, 0.95) }]}>
          TROO ›
        </Text>
        {(phase === "ask" || phase === "sure") && says ? (
          <Text maxFontSizeMultiplier={1.15} style={[styles.hint, l.small ? { fontSize: 14 } : null, { top: b.y + b.size / 2 + (l.small ? 11 : 20), left: l.left, width: l.cw }, says.gold ? { color: GOLD } : null]}>
            {says.text}
          </Text>
        ) : null}
      </Animated.View>
      <Tail tail={ball.tail} x={b.x} y={b.y} size={b.size} heat={heat} />
      <Animated.View pointerEvents="none" style={[{ position: "absolute", left: b.x - b.size / 2, top: b.y - b.size / 2, opacity: from01(bubbleIn, 0, 1) }]}>
        <Animated.View style={{ transform: [{ translateY: from01(bubbleIn, 90, 0, true) }] }}>
          <Nudge on={hint && !still && phase === "ask"} held={ball.held}>
            <Animated.View style={ball.style}>
              {result ? null : <Flames size={b.size} heat={heat} still={still} low={l.small} />}
              <Bubble size={b.size} emoji={story.emoji} color={spat ? LOST : golden ? GOLD : SPHERE_COLORS[0]} />
            </Animated.View>
          </Nudge>
        </Animated.View>
      </Animated.View>

      {/* Stopped, just short of it. */}
      {stopped && !result && said !== null ? <Burst x={b.x + (portals[said].x - b.x) * THROW.rim} y={b.y + (portals[said].y - b.y) * THROW.rim} reach={74} color={OO} count={8} rings={1} still={still} seed={seedOfId(story.id)} /> : null}
      {result?.ok && !still ? (
        <Burst x={portals[result.side].x} y={portals[result.side].y} reach={golden || heat >= HEAT.gold ? 185 : 130} color={WON} count={golden || heat >= HEAT.gold ? 30 : 14} rings={2} still={still} seed={seedOfId(story.id)} />
      ) : null}
      {result && spat ? <Burst x={portals[result.side].x} y={portals[result.side].y} reach={120} color="#94a3b8" count={16} rings={1} still={still} seed={seedOfId(story.id)} /> : null}
    </View>
  );
}

/** How long a wrong answer's portal chews on the bubble before it throws it back (ms). */
const SPIT = { chewMs: 170 };

/** The bubble's dock: one faint ring it floats in, gold once a star is on it. (Marks around it, like a dial's, looked as if they counted something.) */
function Dock({ x, y, r, golden }: { x: number; y: number; r: number; golden: boolean }) {
  return <View style={{ position: "absolute", left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: r, borderWidth: golden ? 2 : 1.5, borderColor: withAlpha(golden ? GOLD : N.hue.sky, golden ? 0.9 : 0.28) }} />;
}

/** The first time: the bubble tugs a little toward one portal, then the other, until it's picked up. */
function Nudge({ on, held, children }: { on: boolean; held: Animated.Value; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) {
      v.stopAnimation();
      glide(v, 0, 160).start();
      return;
    }
    const ease = Easing.inOut(Easing.cubic);
    const loop = Animated.loop(Animated.sequence([Animated.delay(1100), glide(v, -1, 420, ease), glide(v, 0, 420, ease), Animated.delay(200), glide(v, 1, 420, ease), glide(v, 0, 420, ease)]));
    loop.start();
    return () => loop.stop();
  }, [on, v]);
  const free = held.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  return (
    <Animated.View
      style={{
        transform: [{ translateX: Animated.multiply(free, v.interpolate({ inputRange: [-1, 1], outputRange: [-20, 20] })) }, { translateY: Animated.multiply(free, v.interpolate({ inputRange: [-1, 0, 1], outputRange: [-20, 0, -20] })) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  kicker: { color: GOLD, fontSize: 11, marginBottom: 8 },
  way: { position: "absolute", fontSize: 13 },
  hint: { position: "absolute", textAlign: "center", color: N.text2, fontSize: 15, fontWeight: "600" },
});
