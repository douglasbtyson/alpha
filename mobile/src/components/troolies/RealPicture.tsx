import { useEffect, useRef } from "react";
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { PRINT, printSize, type Layout } from "../../lib/troolies/layout";
import type { Photo } from "../../lib/troolies/photos";
import type { Story } from "../../lib/troolies/types";
import { feel } from "./feel";
import { bounce, from01, glide, useFloat, useLater } from "./motion";
import { usePhoto, useWantPhotos } from "./photos";

/**
 * The real picture of a story, from the page that settles it. It comes out from under the answer's
 * glass the way a photo comes out of an instant camera, dark at first, and comes up as you look; tap
 * it to see it big. Where there's no room under the glass it's a small one on its corner, in the
 * emoji's place. Without one, nothing's missing: the emoji is there.
 */

/** Where a print rests: its middle, its share of full size, and how far it's turned (degrees). */
export interface PrintAt {
  x: number;
  y: number;
  scale: number;
  tilt: number;
}

/** How long it waits for the story to have come in, comes out, comes up, and opens and closes (ms). */
const MS = { wait: 480, out: 1000, comeUp: 2000, open: 420, close: 300 };
export const TILT = { under: -3.5, corner: 7 };

/** The photo on its paper, at full size. `fog`: how much of it is still to come up. */
function Paper({ photo, story, size, fog }: { photo: Photo; story: Story; size: { w: number; h: number }; fog?: Animated.Value }) {
  return (
    <View style={[styles.paper, { width: size.w, height: size.h }]}>
      <View style={{ height: size.h - PRINT.edge - PRINT.foot, borderRadius: 3, overflow: "hidden", backgroundColor: "#1d1726" }}>
        <Image source={{ uri: photo.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        {fog ? <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "#1d1726", opacity: fog }]} /> : null}
      </View>
      <Text allowFontScaling={false} numberOfLines={1} style={styles.from}>
        {story.source.name}
      </Text>
    </View>
  );
}

/**
 * At rest. `slot`: how far down the page it comes out from (the glass's lower edge: nothing of it shows
 * above that, so it isn't seen through the glass on its way); null for the small one on the glass's
 * corner, which pops up instead. `lift`: the glass it hangs from, flicked up. `away`: it's being looked at big.
 */
export function Print({ l, still, photo, story, at, slot, lift, away, onOpen }: { l: Layout; still: boolean; photo: Photo; story: Story; at: PrintAt; slot: number | null; lift: Animated.Value; away: boolean; onOpen(): void }) {
  const later = useLater();
  const corner = slot === null;
  const size = printSize(l, photo.ratio);
  const out = useRef(new Animated.Value(0)).current;
  const lean = useRef(new Animated.Value(still ? 1 : 0)).current;
  const fog = useRef(new Animated.Value(still ? 0 : 1)).current;
  const sway = useFloat(still, 3400);
  useEffect(() => {
    if (still) {
      glide(out, 1, 300).start();
      return;
    }
    if (corner) bounce(out, 1, 5, 80, MS.wait).start();
    else glide(out, 1, MS.out, Easing.inOut(Easing.quad), MS.wait).start();
    // It swings a little as it comes free of the glass.
    bounce(lean, 1, 3.2, 46, MS.wait + (corner ? 0 : MS.out * 0.72)).start();
    glide(fog, 0, MS.comeUp, Easing.inOut(Easing.quad), MS.wait + (corner ? 120 : MS.out * 0.6)).start();
    later(() => feel.tick(), MS.wait + (corner ? 60 : MS.out));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Animated.View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, top: slot ?? 0, bottom: 0, overflow: corner ? "visible" : "hidden", opacity: away ? 0 : 1, transform: [{ translateY: lift }] }}>
      <Animated.View
        pointerEvents="box-none"
        style={{
          position: "absolute",
          left: at.x - size.w / 2,
          top: at.y - size.h / 2 - (slot ?? 0),
          width: size.w,
          height: size.h,
          opacity: still ? out : corner ? out.interpolate({ inputRange: [0, 0.2], outputRange: [0, 1], extrapolate: "clamp" }) : 1,
          transform: [
            { translateY: corner || still ? 0 : from01(out, -size.h * at.scale - 14, 0) },
            { rotate: lean.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${at.tilt}deg`] }) },
            { rotate: sway.interpolate({ inputRange: [0, 1], outputRange: ["-0.7deg", "0.7deg"] }) },
            { scale: corner && !still ? from01(out, 0.02, at.scale, true) : at.scale },
          ],
        }}
      >
        <Pressable
          onPress={() => {
            feel.tap();
            onOpen();
          }}
          accessibilityRole="imagebutton"
          accessibilityLabel={`The picture on ${story.source.name}’s page`}
          accessibilityHint="Shows it bigger"
        >
          <Paper photo={photo} story={story} size={size} fog={fog} />
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

/** Tapped: it comes to the middle, at full size, with everything else gone dark. A tap anywhere puts it back. */
export function PrintBig({ l, still, photo, story, at, onClose }: { l: Layout; still: boolean; photo: Photo; story: Story; at: PrintAt; onClose(): void }) {
  const later = useLater();
  const size = printSize(l, photo.ratio);
  const v = useRef(new Animated.Value(0)).current;
  const closing = useRef(false);
  useEffect(() => glide(v, 1, still ? 160 : MS.open).start(), [v, still]);
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    feel.tap();
    glide(v, 0, still ? 160 : MS.close, Easing.inOut(Easing.cubic)).start();
    later(onClose, still ? 160 : MS.close);
  };
  const middle = { x: l.cx, y: l.hud.y + l.hud.h + (l.h - l.hud.y - l.hud.h) * 0.45 };
  return (
    <Pressable onPress={close} accessibilityViewIsModal accessibilityRole="button" accessibilityLabel={`The picture on ${story.source.name}’s page`} accessibilityHint="Puts it back" style={[StyleSheet.absoluteFill, { zIndex: 3 }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "#04060d", opacity: from01(v, 0, 0.9) }]} />
      <Animated.View
        style={{
          position: "absolute",
          left: middle.x - size.w / 2,
          top: middle.y - size.h / 2,
          width: size.w,
          height: size.h,
          opacity: still ? v : 1,
          transform: still ? [] : [{ translateX: from01(v, at.x - middle.x, 0) }, { translateY: from01(v, at.y - middle.y, 0) }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: [`${at.tilt}deg`, "0deg"] }) }, { scale: from01(v, at.scale, 1) }],
        }}
      >
        <Paper photo={photo} story={story} size={size} />
      </Animated.View>
    </Pressable>
  );
}

/** In a story opened again, on the landing or in My Sky: the picture as wide as what's written. */
export function StoryPicture({ story }: { story: Story }) {
  useWantPhotos([story]);
  const photo = usePhoto(story);
  if (!photo) return null;
  return <Image source={{ uri: photo.uri }} accessible accessibilityLabel={`The picture on ${story.source.name}’s page`} style={[styles.wide, { aspectRatio: Math.max(1.5, photo.ratio) }]} resizeMode="cover" />;
}

const styles = StyleSheet.create({
  paper: { backgroundColor: "#f4f0e8", borderRadius: 7, paddingTop: PRINT.edge, paddingHorizontal: PRINT.edge, boxShadow: "0px 10px 26px rgba(0, 0, 0, 0.55)" },
  from: { height: PRINT.foot, lineHeight: PRINT.foot, color: "#37323f", fontSize: 16, fontWeight: "700", textAlign: "center" },
  wide: { width: "100%", borderRadius: 12, marginTop: 11, backgroundColor: "#1d1726" },
});
