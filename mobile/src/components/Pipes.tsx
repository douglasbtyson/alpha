import { StyleSheet, View } from "react-native";
import { mix, withAlpha } from "../lib/glass";
import { useColors } from "../lib/theme";
import { PIPE, pathPieces, pathUpTo, type Point } from "../lib/tree3d";

/**
 * The 3D pipes that join the screens: the family-tree pipes from a scoop's screen to its children,
 * the stem to an open child's screen, and the arm from My HQ to each scoop. All the same width
 * (`PIPE`), running only straight across or straight up and down, shaded round, with ball joints at
 * the corners and collars where they meet a screen.
 */

/** A small bright light with a glow, running along a pipe while a screen opens or the view moves along it. */
export function Spark({ at, color, opacity }: { at: { x: number; y: number }; color: string; opacity: number }) {
  if (opacity <= 0.01) return null;
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: at.x - 5,
        top: at.y - 5,
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: "#ffffff",
        opacity,
        boxShadow: `0px 0px 8px 3px ${withAlpha(color, 0.95)}, 0px 0px 18px 6px ${withAlpha(color, 0.45)}`,
      }}
    />
  );
}

/** The pipes' metal, when they aren't lit: between the theme's strong border and its gray text. */
export function pipeMetal(c: ReturnType<typeof useColors>): string {
  return mix(c.borderStrong, c.text3, 0.5);
}

/**
 * Shading across a pipe, so it reads as round metal lit from the top left (as the spheres are): a
 * shadow at one edge, a bright streak a third of the way across, and a deeper shadow at the other edge.
 */
const SHADE = (dir: "to right" | "to bottom") =>
  `linear-gradient(${dir}, rgba(0, 0, 0, 0.4) 0%, rgba(0, 0, 0, 0.06) 16%, rgba(255, 255, 255, 0.72) 33%, rgba(255, 255, 255, 0.12) 52%, rgba(0, 0, 0, 0.14) 74%, rgba(0, 0, 0, 0.55) 100%)`;
const SHADE_ACROSS = SHADE("to right");
const SHADE_DOWN = SHADE("to bottom");
/** A ball joint's shine: bright at the top left, darker round the far side. */
const BALL = "radial-gradient(circle at 35% 30%, rgba(255, 255, 255, 0.9) 0%, rgba(255, 255, 255, 0.28) 28%, rgba(255, 255, 255, 0) 52%, rgba(0, 0, 0, 0.5) 100%)";
/** The shadow a pipe casts on the sky behind it. */
const PIPE_SHADOW = "0px 2px 3px rgba(0, 0, 0, 0.35)";
/** A ball joint at a corner is this much wider than the pipe; a collar, where a pipe meets a screen, this wide and tall. */
export const JOINT = PIPE * 1.6;
export const COLLAR_W = PIPE * 2.6;
export const COLLAR_H = PIPE * 1.1;

/**
 * A straight piece of 3D pipe from a to b, running straight down or straight across (never at a
 * slant), with round ends, shaded round across its width. With `along`, its color goes from the
 * first (at a) to the second (at b): the lit pipe, violet to blue.
 */
export function Pipe({ a, b, color, along: grad, opacity = 1 }: { a: Point; b: Point; color: string; along?: [string, string]; opacity?: number }) {
  const down = Math.abs(b.y - a.y) >= Math.abs(b.x - a.x);
  const len = down ? Math.abs(b.y - a.y) : Math.abs(b.x - a.x);
  if (len < 0.5 || opacity <= 0.01) return null;
  const r = PIPE / 2;
  const dir = down ? (b.y >= a.y ? "to bottom" : "to top") : b.x >= a.x ? "to right" : "to left";
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: (down ? a.x : Math.min(a.x, b.x)) - r,
        top: (down ? Math.min(a.y, b.y) : a.y) - r,
        width: down ? PIPE : len + PIPE,
        height: down ? len + PIPE : PIPE,
        borderRadius: r,
        backgroundColor: grad ? grad[0] : color,
        backgroundImage: grad ? `linear-gradient(${dir}, ${grad[0]}, ${grad[1]})` : undefined,
        boxShadow: PIPE_SHADOW,
        opacity,
      }}
    >
      <View style={[StyleSheet.absoluteFill, { borderRadius: r, backgroundImage: down ? SHADE_ACROSS : SHADE_DOWN }]} />
    </View>
  );
}

/** A ball joint where two pipes meet at a corner, shining at the top left. */
export function Joint({ at, color, opacity = 1 }: { at: Point; color: string; opacity?: number }) {
  if (opacity <= 0.01) return null;
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", left: at.x - JOINT / 2, top: at.y - JOINT / 2, width: JOINT, height: JOINT, borderRadius: JOINT / 2, backgroundColor: color, boxShadow: PIPE_SHADOW, opacity }}
    >
      <View style={[StyleSheet.absoluteFill, { borderRadius: JOINT / 2, backgroundImage: BALL }]} />
    </View>
  );
}

/**
 * A collar where a pipe meets a screen: a short, wider piece of pipe lying across it (`upright`:
 * standing on a screen's side, for a pipe coming in from the side).
 */
export function Collar({ at, color, opacity = 1, upright = false }: { at: Point; color: string; opacity?: number; upright?: boolean }) {
  if (opacity <= 0.01) return null;
  const w = upright ? COLLAR_H : COLLAR_W;
  const h = upright ? COLLAR_W : COLLAR_H;
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", left: at.x - w / 2, top: at.y - h / 2, width: w, height: h, borderRadius: 2.5, backgroundColor: color, boxShadow: PIPE_SHADOW, opacity }}
    >
      <View style={[StyleSheet.absoluteFill, { borderRadius: 2.5, backgroundImage: upright ? SHADE_ACROSS : SHADE_DOWN }]} />
    </View>
  );
}

/**
 * A whole route of pipe: metal, with a ball at each corner, lit from its start as far as `reach`
 * (0–1 of its length), violet at the start to blue at the end, with a light running at the tip
 * while it goes. `lit` fades the light; `opacity` the whole route.
 */
export function Arm({ route, reach, lit, opacity = 1, spark = true }: { route: Point[]; reach: number; lit: number; opacity?: number; spark?: boolean }) {
  const c = useColors();
  if (opacity <= 0.01 || route.length < 2) return null;
  const metal = pipeMetal(c);
  const pieces = pathPieces(route);
  const corners = route.slice(1, -1);
  const glowing = lit > 0.01 && reach > 0.001;
  const shown = glowing ? pathUpTo(route, reach) : null;
  return (
    <>
      {pieces.map((piece, n) => (
        <Pipe key={`p${n}`} a={piece.a} b={piece.b} color={metal} opacity={opacity} />
      ))}
      {corners.map((p, n) => (
        <Joint key={`j${n}`} at={p} color={metal} opacity={opacity} />
      ))}
      {shown?.pieces.map((piece, n) => (
        <Pipe
          key={`l${n}`}
          a={piece.a}
          b={piece.b}
          color={c.hue.blue}
          along={[mix(c.hue.violet, c.hue.blue, piece.from), mix(c.hue.violet, c.hue.blue, piece.to)]}
          opacity={opacity * lit}
        />
      ))}
      {glowing
        ? corners.map((p, n) => {
            const at = pieces[n]?.to ?? 1;
            return at <= reach ? <Joint key={`lj${n}`} at={p} color={mix(c.hue.violet, c.hue.blue, at)} opacity={opacity * lit} /> : null;
          })
        : null}
      {shown && spark && reach < 0.995 ? <Spark at={shown.tip} color={c.hue.blue} opacity={opacity * lit * Math.sin(Math.PI * Math.max(0.15, reach))} /> : null}
    </>
  );
}
