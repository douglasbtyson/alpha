import { useEffect, useRef } from "react";
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { PRINT, printSize, type Layout } from "../../lib/troolies/layout";
import type { Photo } from "../../lib/troolies/photos";
import type { Story } from "../../lib/troolies/types";
import { feel } from "./feel";
import { useMoveOn } from "./hand";
import { from01, glide } from "./motion";
import { usePhoto, useWantPhotos } from "./photos";

/**
 * The real picture of a story, from the page that settles it, by itself: whole and as big as it goes,
 * on white paper with who it's from under it (the answer card's own is Scene.tsx), and in a story that's
 * opened again later.
 */

/** Where it comes from, and goes back to: its middle, its share of full size, and how far it's turned (degrees). */
export interface PrintAt {
  x: number;
  y: number;
  scale: number;
  tilt: number;
}

/** How long it takes to open, and to close (ms). */
const MS = { open: 420, close: 300 };

/** The photo on its paper, at full size. */
function Paper({ photo, story, size }: { photo: Photo; story: Story; size: { w: number; h: number } }) {
  return (
    <View style={[styles.paper, { width: size.w, height: size.h }]}>
      <View style={{ height: size.h - PRINT.edge - PRINT.foot, borderRadius: 3, overflow: "hidden", backgroundColor: "#1d1726" }}>
        <Image source={{ uri: photo.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      </View>
      <Text allowFontScaling={false} numberOfLines={1} style={styles.from}>
        {story.source.name}
      </Text>
    </View>
  );
}

/** Tapped: it comes to the middle, at full size, with everything else gone dark. A tap anywhere puts it back. */
export function PrintBig({ l, still, photo, story, at, onClose }: { l: Layout; still: boolean; photo: Photo; story: Story; at: PrintAt; onClose(): void }) {
  const moveOn = useMoveOn();
  const size = printSize(l, photo.ratio);
  const v = useRef(new Animated.Value(0)).current;
  const closing = useRef(false);
  useEffect(() => glide(v, 1, still ? 160 : MS.open).start(), [v, still]);
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    feel.tap();
    glide(v, 0, still ? 160 : MS.close, Easing.inOut(Easing.cubic)).start();
    moveOn(onClose, still ? 160 : MS.close);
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
