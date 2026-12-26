import { useMemo, type ReactNode } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { seeded } from "../../lib/stars";
import { emojiIn } from "../../lib/troolies/fishy";
import { boxOf, spotOf, unitOf, type Box } from "../../lib/troolies/picture";
import type { Drawn, Place, Post } from "../../lib/troolies/types";
import { useArrive, from01 } from "./motion";

/** Where a post's picture was taken: its sky or wall, and what's at its foot (from how far down, in shares of its height; `hill`: rounded). `belt`: a strip of something else above that. */
interface Scenery {
  sky: string;
  ground?: { color: string; at: number; hill?: true };
  belt?: { color: string; from: number };
  stars?: true;
  road?: true;
}
const PLACES: Record<Place, Scenery> = {
  day: { sky: "linear-gradient(180deg, #6fc0f2 0%, #d8f1ff 78%)", ground: { color: "#7dbd62", at: 0.72, hill: true } },
  night: { sky: "linear-gradient(180deg, #0a1433 0%, #2b4478 100%)", ground: { color: "#17332c", at: 0.8, hill: true }, stars: true },
  space: { sky: "radial-gradient(circle at 34% 28%, #35337a 0%, #0b1030 74%)", stars: true },
  sea: { sky: "linear-gradient(180deg, #9dbcd2 0%, #e2ecf2 70%)", ground: { color: "#235a80", at: 0.68 }, belt: { color: "#2f6f99", from: 0.62 } },
  beach: { sky: "linear-gradient(180deg, #7fd0f2 0%, #e4f7ff 60%)", ground: { color: "#efd7a0", at: 0.6 }, belt: { color: "#3b9fc8", from: 0.46 } },
  snow: { sky: "linear-gradient(180deg, #8fabc6 0%, #dfe9f2 80%)", ground: { color: "#f8fbff", at: 0.72, hill: true } },
  street: { sky: "linear-gradient(180deg, #86c2ea 0%, #e6f4fc 72%)", ground: { color: "#59616c", at: 0.76 }, belt: { color: "#a7b39b", from: 0.7 }, road: true },
  dusk: { sky: "linear-gradient(180deg, #37275f 0%, #a9506f 62%, #f0a262 100%)", ground: { color: "#2b2938", at: 0.82, hill: true } },
  storm: { sky: "linear-gradient(180deg, #4d5c71 0%, #9cabba 100%)", ground: { color: "#557990", at: 0.66 }, belt: { color: "#6b90a6", from: 0.6 } },
  desert: { sky: "linear-gradient(180deg, #e7b183 0%, #fae7c6 78%)", ground: { color: "#cc9b5f", at: 0.76 } },
  indoors: { sky: "linear-gradient(180deg, #eee2cd 0%, #dfceb3 100%)", ground: { color: "#a57b52", at: 0.8 }, belt: { color: "#f6eddc", from: 0.77 } },
  arcade: { sky: "linear-gradient(180deg, #1f1243 0%, #45226e 100%)", ground: { color: "#120a2a", at: 0.82 }, belt: { color: "#e44cc0", from: 0.805 } },
  studio: { sky: "linear-gradient(180deg, #4ccb6c 0%, #35ab51 100%)", ground: { color: "#7d838d", at: 0.84 } },
  paper: { sky: "linear-gradient(180deg, #f2e5c6 0%, #e3cf9f 100%)" },
};

/** What a sign looks like there: its board, its letters, its edge. */
const BOARD = { fill: "#fffdf6", ink: "#1d232e", edge: "#2f3846" };
const BOARDS: Partial<Record<Place, typeof BOARD>> = {
  street: { fill: "#15693f", ink: "#ffffff", edge: "#e9f5ee" },
  snow: { fill: "#7a4f2c", ink: "#fff4e2", edge: "#5a3819" },
  day: { fill: "#ffc83d", ink: "#1d1a10", edge: "#1d1a10" },
  arcade: { fill: "#140b31", ink: "#ff8fe0", edge: "#ff5fd0" },
  studio: { fill: "#c62828", ink: "#ffffff", edge: "#ffd7d7" },
  sea: { fill: "#10223a", ink: "#ffd98a", edge: "#d9a94a" },
};

/** The picture on a made-up post: a place, and what's in it, each thing popping up where it belongs. `thing` draws what a tap on it does around it. */
export function PostPicture({ post, w, h, still, thing }: { post: Post; w: number; h: number; still: boolean; thing(d: Drawn, i: number, drawn: ReactNode): ReactNode }) {
  const at = PLACES[post.place];
  const unit = unitOf(w, h);
  const stars = useMemo(() => {
    if (!at.stars) return [];
    const rand = seeded(11);
    return Array.from({ length: 26 }, () => ({ x: rand(), y: rand() * 0.9, size: 1 + rand() * 1.6, bright: 0.35 + rand() * 0.6 }));
  }, [at.stars]);
  return (
    <View style={[StyleSheet.absoluteFill, styles.frame, { backgroundImage: at.sky }]}>
      {stars.map((s, i) => (
        <View key={i} pointerEvents="none" style={{ position: "absolute", left: s.x * w, top: s.y * h, width: s.size, height: s.size, borderRadius: s.size / 2, backgroundColor: "#ffffff", opacity: s.bright }} />
      ))}
      {at.belt ? <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: at.belt.from * h, bottom: 0, backgroundColor: at.belt.color }} /> : null}
      {at.ground?.hill ? <View pointerEvents="none" style={{ position: "absolute", left: -w * 0.3, width: w * 1.6, top: at.ground.at * h, height: w, borderRadius: w * 0.8, borderTopLeftRadius: w * 0.8, borderTopRightRadius: w * 0.8, backgroundColor: at.ground.color }} /> : null}
      {at.ground ? <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: (at.ground.at + (at.ground.hill ? 0.14 : 0)) * h, bottom: 0, backgroundColor: at.ground.color }} /> : null}
      {at.road ? (
        <View pointerEvents="none" style={[styles.road, { top: 0.885 * h }]}>
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} style={styles.dash} />
          ))}
        </View>
      ) : null}
      {post.drawn.map((d, i) => {
        const box = boxOf(d, unit);
        return (
          <Placed key={i} turn={d.turn} i={i} at={{ ...spotOf(d, box, w, h), width: box.w, height: box.h }} still={still}>
            {thing(d, i, <Look d={d} box={box} place={post.place} />)}
          </Placed>
        );
      })}
    </View>
  );
}

/** A thing in its place in the picture, popping up as the post comes in. */
function Placed({ at, turn = 0, i, still, children }: { at: { left: number; top: number; width: number; height: number }; turn?: number; i: number; still: boolean; children: ReactNode }) {
  const come = useArrive(still, 420 + i * 110, 420, true);
  return (
    <Animated.View pointerEvents="box-none" style={[{ position: "absolute", opacity: come.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: "clamp" }), transform: [{ rotate: `${turn}deg` }, { scale: from01(come, 0.5, 1, true) }] }, at]}>
      {children}
    </Animated.View>
  );
}

/** A thing itself. */
function Look({ d, box, place }: { d: Drawn; box: Box; place: Place }) {
  const board = BOARDS[place] ?? BOARD;
  const { letter } = box;
  switch (d.as) {
    case "print":
      return (
        <View style={[styles.middle, styles.print]}>
          <Text allowFontScaling={false} numberOfLines={1} style={{ color: "#ffffff", fontSize: letter, lineHeight: letter * 1.3, fontWeight: "700", letterSpacing: 0.2 }}>
            {d.text}
          </Text>
        </View>
      );
    case "sign":
      return (
        <View style={[styles.middle, { borderRadius: letter * 0.3, borderWidth: Math.max(1.5, letter * 0.1), borderColor: board.edge, backgroundColor: board.fill, boxShadow: "0px 2px 5px rgba(0, 0, 0, 0.35)" }]}>
          <Text allowFontScaling={false} numberOfLines={1} style={{ color: board.ink, fontSize: letter, lineHeight: letter * 1.25, fontWeight: "900" }}>
            {d.text}
          </Text>
        </View>
      );
    case "board":
      return (
        <View style={[styles.middle, { borderRadius: 3, borderWidth: Math.max(3, letter * 0.2), borderColor: "#9b6b3d", backgroundColor: "#24483a", boxShadow: "0px 2px 5px rgba(0, 0, 0, 0.35)" }]}>
          <Text allowFontScaling={false} numberOfLines={1} style={{ color: "#f4f7ee", fontSize: letter, lineHeight: letter * 1.25, fontWeight: "700" }}>
            {d.text}
          </Text>
        </View>
      );
    case "ticket":
      return (
        <View style={[styles.middle, { flexDirection: "row", justifyContent: "flex-start", borderRadius: letter * 0.4, overflow: "hidden", backgroundColor: "#ffffff", boxShadow: "0px 2px 5px rgba(0, 0, 0, 0.35)" }]}>
          <View style={[styles.stub, { width: letter * 1.5 }]}>
            <Text allowFontScaling={false} style={{ fontSize: letter * 0.8, color: "#ffffff" }}>
              ✈
            </Text>
          </View>
          <View style={{ flex: 1, alignItems: "center", gap: letter * 0.18 }}>
            <Text allowFontScaling={false} numberOfLines={1} style={{ color: "#15233d", fontSize: letter, lineHeight: letter * 1.2, fontWeight: "900" }}>
              {d.text}
            </Text>
            <View style={{ flexDirection: "row", gap: 1.5 }}>
              {[2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 3, 1].map((w, i) => (
                <View key={i} style={{ width: w * 0.8, height: letter * 0.42, backgroundColor: "#15233d" }} />
              ))}
            </View>
          </View>
        </View>
      );
    case "melt":
      return (
        <View style={[styles.middle, { flexDirection: "row", borderRadius: letter * 0.26, borderWidth: 1.5, borderColor: "#5b2130", backgroundColor: "#23141f", boxShadow: "0px 2px 5px rgba(0, 0, 0, 0.4)" }]}>
          {[...d.text].map((c, i) => {
            const sag = MELT[i % MELT.length]!;
            return (
              <View key={i} style={{ alignItems: "center", marginHorizontal: letter * 0.05, transform: [{ translateY: sag.y * letter }, { rotate: `${sag.turn}deg` }, { scaleY: sag.tall }] }}>
                <Text allowFontScaling={false} style={{ color: "#ff6b81", fontSize: letter, lineHeight: letter * 1.1, fontWeight: "900" }}>
                  {c}
                </Text>
                {/* What has run down from it. */}
                <View style={{ position: "absolute", top: letter * 0.86, left: `${sag.drip}%`, width: Math.max(2, letter * 0.13), height: letter * sag.run, borderRadius: letter * 0.1, backgroundColor: "#ff6b81" }} />
              </View>
            );
          })}
        </View>
      );
    case "ghost": {
      const [a, b = a] = emojiIn(d.text);
      const size = box.h;
      return (
        <View style={StyleSheet.absoluteFill}>
          {/* (Back to back, and the one's back is the other's: two fronts.) */}
          <Emoji text={b!} size={size} style={{ position: "absolute", left: size * 0.46, top: 0, transform: [{ scaleX: -1 }] }} />
          <Emoji text={a!} size={size} style={{ position: "absolute", left: 0, top: 0 }} />
        </View>
      );
    }
    case "hand":
      return <Hand size={box.h} />;
    case "melon":
      return <Melon size={box.h} />;
    case "ring":
      return <Ring size={box.h} />;
    case "trampoline":
      return <Trampoline w={box.w} h={box.h} />;
    case "shadow":
      return (
        <View style={{ position: "absolute", left: 0, top: (box.h - box.w) / 2, width: box.w, height: box.w, borderRadius: box.w / 2, backgroundImage: "radial-gradient(circle at 50% 50%, rgba(18, 24, 30, 0.66) 0%, rgba(18, 24, 30, 0.58) 48%, rgba(18, 24, 30, 0) 70%)", transform: [{ scaleY: box.h / box.w }] }} />
      );
    default: {
      const all = emojiIn(d.text);
      return (
        <View style={[StyleSheet.absoluteFill, { flexDirection: "row", justifyContent: "center" }]}>
          {all.map((e, i) => (
            <Emoji key={i} text={e} size={box.h} style={[{ marginLeft: i ? -box.h * 0.26 : 0 }, d.flip || d.wide ? { transform: [{ scaleX: (d.flip ? -1 : 1) * (d.wide ?? 1) }] } : null]} />
          ))}
        </View>
      );
    }
  }
}

/** How each letter of a melting sign hangs: how far down (shares of its size), how it leans, how it's stretched, where its drip is (percent of its width) and how long. */
const MELT = [
  { y: 0, turn: -3, tall: 1, drip: 62, run: 0.24 },
  { y: 0.14, turn: 7, tall: 1.12, drip: 40, run: 0.5 },
  { y: 0.05, turn: -9, tall: 1.05, drip: 44, run: 0.34 },
  { y: 0.22, turn: 12, tall: 1.2, drip: 20, run: 0.6 },
  { y: 0.1, turn: -6, tall: 1.1, drip: 56, run: 0.3 },
] as const;

/** (In a box wider than it is: an iPhone's emoji are a quarter wider than their size, and it draws nothing outside a text's own box.) */
function Emoji({ text, size, style }: { text: string; size: number; style?: object }) {
  return (
    <Text allowFontScaling={false} style={[{ width: size * 1.3, height: size, marginHorizontal: size * -0.15, fontSize: size * 0.84, lineHeight: size, textAlign: "center" }, style]}>
      {text}
    </Text>
  );
}

/** A hand waving, in the yellow of the iPhone's own: four fingers, a thumb, and one more. */
function Hand({ size }: { size: number }) {
  const wide = size * 0.13;
  const skin = { position: "absolute" as const, backgroundColor: "#ffcd4a", borderWidth: 1, borderColor: "#d99a1c" };
  const fingers = [
    { x: 0.13, y: 0.13, long: 0.5, turn: -16 },
    { x: 0.27, y: 0.03, long: 0.56, turn: -8 },
    { x: 0.41, y: 0, long: 0.58, turn: 0 },
    { x: 0.55, y: 0.03, long: 0.56, turn: 8 },
    { x: 0.69, y: 0.13, long: 0.5, turn: 16 },
  ];
  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={[skin, { left: size * -0.02, top: size * 0.5, width: wide * 1.08, height: size * 0.36, borderRadius: wide, transform: [{ rotate: "-48deg" }] }]} />
      {fingers.map((f, i) => (
        <View key={i} style={[skin, { left: f.x * size * 0.95, top: f.y * size, width: wide, height: f.long * size, borderRadius: wide / 2, transform: [{ rotate: `${f.turn}deg` }] }]} />
      ))}
      <View style={[skin, { left: size * 0.14, top: size * 0.42, width: size * 0.58, height: size * 0.54, borderRadius: size * 0.24, borderColor: "transparent" }]} />
    </View>
  );
}

/** Half a watermelon, seen from its cut side, in the wrong color. */
function Melon({ size }: { size: number }) {
  const round = (share: number, color: string) => ({ position: "absolute" as const, left: (size * (1 - share)) / 2, top: (size * (1 - share)) / 2, width: size * share, height: size * share, borderRadius: (size * share) / 2, backgroundColor: color });
  const seeds = [
    [0.5, 0.3, 0], [0.32, 0.4, -40], [0.68, 0.4, 40], [0.3, 0.6, -70], [0.7, 0.6, 70], [0.42, 0.72, -20], [0.58, 0.72, 20], [0.5, 0.52, 0],
  ] as const;
  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={[round(1, "#1f7a3f"), { boxShadow: "0px 3px 6px rgba(0, 0, 0, 0.35)" }]} />
      <View style={round(0.9, "#e9f7d8")} />
      <View style={[round(0.8, "#2f9df4"), { backgroundImage: "radial-gradient(circle at 42% 36%, #7cc8ff 0%, #2f9df4 52%, #1c7ad6 100%)" }]} />
      {seeds.map(([x, y, turn], i) => (
        <View key={i} style={{ position: "absolute", left: x * size - size * 0.018, top: y * size - size * 0.03, width: size * 0.036, height: size * 0.06, borderRadius: size * 0.02, backgroundColor: "#0d1b2e", transform: [{ rotate: `${turn}deg` }] }} />
      ))}
    </View>
  );
}

/** The Sun with the Moon in front of it, all but its rim. */
function Ring({ size }: { size: number }) {
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2, borderWidth: size * 0.09, borderColor: "#ffc04d", backgroundColor: "#1a1330", boxShadow: "0px 0px 18px rgba(255, 170, 60, 0.95), 0px 0px 40px rgba(255, 130, 40, 0.6), inset 0px 0px 8px rgba(255, 190, 90, 0.7)" }}
    />
  );
}

/** A trampoline, seen from a little above: its legs, its rim and its mat. */
function Trampoline({ w, h }: { w: number; h: number }) {
  const flat = h * 0.62;
  const oval = (wide: number, tall: number, top: number, color: string, edge?: string) => (
    <View style={{ position: "absolute", left: (w - wide) / 2, top: top - (wide - tall) / 2, width: wide, height: wide, borderRadius: wide / 2, backgroundColor: color, borderWidth: edge ? wide * 0.035 : 0, borderColor: edge, transform: [{ scaleY: tall / wide }] }} />
  );
  return (
    <View style={StyleSheet.absoluteFill}>
      {[0.12, 0.36, 0.64, 0.88].map((x, i) => (
        <View key={x} style={{ position: "absolute", left: x * w - 2, top: flat * (i === 1 || i === 2 ? 0.8 : 0.5), width: 4, height: h - flat * (i === 1 || i === 2 ? 0.8 : 0.5), borderRadius: 2, backgroundColor: "#8f9bb0" }} />
      ))}
      {oval(w, flat, 0, "#2f6fd6", "#5b98f5")}
      {oval(w * 0.82, flat * 0.78, flat * 0.11, "#10192c")}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: "hidden", borderRadius: 11 },
  middle: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  print: { borderRadius: 3, backgroundColor: "rgba(8, 12, 22, 0.62)" },
  stub: { alignSelf: "stretch", alignItems: "center", justifyContent: "center", backgroundColor: "#2f6fd6" },
  road: { position: "absolute", left: 0, right: 0, height: 3, flexDirection: "row", justifyContent: "space-around" },
  dash: { width: "11%", height: 3, borderRadius: 1.5, backgroundColor: "#f3e6b0" },
});
