import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { withAlpha } from "../../lib/glass";
import { SHOT } from "../../lib/troolies/layout";
import type { Photo } from "../../lib/troolies/photos";
import type { Story } from "../../lib/troolies/types";
import { seeded } from "../../lib/stars";
import { Burst } from "./Burst";
import { feel } from "./feel";
import { LOST, WON, girth } from "./look";
import { bounce, from01, glide, useFloat, useLater, useTurn } from "./motion";
import { seedOfId } from "./round";

/**
 * The picture an answer opens on (Reveal.tsx). It fills the whole card at first, close up, and then
 * draws back to its place at the top as the story comes in under it. It's the real photo from the
 * page that settles the story, when there is one: dark at first, it comes up as the card turns. While
 * it's on its way, or when there's none, it's a scene of the story's own: its emoji floating in a
 * piece of space lit by the answer's color, with beams turning slowly behind it and small ones far
 * off. Everything's drawn flat, with the phone's animation thread doing the moving.
 */
export function Scene({ story, photo, ok, w, h, whole, clear, light, still, tale, onOpen }: {
  story: Story;
  photo: Photo | null;
  /** You got it: gold light; it got you: violet. */
  ok: boolean;
  /** Its size at rest, and how tall the card it fills at first is. */
  w: number;
  h: number;
  whole: number;
  /** Where nothing's written on it: from, and to, at first and at rest (points from its top). */
  clear: { from: number; first: number; rest: number };
  /** Where a scene's light is, at rest (points from its top): behind its emoji. */
  light: number;
  still: boolean;
  /** 0 while it fills the card, 1 at rest. */
  tale: Animated.Value;
  /** Tapped, when it's a photo: to see it whole. */
  onOpen(): void;
}) {
  const grown = Math.max(1, whole / h);
  // Close up, and then drawing back, held at its top edge.
  const zoom = useMemo(() => ({ transform: [{ translateY: from01(tale, (h * (grown - 1)) / 2, 0) }, { scale: from01(tale, grown, 1) }] }), [tale, h, grown]);
  const fog = useRef(new Animated.Value(still ? 0 : 1)).current;
  const show = useRef(new Animated.Value(0)).current;
  const later = useLater();
  // There from the start, the photo comes up as the card opens; come late, it fades in over the scene.
  const [ready] = useState(Boolean(photo));
  const [over, setOver] = useState(ready);
  useEffect(() => {
    if (!photo) return;
    glide(show, 1, ready ? 1 : 500).start();
    glide(fog, 0, still ? 1 : SHOT.comeUpMs, Easing.out(Easing.quad), ready ? 70 : 0).start();
    later(() => setOver(true), 700);
  }, [Boolean(photo)]); // eslint-disable-line react-hooks/exhaustive-deps
  // Big enough to cover its place whatever its shape; what's cut off a tall one is mostly its foot, since faces are up high.
  const cover = photo ? Math.max(w, h * photo.ratio) : w;
  const tall = photo ? cover / photo.ratio : h;
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, top: 0, width: w, height: h }}>
      {over && photo ? null : (
        <>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, zoom]}>
            <Space w={w} h={h} light={light} glow={ok ? GLOW.won : GLOW.lost} still={still} seed={seedOfId(story.id)} />
          </Animated.View>
          <Things story={story} color={ok ? WON : LOST} w={w} clear={clear} still={still} tale={tale} />
        </>
      )}
      {photo ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: show }, zoom]}>
          <Pressable
            onPress={() => {
              feel.tap();
              onOpen();
            }}
            accessibilityRole="imagebutton"
            accessibilityLabel={`The picture on ${story.source.name}’s page`}
            accessibilityHint="Shows it whole"
            style={{ width: w, height: h, overflow: "hidden", backgroundColor: FOG }}
          >
            <Image source={{ uri: photo.uri }} style={{ position: "absolute", left: (w - cover) / 2, top: (h - tall) * SHOT.up, width: cover, height: tall }} resizeMode="cover" />
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: FOG, opacity: fog }]} />
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
  );
}

/** What a photo is before it has come up. */
const FOG = "#140f1d";
/** A scene's light, from its middle out into the night, and its beams. (Gold goes dark by way of amber: straight into blue, it turns olive.) */
const GLOW = { won: { core: "#eeb544", mid: "#94591f", deep: "#141a35", beam: "#ffe9ad" }, lost: { core: "#a488f0", mid: "#5a4599", deep: "#17142f", beam: "#ded0ff" } } as const;
/** How many beams (each goes both ways) and stars there are. */
const LIT = { beams: 9, stars: 20 } as const;

/** The piece of space in a scene: its glow, its beams, and its stars. */
function Space({ w, h, light, glow, still, seed }: { w: number; h: number; light: number; glow: (typeof GLOW)["won" | "lost"]; still: boolean; seed: number }) {
  const turn = useTurn(still, 46000);
  const stars = useMemo(() => {
    const rand = seeded(seed);
    return Array.from({ length: LIT.stars }, () => ({ x: rand() * w, y: rand() * h, size: 1 + rand() * 1.7, bright: 0.35 + rand() * 0.6 }));
  }, [seed, w, h]);
  const far = Math.hypot(w, h);
  const at = { x: w / 2, y: light };
  const beam = `linear-gradient(180deg, ${withAlpha(glow.beam, 0)} 0%, ${withAlpha(glow.beam, 0.16)} 40%, ${withAlpha(glow.beam, 0.16)} 60%, ${withAlpha(glow.beam, 0)} 100%)`;
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: "hidden", backgroundColor: glow.deep, backgroundImage: `radial-gradient(circle at 50% ${Math.round((100 * light) / h)}%, ${glow.core} 0%, ${glow.mid} 40%, ${glow.deep} 88%)` }]}>
      <Animated.View style={{ position: "absolute", left: at.x - far / 2, top: at.y - far / 2, width: far, height: far, transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }}>
        {Array.from({ length: LIT.beams }, (_, i) => (
          <View key={i} style={{ position: "absolute", left: far / 2 - 17, top: 0, width: 34, height: far, transform: [{ rotate: `${(i * 180) / LIT.beams}deg` }], backgroundImage: beam }} />
        ))}
      </Animated.View>
      {stars.map((s, i) => (
        <View key={i} style={{ position: "absolute", left: s.x, top: s.y, width: s.size, height: s.size, borderRadius: s.size / 2, backgroundColor: "#ffffff", opacity: s.bright }} />
      ))}
    </View>
  );
}

/**
 * Where a scene's props stand around its emoji: how far to the side (shares of the picture's width),
 * how far down (shares of the emoji's size) at first, with the whole card to stand in, and at rest,
 * and how big (shares of the emoji's size) and how they lean (degrees).
 */
const PROPS = [
  { x: 0.3, y: 0.36, rest: 0.18, size: 0.62, turn: 9 },
  { x: -0.3, y: 0.18, rest: 0.08, size: 0.62, turn: -10 },
  { x: 0.23, y: -0.62, rest: -0.4, size: 0.44, turn: 14 },
] as const;

/** One of a scene's props: it pops out from behind the emoji to its place, and floats there. */
function Prop({ emoji, i, flip, big, w, first, rest, still, tale }: { emoji: string; i: number; flip: 1 | -1; big: number; w: number; first: { y: number; s: number }; rest: { y: number; s: number }; still: boolean; tale: Animated.Value }) {
  const out = useRef(new Animated.Value(still ? 1 : 0)).current;
  const float = useFloat(still, 2300 + i * 500);
  useEffect(() => {
    if (!still) bounce(out, 1, 5.5, 90, SHOT.popMs + 170 + i * 110).start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const at = PROPS[i]!;
  const size = big * at.size;
  const x = at.x * w * flip;
  return (
    <Animated.View
      style={{
        position: "absolute",
        left: -size,
        top: -size,
        width: size * 2,
        height: size * 2,
        alignItems: "center",
        justifyContent: "center",
        opacity: out.interpolate({ inputRange: [0, 0.2], outputRange: [0, 1], extrapolate: "clamp" }),
        transform: [{ translateX: from01(out, 0, x) }, { translateY: from01(tale, first.y + at.y * big * first.s, rest.y + at.rest * big * rest.s) }, { translateY: from01(float, -3, 3) }, { rotate: `${at.turn * flip}deg` }, { scale: Animated.multiply(out, from01(tale, first.s, rest.s)) }],
      }}
    >
      <Text allowFontScaling={false} style={{ fontSize: size * 0.84, lineHeight: size, textAlign: "center" }}>
        {emoji}
      </Text>
    </Animated.View>
  );
}

/** What floats in a scene: the story's emoji, up close, bouncing in with a burst, with its props popping out from behind it, or with none, small ones far behind it. */
function Things({ story, color, w, clear, still, tale }: { story: Story; color: string; w: number; clear: { from: number; first: number; rest: number }; still: boolean; tale: Animated.Value }) {
  const later = useLater();
  const pop = useRef(new Animated.Value(still ? 1 : 0)).current;
  const float = useFloat(still, 1900);
  const drift = useFloat(still, 4200);
  const [burst, setBurst] = useState(false);
  useEffect(() => {
    if (still) return;
    later(() => {
      setBurst(true);
      bounce(pop, 1, 4.2, 120).start();
    }, SHOT.popMs);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const big = SHOT.emoji;
  const first = { y: (clear.from + clear.first) / 2, s: Math.min(1, (clear.first - clear.from) / (big * 1.1)) };
  const rest = { y: (clear.from + clear.rest) / 2, s: Math.max(0.36, Math.min(1, (clear.rest - clear.from) / (big * 1.08))) };
  const afar = useMemo(() => {
    const rand = seeded(seedOfId(story.id) + 7);
    // One to each side and one more, clear of the middle.
    return [-1, 1, rand() < 0.5 ? -1 : 1].map((side, i) => ({ x: side * w * (i === 2 ? 0.2 + rand() * 0.06 : 0.31 + rand() * 0.11), y: (rand() - 0.5) * (i === 2 ? 0.5 : 0.9) + (i === 2 ? -0.35 : 0), size: (i === 2 ? 0.2 : 0.3) + rand() * 0.1, turn: Math.round((rand() - 0.5) * 70) }));
  }, [story.id, w]);
  const letter = (size: number) => [{ fontSize: size * 0.84, lineHeight: size, textAlign: "center" as const }, girth(story)];
  const at = (y: Animated.AnimatedInterpolation<number>, x: number) => [{ translateX: x }, { translateY: y }];
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { left: w / 2, width: 0 }]}>
      {story.props?.map((emoji, i) => (i < PROPS.length ? <Prop key={i} emoji={emoji} i={i} flip={seedOfId(story.id) % 2 ? 1 : -1} big={big} w={w} first={first} rest={rest} still={still} tale={tale} /> : null))}
      {(story.props?.length ? [] : afar).map((a, i) => {
        const size = big * a.size;
        const y = (spot: { y: number; s: number }) => spot.y + a.y * big * Math.max(0.7, spot.s);
        return (
          <Animated.View key={i} style={{ position: "absolute", left: -size, top: -size, width: size * 2, height: size * 2, alignItems: "center", justifyContent: "center", opacity: pop.interpolate({ inputRange: [0, 1], outputRange: [0, 0.5 - i * 0.08], extrapolate: "clamp" }), transform: [...at(from01(tale, y(first), y(rest)), a.x), { translateY: from01(drift, -5 + i * 4, 5 - i * 4) }, { rotate: `${a.turn}deg` }] }}>
            <Text allowFontScaling={false} style={letter(size)}>
              {story.emoji}
            </Text>
          </Animated.View>
        );
      })}
      {burst ? <Burst x={0} y={first.y} reach={big * 1.5} color={color} count={16} rings={1} still={still} seed={story.emoji.codePointAt(0)! % 90} ms={820} /> : null}
      <Animated.View
        style={{
          position: "absolute",
          left: -big * 0.7,
          top: -big / 2,
          width: big * 1.4,
          height: big,
          alignItems: "center",
          justifyContent: "center",
          opacity: pop.interpolate({ inputRange: [0, 0.25], outputRange: [0, 1], extrapolate: "clamp" }),
          transform: [...at(from01(tale, first.y, rest.y), 0), { translateY: from01(float, -4, 4) }, { rotate: float.interpolate({ inputRange: [0, 1], outputRange: ["-5deg", "5deg"] }) }, { scale: Animated.multiply(pop, from01(tale, first.s, rest.s)) }],
        }}
      >
        <Text allowFontScaling={false} style={letter(big)}>
          {story.emoji}
        </Text>
      </Animated.View>
    </View>
  );
}
