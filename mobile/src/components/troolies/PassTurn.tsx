import { useMemo, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import { TILE, bent, fibSize, heldStill, laidOut, mended, type Bite, type Chunk } from "../../lib/troolies/fib";
import { lineSize, lineWidth, type Layout } from "../../lib/troolies/layout";
import { fitted } from "../../lib/troolies/looks";
import { LONGEST, TURNS, asTold, foundOut, grilled, isTrue, neat, roomLeft, trimmed, type Lie, type PassTurn } from "../../lib/troolies/pass";
import { called, type Hat } from "../../lib/troolies/table";
import type { Part } from "../../lib/troolies/types";
import { Beams } from "./Beams";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { FibTile } from "./FibRound";
import { GlassButton, Pane } from "./Glass";
import { Head } from "./Head";
import { Close } from "./Hud";
import { GOLD, KIND_COLOR, LIE, N, TROO, glassOf, sciFi, useGrown } from "./look";
import { from01, glide, useArrive, useLater } from "./motion";
import { OO_SHAPE, Oo, ooWidth, upOf, type OoMood } from "./Oo";
import { seedOfId, type Spot } from "./round";
import { useArmed } from "./TableBits";

const COLOR = KIND_COLOR.bend;
/** The sentence's letters, the largest that fit (points): on a small iPhone, on the others, and while a lie is written, with a keyboard over half of the screen. As small as it takes for a lie all in capitals. */
const down = (from: number) => Array.from({ length: from - 11 }, (_, i) => from - i);
const SIZES = { small: down(25), large: down(31), writing: down(24) };
/** How long the lie is rose before it bursts, how long you wait to hear whether you were right to believe it, and how long the sentence stays up once it's out (ms). A touch goes on sooner. */
const SHOWN = { caught: 300, believed: 620, found: 1900, missed: 2600, touch: 450 };
/** One bit of the sentence, by its place in it; or none of them: it's all true. */
type Pick = number | "none";
/** The part of the screen a keyboard leaves in sight, on a small iPhone and on the others. */
const OVER_KEYS = { small: 0.55, large: 0.6 };

const say = (what: string) => {
  if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibility(what);
};

/** The sentence in its lines: its words, and among them its tiles. */
function Sentence({ rows, size, dim, tile }: { rows: readonly (readonly Chunk[])[]; size: number; /** How bright the words are. */ dim?: Animated.Value; /** (With a key of its own.) */ tile(b: Bite & { bit: number }): ReactNode }) {
  return (
    <View style={[StyleSheet.absoluteFill, { justifyContent: "center" }]} pointerEvents="box-none">
      {rows.map((row, i) => (
        <View key={i} pointerEvents="box-none" style={[styles.line, { height: TILE.lead * size, columnGap: TILE.space * size }]}>
          {row.map((chunk, k) => (
            <View key={k} pointerEvents="box-none" style={styles.chunk}>
              {chunk.map((b, j) =>
                b.bit === undefined ? (
                  <Animated.View key={`word${j}`} style={{ opacity: dim ?? 1 }}>
                    <Text accessible={false} allowFontScaling={false} style={[styles.word, { fontSize: size, lineHeight: size * TILE.tall }]}>
                      {b.text}
                    </Text>
                  </Animated.View>
                ) : (
                  tile(b as Bite & { bit: number })
                ),
              )}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Which turn it is, at the top right, with what the last ones are worth. */
function Count({ l, count, double }: { l: Layout; count: string; double: boolean }) {
  const loaded = useSciFi();
  return (
    <Text allowFontScaling={false} style={[sciFi(loaded, 0.8), styles.count, { top: l.hud.y + (double ? 9 : 17), right: l.w - l.left - l.cw + 20 }]}>
      {count}
      {double ? <Text style={{ color: GOLD }}>{"\nDOUBLE"}</Text> : null}
    </Text>
  );
}

/** Where everything is while the sentence is up: Oo, what there is to do, and the room for the glass, down to `bottom`. */
function placesFor(l: Layout, hat: Hat, bottom: number) {
  const full = l.small ? 44 : 58;
  const { eye, down } = fitted(full, upOf(hat.id), l.small ? 6 : 16);
  const ooTop = l.hud.y + l.hud.h + (l.small ? 2 : 24);
  const headTop = ooTop + full + (l.small ? 7 : 14);
  const headH = l.small ? 44 : 56;
  const pad = l.small ? 13 : 17;
  const roomTop = headTop + headH + (l.small ? 8 : 16);
  return { eye, ooY: ooTop + down, headTop, headH, pad, paneW: l.cw - (l.small ? 24 : 30), roomTop, room: bottom - roomTop };
}

/**
 * Whoever's turn it is to lie: a sentence, every word of it true, with three bits on raised tiles. Tap
 * one and there's a lie on it, one of Oo's jokes; tap it again and it's one somebody might believe. Or
 * they write their own (on the last lap there's no other), or leave it all true, and only look as if
 * they'd lied: both of those are there from the start, and take back whatever was bent. Then the phone
 * goes to the other one.
 */
export function Bending({ l, still, hat, them, turn, nth, count, onTold, onLeave }: { l: Layout; still: boolean; hat: Hat; /** Who it's for. */ them: Hat; turn: PassTurn; /** Which turn it is, from 0, and as it's said. */ nth: number; count: string; onTold(lie: Lie | null): void; onLeave(): void }) {
  const [choice, setChoice] = useState<Pick | null>(null);
  const bit = typeof choice === "number" ? choice : null;
  /** Whether it's been tapped again: past the joke, to the plainer lie. */
  const [plain, setPlain] = useState(false);
  /** Their own lies so far, by the bit, as they typed them. */
  const [own, setOwn] = useState<Readonly<Record<number, string>>>({});
  const [writing, setWriting] = useState<number | null>(null);
  /** The pen is out, with nothing bent yet: the bit they tap next is one to write over. */
  const [pen, setPen] = useState(false);
  const armed = useArmed("bend", 700);
  const lookX = useRef(new Animated.Value(0)).current;
  const lookY = useRef(new Animated.Value(0.8)).current;
  const words = useRef(new Animated.Value(1)).current;
  const { parts } = turn.story;
  const only = turn.own;
  const both = useMemo(() => parts.map((p, i) => (p.bit ? { ...p, fib: own[i] !== undefined ? neat(parts, i, own[i]!) : only ? p.text : (plain && i === bit && p.plain) || p.fib! } : p)), [parts, own, only, plain, bit]);
  const { eye, ooY, headTop, headH, pad, paneW, roomTop, room } = placesFor(l, hat, l.next.y - (l.small ? 12 : 22) - PILL.h - PILL.gap);
  const fits = useMemo(() => {
    const width = paneW - 2 * pad;
    // Laid out, and in letters, that would do for the longest lie on every tile, so nothing runs from under a finger, and
    // they stay as large, whichever is bent; but each tile is only as wide as what's on it: one much too wide for its word
    // looks as if it could give you away.
    const long = both.map((p, i): Part => (p.bit ? { text: p.text, bit: true, em: Math.max(...[p.text, p.fib!, ...(only ? [] : [parts[i]!.fib!, p.plain ?? ""])].map(lineWidth)) } : p));
    const size = fibSize(long, width, room - 2 * pad, l.small ? SIZES.small : SIZES.large);
    const rows = heldStill(asTold(both, bit === null ? null : { bit, text: both[bit]!.fib! }), long, width, size);
    return { size, rows, h: Math.max(rows.length, laidOut(long, width, size, true).length) * TILE.lead * size + 2 * pad };
  }, [both, bit, parts, only, paneW, pad, room, l.small]);
  const paneTop = roomTop + Math.max(0, (room - fits.h) * 0.4);

  if (writing !== null)
    return (
      <Writing
        l={l}
        still={still}
        parts={parts}
        bit={writing}
        was={own[writing] ?? ""}
        onDone={(typed) => {
          setOwn((o) => ({ ...o, [writing]: typed }));
          setChoice(writing);
          setWriting(null);
          setPen(false);
          feel.stamp();
        }}
        onBack={() => setWriting(null)}
      />
    );

  const tap = (i: number) => {
    feel.tap();
    if ((only || pen) && bit !== i) return setWriting(i);
    const again = bit === i && !plain && own[i] === undefined && parts[i]!.plain !== undefined;
    const back = bit === i && !again;
    setPlain(again);
    setChoice(back ? null : i);
    if (still) return;
    glide(lookY, back ? 0.8 : 1, 200).start();
    // The words dim for a blink as the line makes room for what's on the tile now.
    words.setValue(0.15);
    glide(words, 1, 380, Easing.out(Easing.quad), 40).start();
  };
  const written = bit !== null && own[bit] !== undefined;
  /** It's one of Oo's jokes, and there's a better lie behind it. */
  const joke = bit !== null && !written && !plain && parts[bit]!.plain !== undefined;
  const head =
    choice === "none"
      ? { text: "NOT ONE LIE", under: turn.guilty, color: TROO }
      : bit !== null
        ? { text: written ? turn.nice : joke ? "BOLD MOVE" : "SNEAKY", under: joke ? "Tap it again for a sneakier one." : turn.coach, color: LIE }
        : only
          ? { text: "YOUR OWN WORDS", under: "Tap a bit and write a lie. Or don’t.", color: COLOR }
          : pen
            ? { text: "YOUR OWN WORDS", under: "Tap the bit you’d like to write over.", color: COLOR }
            : { text: "IT’S ALL TRUE", under: "Bend one bit. Or don’t.", color: COLOR };
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Close l={l} label="Leave the round" onPress={onLeave} />
      <Count l={l} count={count} double={turn.own && nth < TURNS} />
      <View pointerEvents="none" style={{ position: "absolute", left: l.cx - ooWidth(eye) / 2, top: ooY }}>
        <Oo size={eye} still={still} wear={hat.id} mood={choice === null ? "calm" : "wink"} look={{ x: lookX, y: lookY }} />
      </View>
      <Head key={head.text} {...head} still={still} style={{ left: l.left + 16, width: l.cw - 32, top: headTop, height: headH }} small={l.small} />
      <View style={{ position: "absolute", left: l.cx - paneW / 2, top: paneTop, width: paneW, height: fits.h }} pointerEvents="box-none">
        <Pane color={COLOR} pad={0} radius={22} solid={0.8} style={StyleSheet.absoluteFill} />
        {/* The whole sentence, for VoiceOver: its words by themselves are left out. */}
        <View accessible accessibilityLabel={bit === null ? mended(parts) : bent(asTold(parts, { bit, text: both[bit]!.fib! }))} pointerEvents="none" style={StyleSheet.absoluteFill} />
        <Sentence
          rows={fits.rows}
          size={fits.size}
          dim={words}
          tile={(b) => {
            const [is, { text, fib }] = [b.bit === bit, both[b.bit]!];
            return <FibTile key={`bit${b.bit}${b.split ?? ""}`} bite={b} whole={is ? fib! : text} size={fits.size} state={is ? "bent" : "wait"} nth={parts.slice(0, b.bit).filter((p) => p.bit).length} still={still} dim={words} late={false} disabled={false} hint={is ? (joke ? `Bends it into ${parts[b.bit]!.plain} instead` : `Puts back ${text}`) : only || pen ? "Writes a lie in its place" : `Bends it into ${fib}`} onPress={() => tap(b.bit)} onTouch={(x) => (still ? undefined : glide(lookX, x, 160).start())} l={{ cx: l.cx, cw: l.cw }} />;
          }}
        />
      </View>
      <Pills
        l={l}
        still={still}
        top={paneTop + fits.h + PILL.gap}
        all={[
          {
            emoji: "😇",
            title: "Leave it true",
            label: "Leave it all true",
            color: TROO,
            on: choice === "none",
            hint: "And see whether they look for a lie",
            onPress: () => {
              setPen(false);
              setChoice(choice === "none" ? null : "none");
            },
          },
          // (On the last lap a tap on a bit is all it takes.)
          ...(only && !written ? [] : [{ emoji: "✏️", title: written ? "Edit my lie" : "My own lie", label: written ? "Change my lie" : "Write my own lie", color: LIE, on: pen, hint: bit === null ? "For the bit you tap next" : undefined, onPress: () => (bit !== null ? setWriting(bit) : (setChoice(null), setPen(!pen))) }]),
        ]}
      />
      <Button l={l} still={still} title="PASS IT ON" hint={choice === null ? "Bend a bit of the sentence first" : `Goes to ${called(them)}`} disabled={choice === null || !armed} onPress={() => (choice === "none" ? onTold(null) : bit === null ? undefined : onTold({ bit, text: both[bit]!.fib!, own: written }))} />
    </View>
  );
}

const PILL = { h: 44, gap: 18, apart: 10 };
/** A quieter thing to do with the sentence. */
interface Quiet {
  emoji: string;
  title: string;
  /** In more words, for VoiceOver. */
  label?: string;
  color: string;
  /** It's what they've settled on. */
  on?: boolean;
  hint?: string;
  disabled?: boolean;
  onPress(): void;
}
/** One or two of them side by side, right under the sentence: to leave it all true, or to say that it is; and to tell a better lie than Oo's. */
function Pills({ l, still, top, all }: { l: Layout; still: boolean; top: number; all: readonly Quiet[] }) {
  const grown = useGrown(1.15);
  const two = all.length > 1;
  const [side, between, emoji] = two ? [l.small ? 12 : 15, 7, 18] : [20, 9, 19];
  const words = all.reduce((n, x) => n + lineWidth(x.title), 0);
  const size = Math.min(two ? 16 : 16.5, (l.cw - 24 - (all.length - 1) * PILL.apart - all.length * (2 * side + between + emoji * 1.25)) / words / grown);
  return (
    <Up still={still} delay={620} style={{ left: l.left, width: l.cw, top, flexDirection: "row", justifyContent: "center", gap: PILL.apart }}>
      {all.map(({ emoji: picture, title, label, color, on, hint, disabled, onPress }, i) => (
        <Pressable
          key={i}
          onPress={() => {
            feel.tap();
            onPress();
          }}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={hint}
          accessibilityState={{ disabled, selected: on }}
          style={({ pressed }) => [styles.pill, { height: PILL.h, paddingHorizontal: side, gap: between, borderColor: on ? "#ffffff" : withAlpha(color, 0.85), backgroundColor: withAlpha(glassOf(color, on ? 0.44 : 0.2), 0.94), boxShadow: `0px 0px ${on ? 18 : 0}px ${withAlpha(color, on ? 0.6 : 0)}`, transform: [{ scale: pressed ? 0.96 : 1 }] }]}
        >
          <Text accessible={false} allowFontScaling={false} style={{ fontSize: emoji }}>
            {picture}
          </Text>
          <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={[styles.pillWord, { fontSize: size }]}>
            {title}
          </Text>
        </Pressable>
      ))}
    </Up>
  );
}

/** Something that comes up into its place. */
function Up({ still, delay = 0, style, children }: { still: boolean; delay?: number; style: { left: number; width: number; top: number; flexDirection?: "row"; justifyContent?: "center"; gap?: number }; children: ReactNode }) {
  const v = useArrive(still, delay, 420);
  return <Animated.View style={[{ position: "absolute", opacity: v, transform: [{ translateY: from01(v, 18, 0) }] }, style]}>{children}</Animated.View>;
}

/** The button along the bottom. */
function Button({ l, still, title, color, hint, disabled, onPress }: { l: Layout; still: boolean; title: string; color?: string; hint?: string; disabled: boolean; onPress(): void }) {
  return (
    <Up still={still} delay={420} style={{ left: l.left + 24, width: l.cw - 48, top: l.next.y }}>
      <GlassButton title={title} color={color} hint={hint} disabled={disabled} onPress={onPress} />
    </Up>
  );
}

/** A lie in your own words: the sentence at the top with a gap in it, which fills as you type, and the field right under it, over where the keyboard comes up. */
function Writing({ l, still, parts, bit, was, onDone, onBack }: { l: Layout; still: boolean; parts: readonly Part[]; bit: number; was: string; onDone(typed: string): void; onBack(): void }) {
  const [typed, setTyped] = useState(was);
  const left = roomLeft(typed);
  const come = useArrive(still, 0, 320);
  const text = neat(parts, bit, typed);
  const truth = isTrue(parts, bit, typed);
  const ok = text !== "" && !truth;
  const so = parts[bit]!.text;
  const title = `Instead of “${so.replace(/^“|[.”]+$/g, "")}”`;
  const note = truth ? "That’s still true! Make something up." : !left ? "That’s as long as it gets." : left < 8 ? `${left} ${left === 1 ? "letter" : "letters"} left` : " ";
  const grown = useGrown(1.1);
  const pad = l.small ? 11 : 16;
  const paneW = l.cw - (l.small ? 24 : 30);
  const top = l.hud.y + l.hud.h + 4;
  // (Whatever comes under the field is out of sight behind the keys.)
  const most = l.h * (l.h < 600 ? OVER_KEYS.small : OVER_KEYS.large) - top - FIELD.h - FIELD.gap - FIELD.under;
  const [size, rows, h] = useMemo(() => {
    const width = paneW - 2 * pad;
    // Only the gap is a tile here, and it's never narrower than a short word.
    const line = (lie: string, em: number) => asTold(parts, { bit, text: lie }).map((p, i): Part => (i === bit ? { text: lie, bit: true, em } : { text: p.text }));
    const long = line("x", Math.max(lineWidth("a very long and silly lie"), lineWidth(text) + 0.35));
    const n = fibSize(long, width, most - 2 * pad, SIZES.writing);
    const now = laidOut(line(text, Math.max(3.4, lineWidth(text) + 0.35)), width, n, true);
    // (As tall as the longest lie makes it, so the field stays where it is.)
    return [n, now, Math.max(laidOut(long, width, n, true).length, now.length) * TILE.lead * n + 2 * pad] as const;
  }, [parts, bit, text, paneW, pad, most]);
  // (With Return, the iPhone may still correct the last word: what counts is what's in the field by then.)
  const done = (now = typed) => {
    if (neat(parts, bit, now) !== "" && !isTrue(parts, bit, now)) onDone(now);
  };
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: come, transform: [{ translateY: from01(come, 40, 0) }] }]} pointerEvents="box-none">
      <Close l={l} label="Back to the sentence" back onPress={onBack} />
      <View pointerEvents="none" style={{ position: "absolute", left: l.left + 62, width: l.cw - 124, top: l.hud.y, height: l.hud.h, justifyContent: "center" }}>
        <Text allowFontScaling={false} accessibilityRole="header" numberOfLines={1} style={[styles.title, { fontSize: lineSize(title, l.cw - 124, 18, 12) }]}>
          {title}
        </Text>
      </View>
      <View style={{ position: "absolute", left: l.cx - paneW / 2, top, width: paneW, height: h }}>
        <Pane color={COLOR} pad={0} radius={22} solid={0.86} style={StyleSheet.absoluteFill} />
        <View accessible accessibilityLabel={bent(asTold(parts, { bit, text: text || "blank" }))} pointerEvents="none" style={StyleSheet.absoluteFill} />
        <Sentence
          rows={rows}
          size={size}
          tile={(b) => (
            <View key="gap" style={[styles.gap, { minWidth: size * ((b.em ?? 3.4) + 2 * TILE.pad), borderRadius: size * 0.4, borderColor: LIE, borderStyle: text ? "solid" : "dashed", backgroundColor: glassOf(LIE, text ? 0.42 : 0.16) }]}>
              <Text accessible={false} allowFontScaling={false} numberOfLines={1} style={[styles.word, { fontSize: size, lineHeight: size * TILE.tall }]}>
                {b.text || "\u00a0"}
              </Text>
            </View>
          )}
        />
      </View>
      <View style={{ position: "absolute", left: l.left + 16, width: l.cw - 32, top: top + h + FIELD.gap, height: FIELD.h, flexDirection: "row", gap: 9 }}>
        <TextInput
          value={typed}
          onChangeText={(now) => setTyped(trimmed(now))}
          maxLength={LONGEST}
          autoFocus
          autoCapitalize="none"
          returnKeyType="done"
          enablesReturnKeyAutomatically
          submitBehavior="submit"
          onSubmitEditing={(e) => done(trimmed(e.nativeEvent.text))}
          keyboardAppearance="dark"
          selectionColor={LIE}
          placeholder="Your very own lie"
          placeholderTextColor={N.text3}
          maxFontSizeMultiplier={1.15}
          accessibilityLabel={`A lie to go in place of ${so}`}
          style={[styles.input, { borderColor: withAlpha(truth ? GOLD : LIE, 0.9) }]}
        />
        <Pressable onPress={() => done()} disabled={!ok} accessibilityRole="button" accessibilityLabel="Done" style={({ pressed }) => [styles.done, { opacity: ok ? 1 : 0.4, transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
          <Text allowFontScaling={false} style={styles.doneWord}>
            Done
          </Text>
        </Pressable>
      </View>
      <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.1} numberOfLines={1} style={[styles.under, { left: l.left + 22, width: l.cw - 44, top: top + h + FIELD.gap + FIELD.h + 5, fontSize: lineSize(note, (l.cw - 44) / grown, 14, 11), color: truth ? GOLD : N.text2 }]}>
        {note}
      </Text>
    </Animated.View>
  );
}
const FIELD = { h: 48, gap: 14, under: 26 };

/** Before it's settled: looking, the bit Oo is burning (or their word being taken for it), or the lie, rose for a moment. */
type Beat = "look" | "burn" | "caught";

/**
 * The other one: the same sentence, with somebody's lie in it. They may ask whatever they want (Oo has an
 * idea or two), pick a bit, and have Oo burn it. If that's the lie, it bursts, and what's so drops into
 * its place; if it isn't, the lie gives itself away. And there may be none at all: then they're right to
 * say that they believe it, and whatever they burn was true.
 */
export function Finding({ l, still, hat, liar, turn, nth, lie, count, onBurned, onDone, onShake, onLeave }: { l: Layout; still: boolean; hat: Hat; liar: Hat; turn: PassTurn; /** Which turn it is, from 0, and as it's said (`count`). */ nth: number; /** None: it was left all true. */ lie: Lie | null; count: string; /** There's no taking it back from here. */ onBurned(found: boolean): void; onDone(): void; onShake(): void; onLeave(): void }) {
  const later = useLater();
  const { parts } = turn.story;
  const [picked, setPicked] = useState<Pick | null>(null);
  const [beat, setBeat] = useState<Beat>("look");
  const [spot, setSpot] = useState<Spot | null>(null);
  const [found, setFound] = useState<boolean | null>(null);
  const armed = useArmed("find", 900);
  const hitAt = useRef(0);
  const gone = useRef(false);
  const root = useRef<ComponentRef<typeof View>>(null);
  const tile = useRef<ComponentRef<typeof View> | null>(null);
  const lookX = useRef(new Animated.Value(0)).current;
  const lookY = useRef(new Animated.Value(0.6)).current;
  const words = useRef(new Animated.Value(1)).current;
  const { eye, ooY, headTop, headH, pad, paneW, roomTop, room } = placesFor(l, hat, l.next.y - (l.small ? 12 : 22) - PILL.h - PILL.gap);
  const fits = useMemo(() => {
    const width = paneW - 2 * pad;
    const told = asTold(parts, lie);
    const size = fibSize(told, width, room - 2 * pad, l.small ? SIZES.small : SIZES.large);
    const [before, after] = [laidOut(told, width, size, false), laidOut(parts, width, size, true)];
    const tall = (rows: number) => rows * TILE.lead * size + 2 * pad;
    return { told, size, before, after, h: tall(before.length), grown: tall(Math.max(before.length, after.length)) };
  }, [parts, lie, paneW, pad, room, l.small]);
  const paneTop = roomTop + Math.max(0, (room - fits.h) * 0.4);
  const middle = { x: l.cx, y: paneTop + fits.h / 2 };
  // (A line more for what's so only once it's out: until then an empty one would say that there's a lie.)
  const paneH = found && lie ? fits.grown : fits.h;
  const eyes = { x: l.cx - ooWidth(eye) / 2 + eye / 2, y: ooY + eye / 2, apart: eye * OO_SHAPE.apart };

  const pick = (bit: number, at: RefObject<ComponentRef<typeof View> | null>) => {
    if (beat !== "look") return;
    feel.tap();
    tile.current = at.current;
    setPicked(picked === bit ? null : bit);
  };
  const burn = () => {
    if (picked === null || beat !== "look") return;
    setBeat("burn");
    if (picked === "none") {
      // Their word for it: Oo looks across at whoever told it, and so do you.
      feel.tap();
      if (!still) glide(lookY, -1, 260).start();
      return later(believe, still ? 60 : SHOWN.believed);
    }
    const shoot = (at: Spot) => {
      setSpot(at);
      if (!still) {
        glide(lookX, Math.max(-1, Math.min(1, (at.x - l.cx) / (l.cw * 0.36))), 150).start();
        glide(lookY, 1, 150).start();
      }
      feel.beam();
      later(() => hit(at), still ? 60 : 330);
    };
    if (!tile.current || !root.current) return shoot(middle);
    tile.current.measureLayout(
      root.current,
      (x, y, w, h) => shoot({ x: x + w / 2, y: y + h / 2 }),
      () => shoot(middle),
    );
  };
  const believe = () => {
    const right = foundOut(lie, null);
    onBurned(right);
    if (right) setSpot(middle);
    settle(right);
  };
  const hit = (at: Spot) => {
    const right = foundOut(lie, picked as number);
    onBurned(right);
    if (!right) return settle(false);
    setBeat("caught");
    setSpot(at);
    feel.grab();
    later(() => settle(true), still ? 200 : SHOWN.caught);
  };
  const settle = (right: boolean) => {
    hitAt.current = Date.now();
    onShake();
    if (right) {
      feel.burst();
      later(() => feel.right(), 200);
      // The words dim for a blink as the line makes room for what's so.
      if (!still && lie) {
        words.setValue(0.12);
        glide(words, 1, 420, Easing.out(Easing.quad), 60).start();
      }
    } else feel.wrong();
    say(!lie ? (right ? "It was all true." : "It was all true. There was no lie.") : right ? `That was the lie. It’s really ${parts[lie.bit]!.text}` : `${picked === "none" ? "There was a lie:" : "That bit was true. The lie was"} ${lie.text}`);
    setFound(right);
    later(go, right ? SHOWN.found : SHOWN.missed);
  };
  const go = () => {
    if (gone.current) return;
    gone.current = true;
    onDone();
  };

  const mood: OoMood = found === null ? (beat === "caught" ? "wow" : "calm") : found ? "wow" : "oops";
  const head =
    found === null
      ? picked === null
        ? { text: "ONE LIE, OR NONE", under: grilled(turn.grill, liar), color: COLOR }
        : { text: "YOU SURE?", under: grilled(turn.sure, liar), color: picked === "none" ? TROO : LIE }
      : !lie
        ? { text: found ? "ALL TRUE" : "IT WAS ALL TRUE", under: found ? "Every word of it." : "Not one lie in there.", color: found ? GOLD : TROO }
        : found
          ? { text: "THAT’S THE LIE", under: "And here’s how it really goes.", color: GOLD }
          : picked === "none"
            ? { text: "THERE WAS A LIE", under: "This was it.", color: LIE }
            : { text: "THAT BIT WAS TRUE", under: "This was the lie.", color: LIE };
  const state = (bit: number) => {
    if (!lie) return found !== null ? "true" : bit === picked ? "picked" : "wait";
    if (found) return bit === lie.bit ? "fixed" : "rest";
    if ((found === false || beat === "caught") && bit === lie.bit) return "caught";
    if (found === false) return bit === picked ? "true" : "rest";
    return bit === picked ? "picked" : "wait";
  };
  const rows = found && lie ? fits.after : fits.before;
  const burned = lie && found;
  return (
    <View ref={root} collapsable={false} style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View pointerEvents="none" style={{ position: "absolute", left: l.cx - ooWidth(eye) / 2, top: ooY }}>
        <Oo size={eye} still={still} wear={hat.id} mood={mood} look={{ x: lookX, y: lookY }} />
      </View>
      <Head key={head.text} {...head} still={still} style={{ left: l.left + 16, width: l.cw - 32, top: headTop, height: headH }} small={l.small} />
      <View style={{ position: "absolute", left: l.cx - paneW / 2, top: paneTop, width: paneW, height: paneH }} pointerEvents="box-none">
        <Pane color={COLOR} pad={0} radius={22} solid={0.8} style={StyleSheet.absoluteFill} />
        <View accessible accessibilityLabel={burned ? mended(parts) : bent(fits.told)} pointerEvents="none" style={StyleSheet.absoluteFill} />
        <Sentence
          rows={rows}
          size={fits.size}
          dim={words}
          tile={(b) => {
            const so = found === true && b.bit === lie?.bit;
            return (
              // (What's so is a tile of its own: it drops into its place.)
              <FibTile key={`${so ? "so" : "bit"}${b.bit}${b.split ?? ""}`} bite={b} whole={so ? parts[b.bit]!.text : (fits.told[b.bit]!.fib ?? fits.told[b.bit]!.text)} size={fits.size} state={state(b.bit)} nth={parts.slice(0, b.bit).filter((p) => p.bit).length} still={still} dim={words} late={beat !== "caught"} disabled={beat !== "look"} onPress={(at) => pick(b.bit, at)} onTouch={(x) => (still ? undefined : glide(lookX, x, 160).start())} l={{ cx: l.cx, cw: l.cw }} />
            );
          }}
        />
      </View>
      {found === null ? <Pills l={l} still={still} top={paneTop + fits.h + PILL.gap} all={[{ emoji: "😇", title: "It’s all true", color: TROO, on: picked === "none", hint: "Says there’s no lie in it", disabled: beat !== "look", onPress: () => setPicked(picked === "none" ? null : "none") }]} /> : null}
      {found === null ? <Button key={picked === "none" ? "believe" : "burn"} l={l} still={still || picked !== null} title={picked === "none" ? "I BELIEVE YOU" : "BURN IT"} color={picked === "none" ? TROO : LIE} hint={picked === null ? "Pick the bit you don’t believe first" : picked === "none" ? "Says there’s no lie in it" : "Says that bit is the lie"} disabled={picked === null || !armed || beat !== "look"} onPress={burn} /> : null}
      {spot && beat !== "look" && picked !== "none" ? <Beams from={eyes} to={spot} color={found === false ? TROO : N.accent} still={still} /> : null}
      {found !== null ? <Pressable accessible={false} onPress={() => (Date.now() - hitAt.current > SHOWN.touch ? go() : undefined)} style={StyleSheet.absoluteFill} /> : null}
      {found !== null && spot ? <Burst x={spot.x} y={spot.y} reach={found ? 200 : 74} color={burned ? LIE : TROO} count={found ? 28 : 8} rings={found ? 3 : 1} still={still} seed={seedOfId(turn.story.id)} ms={found ? 1050 : 700} /> : null}
      <Close l={l} label="Leave the round" onPress={onLeave} />
      <Count l={l} count={count} double={turn.own && nth < TURNS} />
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  chunk: { flexDirection: "row", alignItems: "center" },
  word: { color: "#ffffff", fontWeight: "800" },
  count: { position: "absolute", color: N.text2, fontSize: 12, lineHeight: 16, textAlign: "right" },
  pill: { flexDirection: "row", alignItems: "center", borderRadius: 22, borderWidth: 1.4 },
  pillWord: { color: "#ffffff", fontWeight: "800" },
  title: { color: mix(COLOR, "#ffffff", 0.35), fontWeight: "800", textAlign: "center" },
  gap: { alignItems: "center", justifyContent: "center", borderWidth: 1.6 },
  // (In a browser a field has a width of its own that it won't go below, unless it's told.)
  input: { flex: 1, minWidth: 0, borderWidth: 1.6, borderRadius: 14, paddingHorizontal: 14, backgroundColor: "#0c1526", color: "#ffffff", fontSize: 18, fontWeight: "700" },
  done: { justifyContent: "center", borderRadius: 14, paddingHorizontal: 18, backgroundColor: N.accent },
  doneWord: { color: "#04201d", fontSize: 16.5, fontWeight: "900" },
  under: { position: "absolute", fontWeight: "700" },
});
