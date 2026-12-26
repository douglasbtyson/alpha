import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { lineWidth, linesAt, sizeIn, wordWidth, type Layout } from "../../lib/troolies/layout";
import { fitted } from "../../lib/troolies/looks";
import { quoted } from "../../lib/troolies/quotes";
import { seeded } from "../../lib/stars";
import { Called, OWN_LIE, called, sweep, type Hat, type Item, type Turn } from "../../lib/troolies/table";
import { BigType } from "./BigType";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { GlassButton, Pane } from "./Glass";
import { useMoveOn } from "./hand";
import { Close } from "./Hud";
import { CAPSULE_COLORS, GOLD, LIE, N, NAVY, TROO, girth, sciFi } from "./look";
import { bounce, from01, glide, useArrive, useFloat, useLater } from "./motion";
import { OO_SHAPE, Oo, hangOf, ooWidth, upOf } from "./Oo";
import { HatTile, Pop, useArmed } from "./TableBits";

const say = (what: string) => {
  if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibility(what);
};

/**
 * What only whoever has the phone gets to see: which of the three is the lie, or that there's none, and
 * what Oo dares them to do as they read. In plain colors and no bigger than it needs to be, since the
 * next chair can see a phone turn red. With no script it's three things about themselves, or three
 * others if none of those brings anything to mind, and they tap the one they'll make up.
 */
export function Secret({ l, still, hat, turn, stands, others, onReady, onLeave }: { l: Layout; still: boolean; hat: Hat; turn: Turn; /** How they stand while the points are out of sight, if there's anything to say about it; and against how many. */ stands: "ahead" | "within reach" | null; others: number; /** With the dare they picked, and on the last lap the lie. */ onReady(turn: Turn): void; onLeave(): void }) {
  const loaded = useSciFi();
  const s = l.small;
  const come = useArrive(still, 60, 460);
  const rest = useArrive(still, 260, 460);
  const [dare, setDare] = useState(0);
  // On the last lap: the one that will be made up; 3 for none of them, undefined until it's picked.
  const [pick, setPick] = useState<number | undefined>(undefined);
  const [swapped, setSwapped] = useState(false);
  const items = swapped && turn.spare ? turn.spare : turn.items;
  const armed = useArmed("secret", 900);
  const full = s ? 40 : turn.own ? 54 : 66;
  const { eye, down } = fitted(full, upOf(hat.id), s ? 8 : 20);
  // (The card is short: on a tall phone it all sits lower, nearer the middle.)
  const top = l.hud.y + (s ? 8 : 20) + (turn.own ? 0 : Math.max(0, Math.min(90, (l.next.y - l.hud.y - 520) * 0.5)));
  const under = top + full * (1 + hangOf(hat.id)) + (s ? 8 : 14);
  const lie = turn.lie === null ? null : turn.items[turn.lie]!;
  const go = () => {
    feel.tap();
    if (turn.own) onReady({ ...turn, items, spare: swapped ? turn.items : turn.spare, lie: pick === undefined || pick > 2 ? null : pick });
    else onReady({ ...turn, dares: [turn.dares[dare]!, ...turn.dares.filter((_, i) => i !== dare)] });
  };
  const head = (title: string, size: number) => (
    <Text allowFontScaling={false} style={[sciFi(loaded, 0.9), { color: GOLD, fontSize: size, textAlign: "center" }]}>
      {title}
    </Text>
  );
  const stake = stands === "ahead" ? "You’re in the lead. Don’t let on." : stands ? `Fool ${others === 1 ? "the other one" : "everybody"}, and the lead is yours.` : null;
  const cardTop = under + (s ? 34 : 46);
  const gap = s ? 9 : 12;
  const swapH = turn.own && turn.spare ? (s ? 30 : 36) : 0;
  const listTop = cardTop + (s ? 31 : 34) + (stake ? 21 : 0);
  const room = l.next.y - (s ? 14 : 24) - (turn.own ? listTop : cardTop) - swapH;
  const h = Math.min(s ? 84 : 98, (room - gap * 3) / 3.6);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Close l={l} label="Leave the table" onPress={onLeave} />
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.cx - ooWidth(eye) / 2, top: top + down, opacity: come }}>
        <Oo size={eye} still={still} wear={hat.id} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left + 16, width: l.cw - 32, top: under, alignItems: "center", opacity: come }}>
        {turn.own ? <BigType text="NO SCRIPT" size={s ? 28 : 36} color={GOLD} /> : head("FOR YOUR EYES ONLY", s ? 15 : 17)}
        {turn.own && stake ? (
          <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={[styles.quiet, { marginTop: 4, color: GOLD, fontWeight: "800" }]}>
            {stake}
          </Text>
        ) : null}
        {turn.own ? (
          <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={[styles.quiet, { marginTop: stake ? 1 : 4 }]}>
            Which one will you make up?
          </Text>
        ) : null}
      </Animated.View>

      {turn.own ? (
        <Animated.View style={{ position: "absolute", left: l.left + 18, width: l.cw - 36, top: listTop, gap, opacity: rest }}>
          {[...items, null].map((item, i) => {
            const on = pick === i;
            const color = item ? CAPSULE_COLORS[i]! : N.accent;
            return (
              <Pressable
                key={i}
                onPress={() => {
                  feel.tap();
                  setPick(i);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={item ? `${i + 1}. ${item.text}` : "None of them: it’s all troo"}
                style={({ pressed }) => [styles.choice, { height: item ? h : h * 0.6, borderColor: on ? "#ffffff" : withAlpha(color, 0.65), backgroundColor: withAlpha(mix("#0b1220", color, on ? 0.34 : 0.1), 0.85), opacity: pressed ? 0.75 : 1 }]}
              >
                <Text allowFontScaling={false} style={{ fontSize: item ? 30 : 21, width: 40, textAlign: "center" }}>
                  {item ? item.emoji : "✊"}
                </Text>
                <Text maxFontSizeMultiplier={1.1} numberOfLines={2} adjustsFontSizeToFit style={{ flex: 1, color: "#ffffff", fontSize: item ? (s ? 16.5 : 18) : 15.5, fontWeight: "700" }}>
                  {item ? item.text : "None. It’s all troo."}
                </Text>
                <View style={[styles.dot, { borderColor: on ? "#ffffff" : withAlpha(color, 0.65) }]}>{on ? <View style={styles.dotOn} /> : null}</View>
              </Pressable>
            );
          })}
          {swapH ? (
            <Pressable
              onPress={() => {
                feel.grab();
                setSwapped((x) => !x);
                setPick(undefined);
              }}
              accessibilityRole="button"
              hitSlop={8}
              style={({ pressed }) => ({ alignSelf: "center", height: swapH - gap, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
            >
              <Text maxFontSizeMultiplier={1.1} style={{ color: N.link, fontSize: 15.5, fontWeight: "700" }}>
                Not these
              </Text>
            </Pressable>
          ) : null}
        </Animated.View>
      ) : (
        <Animated.View style={{ position: "absolute", left: l.left + 22, width: l.cw - 44, top: cardTop, opacity: rest, transform: [{ translateY: from01(rest, 18, 0) }] }}>
          <Pane color={N.hue.sky} pad={s ? 16 : 20}>
            <Text allowFontScaling={false} style={[sciFi(loaded, 0.6), { color: "#ffffff", fontSize: Math.min(s ? 18 : 20, (l.cw - 84) / wordWidth("NUMBER 2 IS THE LIE")) }]}>
              {lie ? `NUMBER ${turn.lie! + 1} IS THE LIE` : "THERE’S NO LIE"}
            </Text>
            <Text maxFontSizeMultiplier={1.15} style={{ color: N.text, fontSize: s ? 15.5 : 17, lineHeight: s ? 21 : 23.5, fontWeight: "600", marginTop: s ? 6 : 9 }}>
              {lie ? quoted(lie.text) : "This time all three are troo. Make them doubt one."}
            </Text>
            <View style={styles.rule} />
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text allowFontScaling={false} style={[sciFi(loaded, 0.8), { color: GOLD, fontSize: 12.5 }]}>
                Oo DARES YOU
              </Text>
              <Text allowFontScaling={false} style={[sciFi(loaded, 0.4), { color: GOLD, fontSize: 13 }]}>
                +1
              </Text>
            </View>
            <Text key={dare} maxFontSizeMultiplier={1.15} style={{ color: "#ffffff", fontSize: s ? 18 : 20.5, lineHeight: s ? 24 : 27, fontWeight: "800", marginTop: 5 }}>
              {turn.dares[dare]}
            </Text>
            <Pressable
              onPress={() => {
                feel.grab();
                setDare((d) => (d + 1) % turn.dares.length);
              }}
              accessibilityRole="button"
              hitSlop={12}
              style={({ pressed }) => ({ alignSelf: "flex-start", marginTop: s ? 6 : 9, opacity: pressed ? 0.6 : 1 })}
            >
              <Text maxFontSizeMultiplier={1.15} style={{ color: N.link, fontSize: 15, fontWeight: "700" }}>
                Not that one
              </Text>
            </Pressable>
          </Pane>
        </Animated.View>
      )}
      <Animated.View style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.next.y, opacity: rest }}>
        <GlassButton title={turn.own ? (pick === undefined ? "PICK YOUR LIE" : "I’M READY") : "GOT IT"} disabled={!armed || (turn.own && pick === undefined)} onPress={go} />
      </Animated.View>
    </View>
  );
}

/**
 * How long things take on a turn (ms): before it can go to a vote (nobody has read three lines sooner),
 * each number of the count, Oo's beams from one card to the next and on each, how long they burn into
 * the lie, and how long the ashes are there for all to see.
 */
const TIMES = { read: 3000, count: 760, move: 250, on: 270, burn: 330, shown: 2500 };

/**
 * A turn, with everybody watching: three big numbered cards to read out loud, and to turn around for
 * the others. They vote with their fingers, at three; Oo's beams go along the cards, back, and burn one
 * down to ashes, or there was no lie at all and all three light up green. When there are only two of
 * you, there's nobody to count with: the other one taps the card they don't believe.
 */
export function Telling({ l, still, hats, turn, fist, onShake, onBurned, onDone, onLeave }: { l: Layout; still: boolean; hats: readonly Hat[]; turn: Turn; /** There may be no lie: a fist says so. */ fist: boolean; onShake(): void; /** Everybody knows now; with the card that was tapped, when there are two of you. */ onBurned(pick?: number | null): void; onDone(): void; onLeave(): void }) {
  const later = useLater();
  const moveOn = useMoveOn();
  const [phase, setPhase] = useState<"read" | "ask" | "count" | "vote" | "sweep" | "shown">("read");
  const [peek, setPeek] = useState(false);
  const [count, setCount] = useState(3);
  const [lit, setLit] = useState<number | null>(null);
  const [troo, setTroo] = useState(0);
  const armed = useArmed(phase, phase === "read" ? TIMES.read : phase === "shown" ? 1600 : 800);
  const at = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const { items, lie, own } = turn;
  const hat = hats[turn.liar]!;
  const two = hats.length === 2;

  const s = l.small;
  const full = s ? 38 : 48;
  const ooTop = l.hud.y + (s ? 4 : 10);
  const { eye, down } = fitted(full, upOf(hat.id), ooTop - l.top + (s ? 0 : 6));
  const ooY = ooTop + down;
  const sayTop = ooTop + full * (1 + hangOf(hat.id)) + (s ? 7 : 12);
  const sayH = s ? 54 : 68;
  const first = sayTop + sayH + (s ? 9 : 14);
  const gap = s ? 11 : 15;
  const fistH = fist ? (s ? 38 : 46) : 0;
  const room = l.next.y - (s ? 13 : 22) - first - (fist ? fistH + gap : 0) - 2 * gap;
  const h = Math.min(s ? 124 : 152, room / 3);
  const tops = [0, 1, 2].map((i) => first + Math.min(24, (room - 3 * h) / 2) + i * (h + gap));
  const w = l.cw - 36;
  // (On the narrowest screen the words need the room.)
  const slim = l.cw < 350;
  const number = Math.min(h * 0.58, slim ? 48 : s ? 54 : 66);
  const face = Math.min(h * 0.43, slim ? 36 : s ? 42 : 50);
  // All three in the same lettering: the largest the longest of them has room for.
  const size = useMemo(() => {
    const { left, right } = sides(number, face);
    return Math.min(...items.map((x) => sizeIn(x.text, w - left - right - 6, h - 18, s ? [19, 17.5, 16, 15, 14, 13, 12] : [22, 20, 18.5, 17, 16, 15, 14])));
  }, [items, number, face, w, h, s]);
  const eyes = { x: l.cx - ooWidth(eye) / 2 + eye / 2, y: ooY + eye / 2, apart: eye * OO_SHAPE.apart };
  const path = useMemo(() => sweep(lie), [lie]);

  const vote = () => {
    feel.tap();
    setPeek(false);
    setPhase("ask");
  };
  const countDown = () => {
    setPhase("count");
    feel.tap();
    [2, 1].forEach((n, i) =>
      later(() => {
        setCount(n);
        feel.tick();
      }, TIMES.count * (i + 1)),
    );
    later(() => {
      setPhase("vote");
      feel.gold();
    }, TIMES.count * 3);
  };
  const land = () => {
    const told = () => {
      setPhase("shown");
      say(lie === null ? "No lie at all: all three are troo." : `Number ${lie + 1} was the lie.`);
      if (!own) moveOn(onDone, TIMES.shown);
    };
    if (lie === null) {
      glide(glow, 0, 260).start();
      setLit(null);
      [1, 2, 3].forEach((n) =>
        later(() => {
          setTroo(n);
          feel.right(n);
          if (n === 3) told();
        }, 200 + n * 300),
      );
      return;
    }
    feel.beam();
    later(() => {
      glide(glow, 0, 420).start();
      feel.burst();
      onShake();
      setLit(null);
      setTroo(3);
      told();
    }, still ? 60 : TIMES.burn);
  };
  const burn = (pick?: number | null) => {
    feel.tap();
    setPhase("sweep");
    onBurned(pick);
    if (still) return later(land, 500);
    glide(glow, 1, 160).start();
    const step = TIMES.move + TIMES.on;
    path.forEach((card, i) =>
      later(() => {
        setLit(card);
        feel.tick();
      }, i * step),
    );
    // (One after another in one go: each start on its own would stop the one before it, waiting or not.)
    Animated.sequence(path.slice(1).map((_, i) => glide(at, i + 1, TIMES.move, Easing.inOut(Easing.quad), TIMES.on))).start();
    later(land, (path.length - 1) * step + 180);
  };

  const shown = phase === "shown";
  const big = phase === "ask" ? "WHICH ONE’S THE LIE?" : phase === "count" ? String(count) : phase === "vote" ? "FINGERS UP!" : phase === "sweep" ? "LET’S SEE…" : shown ? (lie === null ? "NO LIE AT ALL!" : `NUMBER ${lie + 1}!`) : null;
  const word =
    phase === "read"
      ? own
        ? "Little details help. Take your time."
        : turn.dares[0]!
      : phase === "ask"
        ? two
          ? fist
            ? `${called(hats[1 - turn.liar]!)} taps it. No lie? The fist!`
            : `${called(hats[1 - turn.liar]!)} taps the one that’s a lie.`
          : fist
            ? "Say: “Fingers on three! No lie? A fist!”"
            : "Say: “Hold up fingers, on three!”"
        : phase === "vote"
          ? "Leave them up. Now turn the phone around!"
          : shown && own
            ? lie === null
              ? "All of it?! They’ll want to hear more."
              : "Now tell them what really happened."
            : "";
  const bigSize = Math.min(phase === "count" ? (s ? 44 : 58) : s ? 26 : 32, big ? (l.cw - 40) / wordWidth(big) : 99);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Close l={l} label="Leave the table" onPress={onLeave} />
      <View pointerEvents="none" style={{ position: "absolute", left: l.cx - ooWidth(eye) / 2, top: ooY }}>
        <Oo size={eye} still={still} wear={hat.id} mood={shown ? (lie === null ? "wink" : "wow") : "calm"} />
      </View>
      <View pointerEvents="none" accessible accessibilityLiveRegion="polite" style={{ position: "absolute", left: l.left + 16, width: l.cw - 32, top: sayTop, height: sayH, alignItems: "center", justifyContent: "center" }}>
        {big ? (
          <Pop key={big} still={still}>
            <BigType text={big} size={bigSize} color={shown ? (lie === null ? TROO : LIE) : GOLD} />
          </Pop>
        ) : (
          <Head text={own ? "SAY ONE THING FOR EACH" : "READ ALL THREE OUT LOUD"} size={s ? 15.5 : 18} width={l.cw - 40} />
        )}
        {word ? (
          <Text allowFontScaling={false} numberOfLines={1} style={[styles.quiet, { marginTop: s ? 2 : 5, fontSize: Math.min(16, (l.cw - 36) / lineWidth(word)), color: peek ? "#ffffff" : phase === "read" && !own ? mix(GOLD, "#ffffff", 0.35) : N.text }]}>
            {peek ? (lie === null ? "Psst: there’s no lie." : `Psst: it’s number ${lie + 1}.`) : word.charAt(0).toUpperCase() + word.slice(1)}
          </Text>
        ) : null}
      </View>

      {items.map((item, i) => (
        <Card
          key={i}
          n={i + 1}
          item={item}
          x={l.left + 18}
          y={tops[i]!}
          w={w}
          h={h}
          number={number}
          face={face}
          size={size}
          still={still}
          small={s}
          lit={lit === i}
          mark={!troo ? null : lie === i ? "lie" : i < troo ? "troo" : null}
          onPress={two && phase === "ask" && armed ? () => burn(i) : undefined}
        />
      ))}
      {fist && phase !== "read" ? (
        <Fist x={l.left + 18} y={tops[2]! + h + gap} w={w} h={fistH} still={still} lit={shown && lie === null} away={shown && lie !== null} onPress={two && phase === "ask" && armed ? () => burn(null) : undefined} />
      ) : null}
      {still || (phase !== "sweep" && !shown) ? null : <Sweep from={eyes} to={path.map((i) => ({ x: l.left + 18 + number * 0.72, y: tops[i]! + h / 2 }))} at={at} glow={glow} />}
      {shown && lie !== null ? (
        <>
          <Burst x={l.left + 18 + number * 0.72} y={tops[lie]! + h / 2} reach={s ? 190 : 230} color={LIE} count={26} rings={3} still={still} seed={lie * 9 + 4} ms={1200} />
          <Ash x={l.left + 18} y={tops[lie]!} w={w} h={h} still={still} seed={lie * 7 + 3} />
        </>
      ) : null}

      <View style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.next.y, flexDirection: "row", gap: 12 }}>
        {phase === "read" ? (
          <>
            {own ? null : (
              <GlassButton
                title="PEEK"
                label="Which one was the lie?"
                quiet
                onPress={() => {
                  feel.grab();
                  setPeek(true);
                  say(lie === null ? "There’s no lie." : `Number ${lie + 1} is the lie.`);
                  later(() => setPeek(false), 2200);
                }}
                style={{ flex: 0.72 }}
              />
            )}
            <GlassButton title="TIME TO VOTE" disabled={!armed} onPress={vote} style={{ flex: 1 }} />
          </>
        ) : null}
        {phase === "ask" && !two ? <GlassButton title="COUNT TO THREE" disabled={!armed} onPress={countDown} style={{ flex: 1 }} /> : null}
        {phase === "vote" ? <GlassButton title="BURN THE LIE" color={N.hue.rose} disabled={!armed} onPress={() => burn()} style={{ flex: 1 }} /> : null}
        {shown && own ? <GlassButton title={two ? "NOW I KNOW" : "WHO GOT FOOLED?"} disabled={!armed} onPress={onDone} style={{ flex: 1 }} /> : null}
      </View>
    </View>
  );
}

function Head({ text, size, width }: { text: string; size: number; width: number }) {
  const loaded = useSciFi();
  return (
    <Text allowFontScaling={false} style={[sciFi(loaded, 0.8), { color: "#ffffff", fontSize: Math.min(size, width / wordWidth(text)), textAlign: "center" }]}>
      {text}
    </Text>
  );
}

/** How much of a card its number takes on the left, and its picture on the right. */
const sides = (number: number, face: number) => ({ left: number * 1.32 + 10, right: face * 1.3 + 12 });

/** One of the three, big enough to be seen across a table: its number and its picture; the words are for whoever's closest. The lie burns away, and what's troo lights up green. */
function Card({ n, item, x, y, w, h, number, face, size, still, small, lit, mark, onPress }: { n: number; item: Item; x: number; y: number; w: number; h: number; /** How large its number, its picture and its words are. */ number: number; face: number; size: number; still: boolean; small: boolean; lit: boolean; mark: "lie" | "troo" | null; onPress?(): void }) {
  const loaded = useSciFi();
  const come = useArrive(still, 100 + n * 100, 600, true);
  const bob = useFloat(still, 2900 + n * 420, n * 500);
  const kick = useRef(new Animated.Value(0)).current;
  const char = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (mark !== "lie") return;
    glide(char, 1, still ? 1 : 1100, Easing.out(Easing.quad)).start();
    if (still) return;
    kick.setValue(1);
    bounce(kick, 0, 3, 260).start();
  }, [mark, still, kick, char]);
  const { left, right } = sides(number, face);
  const color = mark ? (mark === "lie" ? LIE : TROO) : CAPSULE_COLORS[(n - 1) % 3]!;
  const style = useMemo(
    () => ({
      opacity: from01(come, 0, 1),
      transform: [{ translateY: Animated.add(from01(come, 60, 0, true), bob.interpolate({ inputRange: [0, 1], outputRange: [-2.5, 2.5] })) }, { translateX: kick.interpolate({ inputRange: [-1, 1], outputRange: [-13, 13] }) }],
    }),
    [come, bob, kick],
  );
  return (
    <Animated.View style={[{ position: "absolute", left: x, top: y, width: w, height: h }, style]}>
      <Pressable disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? "button" : "text"} accessibilityLabel={`${n}. ${item.text}${mark ? (mark === "lie" ? " The lie." : " Troo.") : ""}`} style={({ pressed }) => [StyleSheet.absoluteFill, { opacity: pressed ? 0.7 : 1 }]}>
        <Pane color={lit ? "#ffffff" : color} pad={0} depth={24} strong={lit || Boolean(mark)} style={StyleSheet.absoluteFill} />
        {mark === "lie" ? <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 20, backgroundColor: "#07060b", opacity: from01(char, 0, 0.78) }]} /> : null}
        <Animated.View pointerEvents="none" style={[styles.row, { opacity: mark === "lie" ? from01(char, 1, 0.07) : 1 }]}>
          <View style={{ width: left, alignItems: "center" }}>
            <BigType text={String(n)} size={number} color={mark === "lie" ? "#94a3b8" : color} silent />
          </View>
          <Text maxFontSizeMultiplier={1.05} numberOfLines={6} adjustsFontSizeToFit minimumFontScale={0.8} style={{ flex: 1, color: "#ffffff", fontWeight: "700", fontSize: size, lineHeight: Math.round(size * 1.31) }}>
            {item.text}
          </Text>
          <View style={{ width: right, alignItems: "center" }}>
            <Text allowFontScaling={false} style={[{ fontSize: face, lineHeight: face * 1.25, textAlign: "center" }, girth(item)]}>
              {item.emoji}
            </Text>
          </View>
        </Animated.View>
      </Pressable>
      {mark === "lie" ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", transform: [{ rotate: "-5deg" }] }]}>
          <Pop still={still}>
            <BigType text="THE LIE" size={Math.min(h * 0.4, small ? 38 : 48)} color={LIE} silent />
          </Pop>
        </View>
      ) : null}
      {mark === "troo" ? (
        <View pointerEvents="none" style={[styles.tag, { top: small ? -8 : -14, backgroundColor: mix("#0b1220", TROO, 0.18), borderColor: TROO }]}>
          <Text allowFontScaling={false} style={[sciFi(loaded, 1), { color: mix(TROO, "#ffffff", 0.3), fontSize: 14 }]}>
            <Text style={styles.check}>✓</Text> TROO
          </Text>
        </View>
      ) : null}
    </Animated.View>
  );
}

/** The fourth answer: there's no lie at all, and that's a fist. */
function Fist({ x, y, w, h, still, lit, away, onPress }: { x: number; y: number; w: number; h: number; still: boolean; lit: boolean; /** It wasn't that. */ away: boolean; onPress?(): void }) {
  const loaded = useSciFi();
  const come = useArrive(still, 60, 420);
  const color = lit ? TROO : N.accent;
  return (
    <Animated.View style={{ position: "absolute", left: x + w * 0.17, top: y, width: w * 0.66, height: h, opacity: from01(come, 0, away ? 0.35 : 1), transform: [{ translateY: from01(come, 16, 0) }] }}>
      <Pressable disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? "button" : "text"} accessibilityLabel="A fist: no lie at all" style={({ pressed }) => [StyleSheet.absoluteFill, { opacity: pressed ? 0.7 : 1 }]}>
        <Pane color={color} pad={0} depth={16} radius={h / 2.4} strong={lit} style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={[styles.row, { justifyContent: "center", gap: 10 }]}>
          <Text allowFontScaling={false} style={{ fontSize: h * 0.56, lineHeight: h * 0.74 }}>
            ✊
          </Text>
          <Text allowFontScaling={false} style={[sciFi(loaded, 1), { color: mix(color, "#ffffff", 0.6), fontSize: Math.min(17, h * 0.38) }]}>
            NO LIE
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

/** Oo's beams, going from one card to the next: `at` is how far along `to` they are. Each turns about its eye and grows as far as it has to reach. */
function Sweep({ from, to, at, glow }: { from: { x: number; y: number; apart: number }; to: readonly { x: number; y: number }[]; at: Animated.Value; glow: Animated.Value }) {
  const beam = (x: number, key: string) => {
    const way = to.map((p) => ({ a: Math.atan2(p.y - from.y, p.x - x), long: Math.hypot(p.x - x, p.y - from.y) }));
    const most = Math.max(...way.map((p) => p.long));
    const inputRange = to.map((_, i) => i);
    return (
      <Animated.View key={key} style={{ position: "absolute", left: x, top: from.y, width: 0, height: 0, transform: [{ rotate: at.interpolate({ inputRange, outputRange: way.map((p) => `${p.a}rad`) }) }] }}>
        <Animated.View style={{ position: "absolute", left: 0, top: -7, width: most, height: 14, transform: [{ translateX: at.interpolate({ inputRange, outputRange: way.map((p) => (p.long - most) / 2) }) }, { scaleX: at.interpolate({ inputRange, outputRange: way.map((p) => p.long / most) }) }] }}>
          <View style={{ position: "absolute", left: 0, right: 0, top: 3.5, height: 7, borderRadius: 3.5, backgroundColor: withAlpha(N.accent, 0.55), boxShadow: `0px 0px 16px ${withAlpha(N.accent, 0.95)}` }} />
          <View style={{ position: "absolute", left: 0, right: 0, top: 5.6, height: 2.8, borderRadius: 1.4, backgroundColor: mix(N.accent, "#ffffff", 0.8) }} />
        </Animated.View>
      </Animated.View>
    );
  };
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: glow }]}>
      {beam(from.x, "l")}
      {beam(from.x + from.apart, "r")}
    </Animated.View>
  );
}

/** What's left of the lie, going up: embers first, then gray flakes, each on its own way. */
function Ash({ x, y, w, h, still, seed }: { x: number; y: number; w: number; h: number; still: boolean; seed: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => glide(t, 1, 2100, Easing.out(Easing.quad)).start(), [t]);
  const flakes = useMemo(() => {
    const r = seeded(seed);
    return Array.from({ length: still ? 0 : 24 }, (_, i) => ({ x: ((i + r()) / 24) * w, y: r() * h, up: 60 + r() * 130, side: (r() - 0.5) * 70, size: 3 + r() * 5, from: r() * 0.4, hot: i % 5 < 3 }));
  }, [seed, still, w, h]);
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: x, top: y, width: w, height: h }}>
      {flakes.map((f, i) => (
        <Animated.View
          key={i}
          style={{
            position: "absolute",
            left: f.x,
            top: f.y,
            width: f.size,
            height: f.size * 1.3,
            borderRadius: 1.5,
            backgroundColor: f.hot ? "#fdba74" : "#94a3b8",
            opacity: t.interpolate({ inputRange: [0, f.from + 0.02, f.from + 0.25, 1], outputRange: [0, 0, f.hot ? 1 : 0.7, 0] }),
            transform: [{ translateY: from01(t, 0, -f.up) }, { translateX: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, f.side, f.side * 0.4] }) }, { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${Math.round(f.side * 5)}deg`] }) }],
          }}
        />
      ))}
    </View>
  );
}

/**
 * The turn's score, with the fingers still in the air: whoever didn't go for the right one is tapped,
 * or it's nobody or everybody. Whoever wasn't fooled has their point on their hat; tap them, and it goes
 * to the one who fooled them. And Oo's dare comes out: did they really do it? That's a point too, if the
 * table saw it.
 */
export function Tally({ l, still, hats, turn, each, was, dared, pick, onTold, onLeave }: { l: Layout; still: boolean; hats: readonly Hat[]; turn: Turn; /** What each one fooled is worth, and each who wasn't. */ each: number; /** Who fell for it and whether the dare was done, when it's put right again. */ was?: readonly number[]; dared?: boolean; /** The card that was tapped, when there are two of you. */ pick?: number | null; onTold(fell: number[], dared: boolean): void; onLeave(): void }) {
  const loaded = useSciFi();
  const s = l.small;
  const others = hats.map((_, i) => i).filter((i) => i !== turn.liar);
  const two = others.length === 1;
  const [fell, setFell] = useState<readonly number[]>(() => was ?? (two && pick !== undefined && pick !== turn.lie ? others : []));
  const [did, setDid] = useState(Boolean(dared));
  const armed = useArmed("tally", 900);
  const rest = useArrive(still, 120, 420);
  const hat = hats[turn.liar]!;
  const lie = turn.lie;
  const title = lie === null ? "NO LIE AT ALL" : `${lie + 1} WAS THE LIE`;
  const top = l.hud.y + (s ? 52 : 66);
  const size = Math.min(s ? 29 : 37, (l.cw - 44) / wordWidth(title));
  const mine = did && lie !== null && turn.dares[0] === OWN_LIE;
  const line = lie === null ? "All three are troo." : mine ? `${Called(hat)} made that one up!` : turn.items[lie]!.text;
  const lineSize = sizeIn(line, l.cw - 60, 46, [16, 15, 14]);
  const lineH = Math.round(lineSize * 1.31);
  const askY = top + size * 1.3 + Math.max(s ? 50 : 62, linesAt(line, l.cw - 60, lineSize) * lineH + (s ? 12 : 16));
  const tiles = askY + (s ? 47 : 53);
  const gap = 9;
  const across = others.length < 5 ? others.length : others.length < 7 ? 3 : 4;
  const rows = Math.ceil(others.length / across);
  const tileW = Math.min(s ? 92 : 112, (l.cw - 32 - gap * (across - 1)) / across);
  const dareH = turn.dares.length ? (s ? 62 : 72) : 0;
  const tileH = Math.min(s ? 82 : 112, (l.next.y - (s ? 12 : 26) - dareH - (dareH ? (s ? 12 : 22) : 0) - tiles - (rows - 1) * gap) / rows);
  const tilesH = rows * tileH + (rows - 1) * gap;
  // With two of you there's room for both: whoever has the point, and whoever hasn't.
  const pair = Math.min(s ? 46 : 62, (l.cw - 90) / 2 / 1.76);
  const pairY = askY + (s ? 104 : 142) + pair * 0.8;
  const dareY = Math.min(l.next.y - (s ? 12 : 26) - dareH, (two ? (s ? tiles + 97 : pairY + pair * 1.3) : tiles + tilesH) + (s ? 14 : 30));
  const go = (who: readonly number[]) => {
    if (who.length) feel.right(Math.min(5, who.length));
    else feel.wrong();
    onTold([...who], did);
  };
  const got = fell.length > 0;
  /** What's stamped when there are just two of you. */
  const stamp = got ? "FOOLED YOU" : "NOT FOOLED";
  const dared1 = `Oo DARED ${called(hat).toUpperCase()}`;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Close l={l} label="Leave the table" onPress={onLeave} />
      <View pointerEvents="none" style={{ position: "absolute", left: l.left + 22, width: l.cw - 44, top, alignItems: "center" }}>
        <BigType text={title} size={size} color={lie === null ? TROO : LIE} />
        <Text maxFontSizeMultiplier={1.05} numberOfLines={3} style={[styles.quiet, { fontSize: lineSize, lineHeight: lineH, marginTop: s ? 5 : 9, paddingHorizontal: 8 }]}>
          {line}
        </Text>
      </View>
      {two ? (
        <Animated.View pointerEvents="none" style={{ position: "absolute", left: l.left + 20, width: l.cw - 40, top: askY + (s ? 0 : 10), alignItems: "center", opacity: rest }}>
          <Pop still={still}>
            <BigType text={stamp} size={Math.min(s ? 36 : 46, (l.cw - 52) / wordWidth(stamp))} color={got ? GOLD : N.hue.violet} />
          </Pop>
          <Text maxFontSizeMultiplier={1.1} style={[styles.quiet, { marginTop: 10, color: N.text }]}>
            {got ? `${Called(hat)} got ${called(hats[others[0]!]!)}. ` : `${Called(hats[others[0]!]!)} saw right through ${called(hat)}. `}
            <Text style={{ color: GOLD, fontWeight: "900" }}>+{each}</Text>
          </Text>
          {pairY + pair * 1.3 < (dareH ? dareY : l.next.y) - 16 ? (
            <View style={{ flexDirection: "row", gap: 34, marginTop: pairY - askY - 88 }}>
              {[turn.liar, others[0]!].map((p) => {
                const won = (p === turn.liar) === got;
                return (
                  <View key={p} style={{ opacity: won ? 1 : 0.62 }}>
                    <Oo size={pair} still={still} wear={hats[p]!.id} mood={won ? "wink" : "dizzy"} />
                  </View>
                );
              })}
            </View>
          ) : null}
        </Animated.View>
      ) : (
        <>
          <Text allowFontScaling={false} style={[sciFi(loaded, 0.8), { position: "absolute", left: l.left, width: l.cw, top: askY, color: GOLD, fontSize: s ? 14.5 : 16, textAlign: "center" }]}>
            WHO GOT FOOLED?
          </Text>
          <Text allowFontScaling={false} numberOfLines={1} style={[styles.quiet, { position: "absolute", left: l.left, width: l.cw, top: askY + (s ? 19 : 23), fontSize: s ? 13.5 : 14.5, lineHeight: 19, color: got ? "#ffffff" : N.text2 }]}>
            {got ? `+${fell.length * each} for ${called(hat)}` : lie === null ? "Everybody who didn’t make a fist." : `Everybody who didn’t say ${lie + 1}.`}
          </Text>
          <View style={{ position: "absolute", left: l.cx - (across * (tileW + gap)) / 2, width: across * (tileW + gap), top: tiles, flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap }}>
            {others.map((p, i) => {
              const on = fell.includes(p);
              return (
                <HatTile
                  key={hats[p]!.id}
                  hat={hats[p]!}
                  w={tileW}
                  h={tileH}
                  i={i - 4}
                  still={still}
                  color={on ? N.hue.violet : null}
                  // (Not before anybody's been tapped: under "who got fooled?", a badge on everybody looked like the answer.)
                  badge={got && !on ? `+${each}` : undefined}
                  mood={on ? "dizzy" : undefined}
                  label={`${Called(hats[p]!)}${on ? ", fooled" : ""}`}
                  onPress={() => {
                    feel.tap();
                    setFell((f) => (on ? f.filter((x) => x !== p) : [...f, p]));
                  }}
                />
              );
            })}
          </View>
        </>
      )}
      {dareH ? (
        <Animated.View style={{ position: "absolute", left: l.left + 18, width: l.cw - 36, top: dareY, height: dareH, opacity: rest }}>
          <Pressable
            onPress={() => {
              feel.tap();
              setDid((d) => !d);
            }}
            accessibilityRole="switch"
            accessibilityState={{ checked: did }}
            accessibilityLabel={`Oo dared ${called(hat)}: ${turn.dares[0]} Did they do it?`}
            style={({ pressed }) => [styles.dare, { borderColor: withAlpha(GOLD, did ? 1 : 0.5), backgroundColor: withAlpha(NAVY, did ? 0.96 : 0.85), opacity: pressed ? 0.8 : 1 }]}
          >
            <View style={{ flex: 1 }}>
              <Text allowFontScaling={false} style={[sciFi(loaded, 0.6), { color: GOLD, fontSize: Math.min(s ? 10.5 : 11.5, (l.cw - 188) / (wordWidth(dared1) + 1)) }]} numberOfLines={1}>
                {dared1}
              </Text>
              <Text maxFontSizeMultiplier={1.05} numberOfLines={2} adjustsFontSizeToFit style={{ color: "#ffffff", fontSize: s ? 14.5 : 16, lineHeight: s ? 18 : 20, fontWeight: "700", marginTop: 3 }}>
                {turn.dares[0]}
              </Text>
            </View>
            <View style={[styles.did, did ? { backgroundColor: GOLD, borderColor: GOLD } : { borderColor: withAlpha(GOLD, 0.8) }]}>
              <Text allowFontScaling={false} style={[sciFi(loaded, 0.4), { color: did ? "#1a1405" : GOLD, fontSize: 12.5 }]}>
                {did ? "WE SAW IT +1" : "WE SAW IT?"}
              </Text>
            </View>
          </Pressable>
        </Animated.View>
      ) : null}
      <View style={{ position: "absolute", left: l.left + 24, width: l.cw - 48, top: l.next.y, flexDirection: "row", gap: 12 }}>
        {two ? (
          <GlassButton title={turn.own ? "NEXT" : "SO WHAT’S TRUE?"} disabled={!armed} onPress={() => go(fell)} style={{ flex: 1 }} />
        ) : got ? (
          <GlassButton title={fell.length === others.length ? "ALL OF THEM" : fell.length === 1 ? "JUST THAT ONE" : `THOSE ${fell.length}`} disabled={!armed} onPress={() => go(fell)} style={{ flex: 1 }} />
        ) : (
          <>
            <GlassButton title="NOBODY" quiet disabled={!armed} onPress={() => go([])} style={{ flex: 1 }} />
            <GlassButton title="EVERYBODY" disabled={!armed} onPress={() => go(others)} style={{ flex: 1 }} />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  quiet: { color: N.text2, fontSize: 15.5, lineHeight: 21, fontWeight: "600", textAlign: "center" },
  row: { ...StyleSheet.absoluteFill, flexDirection: "row", alignItems: "center" },
  // (In the iPhone's own letters, as heavy as on the portals: the game's have no such mark.)
  check: { fontFamily: "System", fontWeight: "900" },
  tag: { position: "absolute", right: 14, borderWidth: 1.4, borderRadius: 9, paddingHorizontal: 11, paddingVertical: 3 },
  rule: { height: 1, backgroundColor: withAlpha(N.hue.sky, 0.35), marginVertical: 14 },
  choice: { borderWidth: 1.4, borderRadius: 16, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12 },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  dotOn: { width: 12, height: 12, borderRadius: 6, backgroundColor: "#ffffff" },
  dare: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1.4, borderRadius: 16, paddingHorizontal: 13 },
  did: { borderWidth: 1.4, borderRadius: 11, paddingHorizontal: 11, paddingVertical: 7 },
});
