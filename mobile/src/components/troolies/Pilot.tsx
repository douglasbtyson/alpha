import { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, View } from "react-native";
import { withAlpha } from "../../lib/glass";
import type { Layout } from "../../lib/troolies/layout";
import { fitted } from "../../lib/troolies/looks";
import { bounce, from01, glide, useTurn } from "./motion";
import { Oo, hangOf, ooWidth, upOf, useWorn, type OoMood } from "./Oo";
import { Poke } from "./Poke";

export type Landed = "landed" | "perfect" | "crashed";

/** Where the word over a landing is, how big Oo is that stands on it (with room for a hat under the iPhone's own corner of the screen) and the lights under it, and how wide it all is. */
export const landingAt = (l: Layout) => ({ headY: l.hud.y + (l.small ? 46 : 64), pilot: l.small ? { eye: 28, room: 16 } : { eye: 40, room: 27 }, orb: l.small ? 46 : 56, wide: l.cw - 48 });

/** The word over a landing, coming down: a crash hits hard, and stays crooked. */
export function Down({ crashed, still, children }: { crashed: boolean; still: boolean; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (!still) bounce(v, 1, crashed ? 3 : 7, crashed ? 120 : 60).start();
  }, [v, crashed, still]);
  return <Animated.View style={{ opacity: from01(v, 0, 1), transform: [{ translateY: from01(v, crashed ? -120 : -34, 0, true) }, { rotate: crashed ? v.interpolate({ inputRange: [0, 1], outputRange: ["16deg", "-4deg"] }) : "0deg" }] }}>{children}</Animated.View>;
}

/** When Oo comes down (ms), how long a bow takes each way, and how far it's thrown over in a crash. */
const DOWN = { at: 260, bowMs: 270, tilt: 13 };

/**
 * Oo at the end of a flight, standing on the word over the landing. It drops in and winks at a flight
 * that landed, takes two bows for a perfect one, and sits there crooked, dizzy and smoking after a crash.
 * `eye`: how tall its eyes are, with `room` over them for a hat (points). `cheer`: the score is settled.
 */
export function Pilot({ how, eye, room, cheer, still }: { how: Landed; eye: number; room: number; cheer: boolean; still: boolean }) {
  const on = useWorn();
  // (Higher for what hangs down under Oo, a helmet's collar or a mustache: it would be behind the word.)
  const hang = hangOf(on);
  const { eye: size, down } = fitted(eye, upOf(on) + hang, room);
  const drop = useRef(new Animated.Value(still ? 1 : 0)).current;
  const bow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!still) bounce(drop, 1, how === "crashed" ? 4 : 5, how === "crashed" ? 150 : 80, DOWN.at).start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!cheer || still || how !== "perfect") return;
    const ease = Easing.inOut(Easing.cubic);
    const a = Animated.sequence([1, 0, 1, 0].map((to) => glide(bow, to, DOWN.bowMs + (to ? 0 : 70), ease, to ? 90 : 160)));
    a.start();
    return () => a.stop();
  }, [cheer, still, how, bow]);
  const crashed = how === "crashed";
  const mood: OoMood = crashed ? "dizzy" : cheer ? "wink" : "calm";
  const moves = useMemo(
    () => ({
      opacity: drop.interpolate({ inputRange: [0, 0.2], outputRange: [0, 1], extrapolate: "clamp" as const }),
      transform: [
        { translateY: Animated.add(from01(drop, -90, 0, true), from01(bow, 0, size * 0.2)) },
        { rotate: bow.interpolate({ inputRange: [0, 1], outputRange: [crashed ? `${DOWN.tilt}deg` : "0deg", crashed ? `${DOWN.tilt}deg` : "17deg"] }) },
        { scaleY: from01(bow, 1, 0.84) },
      ],
    }),
    [drop, bow, crashed, size],
  );
  return (
    <View pointerEvents="box-none" style={{ alignSelf: "center", width: ooWidth(eye), height: eye, paddingTop: down, marginTop: -size * hang, alignItems: "center" }}>
      {crashed && !still ? [0, 1, 2].map((i) => <Smoke key={i} i={i} x={ooWidth(eye) / 2} y={down} size={size} />) : null}
      <Animated.View style={moves}>
        <Poke still={still} size={size}>
          {(poked) => <Oo size={size} still={still} mood={poked ?? mood} />}
        </Poke>
      </Animated.View>
    </View>
  );
}

/** One of the puffs of smoke over a crash: it comes off Oo, swells and thins out as it rises. */
function Smoke({ i, x, y, size }: { i: number; x: number; y: number; size: number }) {
  const t = useTurn(false, 1900 + i * 260);
  const r = size * (0.42 + i * 0.07);
  const side = [-0.36, 0.22, 0.52][i]! * size;
  const rise = useMemo(
    () => ({
      opacity: t.interpolate({ inputRange: [0, 0.16, 0.6, 1], outputRange: [0, 0.5, 0.26, 0] }),
      transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [side, side + (i % 2 ? -11 : 13)] }) }, { translateY: from01(t, size * 0.25, -size * 1.15) }, { scale: from01(t, 0.4, 1.5) }],
    }),
    [t, side, size, i],
  );
  return <Animated.View pointerEvents="none" style={[{ position: "absolute", left: x - r / 2, top: y - r / 2, width: r, height: r, borderRadius: r / 2, backgroundImage: `radial-gradient(circle at 42% 38%, ${withAlpha("#cbd5e1", 0.95)} 0%, ${withAlpha("#64748b", 0.7)} 60%, ${withAlpha("#64748b", 0)} 100%)` }, rise]} />;
}
