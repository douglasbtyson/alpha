import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, AppState, Easing, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { dayOf } from "../../lib/troolies/flight";
import { RUSH, rushAnswer, rushOver, rushTimes, startRush, type RushRun } from "../../lib/troolies/game";
import type { Layout } from "../../lib/troolies/layout";
import { fitted, newLooks, wornOn, type LookId } from "../../lib/troolies/looks";
import { flickSide, leanOf } from "../../lib/troolies/space";
import { trickInLine } from "../../lib/troolies/tricks";
import type { Claim, Story } from "../../lib/troolies/types";
import { commas } from "../../lib/troolies/share";
import { currentProgress } from "../../lib/troolies/store";
import { BigType } from "./BigType";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { GlassButton, Pane } from "./Glass";
import { Close, Orb } from "./Hud";
import { GOLD, LIE, MAX_TEXT, N, SPHERE_COLORS, TROO, glowText, sciFi } from "./look";
import { bounce, from01, glide, useArrive, useLater, useRolling } from "./motion";
import { NewLooks } from "./NewLooks";
import { Oo, ooWidth, upOf, useWorn, type OoMood } from "./Oo";
import { StoryRow } from "./StoryRow";

/**
 * Rush: a minute, and claims coming at you one after another. Swipe each left (LIE) or right (TROO),
 * or tap a side. Three in a row is worth double, and so on up; a right one buys a moment, a wrong one
 * costs two seconds and a sphere, and the third ends it. The ones that got past you are told after.
 */
export function Rush({ l, still, claims, best, onHop, onShake, onOver, onAgain, onLooks, onHome, find }: { l: Layout; still: boolean; claims: Claim[]; best: number; onHop(): void; onShake(): void; onOver(r: RushRun): void; onAgain(): void; onLooks(): void; onHome(): void; find(id: string): Story | null }) {
  const [stage, setStage] = useState<"ready" | "go" | "over">("ready");
  const [end, setEnd] = useState<RushRun | null>(null);
  // The best so far, and what was kept, before this one counted.
  const was = useRef(best).current;
  const before = useRef(currentProgress()).current;
  // It counts once: when it's over, or when it's left with something answered.
  const counted = useRef(false);
  const count = (r: RushRun) => {
    if (counted.current || !r.answered.length) return;
    counted.current = true;
    onOver(r);
  };
  if (stage === "over" && end) return <Over l={l} still={still} run={end} best={was} came={wornOn(before, dayOf(new Date()))} won={newLooks(before, currentProgress())} onAgain={onAgain} onLooks={onLooks} onHome={onHome} find={find} />;
  if (stage === "ready")
    return (
      <Ready
        l={l}
        still={still}
        onHome={onHome}
        onGo={() => {
          onHop();
          setStage("go");
        }}
      />
    );
  return (
    <Going
      l={l}
      still={still}
      claims={claims}
      onShake={onShake}
      onLeave={(r) => {
        count(r);
        onHome();
      }}
      onOver={(r) => {
        count(r);
        setEnd(r);
        setStage("over");
        onHop();
      }}
    />
  );
}

/** Before it starts: how it's played, and then 3, 2, 1. */
function Ready({ l, still, onGo, onHome }: { l: Layout; still: boolean; onGo(): void; onHome(): void }) {
  const loaded = useSciFi();
  const later = useLater();
  const [count, setCount] = useState(0);
  const { eye, down } = fitted(l.small ? 54 : 70, upOf(useWorn()), l.h * 0.2 - l.hud.y - l.hud.h);
  const start = () => {
    if (count) return;
    feel.tap();
    [3, 2, 1].forEach((n, i) => later(() => {
      setCount(n);
      feel.grab();
    }, i * 620));
    later(onGo, 3 * 620);
  };
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Close l={l} label="Back to the start" onPress={onHome} />
      <View style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.h * 0.2, alignItems: "center" }} pointerEvents="none">
        <View style={{ paddingTop: down }}>
          <Oo size={eye} still={still} mood="wow" />
        </View>
        <BigType text="RUSH" size={l.small ? 50 : 62} color={N.hue.sky} style={{ marginTop: 18 }} />
        {count ? (
          <Count key={count} n={count} still={still} />
        ) : (
          <View style={{ marginTop: 16, alignSelf: "stretch" }}>
            <Pane color={N.hue.sky} pad={20}>
              {[
                ["60", "seconds on the clock"],
                ["‹ ›", "Swipe left for LIE, right for TROO"],
                ["3", "misses and it's over"],
              ].map(([mark, text]) => (
                <View key={text} style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 6 }}>
                  <Text allowFontScaling={false} style={[sciFi(loaded, 0.5), { color: N.hue.sky, fontSize: 18, width: 46, textAlign: "center" }]}>
                    {mark}
                  </Text>
                  <Text maxFontSizeMultiplier={MAX_TEXT} style={{ flex: 1, color: "#ffffff", fontSize: 17, lineHeight: 23, fontWeight: "600" }}>
                    {text}
                  </Text>
                </View>
              ))}
            </Pane>
          </View>
        )}
      </View>
      {count ? null : (
        <View style={{ position: "absolute", left: l.left + 40, width: l.cw - 80, top: l.next.y }}>
          <GlassButton title="GO" color={N.hue.sky} onPress={start} />
        </View>
      )}
    </View>
  );
}

function Count({ n, still }: { n: number; still: boolean }) {
  const v = useArrive(still, 0, 560);
  return (
    <Animated.View style={still ? { marginTop: 40 } : { marginTop: 40, opacity: v.interpolate({ inputRange: [0, 0.2, 0.75, 1], outputRange: [0, 1, 1, 0.2] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [2.4, 0.8] }) }] }}>
      <BigType text={String(n)} size={96} color={GOLD} />
    </Animated.View>
  );
}

/** The last few answers, to say what they were while the next claim is already there. */
interface Said {
  n: number;
  ok: boolean;
  text: string;
}

function Going({ l, still, claims, onShake, onOver, onLeave }: { l: Layout; still: boolean; claims: Claim[]; onShake(): void; onOver(r: RushRun): void; /** Left before it was over: what was answered still counts. */ onLeave(r: RushRun): void }) {
  const loaded = useSciFi();
  const [run, setRun] = useState(startRush);
  const live = useRef(run);
  const [at, setAt] = useState(0);
  const atRef = useRef(0);
  const [said, setSaid] = useState<Said | null>(null);
  const [gone, setGone] = useState<{ n: number; claim: Claim; side: -1 | 1; ok: boolean; x: number }[]>([]);
  const [mood, setMood] = useState<OoMood>("calm");
  // No more answers: the time or the misses ran out (`ended`, which says so on screen), or it's being left (`left`).
  const over = useRef(false);
  const left = useRef(false);
  const [ended, setEnded] = useState(false);
  const later = useLater();
  const lean = useRef(new Animated.Value(0)).current;
  const x = useRef(new Animated.Value(0)).current;
  const score = useRolling(run.score, still, 300);

  // The clock: how long is left, moved on by what's gained and lost.
  const clock = useRef(new Animated.Value(1)).current;
  const ends = useRef(Date.now() + RUSH.ms);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [late, setLate] = useState(false);
  const finish = () => {
    if (over.current) return;
    over.current = true;
    setEnded(true);
    if (timer.current) clearTimeout(timer.current);
    feel.burst();
    later(() => {
      if (!left.current) onOver(live.current);
    }, 900);
  };
  const wind = (by = 0) => {
    ends.current = Math.min(Date.now() + RUSH.ms, ends.current + by);
    const left = Math.max(0, ends.current - Date.now());
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(finish, left);
    clock.stopAnimation();
    clock.setValue(left / RUSH.ms);
    glide(clock, 0, left, Easing.linear).start();
    setLate(left < 10_000);
  };
  useEffect(() => {
    wind();
    // Off the screen (a call, another app), the clock waits.
    let away = 0;
    const sub = AppState.addEventListener("change", (state) => {
      if (over.current) return;
      if (state !== "active" && !away) {
        away = Date.now();
        if (timer.current) clearTimeout(timer.current);
        clock.stopAnimation();
      } else if (state === "active" && away) {
        ends.current += Date.now() - away;
        away = 0;
        wind();
      }
    });
    const tick = setInterval(() => {
      const left = ends.current - Date.now();
      if (left < 10_000 && !over.current && !away) {
        setLate(true);
        if (left < 5_200) feel.tick();
      }
    }, 1000);
    return () => {
      sub.remove();
      clearInterval(tick);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const claim = claims[at];
  const reply = (side: -1 | 1, dx = 0) => {
    const c = claims[atRef.current];
    if (!c || over.current) return;
    const r = rushAnswer(live.current, c, side === 1);
    live.current = r.run;
    setRun(r.run);
    setGone((all) => [...all.slice(-2), { n: atRef.current, claim: c, side, ok: r.ok, x: dx }]);
    setSaid({ n: atRef.current, ok: r.ok, text: c.troo ? `Troo. ${c.punch}` : `Lie: ${trickInLine(c.trick ?? "madeup")}. ${c.punch}` });
    setMood(r.ok ? "wink" : "oops");
    later(() => setMood("calm"), 620);
    lean.setValue(0);
    x.setValue(0);
    if (r.ok) feel.right(r.times);
    else {
      feel.wrong();
      onShake();
    }
    atRef.current++;
    setAt(atRef.current);
    if (rushOver(r.run) || atRef.current >= claims.length) finish();
    else wind(r.ok ? RUSH.gainMs : -RUSH.loseMs);
  };
  const replyRef = useRef(reply);
  replyRef.current = reply;

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !over.current,
        onMoveShouldSetPanResponder: (_e, g) => !over.current && Math.abs(g.dx) > 6,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_e, g) => {
          if (over.current) return;
          x.setValue(g.dx);
          lean.setValue(leanOf(g.dx));
        },
        onPanResponderRelease: (_e, g) => {
          const side = flickSide(g.dx, 0, g.vx, 0);
          if (side) replyRef.current(side, g.dx);
          else Animated.parallel([bounce(x, 0, 6, 90), bounce(lean, 0, 6, 90)]).start();
        },
        onPanResponderTerminate: () => Animated.parallel([bounce(x, 0, 6, 90), bounce(lean, 0, 6, 90)]).start(),
      }),
    [x, lean],
  );

  const times = rushTimes(run.streak + 1);
  const lit = Math.max(0, RUSH.misses - run.wrong);
  const { eye, down } = fitted(l.small ? 38 : 48, upOf(useWorn()), l.small ? 10 : 24);
  const cardTop = l.route + (l.small ? 70 : 104);
  const btnH = 62;
  const btnY = l.h - Math.max(l.bottom, 12) - btnH - 8;
  const cardH = btnY - cardTop - (l.small ? 78 : 100);
  const wide = l.cw - 24;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* Each side lights up as you lean toward it. */}
      {([-1, 1] as const).map((side) => (
        <Animated.View
          key={side}
          pointerEvents="none"
          style={{ position: "absolute", top: 0, bottom: 0, width: l.w * 0.5, ...(side === 1 ? { right: 0 } : { left: 0 }), backgroundImage: `linear-gradient(${side === 1 ? 270 : 90}deg, ${withAlpha(side === 1 ? TROO : LIE, 0.55)} 0%, ${withAlpha(side === 1 ? TROO : LIE, 0)} 100%)`, opacity: lean.interpolate({ inputRange: [-1, 0, 1], outputRange: side === 1 ? [0, 0, 1] : [1, 0, 0], extrapolate: "clamp" }) }}
        />
      ))}
      <View {...pan.panHandlers} style={StyleSheet.absoluteFill} />
      <Close
        l={l}
        label="Leave Rush"
        onPress={() => {
          left.current = true;
          over.current = true;
          if (timer.current) clearTimeout(timer.current);
          clock.stopAnimation();
          onLeave(live.current);
        }}
      />
      <View pointerEvents="none" style={{ position: "absolute", left: l.left, width: l.cw, top: l.hud.y, height: l.hud.h }}>
        <View accessible accessibilityLabel={`${lit} ${lit === 1 ? "miss" : "misses"} left`} style={{ ...StyleSheet.absoluteFill, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 13 }}>
          {SPHERE_COLORS.map((c, i) => (
            <Orb key={c} color={c} on={i < lit} still={still} />
          ))}
        </View>
        <View style={{ position: "absolute", right: 16, top: 0, bottom: 0, justifyContent: "center", alignItems: "flex-end" }}>
          <Text allowFontScaling={false} style={[sciFi(loaded, 0.5), { color: "#ffffff", fontSize: 18 }]}>
            {commas(score)}
          </Text>
          <Text allowFontScaling={false} style={[sciFi(loaded, 0.5), { color: GOLD, fontSize: 11, marginTop: 1, opacity: times > 1 ? 1 : 0 }]}>{`×${times} STREAK`}</Text>
        </View>
      </View>
      <View pointerEvents="none" style={{ position: "absolute", left: l.left + 12, width: wide, top: l.route - 3, height: 7, borderRadius: 4, overflow: "hidden", backgroundColor: withAlpha("#ffffff", 0.12) }}>
        <Animated.View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: wide, borderRadius: 4, backgroundColor: late ? LIE : N.hue.sky, transform: [{ translateX: from01(clock, -wide, 0) }] }} />
      </View>
      <View pointerEvents="none" style={{ position: "absolute", left: l.cx - ooWidth(eye) / 2, top: l.route + (l.small ? 16 : 30) + down }}>
        <Oo size={eye} still={still} mood={mood} look={{ x: lean, y: lookDown }} />
      </View>

      {/* (Not once it's over: the words that say so take its place.) */}
      {claim && !ended ? (
        <Card key={claim.id} claim={claim} top={cardTop} height={cardH} l={l} still={still} x={x} lean={lean} />
      ) : null}
      {gone.map((g) => (
        <GoneCard key={g.n} {...g} top={cardTop} height={cardH} l={l} still={still} />
      ))}

      {said ? <SaidLine key={said.n} {...said} l={l} top={btnY - (l.small ? 66 : 82)} still={still} /> : null}

      <View style={{ position: "absolute", left: l.left + 16, width: l.cw - 32, top: btnY, height: btnH, flexDirection: "row", gap: 14 }} pointerEvents="box-none">
        <Side side={-1} onPress={() => reply(-1)} />
        <Side side={1} onPress={() => reply(1)} />
      </View>
      {ended ? (
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: cardTop + cardH / 2 - 40, alignItems: "center" }}>
          <Count2 text={rushOver(run) ? "3 MISSES" : "TIME"} still={still} />
        </View>
      ) : null}
    </View>
  );
}

const lookDown = new Animated.Value(0.9);

function Count2({ text, still }: { text: string; still: boolean }) {
  const v = useArrive(still, 0, 300, true);
  return (
    <Animated.View style={{ transform: [{ scale: from01(v, 2.6, 1, true) }], opacity: from01(v, 0, 1) }}>
      <BigType text={text} size={54} color={LIE} />
    </Animated.View>
  );
}

function CardFace({ claim, l, lean, color }: { claim: Claim; l: Layout; lean?: Animated.Value; color: string }) {
  const long = claim.say.length;
  const size = (long > 66 ? 23 : long > 44 ? 26 : 29) - (l.small ? 3 : 0);
  return (
    <Pane color={color} lean={lean} pad={l.small ? 18 : 24}>
      <Text allowFontScaling={false} style={{ fontSize: l.small ? 38 : 50, textAlign: "center", marginBottom: l.small ? 6 : 12 }}>
        {claim.emoji}
      </Text>
      <Text maxFontSizeMultiplier={1.15} style={{ color: "#ffffff", fontSize: size, lineHeight: Math.round(size * 1.26), fontWeight: "800", textAlign: "center" }}>
        {claim.say}
      </Text>
    </Pane>
  );
}

/** The claim to answer: it comes out of the distance fast, and follows your finger. */
function Card({ claim, top, height, l, still, x, lean }: { claim: Claim; top: number; height: number; l: Layout; still: boolean; x: Animated.Value; lean: Animated.Value }) {
  const v = useArrive(still, 0, 300);
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top, height, justifyContent: "center", opacity: from01(v, 0, 1), transform: [{ translateX: x }, { rotate: x.interpolate({ inputRange: [-200, 200], outputRange: ["-9deg", "9deg"] }) }, { scale: from01(v, 0.35, 1) }] }}>
      <CardFace claim={claim} l={l} lean={lean} color={N.hue.sky} />
    </Animated.View>
  );
}

/** One just answered, flying off to its side in the color of how it went. */
function GoneCard({ claim, side, ok, x, top, height, l, still }: { claim: Claim; side: -1 | 1; ok: boolean; x: number; top: number; height: number; l: Layout; still: boolean }) {
  const v = useArrive(false, 0, still ? 120 : 380);
  return (
    <>
      <Animated.View
        pointerEvents="none"
        // (It stays, see-through, until the next one goes: VoiceOver has the new card to read.)
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          position: "absolute",
          left: l.left + 24,
          width: l.cw - 48,
          top,
          height,
          justifyContent: "center",
          opacity: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 0.9, 0] }),
          transform: still ? [] : [{ translateX: from01(v, x, side * l.w * 1.05) }, { translateY: from01(v, 0, ok ? -60 : 120) }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: [`${x * 0.045}deg`, `${side * (ok ? 20 : 46)}deg`] }) }],
        }}
      >
        <CardFace claim={claim} l={l} color={ok ? TROO : LIE} />
      </Animated.View>
      <Burst x={side === 1 ? l.w - 30 : 30} y={top + height / 2} reach={120} color={ok ? (side === 1 ? TROO : LIE) : "#94a3b8"} count={ok ? 10 : 6} rings={1} still={still} seed={claim.id.length + (ok ? 1 : 0)} ms={620} />
    </>
  );
}

/** What the last one was, in a line, while the next is already there. */
function SaidLine({ ok, text, l, top, still }: Said & { l: Layout; top: number; still: boolean }) {
  const v = useArrive(still, 0, 220);
  return (
    <Animated.View pointerEvents="none" accessibilityLiveRegion="polite" style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top, height: 52, justifyContent: "center", opacity: v, transform: [{ translateY: from01(v, 10, 0) }] }}>
      <Text maxFontSizeMultiplier={1.15} numberOfLines={2} style={{ color: mix(ok ? TROO : LIE, "#ffffff", 0.45), fontSize: 15.5, lineHeight: 21, fontWeight: "700", textAlign: "center" }}>
        {ok ? "✓ " : "✕ "}
        {text}
      </Text>
    </Animated.View>
  );
}

function Side({ side, onPress }: { side: -1 | 1; onPress(): void }) {
  const loaded = useSciFi();
  const color = side === 1 ? TROO : LIE;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={side === 1 ? "Troo" : "Lie"} style={({ pressed }) => [styles.side, { borderColor: color, backgroundColor: mix("#0b1220", color, pressed ? 0.5 : 0.24), boxShadow: `0px ${pressed ? 1 : 5}px 0px ${mix(color, "#000000", 0.6)}, 0px 0px 16px ${withAlpha(color, 0.4)}`, transform: [{ translateY: pressed ? 4 : 0 }] }]}>
      <Text allowFontScaling={false} style={[sciFi(loaded, 1.4), { color: mix(color, "#ffffff", 0.55), fontSize: 18 }]}>
        {side === 1 ? "TROO ✓" : "✕ LIE"}
      </Text>
    </Pressable>
  );
}

/** Once it's over: the score, what it earned Oo, and the true story of each one that got past you. */
function Over({ l, still, run, best, came, won, onAgain, onLooks, onHome, find }: { l: Layout; still: boolean; run: RushRun; best: number; /** What Oo had on for it, and the looks it earned. */ came: LookId | null; won: LookId[]; onAgain(): void; onLooks(): void; onHome(): void; find(id: string): Story | null }) {
  const loaded = useSciFi();
  const later = useLater();
  const [go, setGo] = useState(still);
  const score = useRolling(go ? run.score : 0, still, 900);
  const record = run.score > best && run.score > 0;
  const latest = won[won.length - 1] ?? null;
  const [on, setOn] = useState(came);
  useEffect(() => {
    later(() => setGo(true), 420);
    later(() => {
      if (latest) setOn(latest);
      if (record || latest) feel.win();
      else feel.grab();
    }, 1300);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const { eye, down } = fitted(l.small ? 48 : 60, Math.max(upOf(came), upOf(latest)), l.small ? 34 : 56);
  const wide = l.cw - 48;
  const missed = run.missed.map(find).filter((s): s is Story => Boolean(s));
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <ScrollView style={StyleSheet.absoluteFill} contentContainerStyle={{ paddingTop: l.hud.y + (l.small ? 40 : 62), paddingBottom: Math.max(l.bottom, 14) + 26, paddingLeft: l.left + 24, width: l.left + 24 + wide }} showsVerticalScrollIndicator={false}>
        <View style={{ alignItems: "center" }}>
          <View style={{ paddingTop: down }}>
            <Oo size={eye} still={still} mood={record && !latest ? "wink" : "wow"} wear={on} />
          </View>
          <Text allowFontScaling={false} accessibilityLabel={`${run.score} points`} style={[sciFi(loaded, 1), { color: "#ffffff", fontSize: l.small ? 50 : 62, lineHeight: l.small ? 62 : 76 }, glowText(N.hue.sky, 20, 0.8, { top: 14 })]}>
            {commas(score)}
          </Text>
          <Text maxFontSizeMultiplier={MAX_TEXT} style={{ color: record ? GOLD : N.text2, fontSize: 16.5, fontWeight: "700" }}>
            {record ? "A new best" : best ? `Best: ${commas(best)}` : ""}
          </Text>
          <Text maxFontSizeMultiplier={MAX_TEXT} style={{ color: N.text, fontSize: 16.5, lineHeight: 23, fontWeight: "600", marginTop: 8, textAlign: "center" }}>
            {run.right} right{run.longest > 2 ? `, ${run.longest} in a row` : ""}
          </Text>
          {record && go ? <Burst x={wide / 2} y={130} reach={wide * 0.6} color={GOLD} count={34} rings={2} still={still} seed={run.score} ms={1600} /> : null}
        </View>
        {won.length ? (
          <View style={{ marginTop: 20 }}>
            <NewLooks looks={won} still={still} delay={1300} onAll={onLooks} />
          </View>
        ) : null}
        <View style={{ flexDirection: "row", gap: 12, marginTop: 24 }}>
          <GlassButton title="DONE" quiet color={N.hue.sky} onPress={onHome} style={{ flex: 1 }} />
          <GlassButton
            title="RUSH AGAIN"
            color={N.hue.sky}
            onPress={() => {
              feel.tap();
              onAgain();
            }}
            style={{ flex: 1.4 }}
          />
        </View>
        {missed.length ? (
          <>
            <Text maxFontSizeMultiplier={1.15} accessibilityRole="header" style={[sciFi(loaded, 1.2), { color: N.text2, fontSize: 12.5, marginTop: 28, marginBottom: 2 }]}>
              WHAT GOT PAST YOU
            </Text>
            {missed.map((s) => (
              <StoryRow key={s.id} story={s} ok={false} open={missed.length === 1} />
            ))}
          </>
        ) : null}
      </ScrollView>
      <Close l={l} label="Back to the start" onPress={onHome} />
    </View>
  );
}

const styles = StyleSheet.create({
  side: { flex: 1, borderWidth: 1.6, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});
