import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { mix, withAlpha } from "../../lib/glass";
import { bent, mended } from "../../lib/troolies/fib";
import { SCORE, talePoints, type Outcome } from "../../lib/troolies/game";
import { saidIn } from "../../lib/troolies/layout";
import { nextOf } from "../../lib/troolies/lines";
import { commas } from "../../lib/troolies/share";
import { currentProgress } from "../../lib/troolies/store";
import { fitted } from "../../lib/troolies/looks";
import { CALLED, HEARD, LIES, LINE, WOLVES, listened, pointOf, taleSize, taleSpots, wentHow, type Listened } from "../../lib/troolies/tale";
import type { Tale } from "../../lib/troolies/types";
import { Burst } from "./Burst";
import { Campfire } from "./Campfire";
import { feel } from "./feel";
import { GlassButton, Pane } from "./Glass";
import { useMoveOn } from "./hand";
import { Head } from "./Head";
import { GOLD, KIND_COLOR, LIE, LOST, MAX_TEXT, N, OO, TROO, glassOf, useGrown } from "./look";
import { bounce, from01, glide, useArrive, useLater } from "./motion";
import { Oo, ooWidth, upOf, useWorn, type OoMood } from "./Oo";
import { Poke } from "./Poke";
import { Mended, Reveal, TruthMark } from "./Reveal";
import { seedOfId, type RoundProps } from "./round";

/** How Oo tells it: a word at a time, with a breath at a comma and a longer one at the end of a sentence; and how long the line takes to come up first (ms). */
const PACE = { up: 360, word: 66, comma: 130, stop: 300 };
/** How long its answer to a call stays, at the least and for each letter of it; a touch goes on sooner, though not one meant for the button that was there (ms). */
const REPLY = { least: 1500, letter: 42, touch: 420 };
/** At the end, line by line: a true one, a lie that got by, and the lie before it turns into the truth; and one that didn't need telling anymore, with both lies out, which has yet to be read (ms). */
const ROLL = { first: 320, so: 260, lie: 1150, burns: 560, rest: 1500 };
/** How long it's all still up then, before the card: a touch goes on sooner (ms). */
const SHOWN = { won: 1900, lost: 2300, touch: 500 };
/** The buttons wake up this long after the last word, and after a touch that hurried it on, or when it was all there at once (ms): a second tap of the same finger isn't an answer. */
const DEAF = 240;
const HURRIED = 500;
/** The first few tales somebody hears start with what a call is worth. */
const NEWS = 3;
/** The letters, the largest that fit (points). */
const SIZES = [19.5, 19, 18.5, 18, 17.5, 17, 16.5, 16, 15.5, 15, 14.5, 14, 13.5, 13, 12.5, 12];

const COLOR = KIND_COLOR.tale;

/** How a line stands: being told, let go on, true after all (at the end), a lie you caught, a true one you doubted, or a lie that got by. */
type Stand = "now" | "heard" | "so" | "caught" | "wolf" | "by";

/**
 * Tall Tale: a fire out in space with Oo behind it, telling a Big One you've met before, a line at a
 * time, each on a glass screen that comes up out of the flames. It slips in a lie, or two, or none. Let
 * a line go on, or call it: caught, the lie burns up, pays at once, and Oo owns up to it. Doubt a true one
 * and it has something to say about that, too; twice, and it won't tell you the rest. What got by you only
 * comes out at the end, line by line; and with both lies out there's nothing left to ask, so the rest of it
 * just comes.
 */
export function TaleRound({ story, l, still, last, locked, onLock, gone, onAnswer, onShake, onDone }: RoundProps<Tale>) {
  const later = useLater();
  const moveOn = useMoveOn();
  const [kept, setKept] = useState<readonly number[]>(locked);
  // (Two taps can come faster than the screen is drawn: this is what they go by.)
  const now = useRef(kept);
  const how = listened(story, kept);
  /** Oo's answer to a call, while it's up: the next line waits for it. */
  const [reply, setReply] = useState<{ i: number; lie: boolean } | null>(null);
  const replying = useRef<number | null>(null);
  const repliedAt = useRef(0);
  /** Which line has been told to its last word, and which one Oo was hurried on with (0 is how it opens). */
  const [told, setTold] = useState(-1);
  const [hurried, setHurried] = useState(-1);
  /** How many of the lines have had their truth told, at the end. */
  const [rolled, setRolled] = useState(0);
  const [done, setDone] = useState<{ ok: boolean; out: Outcome } | null>(null);
  const [card, setCard] = useState(false);
  const hitAt = useRef(0);
  const flare = useRef(new Animated.Value(0)).current;
  const [news] = useState(() => Object.values(currentProgress().met).filter((m) => m.tale).length < NEWS);
  const [lines] = useState(() => ({ heckled: nextOf("heckled"), trueStory: nextOf("trueStory"), spun: nextOf("spun"), wolf: nextOf("wolf"), heckledOo: nextOf("heckledOo"), trueStoryOo: nextOf("trueStoryOo"), spunOo: nextOf("spunOo"), wolfOo: nextOf("wolfOo") }));

  const spots = useMemo(() => taleSpots(l), [l]);
  const grown = useGrown(MAX_TEXT);
  const size = useMemo(() => taleSize(story, spots, l.small, grown > 1 ? [...SIZES.slice(0, 8).map((s) => s * grown), ...SIZES] : SIZES), [story, spots, l.small, grown]);
  const box = l.small ? LINE.small : LINE.large;
  const { eye, down } = fitted(spots.oo.size, upOf(useWorn()), l.small ? 6 : 12);

  /** The fire leaps up, or ducks, and settles again. */
  const stir = (to: number, ms = 170) => {
    if (!still) Animated.sequence([glide(flare, to, ms), bounce(flare, 0, 4, 40)]).start();
  };
  const announce = (text: string) => {
    if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
  };

  /** Where what it pays comes up from: the fire, under Oo's eyes. */
  const spark = { x: l.cx, y: spots.fire.y - (l.small ? 0 : 10) };
  const finish = () => {
    if (gone()) return;
    const end = listened(story, now.current);
    const out = onAnswer(end.ok, end.ok ? talePoints(story.bent.length, end.wolf.length) : 0, spark, end.by.length + end.wolf.length);
    setDone({ ok: end.ok, out });
    hitAt.current = Date.now();
    if (end.ok) {
      feel.burst();
      later(() => feel.right(out.times), 160);
      if (!still) glide(flare, 1, 260).start();
    } else {
      onShake();
      if (!still) glide(flare, -1, 500).start();
    }
    moveOn(() => setCard(true), end.ok ? SHOWN.won : SHOWN.lost);
  };
  /** It's told: each line that was let go on turns out to be so, or not, one after another; and then come those there was nothing left to ask about. */
  const roll = () => {
    const end = listened(story, now.current);
    let ms = ROLL.first;
    for (let i = 0; i < (end.ok ? story.lines.length : end.answered); i++) {
      if (end.caught.includes(i) || end.wolf.includes(i)) continue;
      const lie = end.by.includes(i);
      const rest = i >= end.answered;
      later(() => {
        setRolled(i + 1);
        if (rest) announce(mended(story.lines[i]!.parts));
        if (!lie) return feel.tick();
        feel.wrong();
        stir(1, 120);
        announce(`That was a lie. ${mended(story.lines[i]!.parts)}`);
      }, ms);
      ms += lie ? ROLL.lie : rest ? ROLL.rest : ROLL.so;
    }
    later(finish, ms + 60);
  };
  /** Oo goes on with it: the next line, or how it all turned out. */
  const goOn = (i: number) => {
    if (replying.current !== i) return;
    replying.current = null;
    setReply(null);
    if (listened(story, now.current).over) roll();
  };
  const answer = (n: typeof HEARD | typeof CALLED) => {
    const before = listened(story, now.current);
    if (before.over || replying.current !== null || told !== now.current.length) return;
    now.current = [...now.current, n];
    setKept(now.current);
    const after = listened(story, now.current);
    // (A lie pays as it burns, whatever gets by you later.)
    const won = onLock(n, after.caught.length > before.caught.length ? { worth: SCORE.taleLie, at: { ...spark, after: 240 } } : undefined);
    if (n === HEARD) {
      feel.tick();
      if (after.over) roll();
      return;
    }
    const i = after.answered - 1;
    const lie = story.bent.includes(i);
    const says = story.lines[i]!.says;
    replying.current = i;
    repliedAt.current = Date.now();
    setReply({ i, lie });
    announce(`${lie ? `That was a lie. ${commas(won)} points.` : "That one’s so."} ${says}`);
    if (lie) {
      feel.beam();
      stir(1);
      later(() => feel.right(after.caught.length), 220);
    } else {
      feel.wrong();
      stir(-1);
    }
    later(() => goOn(i), REPLY.least + REPLY.letter * says.length);
  };
  // Left while it was all coming out, and back again: it comes out now.
  useEffect(() => {
    if (how.over) roll();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (card && done) {
    const point = story.lines[pointOf(story, how)]!;
    const lied = point.parts.some((p) => p.fib !== undefined);
    const pool = done.ok ? (story.bent.length ? (["heckled", "heckledOo"] as const) : (["trueStory", "trueStoryOo"] as const)) : how.wolf.length >= WOLVES ? (["wolf", "wolfOo"] as const) : (["spun", "spunOo"] as const);
    return (
      <Reveal
        l={l}
        still={still}
        story={story}
        send={story.of}
        stamp={done.ok && how.wolf.length && lines[pool[0]] === "GOOD FAITH" ? "ALL TRUE" : lines[pool[0]]}
        ok={done.ok}
        word={wentHow(story, how)}
        points={done.out.points}
        about={lied ? { text: bent(point.parts), parts: point.parts } : { text: mended(point.parts), troo: true }}
        oo={lines[pool[1]]}
        more={{
          title: story.bent.length ? `The tale, minus the ${story.bent.length > 1 ? "lies" : "lie"}` : "The whole true tale",
          body: (words) => (
            <View style={{ gap: 7 }}>
              {[{ parts: [{ text: story.opens }] }, ...story.lines].map(({ parts }, i) => (
                <Text key={i} maxFontSizeMultiplier={MAX_TEXT} accessibilityLabel={mended(parts)} style={{ color: "#ffffff", fontSize: words, lineHeight: words * 1.34, fontWeight: "500" }}>
                  <Mended parts={parts} color={GOLD} />
                </Text>
              ))}
            </View>
          ),
        }}
        next={last ? "LAND" : "FLY ON"}
        onNext={onDone}
      />
    );
  }

  const telling = !reply && !how.over;
  const open = !how.begun;
  const asking = telling && told === kept.length;
  const stand = (i: number): Stand => (how.caught.includes(i) ? "caught" : how.wolf.includes(i) ? "wolf" : i < rolled ? (how.by.includes(i) ? "by" : "so") : i >= how.answered ? "now" : "heard");
  /** How many of its lines are up: those you've answered, the one being told, and at the end the ones that just come. */
  const up = Math.max(how.answered + (telling && !open ? 1 : 0), rolled);
  const said = (n: number) => () => later(() => setTold(n), still || hurried === n ? HURRIED : DEAF);
  const mood: OoMood = done ? (done.ok ? (story.bent.length ? "oops" : "wink") : how.wolf.length >= WOLVES ? "oops" : "wink") : reply ? (reply.lie ? "oops" : "wow") : "calm";
  const head = done
    ? done.ok
      ? story.bent.length
        ? { text: "NOTHING GOT BY YOU", under: story.bent.length > 1 ? "Two lies, and you caught both." : "One lie, and you caught it.", color: GOLD }
        : { text: "EVERY WORD WAS TRUE", under: how.wolf.length ? "You doubted one. I’ll get over it." : "And you believed me. I’m touched.", color: GOLD }
      : how.wolf.length >= WOLVES
        ? { text: "NO MORE STORY", under: "Two true ones doubted. I quit.", color: LOST }
        : { text: how.by.length > 1 ? "TWO GOT BY YOU" : "ONE GOT BY YOU", under: "And I kept a straight face.", color: LOST }
    : { text: "TALL TALE", under: soFar(how), color: COLOR };
  const row = { position: "absolute", left: spots.left + 2, width: spots.width - 4, top: l.next.y } as const;
  /** What a touch hurries on: the rest of the line at once, past what Oo has to say, or to the card (these two once it can't have been meant for the button that was there). */
  const hurry =
    telling && !asking
      ? () => setHurried(kept.length)
      : reply
        ? () => (Date.now() - repliedAt.current > REPLY.touch ? goOn(reply.i) : undefined)
        : done
          ? () => (Date.now() - hitAt.current > SHOWN.touch ? setCard(true) : undefined)
          : null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View pointerEvents="none" style={[styles.shine, { left: l.cx - l.cw * 0.75, top: spots.fire.y - l.cw * 0.95, width: l.cw * 1.5, height: l.cw * 1.5 }]} />
      <View pointerEvents="box-none" style={{ position: "absolute", left: l.cx - ooWidth(eye) / 2, top: spots.oo.top + down }}>
        <Poke still={still} size={eye}>
          {(poked) => <Oo size={eye} still={still} mood={done || reply ? mood : (poked ?? mood)} />}
        </Poke>
      </View>
      <Campfire {...spots.fire} rise={spots.fire.y - spots.top} flare={flare} still={still} seed={seedOfId(story.id)} />

      <Head key={`${head.text}${head.under}`} {...head} still={still} small={l.small} style={{ left: spots.left, width: spots.width, top: spots.head.top, height: spots.head.h }} />
      <View pointerEvents="none" style={{ position: "absolute", left: spots.left, width: spots.width, top: spots.top, gap: box.gap }}>
        <View style={{ paddingHorizontal: box.side }}>
          <Words text={story.opens} size={size} still={still} open={open} hurry={hurried === 0} wait={820} onTold={said(0)} dim={!open} />
        </View>
        {open && news ? <Rules small={l.small} side={box.side} /> : null}
        {story.lines.slice(0, up).map((line, i) => (
          <Line key={i} line={line} stand={stand(i)} rises={i >= how.answered} size={size} box={box} small={l.small} still={still} hurry={hurried === i + 1} seed={seedOfId(story.id) + i} onTold={said(i + 1)} onSay={() => announce(bent(line.parts))} />
        ))}
      </View>

      {reply ? (
        <Comeback key={`says${reply.i}`} text={story.lines[reply.i]!.says} still={still} small={l.small} style={{ ...row, height: l.next.h }} />
      ) : how.over ? null : open ? (
        <View style={row}>
          <GlassButton title="I’M LISTENING" color={COLOR} disabled={!asking} onPress={() => answer(HEARD)} />
        </View>
      ) : (
        <View style={[row, styles.row]}>
          <GlassButton title="LIAR!" color={LIE} disabled={!asking} onPress={() => answer(CALLED)} style={{ flex: 1 }} />
          <GlassButton title={how.answered === story.lines.length - 1 ? "I BUY IT" : "GO ON…"} label={how.answered === story.lines.length - 1 ? "I buy it" : "Go on"} color={TROO} disabled={!asking} onPress={() => answer(HEARD)} style={{ flex: 1 }} />
        </View>
      )}

      {/* A touch anywhere hurries it on. (Always there, and out of the way of the buttons when there's nothing to hurry: a thumb that rests on it stays on something.) */}
      <View collapsable={false} pointerEvents={hurry ? "auto" : "none"} style={StyleSheet.absoluteFill}>
        <Pressable accessible={false} onPress={() => hurry?.()} style={StyleSheet.absoluteFill} />
      </View>
    </View>
  );
}

/** What Oo has to say while it's telling it: what it's up to, and what's left of its patience, or of its lies. */
function soFar({ begun, over, caught, wolf }: Listened): string {
  if (!begun) return "You’ve heard this one. Stop me if I lie.";
  if (caught.length === LIES) return "That’s both. The rest is so.";
  if (wolf.length >= WOLVES) return "That’s two. I’m done here.";
  if (over) return "And that’s how it went. Or is it?";
  return wolf.length ? "Doubt a true one again, and I quit." : caught.length ? "That’s one. There might be another." : "One lie, two, or none. Stop me.";
}

/** What a call is worth, where the first line will be: for somebody who hasn't heard many of these. */
function Rules({ small, side }: { small: boolean; side: number }) {
  const size = small ? 13.5 : 15;
  const row = { color: N.text2, fontSize: size, lineHeight: size * 1.36, fontWeight: "600" } as const;
  return (
    <View style={{ paddingHorizontal: side, paddingTop: small ? 6 : 12, gap: 4 }}>
      <Text maxFontSizeMultiplier={1.15} style={row}>
        <Text style={{ color: GOLD, fontWeight: "800" }}>Catch a lie</Text>, and it pays on the spot.
      </Text>
      <Text maxFontSizeMultiplier={1.15} style={row}>
        <Text style={{ color: LOST, fontWeight: "800" }}>Doubt the truth</Text> twice, and I’m done talking.
      </Text>
    </View>
  );
}

/**
 * What Oo tells, a word at a time, as somebody tells a story by a fire. Its room is there from the start,
 * the words still to come drawn see-through, so nothing moves. Told already, or with Reduce Motion, or
 * hurried on, it's all there.
 */
function Words({ text, size, still, open, hurry, wait, onTold, dim = false }: { text: string; size: number; still: boolean; open: boolean; hurry: boolean; wait: number; onTold(): void; dim?: boolean }) {
  const words = useMemo(() => text.split(" "), [text]);
  const [n, setN] = useState(open && !still ? 0 : words.length);
  const done = useRef(onTold);
  done.current = onTold;
  useEffect(() => {
    if (!open) return;
    if (still || hurry) {
      setN(words.length);
      done.current();
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const say = (k: number) => {
      setN(k);
      if (k === words.length) return done.current();
      const word = words[k - 1]!;
      timer = setTimeout(() => say(k + 1), PACE.word + (/[.!?:…][”’]?$/.test(word) ? PACE.stop : /[,;]$/.test(word) ? PACE.comma : 0));
    };
    timer = setTimeout(() => say(1), wait);
    return () => clearTimeout(timer);
  }, [open, hurry]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Text allowFontScaling={false} accessibilityLabel={text} style={[styles.words, { fontSize: size, lineHeight: size * LINE.lead, color: dim ? N.text2 : "#ffffff" }]}>
      {words.slice(0, n).join(" ")}
      {n < words.length ? <Text style={styles.unsaid}>{`${n ? " " : ""}${words.slice(n).join(" ")}`}</Text> : null}
    </Text>
  );
}

/** One line of it on its glass, up out of the fire (`rises`): as it's told, and then how it stood up. A lie burns: it's struck through, with a ✕ on its corner, and then the truth is there in its place, and the ✕ is gone: that's not what's a lie. */
function Line({ line, stand, rises, size, box, small, still, hurry, seed, onTold, onSay }: { line: Tale["lines"][number]; stand: Stand; rises: boolean; size: number; box: { side: number; over: number }; small: boolean; still: boolean; hurry: boolean; seed: number; onTold(): void; onSay(): void }) {
  const [first] = useState(stand);
  const [rose] = useState(rises);
  const come = useArrive(still || !rose, 0, 460);
  const lit = useRef(new Animated.Value(stand === "heard" ? 0 : 1)).current;
  const jolt = useRef(new Animated.Value(0)).current;
  const lie = stand === "caught" || stand === "by";
  const [so, setSo] = useState(lie);
  const later = useLater();
  const [room, setRoom] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (stand === "now") onSay();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (stand === first) return;
    glide(lit, stand === "heard" ? 0 : 1, 240).start();
    if (lie) later(() => setSo(true), still ? 0 : ROLL.burns);
    if (stand === "wolf" && !still) Animated.sequence([glide(jolt, 1, 60), bounce(jolt, 0, 3, 240)]).start();
  }, [stand]); // eslint-disable-line react-hooks/exhaustive-deps
  const color = stand === "now" ? COLOR : stand === "caught" ? GOLD : stand === "wolf" || stand === "by" ? LOST : mix(COLOR, "#334155", 0.6);
  const fresh = stand !== first;
  return (
    <Animated.View
      onLayout={({ nativeEvent: { layout } }) => setRoom({ w: layout.width, h: layout.height })}
      style={{ opacity: Animated.multiply(from01(come, 0, 1), from01(lit, 0.66, 1)), transform: [{ translateY: from01(come, 96, 0) }, { translateX: jolt.interpolate({ inputRange: [-1, 1], outputRange: [-9, 9] }) }, { scale: from01(come, 0.72, 1) }] }}
    >
      <Pane color={color} pad={0} radius={small ? 13 : 16} depth={small ? 12 : 17} solid={0.86} strong={stand === "now" || lie} fill={glassOf(color, stand === "now" ? 0.13 : 0.1)}>
        <View style={{ paddingHorizontal: box.side, paddingVertical: box.over }}>
          {lie ? (
            <Text allowFontScaling={false} accessibilityLabel={mended(line.parts)} style={[styles.words, { fontSize: size, lineHeight: size * LINE.lead }]}>
              {line.parts.map((p, i) => (p.fib === undefined ? p.text : <Text key={i} style={so ? { color: mix(color, "#ffffff", 0.2), fontWeight: "900" } : styles.burns}>{so ? p.text : p.fib}</Text>))}
            </Text>
          ) : (
            <Words text={bent(line.parts)} size={size} still={still} open={stand === "now"} hurry={hurry} wait={PACE.up} onTold={onTold} />
          )}
        </View>
      </Pane>
      {stand === "now" || stand === "heard" || (lie && !fresh) ? null : <Mark troo={!lie} gone={so} still={still || (!fresh && !rose)} />}
      {lie && fresh && room.w ? <Burst x={room.w / 2} y={room.h / 2} reach={Math.min(150, room.w * 0.4)} color={stand === "caught" ? GOLD : LOST} count={16} rings={1} still={still} seed={seed} ms={820} /> : null}
    </Animated.View>
  );
}

/** What a line turned out to be, on its corner: until it's been put right (`gone`). */
function Mark({ troo, gone, still }: { troo: boolean; gone: boolean; still: boolean }) {
  const v = useArrive(still, 0, 300, true);
  const off = useRef(new Animated.Value(gone ? 1 : 0)).current;
  useEffect(() => {
    if (gone) glide(off, 1, still ? 1 : 260).start();
  }, [gone, off, still]);
  return (
    <Animated.View accessible={false} style={[styles.mark, { opacity: Animated.multiply(from01(v, 0, 1), from01(off, 1, 0)), transform: [{ scale: from01(v, 2.2, 1, true) }] }]}>
      <TruthMark troo={troo} size={24} />
    </Animated.View>
  );
}

/** What Oo has to say to a call, where the two buttons were. */
function Comeback({ text, still, small, style }: { text: string; still: boolean; small: boolean; style: { position: "absolute"; left: number; width: number; top: number; height: number } }) {
  const v = useArrive(still, still ? 0 : 90, 340, true);
  const said = saidIn(text, style.width - (small ? 28 : 36), style.height - 8, small ? [18, 17.5, 17, 16.5, 16, 15.5, 15, 14.5, 14] : [21, 20.5, 20, 19.5, 19, 18.5, 18, 17.5, 17, 16.5, 16]);
  return (
    <Animated.View pointerEvents="none" style={[style, { opacity: v.interpolate({ inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: "clamp" }), transform: [{ translateY: from01(v, -16, 0) }, { scale: from01(v, 0.82, 1, true) }] }]}>
      <View style={styles.tail} />
      <View style={styles.bubble}>
        <Text allowFontScaling={false} numberOfLines={3} style={{ color: "#ffffff", fontWeight: "700", textAlign: "center", fontSize: said.size, lineHeight: said.size * 1.24 }}>
          {said.text}
        </Text>
      </View>
      <View style={styles.joint} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // The fire's light on the sky behind everything.
  shine: { position: "absolute", backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha("#ff7a2f", 0.2)} 0%, ${withAlpha("#ff7a2f", 0.08)} 36%, ${withAlpha("#ff7a2f", 0)} 68%)` },
  row: { flexDirection: "row", gap: 12 },
  words: { color: "#ffffff", fontWeight: "600" },
  unsaid: { color: "transparent" },
  burns: { color: LIE, fontWeight: "900", textDecorationLine: "line-through" },
  mark: { position: "absolute", right: -5, top: -9 },
  bubble: { flex: 1, justifyContent: "center", borderRadius: 18, borderWidth: 1.5, borderColor: withAlpha(OO, 0.9), backgroundColor: "#0a1826", paddingHorizontal: 13, boxShadow: `0px 0px 16px ${withAlpha(OO, 0.32)}, 0px 3px 8px ${withAlpha("#000000", 0.5)}` },
  tail: { position: "absolute", left: "50%", marginLeft: -8, top: -7, width: 16, height: 16, borderRadius: 3, borderWidth: 1.5, borderColor: withAlpha(OO, 0.9), backgroundColor: "#0a1826", transform: [{ rotate: "45deg" }] },
  // (Over the bubble's own edge, where the tail comes out of it.)
  joint: { position: "absolute", left: "50%", marginLeft: -9.5, top: 1.5, width: 19, height: 5, backgroundColor: "#0a1826" },
});
