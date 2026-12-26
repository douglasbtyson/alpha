import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { seeded } from "../../lib/stars";
import { AT, FISH, aloud, bitsOf, fishyOnes, haulOf, isFree, namedAs, sharedBy, sharesText } from "../../lib/troolies/fishy";
import { fishyPoints, type Outcome } from "../../lib/troolies/game";
import { capsSize, lineSize, saidIn, sizeIn } from "../../lib/troolies/layout";
import { nextOf } from "../../lib/troolies/lines";
import { fitted } from "../../lib/troolies/looks";
import type { Fishy, Post } from "../../lib/troolies/types";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { Pane } from "./Glass";
import { useMoveOn } from "./hand";
import { GOLD, KIND_COLOR, LOST, MAX_TEXT, N, OO, sciFi } from "./look";
import { bounce, from01, glide, useArrive, useLater, useRolling } from "./motion";
import { Oo, ooWidth, upOf, useWorn, type OoMood } from "./Oo";
import { Poke } from "./Poke";
import { PostPicture } from "./PostPicture";
import { Reveal } from "./Reveal";
import { seedOfId, type RoundProps, type Spot } from "./round";

/** How long the post is still up once all three are caught, or it got away (ms); a touch goes on sooner. How long a fish is in the air, and how long before the post goes with the last one. */
const SHOWN = { caught: 2500, away: 3600, touch: 700, leap: 860, gone: 620 };
/** The picture's shape, where there's room for all of it: its height, in shares of its width. */
const SHAPE = 0.68;

const COLOR = KIND_COLOR.fishy;
/** Water, where a fish jumps out of it. */
const SPLASH = "#7cc8ff";
const FREE = { rumor: "That’s the rumor. What gives it away?", likes: "Likes don’t prove a thing. Either way.", sent: "A lot of phones got it. That proves nothing." };
const INTRO = "We made up this post. 3 bits give it away. Tap them.";

/** How a bit of the post stands: not tapped, a fishy one caught, one that was fine after all, or a fishy one that you never found. */
type Stand = "wait" | "caught" | "fine" | "missed";

/**
 * Smells Fishy: a post on glass, made up by the game, that spreads something people really pass along.
 * Three bits of it give it away, and everything on it can be tapped. Out of a fishy bit jumps a fish,
 * up to its place at the top; one that's fine only says so, and the post gets passed along some more.
 * Three of those, and it's everywhere. Oo has a word on every one of them.
 */
export function FishyRound({ story, l, still, hint, last, locked, onLock, onAnswer, onShake, onDone }: RoundProps<Fishy>) {
  const later = useLater();
  const moveOn = useMoveOn();
  const { post } = story;
  const bits = bitsOf(post);
  const loaded = useSciFi();
  const [taps, setTaps] = useState<readonly number[]>(() => locked.map((n) => n - 1));
  // (Two taps can come faster than the screen is drawn: this is what they go by.)
  const now = useRef(taps);
  const { caught, wrong } = haulOf(post, taps);
  const [lines] = useState(() => ({ sniff: nextOf("sniff"), hooked: nextOf("hooked"), escaped: nextOf("escaped"), clean: nextOf("clean") }));
  const [says, setSays] = useState({ n: 0, text: hint && !taps.length ? INTRO : lines.sniff });
  const [leaps, setLeaps] = useState<{ n: number; from: Spot }[]>([]);
  const [landed, setLanded] = useState(caught.length);
  const [done, setDone] = useState<{ ok: boolean; out: Outcome } | null>(null);
  const [told, setTold] = useState(false);
  const over = useRef(false);
  const hitAt = useRef(0);
  const root = useRef<ComponentRef<typeof View>>(null);
  const jolt = useRef(new Animated.Value(0)).current;
  const away = useRef(new Animated.Value(0)).current;

  const full = l.small ? 34 : 44;
  const top = l.route + (l.small ? 13 : 22);
  const { eye, down } = fitted(full, upOf(useWorn()), l.small ? 6 : 13);
  const ooW = ooWidth(full);
  const side = l.small ? 13 : 16;
  const left = l.left + side;
  const width = l.cw - 2 * side;
  const speech = { left: left + ooW + (l.small ? 13 : 16), h: l.small ? 46 : 56 };
  const rowTop = top + speech.h + (l.small ? 7 : 14);
  const slot = l.small ? 25 : 31;
  const slots = Array.from({ length: FISH }, (_, i) => ({ x: left + width - slot / 2 - (FISH - 1 - i) * (slot + 6), y: rowTop + slot / 2 }));
  const postTop = rowTop + slot + (l.small ? 8 : 13);
  const room = l.next.y + l.next.h - (l.small ? 0 : 10) - postTop;
  const come = useArrive(still, 160, 560);

  const say = (text: string, also = "") => {
    setSays((s) => ({ n: s.n + 1, text }));
    if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibility([also, text].filter(Boolean).join(" "));
  };
  const tap = (i: number, tile: RefObject<ComponentRef<typeof View> | null>) => {
    const bit = bits[i]!;
    if (over.current) return;
    const before = haulOf(post, now.current);
    if (isFree(bit) || now.current.includes(i)) {
      feel.tick();
      return say(isFree(bit) ? nextOf("star") : bit.oo);
    }
    const next = [...now.current, i];
    now.current = next;
    setTaps(next);
    const haul = haulOf(post, next);
    if (haul.over) over.current = true;
    else onLock(i + 1);
    if (bit.fishy) {
      const nth = before.caught.length;
      const jump = (from: Spot) => {
        if (still) return setLanded(nth + 1);
        setLeaps((all) => [...all, { n: nth, from }]);
        later(() => setLanded((n) => Math.max(n, nth + 1)), SHOWN.leap);
      };
      const middle = { x: l.cx, y: postTop + room / 2 };
      if (tile.current && root.current)
        tile.current.measureLayout(
          root.current,
          (x, y, w, h) => jump({ x: x + w / 2, y: y + h / 2 }),
          () => jump(middle),
        );
      else jump(middle);
      say(bit.oo, haul.over ? "That’s all three." : `Fishy. ${FISH - haul.caught.length} to find.`);
      if (haul.over) return finish(true, haul.wrong.length);
      feel.right(haul.caught.length);
    } else {
      feel.wrong();
      if (!still) Animated.sequence([glide(jolt, 1, 60), bounce(jolt, 0, 3, 240)]).start();
      if (haul.over) {
        onShake();
        say("It’s everywhere now. Here’s what you missed.");
        return finish(false, haul.wrong.length);
      }
      say(bit.oo, "That bit’s fine.");
    }
  };
  const finish = (ok: boolean, misses: number) => {
    const out = onAnswer(ok, ok ? fishyPoints(misses) : 0, { x: l.cx, y: postTop + room * 0.46, after: ok && !still ? SHOWN.gone : 0 }, misses);
    hitAt.current = Date.now();
    setDone({ ok, out });
    if (ok) {
      feel.beam();
      later(
        () => {
          feel.burst();
          later(() => feel.right(out.times), 160);
          if (!still) glide(away, 1, 700, Easing.out(Easing.quad)).start();
        },
        still ? 60 : SHOWN.gone,
      );
    }
    moveOn(() => setTold(true), ok ? SHOWN.caught : SHOWN.away);
  };

  if (told && done) {
    return (
      <Reveal
        l={l}
        still={still}
        story={story}
        stamp={done.ok ? lines.hooked : lines.escaped}
        ok={done.ok}
        word={!done.ok ? (caught.length ? `You found ${caught.length} of ${FISH}.` : "Everybody shared it.") : wrong.length ? `All ${FISH}, after ${wrong.length === 1 ? "a wrong tap" : `${wrong.length} wrong taps`}.` : lines.clean}
        points={done.out.points}
        about={{ text: story.say, troo: false }}
        more={{
          title: `The ${FISH} fishy bits`,
          body: (size) => (
            <View style={{ gap: 6 }}>
              {fishyOnes(post).map((i) => (
                <Text key={i} maxFontSizeMultiplier={MAX_TEXT} style={{ color: "#ffffff", fontWeight: "600", fontSize: size, lineHeight: size * 1.36 }}>
                  <Text style={{ color: COLOR, fontWeight: "900" }}>{namedAs(bits[i]!)} </Text>
                  {bits[i]!.oo}
                </Text>
              ))}
              <Text maxFontSizeMultiplier={MAX_TEXT} style={{ color: N.text2, fontSize: size, lineHeight: size * 1.36 }}>
                The post is ours. The rumor isn’t.
              </Text>
            </View>
          ),
        }}
        next={last ? "LAND" : "FLY ON"}
        onNext={onDone}
      />
    );
  }

  const stand = (i: number): Stand => (caught.includes(i) ? "caught" : wrong.includes(i) ? "fine" : done && !done.ok && bits[i]!.fishy ? "missed" : "wait");
  const mood: OoMood = done ? (done.ok ? "wow" : "dizzy") : says.n && wrong.length && !bits[taps[taps.length - 1]!]?.fishy ? "oops" : "calm";
  const head = done ? (done.ok ? { text: "ALL THREE!", color: GOLD } : { text: "IT’S EVERYWHERE", color: LOST }) : wrong.length === 0 ? { text: "SMELLS FISHY", color: COLOR } : wrong.length === 1 ? { text: "IT’S SPREADING", color: LOST } : { text: "LAST CHANCE", color: LOST };
  return (
    <View ref={root} collapsable={false} style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View pointerEvents="box-none" style={{ position: "absolute", left: left + (ooW - ooWidth(eye)) / 2, top: top + down + (speech.h - full) / 2 }}>
        <Poke still={still} size={eye}>
          {(poked) => <Oo size={eye} still={still} mood={done ? mood : (poked ?? mood)} />}
        </Poke>
      </View>
      <Says key={says.n} text={says.text} still={still} first={!says.n} left={speech.left} top={top} width={left + width - speech.left} height={speech.h} small={l.small} />

      <Title key={head.text} {...head} still={still} left={left} top={rowTop} height={slot} width={width - FISH * (slot + 6) - 6} size={l.small ? 17 : 22} loaded={loaded} />
      <View pointerEvents="none" accessible accessibilityLabel={`${caught.length} of ${FISH} found`} style={{ position: "absolute", left: slots[0]!.x - slot / 2, top: rowTop, width: slots[FISH - 1]!.x - slots[0]!.x + slot, height: slot }} />
      {slots.map((s, i) => (
        <Slot key={i} at={s} size={slot} full={i < landed} still={still} />
      ))}

      <Animated.View
        pointerEvents={done ? "none" : "box-none"}
        style={{ position: "absolute", left, top: postTop, width, height: room, opacity: Animated.multiply(from01(come, 0, 1), from01(away, 1, 0)), transform: [{ translateY: from01(come, 60, 0) }, { translateX: jolt.interpolate({ inputRange: [-1, 1], outputRange: [-9, 9] }) }, { scale: Animated.multiply(from01(come, 0.92, 1), from01(away, 1, 0.9)) }] }}
      >
        <Shown post={post} width={width} room={room} still={still} small={l.small} misses={wrong.length} shares={sharedBy(story.id, wrong.length)} everywhere={Boolean(done && !done.ok)} stand={stand} onTap={tap} onFoot={() => (over.current ? undefined : say(post.likes ? FREE.likes : FREE.sent))} onRumor={() => (over.current ? undefined : say(FREE.rumor))} />
      </Animated.View>

      {leaps.map((x) => (
        <Leap key={x.n} from={x.from} to={slots[x.n]!} size={slot} seed={seedOfId(story.id) + x.n} />
      ))}
      {done && !still ? done.ok ? <School x={l.cx} y={postTop + room * 0.45} reach={Math.min(l.cw, room) * 0.62} seed={seedOfId(story.id)} /> : <Copies x={l.cx} y={postTop + room * 0.5} reach={Math.max(l.cw * 0.62, room * 0.5)} seed={seedOfId(story.id)} /> : null}
      {done ? <Pressable accessible={false} onPress={() => (Date.now() - hitAt.current > SHOWN.touch ? setTold(true) : undefined)} style={StyleSheet.absoluteFill} /> : null}
    </View>
  );
}

/** The post itself, on its glass: whose it is and when, what it says, its picture, and what's under it. It's as tall as it needs, and its picture has whatever room is left. */
function Shown({ post, width, room, still, small, misses, shares, everywhere, stand, onTap, onFoot, onRumor }: { post: Post; width: number; room: number; still: boolean; small: boolean; misses: number; shares: number; everywhere: boolean; stand(i: number): Stand; onTap(i: number, tile: RefObject<ComponentRef<typeof View> | null>): void; onFoot(): void; onRumor(): void }) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const pad = small ? 11 : 15;
  const inner = width - 2 * pad;
  const gap = small ? 4 : 8;
  const text = small ? 14.5 : 16;
  const rumor = useMemo(() => sizeIn(post.rumor, inner, small ? 46 : 62, small ? [18.5, 17.5, 16.5] : [23, 22, 21, 20, 19], 1.22), [post.rumor, inner, small]);
  const under = AT.drawn + post.drawn.length;
  // (The link, or somebody's comment, is on one line, whole: a "…" in a link would hide just what gives it away.)
  const last = lineSize(post.link ? `🔗 ${post.link.text}` : `${post.reply!.by}  ${post.reply!.text}`, inner - 24, text - 0.5, 11.5);
  const face = small ? 30 : 38;
  const wraps = { still, stand, onTap };
  return (
    <View style={{ flex: 1 }} pointerEvents="box-none">
      {/* (A little above the middle of its room, where the eye goes first.) */}
      <View style={{ flexGrow: 0.36 }} pointerEvents="none" />
      <View style={{ maxHeight: room, flexShrink: 1 }} pointerEvents="box-none">
        <Pane color={COLOR} pad={0} radius={small ? 18 : 22} solid={0.93} fill="#131d30" depth={18} style={StyleSheet.absoluteFill} />
        <View style={{ padding: pad, paddingBottom: small ? 7 : 10, gap, flexShrink: 1 }} pointerEvents="box-none">
          <View style={styles.header} pointerEvents="box-none">
            <Tap i={AT.who} {...wraps} label={aloud(post.who)} style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1, paddingRight: 8 }}>
              <View style={[styles.face, { width: face, height: face, borderRadius: face / 2 }]}>
                <Text allowFontScaling={false} style={{ fontSize: face * 0.54, lineHeight: face * 0.72, textAlign: "center" }}>
                  {post.who.face}
                </Text>
              </View>
              <View style={{ flexShrink: 1 }}>
                <Text allowFontScaling={false} numberOfLines={1} style={{ color: "#ffffff", fontWeight: "800", fontSize: text, lineHeight: text * 1.24 }}>
                  {post.who.text}
                </Text>
                <Text allowFontScaling={false} numberOfLines={1} style={{ color: N.text2, fontSize: text - 2.5, lineHeight: (text - 2.5) * 1.24 }}>
                  {post.who.at}
                </Text>
              </View>
            </Tap>
            <Tap i={AT.when} {...wraps} label={post.when.text} style={{ paddingHorizontal: 7, paddingVertical: 5 }}>
              <Text allowFontScaling={false} numberOfLines={1} style={{ color: N.text2, fontWeight: "600", fontSize: text - 1.5, lineHeight: text * 1.2 }}>
                {post.when.text}
              </Text>
            </Tap>
          </View>
          <View style={{ gap: small ? 0 : 2 }} pointerEvents="box-none">
            <Tap i={AT.open} {...wraps} label={post.open.text} style={styles.said}>
              <Text allowFontScaling={false} style={{ color: "#ffffff", fontSize: text, lineHeight: text * 1.3 }}>
                {post.open.text}
              </Text>
            </Tap>
            <Pressable onPress={onRumor} accessibilityRole="text" accessibilityLabel={`The rumor: ${post.rumor}`} style={styles.rumor}>
              <Text allowFontScaling={false} style={{ color: "#ffffff", fontWeight: "900", fontSize: rumor, lineHeight: rumor * 1.22 }}>
                {post.rumor}
              </Text>
            </Pressable>
            <Tap i={AT.push} {...wraps} label={post.push.text} style={styles.said}>
              <Text allowFontScaling={false} style={post.push.small ? { color: N.text2, fontSize: small ? 10 : 11, lineHeight: 14 } : { color: "#ffffff", fontSize: text, lineHeight: text * 1.3 }}>
                {post.push.text}
              </Text>
            </Tap>
          </View>
          <View style={{ height: inner * SHAPE, minHeight: 84, flexShrink: 1 }} onLayout={({ nativeEvent: { layout } }) => setBox((b) => (b && Math.abs(b.w - layout.width) < 1 && Math.abs(b.h - layout.height) < 1 ? b : { w: layout.width, h: layout.height }))}>
            {box ? (
              <PostPicture
                post={post}
                w={box.w}
                h={box.h}
                still={still}
                thing={(d, i, drawn) => (
                  <Tap i={AT.drawn + i} {...wraps} label={aloud(d)} style={StyleSheet.absoluteFill} snug>
                    {drawn}
                  </Tap>
                )}
              />
            ) : null}
          </View>
          {post.link ? (
            <Tap i={under} {...wraps} label={`Link: ${post.link.text}`} style={[styles.under, { paddingVertical: small ? 6 : 9 }]}>
              <Text allowFontScaling={false} numberOfLines={1} style={{ color: N.link, fontWeight: "700", fontSize: last, lineHeight: text * 1.25 }}>
                {`🔗 ${post.link.text}`}
              </Text>
            </Tap>
          ) : (
            <Tap i={under} {...wraps} label={`${post.reply!.by} answered: ${post.reply!.text}`} style={[styles.under, { paddingVertical: small ? 6 : 9 }]}>
              <Text allowFontScaling={false} numberOfLines={1} style={{ color: "#ffffff", fontSize: last, lineHeight: text * 1.25 }}>
                <Text style={{ fontWeight: "800" }}>{post.reply!.by}</Text>
                {`  ${post.reply!.text}`}
              </Text>
            </Tap>
          )}
          <Foot likes={post.likes} shares={shares} misses={misses} everywhere={everywhere} still={still} size={text - 2} onPress={onFoot} />
        </View>
      </View>
      <View style={{ flexGrow: 0.64 }} pointerEvents="none" />
    </View>
  );
}

/** How many liked it, and how many passed it on: that jumps up each time a bit that was fine is taken for a fishy one. */
function Foot({ likes, shares, misses, everywhere, still, size, onPress }: { likes: string; shares: number; misses: number; everywhere: boolean; still: boolean; size: number; onPress(): void }) {
  const shown = useRolling(shares, still, 900);
  const jump = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (misses && !still) Animated.sequence([glide(jump, 1, 160), Animated.delay(520), bounce(jump, 0, 5, 90)]).start();
  }, [misses]); // eslint-disable-line react-hooks/exhaustive-deps
  const count = everywhere ? "Shared everywhere" : likes ? `${sharesText(shown)} shares` : `Sent to ${sharesText(shown)} phones`;
  return (
    <Pressable onPress={onPress} accessibilityRole="text" accessibilityLabel={`${likes ? `${likes} likes. ` : ""}${everywhere ? count : likes ? `${sharesText(shares)} shares` : `Sent to ${sharesText(shares)} phones`}`} hitSlop={{ top: 2, bottom: 8, left: 8, right: 8 }} style={styles.foot}>
      {likes ? <Text allowFontScaling={false} numberOfLines={1} style={{ color: N.text2, fontWeight: "600", fontSize: size, lineHeight: size * 1.4 }}>{`${likes} likes`}</Text> : null}
      <Animated.View style={{ transformOrigin: likes ? "right center" : "left center", transform: [{ scale: from01(jump, 1, 1.34) }] }}>
        <Text allowFontScaling={false} numberOfLines={1} style={{ color: misses ? mix(LOST, "#ffffff", 0.4) : N.text2, fontWeight: misses ? "900" : "600", fontSize: size, lineHeight: size * 1.4, fontVariant: ["tabular-nums"] }}>
          {count}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/** A bit of the post that can be tapped, whatever it's made of; and how it stands once it was. `snug`: in the picture, where it's as big as the thing itself. */
function Tap({ i, still, stand, onTap, label, style, snug = false, children }: { i: number; still: boolean; stand(i: number): Stand; onTap(i: number, tile: RefObject<ComponentRef<typeof View> | null>): void; label: string; style?: StyleProp<ViewStyle>; snug?: boolean; children: ReactNode }) {
  const me = useRef<ComponentRef<typeof View>>(null);
  const state = stand(i);
  const mark = state === "caught" ? GOLD : state === "missed" ? LOST : null;
  return (
    <Pressable
      ref={me}
      onPress={() => onTap(i, me)}
      hitSlop={snug ? 7 : 3}
      accessibilityRole="button"
      accessibilityLabel={`${label}${state === "caught" ? ". Fishy, and caught." : state === "fine" ? ". Fine." : state === "missed" ? ". This was fishy." : ""}`}
      style={({ pressed }) => [style, { borderRadius: 9 }, pressed && state === "wait" ? { backgroundColor: "rgba(255, 255, 255, 0.14)" } : null]}
    >
      <View style={[snug ? StyleSheet.absoluteFill : { flexDirection: "row", alignItems: "center", flexShrink: 1, gap: 8 }, { opacity: state === "fine" ? 0.42 : 1 }]}>{children}</View>
      {mark ? <Caught color={mark} still={still} snug={snug} /> : null}
    </Pressable>
  );
}

/** Around a fishy bit: its outline, gold when you caught it, and a fish on its corner. */
function Caught({ color, still, snug }: { color: string; still: boolean; snug: boolean }) {
  const v = useArrive(still, 0, 300, true);
  const out = snug ? 3 : 1;
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", left: -out, right: -out, top: -out, bottom: -out, borderRadius: 9, borderWidth: 2, borderColor: color, backgroundColor: withAlpha(color, 0.16), opacity: from01(v, 0, 1), transform: [{ scale: from01(v, 1.25, 1, true) }] }}>
      <Text allowFontScaling={false} style={styles.badge}>
        🐟
      </Text>
    </Animated.View>
  );
}

/** What Oo says, in a bubble next to it: two lines at most, and another each time. */
function Says({ text, still, first, left, top, width, height, small }: { text: string; still: boolean; first: boolean; left: number; top: number; width: number; height: number; small: boolean }) {
  const come = useArrive(still, first ? 380 : 0, 340, true);
  const said = saidIn(text, width - 26, height - 8, small ? [15, 14.5, 14, 13.5, 13, 12.5, 12] : [18, 17.5, 17, 16.5, 16, 15.5, 15, 14.5, 14]);
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", left, top, width, height, opacity: come.interpolate({ inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: "clamp" }), transform: [{ translateX: from01(come, -26, 0) }, { scale: from01(come, 0.82, 1, true) }] }}>
      <View style={styles.tail} />
      <View style={styles.bubble}>
        <Text allowFontScaling={false} numberOfLines={3} style={{ color: "#ffffff", fontWeight: "700", fontSize: said.size, lineHeight: said.size * 1.24 }}>
          {said.text}
        </Text>
      </View>
    </Animated.View>
  );
}

/** What there is to do, or how it's going. */
function Title({ text, color, still, left, top, width, height, size, loaded }: { text: string; color: string; still: boolean; left: number; top: number; width: number; height: number; size: number; loaded: boolean }) {
  const v = useArrive(still, 0, 420, true);
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", left, top, width, height, justifyContent: "center", transformOrigin: "left center", opacity: from01(v, 0, 1), transform: [{ scale: from01(v, 0.86, 1, true) }] }}>
      <Text allowFontScaling={false} accessibilityRole="header" numberOfLines={1} style={[sciFi(loaded, 1.2), { color: mix(color, "#ffffff", 0.3), fontSize: capsSize(text, width, size, 1.2) }]}>
        {text}
      </Text>
    </Animated.View>
  );
}

/** One of the three places at the top, for a fish. */
function Slot({ at, size, full, still }: { at: Spot; size: number; full: boolean; still: boolean }) {
  const pop = useRef(new Animated.Value(full ? 1 : 0)).current;
  useEffect(() => {
    if (full) (still ? glide(pop, 1, 160) : bounce(pop, 1, 4, 150)).start();
  }, [full]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.slot, { left: at.x - size / 2, top: at.y - size / 2, width: size, height: size, borderRadius: size / 2, borderColor: withAlpha(full ? GOLD : COLOR, full ? 0.95 : 0.5), backgroundColor: withAlpha(full ? GOLD : "#0a1826", full ? 0.22 : 0.7) }]}>
      <Text allowFontScaling={false} style={{ position: "absolute", fontSize: size * 0.52, lineHeight: size * 0.68, opacity: full ? 0 : 0.2 }}>
        🐟
      </Text>
      <Animated.View style={{ opacity: from01(pop, 0, 1), transform: [{ scale: from01(pop, 0.4, 1, true) }] }}>
        <Text allowFontScaling={false} style={{ fontSize: size * 0.6, lineHeight: size * 0.78 }}>
          🐟
        </Text>
      </Animated.View>
    </View>
  );
}

/** A fish jumping out of the bit it was hiding in, up over the post and down into its place. (It's drawn as big as it gets, so it's never blurred.) */
function Leap({ from, to, size, seed }: { from: Spot; to: Spot; size: number; seed: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    glide(t, 1, SHOWN.leap, Easing.linear).start();
  }, [t]);
  const big = size * 1.55;
  const peak = Math.min(from.y, to.y) - size * 1.5;
  // (It looks to the left, as the iPhone draws it.)
  const right = to.x >= from.x ? -1 : 1;
  const path = [0, 0.2, 0.4, 0.6, 0.8, 1];
  const up = (p: number) => {
    // Up to its highest at two thirds of the way, and down from there.
    const top = 0.7;
    return p <= top ? from.y + (peak - from.y) * (1 - (1 - p / top) ** 2) : peak + (to.y - peak) * ((p - top) / (1 - top)) ** 2;
  };
  return (
    <>
      <Burst x={from.x} y={from.y} reach={58} color={SPLASH} count={12} rings={1} still={false} seed={seed} ms={620} />
      <Animated.View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: -big / 2,
          top: -big / 2,
          width: big,
          height: big,
          alignItems: "center",
          justifyContent: "center",
          opacity: t.interpolate({ inputRange: [0, 0.06, 0.96, 1], outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [from.x, to.x] }) },
            { translateY: t.interpolate({ inputRange: path, outputRange: path.map(up) }) },
            { rotate: t.interpolate({ inputRange: [0, 0.6, 1], outputRange: [`${right * 62}deg`, "0deg", `${right * -58}deg`] }) },
            { scale: t.interpolate({ inputRange: [0, 0.25, 0.7, 1], outputRange: [0.45, 1, 1, 0.42] }) },
          ],
        }}
      >
        <Text allowFontScaling={false} style={{ fontSize: big * 0.8, lineHeight: big, transform: [{ scaleX: right }] }}>
          🐟
        </Text>
      </Animated.View>
    </>
  );
}

/** All three caught: the post goes off in a school of fish. */
function School({ x, y, reach, seed }: { x: number; y: number; reach: number; seed: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    glide(t, 1, 1750, Easing.out(Easing.quad), SHOWN.gone).start();
  }, [t]);
  const fish = useMemo(() => {
    const rand = seeded(seed);
    return Array.from({ length: 15 }, (_, i) => {
      const turn = (i / 15) * Math.PI * 2 + (rand() - 0.5) * 0.4;
      return { x: Math.cos(turn), y: Math.sin(turn) * 0.86, far: 0.6 + rand() * 0.62, size: 34 + rand() * 30, what: i % 6 === 5 ? "🐠" : i % 9 === 7 ? "🐡" : "🐟", spin: (rand() - 0.5) * 60 };
    });
  }, [seed]);
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: x, top: y, width: 0, height: 0 }}>
      {fish.map((f, i) => (
        <Animated.View
          key={i}
          style={{
            position: "absolute",
            left: -f.size,
            top: -f.size,
            width: 2 * f.size,
            height: 2 * f.size,
            alignItems: "center",
            justifyContent: "center",
            opacity: t.interpolate({ inputRange: [0, 0.03, 0.88, 1], outputRange: [0, 1, 1, 0] }),
            transform: [
              { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [f.x * reach * 0.12, f.x * reach * f.far] }) },
              // Up and over, as fish do.
              { translateY: t.interpolate({ inputRange: [0, 0.35, 0.7, 1], outputRange: [f.y * reach * 0.12, f.y * reach * 0.62 - reach * 0.34, f.y * reach * 0.95 - reach * 0.2, f.y * reach + reach * 0.26] }) },
              { rotate: t.interpolate({ inputRange: [0, 1], outputRange: [`${f.x > 0 ? -26 : 26}deg`, `${(f.x > 0 ? 40 : -40) + f.spin * 0.4}deg`] }) },
            ],
          }}
        >
          <Text allowFontScaling={false} style={{ fontSize: f.size * 0.84, lineHeight: f.size * 1.1, transform: [{ scaleX: f.x > 0 ? -1 : 1 }] }}>
            {f.what}
          </Text>
        </Animated.View>
      ))}
    </View>
  );
}

/** It got away: copies of the post fly off in all directions. */
function Copies({ x, y, reach, seed }: { x: number; y: number; reach: number; seed: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    glide(t, 1, 1700, Easing.out(Easing.cubic), 120).start();
  }, [t]);
  const all = useMemo(() => {
    const rand = seeded(seed);
    return Array.from({ length: 14 }, (_, i) => {
      const turn = (i / 14) * Math.PI * 2 + (rand() - 0.5) * 0.3;
      return { x: Math.cos(turn), y: Math.sin(turn), far: 0.8 + rand() * 0.6, tilt: (rand() - 0.5) * 70, size: 0.8 + rand() * 0.5 };
    });
  }, [seed]);
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: x, top: y, width: 0, height: 0 }}>
      {all.map((c, i) => (
        <Animated.View
          key={i}
          style={[
            styles.copy,
            {
              opacity: t.interpolate({ inputRange: [0, 0.05, 0.7, 1], outputRange: [0, 0.95, 0.8, 0] }),
              transform: [
                { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, c.x * reach * c.far] }) },
                { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, c.y * reach * c.far] }) },
                { rotate: `${c.tilt}deg` },
                { scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.4, c.size] }) },
              ],
            },
          ]}
        >
          <View style={{ height: 3.5, width: "62%", borderRadius: 2, backgroundColor: "rgba(255, 255, 255, 0.75)" }} />
          <View style={{ height: 3.5, width: "88%", borderRadius: 2, backgroundColor: "rgba(255, 255, 255, 0.45)" }} />
          <View style={{ flex: 1, borderRadius: 3, backgroundColor: withAlpha(LOST, 0.65) }} />
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginLeft: -3 },
  face: { alignItems: "center", justifyContent: "center", backgroundColor: "#2a3a58" },
  said: { alignSelf: "flex-start", paddingHorizontal: 5, paddingVertical: 2, marginLeft: -5 },
  rumor: { alignSelf: "flex-start" },
  under: { alignSelf: "flex-start", maxWidth: "100%", paddingHorizontal: 11, backgroundColor: "rgba(255, 255, 255, 0.08)" },
  foot: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  badge: { position: "absolute", right: -7, top: -9, fontSize: 17, lineHeight: 21 },
  bubble: { flex: 1, justifyContent: "center", borderRadius: 15, borderWidth: 1.4, borderColor: withAlpha(OO, 0.9), backgroundColor: "#0a1826", paddingHorizontal: 11, boxShadow: `0px 0px 14px ${withAlpha(OO, 0.3)}, 0px 3px 8px ${withAlpha("#000000", 0.5)}` },
  tail: { position: "absolute", left: -5, top: "50%", marginTop: -6, width: 12, height: 12, borderRadius: 2.5, borderWidth: 1.4, borderColor: withAlpha(OO, 0.9), backgroundColor: "#0a1826", transform: [{ rotate: "45deg" }] },
  slot: { position: "absolute", alignItems: "center", justifyContent: "center", borderWidth: 1.4 },
  copy: { position: "absolute", left: -19, top: -25, width: 38, height: 50, borderRadius: 6, borderWidth: 1.4, borderColor: mix(LOST, "#ffffff", 0.25), backgroundColor: "#131d30", padding: 5, gap: 4 },
});
