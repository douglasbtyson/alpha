import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Animated, Easing, Image, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { PulsingTrio } from "./SectionOrbs";
import { SLAB, StoryArt } from "./HqList";
import type { makeClient } from "../lib/api";
import { storyLine } from "../lib/feed";
import { SCI_FI, useSciFi } from "../lib/fonts";
import { glassLook, withAlpha } from "../lib/glass";
import { openLink } from "../lib/links";
import { STORY, closesStory, growFrom, headlineLine, keepStory, keptStory, openRect, showsContested, storyProblem, type Rect } from "../lib/story";
import { whoosh } from "../lib/sound";
import { tap } from "../lib/tap";
import { useColors } from "../lib/theme";
import type { FeedStory, StoryBrief } from "../lib/types";

type Client = ReturnType<typeof makeClient>;

/** What the page can ask of the open story's screen. */
export interface StoryHandle {
  /** Shrinks it back into its row (at once with `now`), then tells `onClosed`. */
  close(now?: boolean): void;
}

/**
 * A story on HQ's Trending feed, opened (the owner asked for this in December 2026): its glass
 * screen grows out of its row over half the page (the owner asked for 50% in December 2026), a softer
 * shade of HQ's green, while the list behind it pulls back a little
 * and dims (`t`, which the page follows). On it: the story's picture, who published it and when, its
 * headline, and a light-blue link to read it; **Key points**, 2-4 bullets on what the post or
 * article says; and, only for a story with polarized viewpoints, **Contested headlines**: the
 * headlines sources on opposing sides used for the same story, each a link to its page, with who
 * it's from in light blue and how it frames the story (it scrolls inside the screen when it's long). Your troonooz server looks these up the first time a story is
 * opened (a few seconds; the three spheres show meanwhile) and keeps them. The ✕, a swipe across, a tap
 * on the page around it, or a tap on a sphere at the top closes it: it shrinks back into its row. Flat moves and scales only,
 * on the phone's animation thread; with Reduce Motion it just shows and goes.
 */
export const StoryScreen = forwardRef<StoryHandle, { story: FeedStory; from: Rect; page: { w: number; h: number }; t: Animated.Value; client: Client | null; reduceMotion: boolean; onClosed(): void }>(
  function StoryScreen({ story, from, page, t, client, reduceMotion, onClosed }, ref) {
    const c = useColors();
    const sciFi = useSciFi();
    const [failed, setFailed] = useState(false);
    const [brief, setBrief] = useState<StoryBrief | null>(() => keptStory(story.url));
    const [problem, setProblem] = useState<string | null>(null);
    const closing = useRef(false);
    const closedNow = useRef(onClosed);
    closedNow.current = onClosed;

    // It grows out of its row.
    useEffect(() => {
      if (reduceMotion) {
        t.setValue(1);
        return;
      }
      t.setValue(0);
      Animated.timing(t, { toValue: 1, duration: STORY.openMs, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    }, [t, reduceMotion]);

    const close = useCallback(
      (now = false) => {
        if (closing.current) return;
        closing.current = true;
        // It minimizes back into its row: a whoosh (the owner asked for it in December 2026).
        if (!now) whoosh();
        t.stopAnimation();
        if (now || reduceMotion) {
          t.setValue(0);
          closedNow.current();
          return;
        }
        Animated.timing(t, { toValue: 0, duration: STORY.closeMs, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start(() => closedNow.current());
      },
      [t, reduceMotion],
    );
    useImperativeHandle(ref, () => ({ close }), [close]);

    // Looked up by your troonooz server the first time it's opened; asked again while it is.
    useEffect(() => {
      if (brief || !client) return;
      let gone = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const began = Date.now();
      const ask = async () => {
        try {
          const answer = await client.story(story.url);
          if (gone) return;
          if (answer.brief) {
            keepStory(answer.brief);
            setBrief(answer.brief);
          } else if (answer.finding && Date.now() - began < STORY.waitMs) timer = setTimeout(ask, STORY.pollMs);
          else setProblem(answer.problem ?? "troonooz couldn't read this story just now.");
        } catch (err) {
          if (!gone) setProblem(storyProblem(err as { message?: string; status?: number }));
        }
      };
      void ask();
      return () => {
        gone = true;
        if (timer) clearTimeout(timer);
      };
    }, [brief, client, story.url]);

    const to = useMemo(() => openRect(page.w, page.h, from), [page.w, page.h, from]);
    const move = useMemo(() => {
      const g = growFrom(from, to);
      const along = (a: number, b: number) => t.interpolate({ inputRange: [0, 1], outputRange: [a, b] });
      return {
        frame: { transform: [{ translateX: along(g.x, 0) }, { translateY: along(g.y, 0) }, { scaleX: along(g.scaleX, 1) }, { scaleY: along(g.scaleY, 1) }] },
        inside: { opacity: t.interpolate({ inputRange: [0, STORY.fadeFrom, 1], outputRange: [0, 0, 1] }) },
        glow: { opacity: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.9, 1, 0.55] }) },
      };
    }, [from, to, t]);

    // A swipe across closes it.
    const [pan] = useState(() =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > 2 * Math.abs(g.dy),
        onPanResponderRelease: (_e, g) => {
          if (closesStory(g.dx, g.dy)) {
            tap(null);
            close();
          }
        },
      }),
    );

    // A softer shade of HQ's green (the owner asked for this in December 2026: HQ green, and the screens that open from it softer).
    const look = glassLook(c.hq.softBorder, c.glass, "strong");
    const contested = showsContested(brief);
    const published = storyLine(story);
    const source = story.source || story.site;
    const open = (url: string) => {
      tap();
      openLink(url);
    };
    const label = [styles.label, sciFi ? styles.sciFi : styles.plain, { color: c.text2 }];
    const box = { left: to.x, top: to.y, width: to.w, height: to.h };
    return (
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none" {...pan.panHandlers}>
        {/* A tap on the page around it closes it. */}
        <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} accessibilityRole="button" accessibilityLabel="Close this story" />
        {/* The glass screen itself, growing out of the row. */}
        <Animated.View pointerEvents="none" style={[styles.at, box, move.frame]}>
          {Array.from({ length: SLAB.slices }, (_, i) => {
            const f = ((i + 1) / SLAB.slices) * 7;
            return <View key={i} style={[styles.edge, { top: f, bottom: -f, borderColor: look.edge, backgroundColor: i === SLAB.slices - 1 ? look.back : "transparent" }]} />;
          })}
          <View style={[StyleSheet.absoluteFill, styles.glass, { backgroundColor: withAlpha(c.hq.soft, c.isDark ? 0.95 : 0.96), backgroundImage: look.sheen, borderColor: c.hq.softBorder }]} />
          <Animated.View style={[StyleSheet.absoluteFill, styles.glass, { boxShadow: look.shadow }, move.glow]} />
        </Animated.View>
        {/* What it holds, fading in once the screen has grown most of the way. */}
        <Animated.View style={[styles.at, box, move.inside]} accessibilityViewIsModal>
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.top}>
              {story.image && !failed ? (
                <Image source={{ uri: story.image }} style={[styles.picture, { backgroundColor: c.surface2 }]} onError={() => setFailed(true)} />
              ) : (
                <StoryArt story={story} size={76} radius={10} />
              )}
              <View style={styles.topText}>
                <Text style={[styles.published, { color: c.link }]} numberOfLines={2}>
                  {published}
                </Text>
              </View>
              <Pressable onPress={() => { tap(null); close(); }} accessibilityRole="button" accessibilityLabel="Close this story" hitSlop={12} style={[styles.x, { borderColor: withAlpha(c.text, 0.25) }]}>
                <Text style={[styles.xText, { color: c.text2 }]}>✕</Text>
              </Pressable>
            </View>
            <Text style={[styles.headline, { color: c.text }]} accessibilityRole="header">
              {story.title}
            </Text>
            <Pressable onPress={() => open(story.url)} accessibilityRole="link" accessibilityLabel={`Read the story on ${story.site || source}`} hitSlop={6} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
              <Text style={[styles.read, { color: c.link }]}>
                Read the story <Text style={styles.site}>{story.site || source} ›</Text>
              </Text>
            </Pressable>

            <Text style={label}>KEY POINTS</Text>
            {brief?.bullets.length ? (
              brief.bullets.map((b, i) => (
                <View key={i} style={styles.bullet}>
                  <View style={[styles.dot, { backgroundColor: c.hue.green }]} />
                  <Text style={[styles.point, { color: c.text }]}>{b}</Text>
                </View>
              ))
            ) : (
              <>
                {story.what ? <Text style={[styles.what, { color: c.text }]}>{story.what}</Text> : null}
                {brief ? null : problem ? (
                  <Text style={[styles.note, { color: c.tone.caution }]} accessibilityRole="alert">
                    {problem}
                  </Text>
                ) : (
                  <View style={styles.waiting} accessible accessibilityRole="progressbar" accessibilityLabel="Reading the story">
                    <PulsingTrio reduceMotion={reduceMotion} size={9} />
                    <Text style={[styles.note, { color: c.text2 }]}>Reading the story…</Text>
                  </View>
                )}
              </>
            )}

            {/* Only for a story with polarized viewpoints (the owner asked for this in December 2026, in
                place of always comparing headlines): how sources on opposing sides headlined it. */}
            {contested && brief ? (
              <>
                <Text style={label}>CONTESTED HEADLINES</Text>
                {brief.headlines.map((h) => {
                  const line = headlineLine(h);
                  return (
                    <Pressable
                      key={h.url}
                      onPress={() => open(h.url)}
                      accessibilityRole="link"
                      accessibilityLabel={`${line.source}: ${h.title}.${line.angle ? ` ${line.angle}.` : ""}`}
                      accessibilityHint="Opens that page"
                      style={({ pressed }) => [styles.other, { borderColor: withAlpha(c.hq.softBorder, 0.6), backgroundColor: withAlpha(c.surface, c.isDark ? 0.55 : 0.7), opacity: pressed ? 0.7 : 1 }]}
                    >
                      <Text style={[styles.otherTitle, { color: c.text }]}>“{h.title}”</Text>
                      <Text style={[styles.otherLine, { color: c.text3 }]} numberOfLines={2}>
                        <Text style={[styles.otherSource, { color: c.link }]}>{line.source} ›</Text>
                        {line.angle ? `  ${line.angle}` : ""}
                      </Text>
                    </Pressable>
                  );
                })}
              </>
            ) : null}
          </ScrollView>
        </Animated.View>
      </View>
    );
  },
);

const styles = StyleSheet.create({
  at: { position: "absolute" },
  glass: { borderRadius: 16, borderWidth: 1.5 },
  edge: { position: "absolute", left: 0, right: 0, borderRadius: 16, borderWidth: 1 },
  content: { flexGrow: 1, padding: 14, paddingBottom: 18, gap: 8 },
  top: { flexDirection: "row", alignItems: "center", gap: 10 },
  picture: { width: 76, height: 76, borderRadius: 10 },
  topText: { flex: 1 },
  published: { fontSize: 13.5, lineHeight: 18, fontWeight: "600" },
  x: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: "center", justifyContent: "center", alignSelf: "flex-start" },
  xText: { fontSize: 15, fontWeight: "700" },
  headline: { fontSize: 20, lineHeight: 25, fontWeight: "800", marginTop: 2 },
  read: { fontSize: 15, fontWeight: "700" },
  site: { fontWeight: "500" },
  label: { fontSize: 11.5, marginTop: 10 },
  sciFi: { fontFamily: SCI_FI, letterSpacing: 2 },
  plain: { fontWeight: "800", letterSpacing: 2.5 },
  bullet: { flexDirection: "row", gap: 9, alignItems: "flex-start" },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 8 },
  point: { flex: 1, fontSize: 16, lineHeight: 22 },
  what: { fontSize: 16, lineHeight: 22 },
  note: { fontSize: 14.5, lineHeight: 20 },
  waiting: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 28 },
  other: { borderWidth: 1, borderRadius: 11, paddingVertical: 8, paddingHorizontal: 10, gap: 3 },
  otherTitle: { fontSize: 15.5, lineHeight: 20, fontWeight: "700" },
  otherLine: { fontSize: 13, lineHeight: 17 },
  otherSource: { fontWeight: "700" },
});
