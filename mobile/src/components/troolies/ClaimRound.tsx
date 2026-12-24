import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { withAlpha } from "../../lib/glass";
import { SCORE, quickness, type Outcome } from "../../lib/troolies/game";
import { claimSize } from "../../lib/troolies/layout";
import { PEEK, lookOf } from "../../lib/troolies/looks";
import { flickSide, leanOf } from "../../lib/troolies/space";
import type { Claim } from "../../lib/troolies/types";
import { Bubble } from "./Bubble";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { Pane } from "./Glass";
import { GoldStar } from "./GoldStar";
import { Flames, HEAT, Tail, useTail } from "./Heat";
import { GOLD, LIE, LOST, MAX_TEXT, N, SPHERE_COLORS, TROO, WON, sciFi } from "./look";
import { bounce, from01, glide, useArrive, useFloat, useLater } from "./motion";
import { Lamp } from "./Night";
import { Oo, ooWidth, useWorn } from "./Oo";
import { Poke } from "./Poke";
import { Portal } from "./Portal";
import { Reveal } from "./Reveal";
import { seedOfId, stampOn, truthOf, wordOn, type RoundProps } from "./round";
import { StarBadge } from "./StarBadge";

type Phase = "ask" | "fly" | "hit" | "told";

/**
 * Troo or Lie: a claim floats up on glass with Oo peeking over it, and a bubble waits in its dock
 * below. Flick the bubble into the portal on the left (LIE) or the right (TROO); the glass leans, the
 * portal wakes and Oo's eyes follow as you drag, and a tap on a portal works too. The lights round the
 * dock go out one by one: the quicker the answer, the more points. The hotter your streak, the more the
 * bubble burns. Once a flight you can put your gold star on it first. Get it wrong and the portal spits
 * the bubble back.
 */
export function ClaimRound({ story, l, still, hint, last, star, lastStar, onStar, heat, dark, early, knows, onAnswer, onShake, onDone }: RoundProps<Claim>) {
  const loaded = useSciFi();
  const later = useLater();
  const [phase, setPhase] = useState<Phase>("ask");
  const [result, setResult] = useState<{ side: -1 | 1; ok: boolean; out: Outcome } | null>(null);
  // Wrong: it has been spat back.
  const [spat, setSpat] = useState(false);
  // Nobody answered while the lights were on: on a first flight, that it doesn't matter is said.
  const [spent, setSpent] = useState(false);
  const golden = star === "on" || !!result?.out.gold;
  const phaseRef = useRef<Phase>("ask");
  const go = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };

  const x = useRef(new Animated.Value(0)).current;
  const y = useRef(new Animated.Value(0)).current;
  const lean = useRef(new Animated.Value(0)).current;
  const held = useRef(new Animated.Value(0)).current;
  const gone = useRef(new Animated.Value(0)).current;
  const drain = useRef(new Animated.Value(0)).current;
  const turned = useRef(new Animated.Value(0)).current;
  const after = useRef(new Animated.Value(0)).current;
  const chew = useRef(new Animated.Value(0)).current;
  const tumble = useRef(new Animated.Value(0)).current;
  const tail = useTail(heat >= HEAT.tail && !still);
  const bob = useFloat(still, 2400);
  const portalsIn = useArrive(still, 420, 600, true);
  const bubbleIn = useArrive(still, 560, 600, true);
  const shownAt = useRef(Date.now());

  useEffect(() => {
    // The clock starts once the claim can be read: when it has flown up.
    shownAt.current = Date.now() + (still ? 200 : 700);
    const read = SCORE.readMs + Math.max(0, story.say.length - 60) * 28;
    const a = glide(drain, 1, SCORE.drainMs, Easing.linear, read + (still ? 200 : 700));
    a.start(({ finished }) => {
      if (finished) setSpent(true);
    });
    return () => a.stop();
  }, [drain, story, still]);

  const portals = { [-1]: { x: l.portal.lie, y: l.portal.y }, [1]: { x: l.portal.troo, y: l.portal.y } };

  const send = (side: -1 | 1) => {
    if (phaseRef.current !== "ask") return;
    go("fly");
    drain.stopAnimation();
    const ok = (side === 1) === story.troo;
    const quick = quickness(Date.now() - shownAt.current, story.say.length);
    const worth = SCORE.claim + Math.round((SCORE.claimQuick * quick) / 10) * 10;
    const to = portals[side];
    const ms = still ? 1 : 360;
    Animated.parallel([
      glide(x, to.x - l.bubble.x, ms, Easing.out(Easing.quad)),
      glide(y, to.y - l.bubble.y, ms, Easing.inOut(Easing.quad)),
      glide(gone, 1, ms, Easing.in(Easing.cubic)),
      glide(lean, side, ms * 0.6),
    ]).start();
    tail.send(to.x - l.bubble.x, to.y - l.bubble.y, ms);
    later(() => {
      const out = onAnswer(ok, ok ? worth : 0, to);
      setResult({ side, ok, out });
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
          Animated.parallel([
            glide(gone, 0, 140),
            glide(x, 0, SPIT.flyMs, Easing.linear),
            glide(y, 0, SPIT.flyMs, Easing.in(Easing.quad)),
            glide(tumble, side, SPIT.flyMs, Easing.linear),
            bounce(lean, 0, 5, 60),
          ]).start();
          later(() => {
            feel.grab();
            y.setValue(9);
            bounce(y, 0, 3, 130).start();
          }, SPIT.flyMs);
        }, SPIT.chewMs + 60);
      }
      later(() => {
        glide(turned, 1, still ? 1 : 200, Easing.in(Easing.quad)).start();
        later(() => go("told"), still ? 20 : 190);
      }, ok ? 620 : still ? 900 : SPIT.chewMs + SPIT.flyMs + 420);
    }, ms);
  };
  const sendRef = useRef(send);
  sendRef.current = send;

  const home = () => {
    Animated.parallel([bounce(x, 0, 6, 80), bounce(y, 0, 6, 80), bounce(lean, 0, 6, 80), glide(held, 0, 200)]).start();
    tail.home();
  };
  const homeRef = useRef(home);
  homeRef.current = home;

  const pan = useMemo(() => {
    let side = 0;
    let quiet: ReturnType<typeof setTimeout> | null = null;
    let over = false;
    // Where the finger came down, against the bubble: its words beside it can be tapped too.
    let down = { x: 0, y: 99 };
    const wait = () => {
      if (quiet) clearTimeout(quiet);
      // Should the iPhone never say the finger was lifted, the bubble goes back by itself.
      quiet = setTimeout(() => {
        over = true;
        homeRef.current();
      }, 6000);
    };
    const stop = () => {
      if (quiet) clearTimeout(quiet);
      quiet = null;
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => phaseRef.current === "ask",
      onMoveShouldSetPanResponder: (_e, g) => phaseRef.current === "ask" && Math.abs(g.dx) + Math.abs(g.dy) > 6,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        over = false;
        side = 0;
        down = { x: e.nativeEvent.locationX - l.bubble.x, y: e.nativeEvent.locationY + l.portal.y + l.portal.size / 2 - l.bubble.y };
        tail.grab();
        x.stopAnimation();
        y.stopAnimation();
        lean.stopAnimation();
        glide(held, 1, 140).start();
        feel.grab();
        wait();
      },
      onPanResponderMove: (_e, g) => {
        if (over || phaseRef.current !== "ask") return;
        x.setValue(g.dx);
        y.setValue(g.dy);
        tail.move(g.dx, g.dy);
        lean.setValue(leanOf(g.dx));
        const now = Math.abs(g.dx) >= 46 ? Math.sign(g.dx) : 0;
        if (now !== side) {
          side = now;
          if (now) feel.tick();
        }
        wait();
      },
      onPanResponderRelease: (_e, g) => {
        stop();
        if (over || phaseRef.current !== "ask") return;
        const beside = Math.abs(down.x) - l.bubble.size / 2;
        const word = Math.abs(g.dx) + Math.abs(g.dy) < 12 && Math.abs(down.y) < 32 && beside > 12 && beside < 96 ? (down.x < 0 ? -1 : 1) : 0;
        const to = word || flickSide(g.dx, g.dy, g.vx, g.vy);
        if (to) sendRef.current(to);
        else homeRef.current();
      },
      onPanResponderTerminate: () => {
        stop();
        if (phaseRef.current === "ask") homeRef.current();
      },
    });
  }, [x, y, lean, held, tail, l]);

  const p = l.portal;
  const b = l.bubble;
  const parts = useMemo(() => {
    const awake = (side: -1 | 1) => lean.interpolate({ inputRange: side === 1 ? [0, 1] : [-1, 0], outputRange: side === 1 ? [0, 1] : [1, 0], extrapolate: "clamp" });
    const rise = (p.y - b.y) * 0.9;
    return {
      lie: awake(-1),
      troo: awake(1),
      look: { x: lean, y: y.interpolate({ inputRange: [rise, 0], outputRange: [-0.8, 0.45], extrapolate: "clamp" }) },
      bubble: {
        opacity: gone.interpolate({ inputRange: [0, 0.96, 1], outputRange: [1, 1, 0] }),
        transform: [
          { translateX: x },
          { translateY: Animated.add(y, bob.interpolate({ inputRange: [0, 1], outputRange: [-3.5, 3.5] })) },
          { rotate: x.interpolate({ inputRange: [-200, 200], outputRange: ["-26deg", "26deg"] }) },
          { rotate: tumble.interpolate({ inputRange: [-1, 1], outputRange: ["720deg", "-720deg"] }) },
          { scale: Animated.multiply(gone.interpolate({ inputRange: [0, 1], outputRange: [1, 0.2] }), held.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] })) },
        ],
      },
      dock: { opacity: Animated.multiply(from01(bubbleIn, 0, 1), from01(gone, 1, 0)) },
    };
  }, [lean, x, y, gone, bob, held, tumble, bubbleIn, p.y, b.y]);

  const letters = claimSize(story.say.length, l.small);
  const eye = l.small ? 38 : 46;
  // Room over Oo for its hat, also as it hops, and enough of Oo showing for what it wears; the glass stays where it was.
  const worn = useWorn();
  const look = worn ? lookOf(worn) : null;
  const over = 18 + (look ? (look.up + 0.15) * eye : 0);
  const shows = (look?.show ?? PEEK) * eye;
  const lift = over - 18 + shows - PEEK * eye;

  // The line under the bubble: how to play the first time, then what the star does, and that there's no hurry.
  const says =
    phase !== "ask"
      ? null
      : hint
        ? { text: "Tap LIE or TROO, or flick the bubble", gold: false }
        : star === "on"
          ? { text: "Right: +1,000. Wrong: your star burns.", gold: true }
          : star && lastStar
            ? { text: "Last chance to use your star", gold: true }
            : star && early && !spent
              ? { text: "Sure about this one? Put your star on it.", gold: true }
              : early && spent
                ? { text: "No rush. Quick answers just earn a bit extra.", gold: false }
                : null;

  if (phase === "told" && result) {
    return (
      <Reveal
        l={l}
        still={still}
        story={story}
        stamp={stampOn(result.ok, seedOfId(story.id), golden)}
        ok={result.ok}
        you={result.ok ? undefined : `You said ${story.troo ? "LIE" : "TROO"}.`}
        truth={{ text: truthOf(story.troo), troo: story.troo }}
        word={result.ok ? wordOn(story.troo, seedOfId(story.id)) : result.out.gold && !l.small ? "Bye, star." : undefined}
        points={result.out.points}
        said={story.say}
        trick={story.trick ?? null}
        tip={!result.ok || (story.trick != null && !knows(story.trick))}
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
          opacity: result ? from01(after, dark ? 0.5 : 1, truth ? 1 : 0.22) : dark ? 0.5 : 1,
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
          <Portal size={p.size} color={right ? TROO : LIE} word={right ? "TROO" : "LIE"} mark={right ? "✓" : "✕"} side={side} awake={right ? parts.troo : parts.lie} gold={heat >= HEAT.gold} still={still} />
        </Pressable>
      </Animated.View>
    );
  };

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* Anywhere below the portals, the bubble follows your finger. */}
      <View {...pan.panHandlers} style={{ position: "absolute", left: 0, right: 0, top: p.y + p.size / 2, bottom: 0 }} />
      {portal(-1)}
      {portal(1)}

      {dark ? <Lamp l={l} y={l.claim.y} h={l.claim.h} /> : null}
      <View pointerEvents="box-none" style={{ position: "absolute", left: l.left + 18, width: l.cw - 36, top: l.claim.y - 40, height: l.claim.h + 40, justifyContent: "center" }}>
        <Animated.View pointerEvents="box-none" style={{ transform: [{ scaleX: from01(turned, 1, 0.02) }] }}>
          {/* Oo, peeking over the glass. */}
          <View pointerEvents="box-none" style={{ alignSelf: "center", width: ooWidth(eye) + 60, height: shows + over, marginTop: -lift, marginBottom: -1, alignItems: "center", paddingTop: over }}>
            <Poke still={still} size={eye}>
              {(poked) => (
                <View style={{ height: shows + over, marginTop: -over, paddingTop: over, paddingHorizontal: 30, overflow: "hidden" }}>
                  <Oo size={eye} still={still} look={parts.look} mood={result ? (result.ok ? "wink" : spat ? "dizzy" : "wow") : (poked ?? "calm")} />
                </View>
              )}
            </Poke>
          </View>
          <View pointerEvents="none">
            <Pane color={result ? (result.ok ? WON : LOST) : golden ? GOLD : N.hue.sky} lean={lean} pad={l.small ? 16 : 20} strong={dark}>
              {/* (Its topic isn't said: "AI" over a claim about a photo all but gives the answer away.) */}
              {story.fresh ? (
                <Text maxFontSizeMultiplier={1.1} style={[styles.kicker, sciFi(loaded, 1.4)]}>
                  THIS WEEK
                </Text>
              ) : null}
              <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.say, { fontSize: letters, lineHeight: Math.round(letters * 1.27) }]}>
                {story.say}
              </Text>
            </Pane>
          </View>
          {star && !hint ? (
            <View pointerEvents="box-none" style={{ position: "absolute", right: 0, top: shows + over - lift - 1 }}>
              <StarBadge on={star === "on"} burnt={!!result && !result.ok && result.out.gold} won={!!result && result.ok && result.out.gold} last={lastStar} still={still} onPut={onStar} />
            </View>
          ) : null}
        </Animated.View>
      </View>

      {/* The dock, its lights going out as the bonus drains; and which way is which. */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, parts.dock]}>
        <Dock x={b.x} y={b.y} size={b.size} drain={drain} golden={golden} />
        {golden ? <Twinkles x={b.x} y={b.y} r={b.size / 2 + 27} still={still} /> : null}
        <Text allowFontScaling={false} style={[styles.way, sciFi(loaded, 1.2), { right: l.w - (b.x - b.size / 2 - 26), top: b.y - 9, color: withAlpha(LIE, 0.95) }]}>
          ‹ LIE
        </Text>
        <Text allowFontScaling={false} style={[styles.way, sciFi(loaded, 1.2), { left: b.x + b.size / 2 + 26, top: b.y - 9, color: withAlpha(TROO, 0.95) }]}>
          TROO ›
        </Text>
        {says ? (
          <Text maxFontSizeMultiplier={1.15} style={[styles.hint, l.small ? { fontSize: 14 } : null, { top: b.y + b.size / 2 + (l.small ? 17 : 20), left: l.left, width: l.cw }, says.gold ? { color: GOLD } : null]}>
            {says.text}
          </Text>
        ) : null}
      </Animated.View>
      <Tail tail={tail} x={b.x} y={b.y} size={b.size} heat={heat} />
      <Animated.View pointerEvents="none" style={[{ position: "absolute", left: b.x - b.size / 2, top: b.y - b.size / 2, opacity: from01(bubbleIn, 0, 1) }]}>
        <Animated.View style={{ transform: [{ translateY: from01(bubbleIn, 90, 0, true) }] }}>
          <Nudge on={hint && !still && phase === "ask"} held={held}>
            <Animated.View style={parts.bubble}>
              {result ? null : <Flames size={b.size} heat={heat} still={still} />}
              <Bubble size={b.size} emoji={story.emoji} color={spat ? LOST : golden ? GOLD : SPHERE_COLORS[0]} />
            </Animated.View>
          </Nudge>
        </Animated.View>
      </Animated.View>

      {result?.ok && !still ? (
        <Burst x={portals[result.side].x} y={portals[result.side].y} reach={golden || heat >= HEAT.gold ? 185 : 130} color={WON} count={golden || heat >= HEAT.gold ? 30 : 14} rings={2} still={still} seed={seedOfId(story.id)} />
      ) : null}
      {result && spat ? <Burst x={portals[result.side].x} y={portals[result.side].y} reach={120} color="#94a3b8" count={16} rings={1} still={still} seed={seedOfId(story.id)} /> : null}
    </View>
  );
}

/** How a wrong answer's portal chews on the bubble, then throws it back (ms). */
const SPIT = { chewMs: 170, flyMs: 430 };

/** How many lights the dock has. */
const LIGHTS = 30;

/** The bubble's dock: a ring of lights that go out one after another; all gold once the star is on it. */
function Dock({ x, y, size, drain, golden }: { x: number; y: number; size: number; drain: Animated.Value; golden: boolean }) {
  const r = size / 2 + 13;
  return (
    <View style={{ position: "absolute", left: x, top: y, width: 0, height: 0 }}>
      {Array.from({ length: LIGHTS }, (_, i) => {
        const a = (i / LIGHTS) * Math.PI * 2 - Math.PI / 2;
        // Gold once only a third are left.
        const color = golden || i < LIGHTS / 3 ? GOLD : N.hue.sky;
        // They go out from the far end back to the top, like a clock running down.
        const from = (LIGHTS - 1 - i) / LIGHTS;
        return (
          <View key={i} style={{ position: "absolute", left: Math.cos(a) * r - 1.5, top: Math.sin(a) * r - 4, width: 3, height: 8, transform: [{ rotate: `${a + Math.PI / 2}rad` }] }}>
            <View style={[StyleSheet.absoluteFill, { borderRadius: 1.5, backgroundColor: withAlpha("#ffffff", 0.13) }]} />
            <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 1.5, backgroundColor: color, boxShadow: `0px 0px 5px ${withAlpha(color, 0.8)}`, opacity: drain.interpolate({ inputRange: [from, from + 1 / LIGHTS], outputRange: [1, 0], extrapolate: "clamp" }) }]} />
          </View>
        );
      })}
    </View>
  );
}

/** Where the starred bubble's little stars are round it (degrees, 0 to the right, down is positive): clear of the words beside it and the line under it. Then how big each is. */
const STARS: readonly [angle: number, size: number][] = [
  [-146, 15],
  [-62, 12],
  [32, 11],
  [150, 9],
];

/** Small stars round the bubble your gold star is on, twinkling by turns. */
function Twinkles({ x, y, r, still }: { x: number; y: number; r: number; still: boolean }) {
  const beat = useFloat(still, 1300);
  return (
    <View style={{ position: "absolute", left: x, top: y, width: 0, height: 0 }}>
      {STARS.map(([angle, size], i) => {
        const a = (angle * Math.PI) / 180;
        return (
          <Animated.View key={angle} style={{ position: "absolute", left: Math.cos(a) * r - size / 2, top: Math.sin(a) * r - size / 2, opacity: beat.interpolate({ inputRange: [0, 1], outputRange: i % 2 ? [1, 0.3] : [0.3, 1] }), transform: [{ scale: beat.interpolate({ inputRange: [0, 1], outputRange: i % 2 ? [1.1, 0.6] : [0.6, 1.1] }) }] }}>
            <GoldStar size={size} color="#fff1c2" />
          </Animated.View>
        );
      })}
    </View>
  );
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
        transform: [{ translateX: Animated.multiply(free, v.interpolate({ inputRange: [-1, 1], outputRange: [-34, 34] })) }, { translateY: Animated.multiply(free, v.interpolate({ inputRange: [-1, 0, 1], outputRange: [-26, 0, -26] })) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  kicker: { color: GOLD, fontSize: 11, marginBottom: 8 },
  say: { color: "#ffffff", fontWeight: "800" },
  way: { position: "absolute", fontSize: 13 },
  hint: { position: "absolute", textAlign: "center", color: N.text2, fontSize: 15, fontWeight: "600" },
});
