import { alertMark } from "../lib/alerts";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Image, LayoutAnimation, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type HostInstance } from "react-native";
import { CancelPopup, CancelX, useCancelScoop } from "./CancelScoop";
import { useNow } from "./scoopParts";
import { Body } from "./ui";
import { storyIcon } from "../lib/story";
import { Orbs } from "./Orbs";
import { orbBox } from "../lib/orbs";
import { useActiveChecks } from "../lib/activeChecks";
import { progressLine, progressStatus, runningTitle, type ProgressLine as LineState } from "../lib/banner";
import { brighten, glassLook, withAlpha } from "../lib/glass";
import { OVERALL, auditTime, label, rowTime, scoreText } from "../lib/labels";
import { dropCancelled, useCancelledLines, useUnviewed } from "../lib/marksStore";
import { keptTitle } from "../lib/scoopCache";
import { keptSearch } from "../lib/scoopFilter";
import { scorePaint } from "../lib/scoreColor";
import { feedEmpty, keptFeed, storyLine } from "../lib/feed";
import { landingNow } from "../lib/landing";
import { RECENT, recentCount, recentReviews, recentShown, recentWindowHeight } from "../lib/recent";
import { SECTION_SAID, emptySection, keptSection, showsFeed, type Section } from "../lib/sections";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";
import { auditTitle } from "../lib/title";
import { hqLook, rowsInView } from "../lib/travel";
import { scoopKind } from "../lib/tree";
import type { FeedAnswer, FeedStory, RecordSummary } from "../lib/types";

/**
 * HQ's parts (app/history.tsx): its header (the block a review in progress shows in, a third of the
 * page tall, and the search box), its one-line review rows and its Trending feed's stories, each on a
 * glass slab. A review's screen draws HQ with these same parts while the view moves between them
 * (`HqStandIn`), so HQ looks exactly as it is, whole, the whole way. The trio of spheres for its
 * sections is no longer here: it's locked at the top of every page (`SectionBar` in TopBar.tsx).
 */

/** How HQ's glass rows look in 3D: each leans back a little, so its thickness shows along its bottom edge. */
export const SLAB = { lean: 12, depth: 22, slices: 3 };
export const SLAB_EDGE = SLAB.depth * Math.sin((SLAB.lean * Math.PI) / 180);
/** The list's padding at the top and sides, the room between rows, and the room under the header. */
export const LIST = { padTop: 10, padX: 12, gap: 5 + SLAB_EDGE, headGap: 6 };

/**
 * A row's picture: the review's portrait (the upright picture of its subject; the owner asked for
 * portraits in December 2026) when the server has them, else its small picture of the whole
 * screenshot, from the server (with its key) or sent with the list.
 */
export function rowImage(item: RecordSummary, client: { image(path: string): { uri: string; headers?: Record<string, string> } } | null) {
  if (item.portrait_url && client) return client.image(item.portrait_url);
  return item.thumbnail_url && client ? client.image(item.thumbnail_url) : item.thumbnail ? { uri: item.thumbnail } : null;
}

/**
 * The glass screen a scrolling section sits on (the owner asked on December 18, 2026 that each
 * scrolling section exist on top of a screen that works as its border, like Settings' screen): a
 * faint pane with a gray edge, drawn behind the section, a little wider than its rows. `SCREEN.out`
 * is how far it reaches past the rows on each side and over the first one.
 */
export const SCREEN = { out: 8, radius: 16, edge: 1.5, moveMs: 300 };

function useScreenLook() {
  const c = useColors();
  const edge = c.isDark ? "#8b93a3" : "#9aa1ad";
  return { backgroundColor: withAlpha(c.glass.tint, c.isDark ? 0.3 : 0.36), borderColor: withAlpha(edge, c.isDark ? 0.7 : 0.8) };
}

/** The name over HQ's Trending feed (shown in capitals, like Recent Reviews'). */
export const FOR_YOU = "For You";

/** Where the list's screen starts on the page: just over its first row (points from the top of the list, before any scrolling). */
export function listScreenTop(headerH: number, padTop = LIST.padTop): number {
  return padTop + headerH + LIST.gap - SCREEN.out;
}

/**
 * The screen behind HQ's main list (the Trending feed, Posts or Products): from just over the first
 * row down past the bottom of the page. It follows the list up as it scrolls and stops at the top of
 * the list, so the rows then scroll inside its border. `top` is where it starts: a number (a
 * stand-in) or an animated one (HQ itself, which moves it with the list on the animation thread).
 */
export function ListScreen({ top }: { top: number | Animated.AnimatedInterpolation<number> }) {
  const look = useScreenLook();
  return <Animated.View pointerEvents="none" style={[styles.listScreen, look, { transform: [{ translateY: typeof top === "number" ? Math.max(0, top) : top }] }]} />;
}

/**
 * HQ's header: the block a review in progress shows in (or the line saying one was cancelled),
 * the search box, the line over the Trending feed, and any problem reaching the server (Upload is on
 * the left of the title bar: `TopBarUpload`; the trio of spheres is above, at the top of every page).
 * Drawn as a stand-in (not `interactive`, without its handlers), nothing in it does anything.
 */
export function HqHeader({
  server,
  section,
  search,
  error,
  onSearch,
  onHeight,
  line,
  interactive = false,
  recent = null,
  onOpen,
  views,
  arrive = null,
}: {
  server: boolean;
  /** The section shown: Posts, HQ (the Trending feed) or Products. */
  section: Section;
  search: string;
  error: string | null;
  onSearch?(text: string): void;
  /** Told the header's height, with the room under it. */
  onHeight?(h: number): void;
  /** While a review that has just finished moves from the in-progress block into its list (`LineArrival`). */
  line?: LineArrival | null;
  /** HQ itself (not a stand-in): the orange ✕ cancels. */
  interactive?: boolean;
  /** HQ's own section: the reviews of the last 48 hours, for Recent Reviews over the Trending feed (null on Posts and Products). */
  recent?: RecordSummary[] | null;
  /** Opens a review tapped under Recent Reviews. */
  onOpen?(id: string, view: HostInstance | null): void;
  /** Where each Recent Reviews row's view is kept, so a review can pop out of it. */
  views?: Map<string, HostInstance>;
  /** A review that has just finished, moving from the in-progress block onto its row under Recent Reviews. */
  arrive?: { id: string; row: RowArrival } | null;
}) {
  const c = useColors();
  return (
    <View style={styles.head} onLayout={onHeight ? (e) => onHeight(e.nativeEvent.layout.height + LIST.headGap) : undefined}>
      {server ? <ProgressBlock arrival={line ?? null} interactive={interactive} /> : null}
      {/* HQ's own section has no search box (the owner asked to remove it in December 2026): Posts and Products search their reviews. */}
      {server && section !== "hq" ? <SearchBox value={search} onChange={onSearch} section={section} /> : <View style={styles.noSearch} />}
      {error ? (
        <Text style={[styles.error, { color: c.tone.bad }]} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      {/* The first thing on HQ's own section, over the Trending feed (the owner asked for it in December 2026). */}
      {server && recent ? <RecentReviews rows={recent} onOpen={onOpen} views={views} arrive={arrive} /> : null}
      {/* The Trending feed's name, over its screen, in Recent Reviews' lettering (the owner asked for "FOR YOU" on December 20, 2026). */}
      {server && section === "hq" ? (
        <Text style={[styles.recentTitle, styles.forYou, { color: c.text3 }]} accessibilityRole="header">
          {FOR_YOU}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * **Recent Reviews**, the first thing on HQ's own section, over the Trending feed (the owner asked
 * for it in December 2026): your reviews of the last 48 hours, newest first, 10 at most, each on
 * the same one-line glass row as on Posts and Products (blue for a post review, purple for a product
 * review), in a window three rows tall that scrolls by itself (lib/recent.ts). Tap a row and the
 * review pops out of it. Without `onOpen` (a stand-in), nothing in it does anything.
 */
export function RecentReviews({
  rows,
  onOpen,
  views,
  arrive = null,
}: {
  rows: RecordSummary[];
  onOpen?(id: string, view: HostInstance | null): void;
  views?: Map<string, HostInstance>;
  /** A review that has just finished, moving onto its row here (the owner asked on December 18, 2026 that HQ stay on its own section for it). */
  arrive?: { id: string; row: RowArrival } | null;
}) {
  const c = useColors();
  const screen = useScreenLook();
  const { client, reduceMotion } = useSettings();
  // A row's height, measured from the first one.
  const [rowH, setRowH] = useState(RECENT_ROW);
  const scrolls = rows.length > RECENT.visible;
  // How far the window has scrolled: which rows it shows ("1–3 of 7"), and whether there are more above and below.
  const [scrolledY, setScrolledY] = useState(0);
  const shown = recentShown(rows.length, scrolledY, rowH, LIST.gap);
  // The newest review is the first row: the window goes back to its top for one arriving.
  const win = useRef<{ scrollTo(to: { y: number; animated?: boolean }): void } | null>(null);
  const arriving = arrive?.id ?? null;
  useEffect(() => {
    if (arriving) win.current?.scrollTo({ y: 0, animated: false });
  }, [arriving]);
  return (
    <View style={styles.recent}>
      <View style={styles.recentHead}>
        <Text style={[styles.recentTitle, { color: c.text3 }]} accessibilityRole="header">
          {RECENT.title}
        </Text>
        {/* With more than the window shows: which ones these are, and that it scrolls. */}
        {scrolls ? (
          <Text style={[styles.recentCount, { color: c.link }]} importantForAccessibility="no" accessibilityElementsHidden>
            {`${recentCount(rows.length, shown)} \u00b7 scroll ${shown.below ? "\u25be" : "\u25b4"}`}
          </Text>
        ) : null}
      </View>
      {/* Its own screen, whose edge is the window's border: every row lives inside it, and is cut off at its edge as it scrolls (the owner asked for this on December 20, 2026). */}
      <View style={styles.recentFrame}>
      <View style={[styles.recentScreen, screen]}>
      {rows.length ? (
        <ScrollView
          ref={win as never}
          style={[styles.recentWindow, scrolls ? { height: recentWindowHeight(rows.length, rowH, LIST.gap) + RECENT_PAD } : null]}
          contentContainerStyle={styles.recentRows}
          nestedScrollEnabled
          scrollEnabled={scrolls && Boolean(onOpen)}
          showsVerticalScrollIndicator={scrolls}
          onScroll={scrolls ? (e) => setScrolledY(e.nativeEvent.contentOffset.y) : undefined}
          scrollEventThrottle={48}
          accessibilityLabel={`${RECENT.title}: ${rows.length} in the last ${RECENT.hours} hours${scrolls ? ", scrolls" : ""}`}
        >
          {rows.map((row, i) => (
            <ReportRow key={row.id} item={row} image={rowImage(row, client)} views={views} onOpen={onOpen} arrive={arrive && arrive.id === row.id ? arrive.row : null} onHeight={i === 0 ? (h) => (h > 1 ? setRowH(h) : undefined) : undefined} />
          ))}
        </ScrollView>
      ) : (
        <Text style={[styles.recentNone, { color: c.text3 }]}>{RECENT.none}</Text>
      )}
      </View>
      {/* Arrows on the window's edges, wherever there are more reviews that way. */}
      {scrolls && shown.above ? <MoreArrow up reduceMotion={reduceMotion} /> : null}
      {scrolls && shown.below ? <MoreArrow reduceMotion={reduceMotion} /> : null}
      </View>
    </View>
  );
}
/**
 * A small arrow in a pill on the top or bottom edge of Recent Reviews' window, gently nodding the way
 * there are more reviews (the owner asked on December 19, 2026 to make it clearer that the window
 * scrolls). Still with Reduce Motion. It takes no touches: the rows under it still scroll and open.
 */
function MoreArrow({ up = false, reduceMotion }: { up?: boolean; reduceMotion: boolean }) {
  const c = useColors();
  const nod = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) {
      nod.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(nod, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(nod, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [nod, reduceMotion]);
  return (
    <View pointerEvents="none" style={[styles.recentArrowAt, up ? { top: -9 } : { bottom: -9 }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={[styles.recentArrow, { backgroundColor: c.surface, borderColor: c.link }]}>
        <Animated.Text style={[styles.recentArrowMark, { color: c.link, transform: [{ translateY: nod.interpolate({ inputRange: [0, 1], outputRange: [0, up ? -2.5 : 2.5] }) }] }]}>{up ? "\u25b4" : "\u25be"}</Animated.Text>
      </View>
    </View>
  );
}

/**
 * A review's row as tall as it usually is, until it's measured; the room over the first row, and
 * `RECENT_IN` on each side of the rows, inside the screen's edge: enough for a new review's sparkle
 * and the rows' glow, so nothing reaches past the screen (points).
 */
const RECENT_ROW = 38;
const RECENT_PAD = 13;
const RECENT_IN = 12;

/** How tall the in-progress block is: a third of HQ's page (the owner asked for this in December 2026), within reason. */
export function blockHeight(pageH: number): number {
  return Math.round(Math.max(BLOCK.min, Math.min(BLOCK.max, pageH / 3)));
}

/**
 * The block at the top of HQ a review in progress shows in (the owner asked in December 2026 for
 * it to take a third of the page, under the spheres, in place of a block five lines tall that was
 * always there): on its left, the **portrait of what's being reviewed**, the screenshot cropped
 * upright without the phone's bars, and to the review's subject as soon as the report has said where
 * it is (the owner asked for this in December 2026; your troonooz server makes it, `portrait_url`);
 * beside it, an orange ✕, then "Review in progress" (or how many) in teal and each one's title as
 * soon as its report names it; under that, the newest one's key findings as they're written, the
 * newest first, as many lines as there's room for (before any, the verdict's headline); and on the
 * last line, how long it has run and what it's doing ("24s · Searched: “shark flooded highway”"),
 * and the three spheres circling in the middle of the block, behind the words (`BlockOrbs`). Reviews in progress have no screen of
 * their own: they process here. The orange ✕ asks "Cancel Review?" and cancels the newest one
 * (`CancelScoop.tsx`); a line then says "Cancelled review: …" until its ✕ is tapped again.
 *
 * With no review in progress the block isn't there, and whatever is under it (the Trending feed, or
 * a section's reviews) has the page; it opens and closes with a short slide. When a review finishes
 * while HQ is on screen, the block holds it until its row is ready, and the review moves down onto
 * its row in the section you're on, under Recent Reviews on HQ's own (`LineArrival`, `ArrivingLine`).
 */
function ProgressBlock({ arrival, interactive }: { arrival: LineArrival | null; interactive: boolean }) {
  const c = useColors();
  const { reduceMotion, client } = useSettings();
  const { jobs } = useActiveChecks();
  const cancelled = useCancelledLines();
  const cancel = useCancelScoop();
  const { width: windowW, height: windowH } = useWindowDimensions();
  const [asking, setAsking] = useState<{ id: string; title: string | null } | null>(null);
  // A review just cancelled leaves the block at once, before the server's list catches up.
  const live = useMemo(() => (cancelled.length ? jobs.filter((j) => !cancelled.some((x) => x.id === j.id)) : jobs), [jobs, cancelled]);
  // Held as it was while the review that has just finished waits for its row; then as it is now,
  // fading in as the review moves away.
  const line = arrival?.held ?? progressLine(live, keptTitle);
  // How long it has run ticks on every second.
  const now = useNow(Boolean(line) && !arrival?.held);
  // A review you cancelled says so, the newest first, until its ✕ is tapped again.
  const notice = arrival?.held ? null : (cancelled[0] ?? null);
  const said = notice ? `Cancelled review${notice.title ? `: ${notice.title}` : ""}` : !line ? "No reviews in progress" : progressSaid(line, now);
  const newest = line ? live.find((j) => j.id === line.id) : undefined;
  const canCancel = Boolean(line && interactive && !arrival?.held);
  // The block is there while a review is in progress (or moving into its list), and a line while one
  // says it was cancelled; it opens and closes with a short slide, moving what's under it.
  const want: "block" | "line" | "none" = line || arrival ? "block" : notice ? "line" : "none";
  const [open, setOpen] = useState(want);
  useEffect(() => {
    if (want === open) return;
    if (interactive && !reduceMotion) LayoutAnimation.configureNext({ duration: BLOCK.openMs, update: { type: LayoutAnimation.Types.easeInEaseOut }, create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity }, delete: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity } });
    setOpen(want);
  }, [want, open, interactive, reduceMotion]);
  const blockH = blockHeight(hqLook().box?.h ?? windowH - 170);
  const wordsH = blockH - 2 * BLOCK.pad;
  shownWordsH = wordsH;
  // The portrait is upright (3:4), but never more than about a third of the block's width, so the words keep their room.
  const portraitW = Math.round(Math.min(wordsH * 0.75, (windowW - 2 * LIST.padX) * BLOCK.portrait));
  // The portrait keeps showing once loaded, while the review moves into its list (its address stops answering when the review ends).
  const portrait = line?.portrait && client ? client.image(line.portrait) : null;
  // The spheres spin in the middle of the block, and fade to half once the words under the title have come down to them.
  const [wordsBottom, setWordsBottom] = useState(0);
  const reached = wordsBottom > (wordsH - orbBox().height * BLOCK.orbs) / 2;
  const look = glassLook(c.accent, c.glass, "strong");
  const popup = interactive ? (
    <CancelPopup
      visible={asking !== null}
      onClose={() => setAsking(null)}
      onYes={() => {
        const which = asking;
        setAsking(null);
        if (which) void cancel(which.id, which.title);
      }}
    />
  ) : null;
  if (open === "none") return <View accessible accessibilityRole="text" accessibilityLabel={said} style={styles.progressQuiet} />;
  if (open === "line" || (!line && !arrival)) {
    return (
      <View style={styles.cancelled}>
        {notice ? (
          <>
            <CancelX label={`Remove the line for the cancelled review${notice.title ? `, ${notice.title}` : ""}`} onPress={interactive ? () => dropCancelled(notice.id) : undefined} />
            <Text style={[styles.progressText, styles.progressFill, { color: c.text3 }]} numberOfLines={2} accessibilityLabel={said}>
              {notice.title ? "Cancelled review: " : "Cancelled review"}
              {notice.title ? <Text style={[styles.progressTitle, { color: c.text2 }]}>{notice.title}</Text> : null}
            </Text>
          </>
        ) : null}
        {popup}
      </View>
    );
  }
  return (
    <View style={[styles.block, { height: blockH, backgroundColor: look.fill, backgroundImage: look.sheen, borderColor: look.border, boxShadow: look.shadow }]}>
      <Animated.View style={[styles.blockRow, arrival?.fade ? { opacity: arrival.fade } : null]}>
        {line ? (
          <>
            <BlockOrbs reached={reached} reduceMotion={reduceMotion} />
            {/* The portrait of what's being reviewed. */}
            <View style={[styles.blockPortrait, { width: portraitW, height: wordsH, backgroundColor: c.surface2, borderColor: look.border }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              {portrait ? <Image source={portrait} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
            </View>
            <View style={styles.progressX}>
              <CancelX
                label={line.ids.length > 1 ? "Cancel the newest review in progress" : "Cancel this review"}
                onPress={canCancel ? () => setAsking({ id: line.id, title: newest ? runningTitle(newest, keptTitle) : null }) : undefined}
              />
            </View>
            <View style={styles.progressFill} accessible accessibilityRole="text" accessibilityLabel={said}>
              <ProgressWords line={line} now={now} height={wordsH} textRef={arrival?.textRef} onBottom={setWordsBottom} />
            </View>
          </>
        ) : null}
      </Animated.View>
      {popup}
    </View>
  );
}

/** What VoiceOver reads for the in-progress block: its lines, in words. */
function progressSaid(line: LineState, now: number): string {
  const titles = line.titles.join(", ");
  const found = line.findings.length ? line.findings.map((f) => `${f.label ? `${f.label}: ` : ""}${f.text}`).join(". ") : "No key findings yet";
  // What's already known that changes everything comes first.
  const alerts = (line.alerts ?? []).map((a) => `${a.label}: ${a.text}${a.since ? `, ${a.since}` : ""}. `).join("");
  return `${titles ? `${line.label}: ${titles}` : line.label}. ${alerts}${found}. ${progressStatus(line, now)}`;
}

/**
 * The in-progress block's words: what's being reviewed ("Review in progress: Shark on Flooded I-95"),
 * on two lines when the title needs them; then the newest one's key findings, the newest first, each
 * starting a line of its own, on as many lines as the block's height leaves ("Photo origin: First
 * posted in 2011", or the verdict's headline before any key finding is written); and on the last
 * line, how far it has got ("24s · Writing the report"), each cut with "…" when it doesn't fit. The
 * first and last lines keep their places, so nothing jumps as findings come in. `textRef`: the first
 * line, where a finished review's move into its list starts.
 */
function ProgressWords({ line, now, height, textRef, onBottom }: { line: LineState; now: number; height: number; textRef?: (view: HostInstance | null) => void; onBottom?: (y: number) => void }) {
  const c = useColors();
  const titles = line.titles.join(", ");
  const found = line.findings;
  // What the review already knows that changes everything (a false claim, an untrustworthy seller), over the key findings.
  const alerts = line.alerts ?? [];
  // How many lines the title takes (the iPhone says; a browser doesn't, and the findings are then cut where their room ends).
  const [titleLines, setTitleLines] = useState(1);
  const foundLines = Math.max(1, Math.floor((height - titleLines * PROGRESS.title - PROGRESS.sub - 6) / PROGRESS.sub));
  return (
    <View style={{ height }}>
      <Text
        ref={textRef}
        style={[styles.progressText, { color: c.accent }]}
        numberOfLines={PROGRESS.titleLines}
        onTextLayout={(e) => setTitleLines(Math.max(1, Math.min(PROGRESS.titleLines, e.nativeEvent.lines.length)))}
      >
        {titles ? `${line.label}: ` : line.label}
        {titles ? <Text style={[styles.progressTitle, { color: c.text }]}>{titles}</Text> : null}
      </Text>
      <View style={styles.progressFound}>
        <Text
          style={[styles.progressSub, { color: found.length || alerts.length ? c.text2 : c.text3 }]}
          numberOfLines={foundLines}
          // How far down the block the words reach, for the spheres in its middle.
          onLayout={onBottom ? (e) => onBottom(titleLines * PROGRESS.title + 3 + e.nativeEvent.layout.height) : undefined}
        >
          {alerts.map((a, i) => (
            <Text key={`alert${i}`} style={{ color: c.text }}>
              <Text style={[styles.progressLabel, { color: c.tone[a.tone] }]}>{`${alertMark(a.tone)} ${a.label}: `}</Text>
              {a.text}
              {a.since ? <Text style={{ color: c.text3 }}>{` \u00b7 ${a.since}`}</Text> : null}
              {"\n"}
            </Text>
          ))}
          {found.length
            ? found.map((f, i) => (
                <Text key={i}>
                  {i ? "\n" : ""}
                  {f.label ? <Text style={[styles.progressLabel, { color: c.text }]}>{`${f.label}: `}</Text> : null}
                  {f.text}
                </Text>
              ))
            : "Looking for key findings…"}
        </Text>
      </View>
      <View style={styles.progressLast}>
        <Text style={[styles.progressSub, styles.progressStatus, styles.progressFill, { color: c.text3 }]} numberOfLines={1}>
          {progressStatus(line, now)}
        </Text>
      </View>
    </View>
  );
}

/**
 * The three spheres circling their ring in the middle of the in-progress block, behind its words
 * (the owner asked for this in December 2026, in place of small ones at the end of the last line):
 * at full strength while the middle is empty, and at half (`BLOCK.orbsUnder`) once the key findings
 * have come down to them (`reached`), so the words over them stay easy to read. Still with Reduce Motion.
 */
function BlockOrbs({ reached, reduceMotion }: { reached: boolean; reduceMotion: boolean }) {
  const strength = useRef(new Animated.Value(reached ? BLOCK.orbsUnder : 1)).current;
  useEffect(() => {
    const to = reached ? BLOCK.orbsUnder : 1;
    if (reduceMotion) {
      strength.setValue(to);
      return;
    }
    const fade = Animated.timing(strength, { toValue: to, duration: BLOCK.orbsFadeMs, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    fade.start();
    return () => fade.stop();
  }, [reached, reduceMotion, strength]);
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.blockOrbs, { opacity: strength }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Orbs reduceMotion={reduceMotion} scale={BLOCK.orbs} />
    </Animated.View>
  );
}

/**
 * A review in progress that has just finished, on its way from HQ's in-progress line into the list
 * as its new row (the owner asked for this in December 2026): first the line holds it as it was
 * (`held`) until its row is ready; then, while it moves, the line shows how things are now, fading
 * in (`fade`). `textRef`: the line's words, where the move starts.
 */
export interface LineArrival {
  held: LineState | null;
  fade: Animated.AnimatedInterpolation<number> | null;
  textRef?: (view: HostInstance | null) => void;
}

/**
 * The new row's part in the move (`ReportRow`): its glass slab, picture and score fade in behind the
 * arriving words (`glass`), and its own line of words shows once they've landed on it (`line`).
 * `onLine`: its line of words, where the move ends; `onReady`: told once it's laid out.
 */
export interface RowArrival {
  glass: Animated.AnimatedInterpolation<number>;
  line: Animated.AnimatedInterpolation<number>;
  onLine(view: HostInstance | null): void;
  onReady(): void;
}

/** Where a line of words is on the page (points). */
export interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The words moving from HQ's in-progress line down into the list (the owner asked for this in
 * December 2026): they leave the line as it said ("Review in progress: Shark on Flooded I-95", with its
 * key finding and progress under it), and arrive as the new row's own line ("12/10 10:13pm  Shark on
 * Flooded I-95"), crossing over on the way, while the row's glass fades in behind them. `t` runs from 0 to 1 on the phone's animation thread.
 */
export function ArrivingLine({ t, from, to, held, row }: { t: Animated.Value; from: Spot; to: Spot; held: LineState; row: RecordSummary }) {
  const c = useColors();
  // The line's clock stops where it was as the review leaves it.
  const [now] = useState(Date.now);
  // Worked out once per move, so drawing it again partway doesn't disturb it.
  const move = useMemo(() => {
    const along = (a: number, b: number) => t.interpolate({ inputRange: [0, 1], outputRange: [a, b] });
    const fade = (range: [number, number], out: [number, number]) => t.interpolate({ inputRange: range, outputRange: out, extrapolate: "clamp" });
    return {
      place: { transform: [{ translateX: along(from.x, to.x) }, { translateY: along(from.y, to.y) }] },
      leaving: { opacity: fade(ARRIVING.lineOut, [1, 0]) },
      arriving: { opacity: fade(ARRIVING.rowIn, [0, 1]) },
    };
  }, [t, from, to]);
  return (
    <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[styles.arriving, move.place]}>
      {/* All of the block's lines leave together, the first moving onto the row's line. */}
      <Animated.View style={[styles.arrivingText, { width: from.w }, move.leaving]}>
        <ProgressWords line={held} now={now} height={shownWordsH} />
      </Animated.View>
      <Animated.Text style={[styles.rowLine, styles.arrivingText, { width: to.w }, move.arriving]} numberOfLines={1}>
        <Text style={[styles.rowTime, { color: c.text3 }]}>{rowTime(row.created_at)}</Text>
        {"  "}
        <Text style={[styles.rowHeadline, { color: c.text }]}>{auditTitle(row)}</Text>
      </Animated.Text>
    </Animated.View>
  );
}

/**
 * When, during the move (0–1), the line's words fade out, the row's words fade in over them, the row's
 * glass fades in behind them, and the line shows how things are now.
 */
export const ARRIVING = {
  lineOut: [0, 0.55] as [number, number],
  rowIn: [0.25, 0.85] as [number, number],
  glassIn: [0.3, 1] as [number, number],
  lineBack: [0.2, 0.6] as [number, number],
};

/** The search box under the in-progress block, on glass, with a magnifying glass and a clear button. It searches the section you're on. */
function SearchBox({ value, onChange, section }: { value: string; onChange?(text: string): void; section: Section }) {
  const c = useColors();
  const what = section === "hq" ? "Search reviews" : `Search ${SECTION_SAID[section].toLowerCase()}`;
  const look = glassLook(c.accent, c.glass);
  return (
    <View style={[styles.search, { backgroundColor: withAlpha(c.surface, c.isDark ? 0.62 : 0.78), backgroundImage: look.sheen, borderColor: withAlpha(c.accent, 0.55), boxShadow: look.shadow }]}>
      <View style={styles.lens} importantForAccessibility="no" accessibilityElementsHidden>
        <View style={[styles.lensRing, { borderColor: c.text3 }]} />
        <View style={[styles.lensHandle, { backgroundColor: c.text3 }]} />
      </View>
      <TextInput
        value={value}
        onChangeText={onChange}
        editable={Boolean(onChange)}
        placeholder={what}
        placeholderTextColor={c.text3}
        style={[styles.searchInput, { color: c.text }]}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        accessibilityLabel={what}
        accessibilityHint="Finds reviews by title, headline, site or date"
        selectionColor={c.accent}
        keyboardAppearance={c.isDark ? "dark" : "light"}
      />
      {value ? (
        <Pressable onPress={onChange ? () => onChange("") : undefined} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} style={styles.clear}>
          <Text style={[styles.clearText, { color: c.text3 }]}>✕</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * One past review, on one line (the owner asked for this in December 2026): a small picture, when it
 * ran ("12/09 5:34pm"), the review's title, and its score. VoiceOver also reads the verdict. It sits
 * on a glass slab, light purple for products and light blue for posts, that leans back a little so
 * its thickness shows below it, like the reviews' own glass screens. Without `onOpen` (a stand-in),
 * tapping it does nothing.
 */
export function ReportRow({
  item,
  image,
  views,
  onOpen,
  onHeight,
  arrive = null,
}: {
  item: RecordSummary;
  image: { uri: string; headers?: Record<string, string> } | null;
  /** Where each row's view is kept, so its arm can leave from it. */
  views?: Map<string, HostInstance>;
  onOpen?(id: string, view: HostInstance | null): void;
  /** Told the row's height. */
  onHeight?(h: number): void;
  /** A review that has just finished, arriving from the in-progress line (`RowArrival`). */
  arrive?: RowArrival | null;
}) {
  const slab = useRef<HostInstance>(null);
  const c = useColors();
  const { reduceMotion } = useSettings();
  // Red, orange, yellow or green by the score as shown, shaded within each (the owner asked for these in December 2026).
  const paint = scorePaint(item.trust_score, item.rating, c);
  const [ratingLabel] = label(OVERALL, item.rating);
  // The review's own title ("Dallas Airport iPad Theft"), never the verdict words ("Recycled hoax: …").
  const title = auditTitle(item);
  // Product reviews are light purple, post reviews light blue (the owner asked for this in December 2026).
  const what = scoopKind(item);
  const hue = what === "products" ? c.hue.violet : what === "posts" ? c.hue.sky : c.text3;
  // A new review not yet opened glows 50% brighter, with a sparkle, until it's opened (the owner asked
  // for this in December 2026; lib/marks.ts).
  const fresh = useUnviewed(item);
  const look = glassLook(hue, c.glass, fresh ? "strong" : "normal");
  const kind = what === "nothing" ? null : c.kind[what];
  const tint = kind && fresh ? { bg: brighten(kind.bg, BRIGHTER), border: brighten(kind.border, BRIGHTER) } : kind;
  return (
    <View
      style={styles.slab}
      onLayout={onHeight ? (e) => onHeight(e.nativeEvent.layout.height) : undefined}
      ref={(v) => {
        if (views) {
          if (v) views.set(item.id, v);
          else if (views.get(item.id) === slab.current) views.delete(item.id);
        }
        slab.current = v;
      }}
    >
      {/* Its glass, picture and score fade in behind the words arriving from the in-progress line, when it has just finished. */}
      <Animated.View style={arrive ? { opacity: arrive.glass } : null}>
        {/* The slab's thickness: outlines stepping down behind it, the last filled faintly, as on the tree's glass. */}
        {Array.from({ length: SLAB.slices }, (_, i) => {
          const f = (i + 1) / SLAB.slices;
          return (
            <View
              key={i}
              pointerEvents="none"
              style={[
                styles.edge,
                { top: SLAB_EDGE * f, bottom: -SLAB_EDGE * f, borderColor: tint ? withAlpha(tint.border, 0.55) : look.edge, backgroundColor: i === SLAB.slices - 1 ? look.back : "transparent" },
              ]}
            />
          );
        })}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${fresh ? "New. " : ""}${what === "products" ? "Product review" : what === "posts" ? "Post review" : "Review"}, ${auditTime(item.created_at)}. ${title}. ${ratingLabel}${item.rating === "nothing_to_check" ? "" : `, trust score ${scoreText(item.trust_score, item.rating)}`}${item.disputed ? ", disputed" : ""}.`}
          onPress={onOpen ? () => onOpen(item.id, slab.current) : undefined}
          style={({ pressed }) => [
            styles.row,
            {
              // As see-through as a review's own glass screen (the owner asked for this in December 2026).
              backgroundColor: tint ? withAlpha(tint.bg, c.glass.fill) : look.fill,
              backgroundImage: look.sheen,
              borderColor: tint?.border ?? look.border,
              boxShadow: look.shadow,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          {image ? <Image source={image} style={[styles.thumb, { backgroundColor: c.surface2 }]} /> : <View style={[styles.thumb, { backgroundColor: c.surface2 }]} />}
          <Animated.Text
            ref={arrive ? arrive.onLine : undefined}
            onLayout={arrive ? () => arrive.onReady() : undefined}
            style={[styles.rowLine, arrive ? { opacity: arrive.line } : null]}
            numberOfLines={1}
          >
            <Text style={[styles.rowTime, { color: c.text3 }]}>{rowTime(item.created_at)}</Text>
            {"  "}
            <Text style={[styles.rowHeadline, { color: c.text }]}>{title}</Text>
          </Animated.Text>
          <View style={[styles.pill, { backgroundColor: paint.soft }]}>
            <Text style={[styles.pillText, { color: paint.color }]}>{scoreText(item.trust_score, item.rating)}</Text>
          </View>
        </Pressable>
        {fresh ? <Sparkle color={hue} reduceMotion={reduceMotion} /> : null}
      </Animated.View>
    </View>
  );
}

/**
 * One story on HQ's Trending feed (the owner asked for the feed in December 2026): its page's own
 * picture (or its source's initial), its headline in bold on two lines at most, what it's about on
 * one line, and under it, in light blue, the interest of yours it was chosen for, who published it
 * and when ("Storm Hoaxes · AP News · 2 days ago"). It sits on a green glass slab, HQ's color,
 * leaning back like a review's row. Tap it and its screen grows across the page, with what it says
 * and how other sources headlined it (`StoryScreen`). Without `onOpen` (a stand-in), tapping it does nothing.
 */
export function FeedRow({ story, onOpen }: { story: FeedStory; onOpen?(story: FeedStory, view: HostInstance | null): void }) {
  const slab = useRef<HostInstance>(null);
  const c = useColors();
  const look = glassLook(c.hue.green, c.glass);
  const [failed, setFailed] = useState(false);
  return (
    <View style={styles.slab} ref={slab}>
      {Array.from({ length: SLAB.slices }, (_, i) => {
        const f = (i + 1) / SLAB.slices;
        return <View key={i} pointerEvents="none" style={[styles.edge, { top: SLAB_EDGE * f, bottom: -SLAB_EDGE * f, borderColor: withAlpha(c.hq.border, 0.55), backgroundColor: i === SLAB.slices - 1 ? look.back : "transparent" }]} />;
      })}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${story.title}. ${story.what} ${storyLine(story)}.`}
        accessibilityHint="Opens the story: what it says"
        onPress={onOpen ? () => onOpen(story, slab.current) : undefined}
        // HQ's green, as a review's row has its kind's color (the owner asked to make HQ green in December 2026).
        style={({ pressed }) => [styles.story, { backgroundColor: withAlpha(c.hq.bg, c.glass.fill), backgroundImage: look.sheen, borderColor: c.hq.border, boxShadow: look.shadow, opacity: pressed ? 0.8 : 1 }]}
      >
        {story.image && !failed ? (
          <Image source={{ uri: story.image }} style={[styles.storyThumb, { backgroundColor: c.surface2 }]} onError={() => setFailed(true)} />
        ) : (
          <StoryArt story={story} size={62} radius={8} />
        )}
        <View style={styles.storyText}>
          <Text style={[styles.storyTitle, { color: c.text }]} numberOfLines={2}>
            {story.title}
          </Text>
          {story.what ? (
            <Text style={[styles.storyWhat, { color: c.text2 }]} numberOfLines={1}>
              {story.what}
            </Text>
          ) : null}
          <Text style={[styles.storyLine, { color: c.link }]} numberOfLines={1}>
            {storyLine(story)}
          </Text>
        </View>
      </Pressable>
    </View>
  );
}

/**
 * In place of a story's picture when its page names none, or it won't load (the owner asked in
 * December 2026 never to show just a letter there): a small piece of art for the story, a green
 * tile lit from the top left with the emoji your troonooz server's Claude chose for what the story
 * is about ("🌀" for a hurricane hoax), or one for its kind on stories from before that
 * (`storyIcon`). troonooz doesn't generate pictures: that would take another service.
 */
export function StoryArt({ story, size, radius }: { story: Pick<FeedStory, "icon" | "kind">; size: number; radius: number }) {
  const c = useColors();
  return (
    <View
      accessible={false}
      style={[
        styles.art,
        { width: size, height: size, borderRadius: radius, borderColor: withAlpha(c.hq.border, 0.7), backgroundColor: c.hq.bg, backgroundImage: `linear-gradient(135deg, ${withAlpha(c.hue.green, c.isDark ? 0.5 : 0.35)}, ${withAlpha(c.hq.bg, 1)} 70%)` },
      ]}
    >
      <Text style={{ fontSize: Math.round(size * 0.5), lineHeight: Math.round(size * 0.62) }} allowFontScaling={false}>
        {storyIcon(story)}
      </Text>
    </View>
  );
}

/** In place of the Trending feed's stories while they're being found, or when there are none: the three spheres (while finding) and what's happening. */
export function FeedWaiting({ text, finding, reduceMotion }: { text: string; finding: boolean; reduceMotion: boolean }) {
  const c = useColors();
  return (
    <View style={styles.more} accessible accessibilityRole={finding ? "progressbar" : "text"} accessibilityLabel={text}>
      {finding ? <Orbs reduceMotion={reduceMotion} small /> : null}
      <Text style={[styles.moreText, styles.waitingText, { color: c.text2 }]}>{text}</Text>
    </View>
  );
}

/**
 * At the bottom of the Trending feed while more stories are added to it (the owner asked for this in
 * December 2026: scroll past the bottom and rotating spheres fade in as posts are added, with no
 * words): the three spheres circling their tilted ring (`Orbs`), fading in. VoiceOver says what's happening.
 */
export function FeedAdding({ reduceMotion }: { reduceMotion: boolean }) {
  const shown = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    const fade = Animated.timing(shown, { toValue: 1, duration: 900, useNativeDriver: true });
    fade.start();
    return () => fade.stop();
  }, [shown, reduceMotion]);
  return (
    <Animated.View style={[styles.adding, { opacity: shown }]} accessible accessibilityRole="progressbar" accessibilityLabel="Adding more stories">
      <Orbs reduceMotion={reduceMotion} small />
    </Animated.View>
  );
}

/**
 * At the bottom of HQ's list while 20 more reviews come from your troonooz server (the owner asked
 * for this in December 2026): the three spheres circling their ring, as on every loading screen
 * (the owner asked for rotating spheres on all of them later that month; they had grown and shrunk
 * in a row), with "More loading..." under them.
 */
export function MoreLoading({ reduceMotion }: { reduceMotion: boolean }) {
  const c = useColors();
  return (
    <View style={styles.more} accessible accessibilityRole="progressbar" accessibilityLabel="More loading">
      <Orbs reduceMotion={reduceMotion} small />
      <Text style={[styles.moreText, { color: c.text2 }]}>More loading...</Text>
    </View>
  );
}

/** How much brighter a new review's row is until it has been opened (the owner asked for 50% brighter, December 2026). */
const BRIGHTER = 1.5;
/** One twinkle of a new review's sparkle (ms). */
const SPARKLE_MS = 1700;

/**
 * The sparkle at the top-left corner of a new review's row until the review has been opened (the owner
 * asked for it in December 2026): a white four-pointed star glowing in the row's color, twinkling and
 * turning, with a smaller one beside it twinkling out of step. Still with Reduce Motion.
 */
function Sparkle({ color, reduceMotion }: { color: string; reduceMotion: boolean }) {
  const t = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    if (reduceMotion) {
      t.setValue(0.5);
      return;
    }
    t.setValue(0);
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: SPARKLE_MS, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, t]);
  const twinkle = useMemo(() => {
    const at = (out: number[]) => t.interpolate({ inputRange: [0, 0.5, 1], outputRange: out });
    return {
      // A four-pointed star looks the same a quarter turn round, so the turn loops without a jump.
      big: { opacity: at([0.6, 1, 0.6]), transform: [{ scale: at([0.75, 1.15, 0.75]) }, { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "90deg"] }) }] },
      small: { opacity: at([1, 0.35, 1]), transform: [{ scale: at([1, 0.6, 1]) }] },
    };
  }, [t]);
  const glow = { textShadowColor: withAlpha(color, 0.95), textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 6 };
  return (
    <View pointerEvents="none" style={styles.sparkle} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Animated.Text style={[styles.sparkleBig, glow, twinkle.big]}>✦</Animated.Text>
      <Animated.Text style={[styles.sparkleSmall, glow, twinkle.small]}>✦</Animated.Text>
    </View>
  );
}

/**
 * HQ as it was last seen (lib/travel.ts: `hqLook`), for a review's screen to draw during the move:
 * its header and, under it, the rows in view (scrolled `scroll` points, each where it was) or the
 * Trending feed's first stories, made of the same parts as HQ itself. Nothing in it can be tapped.
 */
export function HqStandIn({ scroll, height }: { scroll: number; height: number }) {
  const { server, client } = useSettings();
  const look = hqLook();
  const section = keptSection();
  const feed = showsFeed(section) ? keptFeed() : null;
  // The view is coming because a review has just finished: the block still holds it, as HQ will show it (lib/landing.ts).
  const landing = landingNow(Date.now());
  // Its rows sit under the block, however tall HQ's header was when it was last measured; and its
  // own row isn't drawn yet: it moves down onto it once the view is there.
  const [headH, setHeadH] = useState<number | null>(null);
  const lower = landing && headH !== null ? headH - look.headerH : 0;
  const rows = rowsInView(look, scroll, height).filter(({ row }) => row.id !== landing?.reportId);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <ListScreen top={listScreenTop(look.headerH, look.padTop) + lower - scroll} />
      <View style={[styles.standIn, styles.standInHead, { top: look.padTop - scroll }]}>
        <HqHeader
          server={Boolean(server)}
          section={section}
          search={keptSearch()}
          error={look.error}
          line={landing ? { held: landing.held, fade: null } : null}
          onHeight={landing ? setHeadH : undefined}
          recent={feed !== null || showsFeed(section) ? recentReviews(look.reports, Date.now()) : null}
        />
        {/* The feed's stories, as far as fill the page. */}
        {feed?.stories.slice(0, STAND_IN_STORIES).map((story) => <FeedRow key={story.url} story={story} />)}
      </View>
      {feed
        ? null
        : rows.map(({ row, top }) => (
            <View key={row.id} style={[styles.standIn, { top: top + lower }]}>
              <ReportRow item={row} image={rowImage(row, client)} />
            </View>
          ))}
    </View>
  );
}

/**
 * A section of HQ as the view moves to it from the one beside it (lib/sectionMove.ts): its header
 * and the rows that fill the page, drawn as HQ's own list will show them once the view is there.
 */
export function SectionStandIn({
  section,
  rows,
  feed,
  search,
  error,
  any,
  recent = null,
}: {
  section: Section;
  rows: RecordSummary[];
  feed: FeedAnswer | null;
  search: string;
  error: string | null;
  /** Whether there are any reviews at all (for what an empty section says). */
  any: boolean;
  /** HQ's own section: the reviews under Recent Reviews. */
  recent?: RecordSummary[] | null;
}) {
  const { server, client, reduceMotion } = useSettings();
  const stories = showsFeed(section) ? (feed?.stories ?? []).slice(0, STAND_IN_STORIES) : null;
  const typed = search.trim();
  // Its list's screen starts under its header, once that's measured.
  const [headH, setHeadH] = useState<number | null>(null);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.list]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {headH !== null ? <ListScreen top={listScreenTop(headH)} /> : null}
      <HqHeader server={Boolean(server)} section={section} search={search} error={error} recent={recent} onHeight={setHeadH} />
      {stories ? (
        stories.length ? (
          stories.map((story) => <FeedRow key={story.url} story={story} />)
        ) : server ? (
          <FeedWaiting text={feedEmpty(feed, null)} finding={!feed || feed.finding} reduceMotion={reduceMotion} />
        ) : null
      ) : rows.length ? (
        rows.map((row) => <ReportRow key={row.id} item={row} image={rowImage(row, client)} />)
      ) : server ? (
        <Body muted style={styles.empty}>
          {typed ? `No ${section === "posts" ? "post reviews" : "product reviews"} match “${typed}”.` : emptySection(section, any)}
        </Body>
      ) : null}
    </View>
  );
}

/** How many of the feed's stories a stand-in draws: more than fill a phone's page. */
const STAND_IN_STORIES = 10;

/** The in-progress block's lines (points): the title's (one or two), the key findings', and the ✕'s box. */
const PROGRESS = { title: 20, titleLines: 2, sub: 19, x: 24 };
/**
 * The in-progress block: a third of HQ's page (the owner asked for this in December 2026), no
 * shorter or taller than these; its padding; how long it takes to open and close (ms); and the most
 * of its width the portrait takes. The spheres spinning in its middle: how big (of the full ring),
 * how strong once the words have reached them, and how long that fade takes (ms).
 */
const BLOCK = { min: 170, max: 300, pad: 10, openMs: 520, portrait: 0.34, orbs: 0.6, orbsUnder: 0.5, orbsFadeMs: 700 };
/** The words' height as the block last drew them, for the words moving into the list (`ArrivingLine`). */
let shownWordsH = BLOCK.min - 2 * BLOCK.pad;

// One-line rows (the owner asked for these in December 2026): a small picture, when it ran, the
// title, and the score, with small margins, each on a glass slab with room under it for its edge.
export const styles = StyleSheet.create({
  list: { paddingHorizontal: LIST.padX, paddingTop: LIST.padTop, paddingBottom: 80, gap: LIST.gap },
  head: { gap: 8, marginBottom: LIST.headGap },
  // The in-progress block: a third of the page, on glass, the portrait on its left and the words beside it.
  block: { borderRadius: 14, borderWidth: 1, padding: BLOCK.pad },
  blockRow: { flex: 1, flexDirection: "row", gap: 8 },
  // The spheres, in the middle of the block, behind its words.
  blockOrbs: { alignItems: "center", justifyContent: "center" },
  // The portrait of what's being reviewed: upright (3:4), as tall as the block's words.
  blockPortrait: { borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  // With no review in progress: nothing (VoiceOver still says so).
  progressQuiet: { width: 1, height: 1, marginBottom: -8 },
  // A review you cancelled: one line, until its ✕ is tapped.
  cancelled: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 30, paddingLeft: 4 },
  // The ✕ beside the first line (the title's).
  progressX: { alignSelf: "flex-start", marginTop: (PROGRESS.title - PROGRESS.x) / 2 },
  // Right after the ✕, taking the room that's left.
  progressFill: { flex: 1 },
  progressFound: { flex: 1, overflow: "hidden", paddingTop: 3 },
  progressText: { fontSize: 16, lineHeight: PROGRESS.title, fontWeight: "600" },
  progressTitle: { fontWeight: "500" },
  // The key findings, and how far it has got.
  progressSub: { fontSize: 14, lineHeight: PROGRESS.sub, fontWeight: "500" },
  progressLabel: { fontWeight: "700" },
  progressStatus: { fontVariant: ["tabular-nums"] },
  // The last line: how far it has got, with three small spheres at its end.
  progressLast: { flexDirection: "row", alignItems: "center", gap: 8 },
  // The line over the Trending feed.
  // The words moving from the in-progress line into the list: placed by their move, one over the other.
  arriving: { position: "absolute", left: 0, top: 0 },
  arrivingText: { position: "absolute", left: 0, top: 0 },
  standIn: { position: "absolute", left: LIST.padX, right: LIST.padX },
  standInHead: { gap: LIST.gap },
  noSearch: { height: 4 },
  // Recent Reviews, over the Trending feed: its name, then a window three rows tall that scrolls by itself.
  recent: { gap: 2, marginBottom: 2 },
  recentHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  // Which rows the window shows, and that it scrolls: on the right of the title's line.
  recentCount: { fontSize: 12, lineHeight: 15, fontWeight: "700", paddingRight: 4, fontVariant: ["tabular-nums"] },
  // The arrow on the window's top or bottom edge, in the middle.
  recentArrowAt: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  recentArrow: { width: 34, height: 18, borderRadius: 9, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  recentArrowMark: { fontSize: 13, lineHeight: 15, fontWeight: "800" },
  recentTitle: { fontSize: 11.5, fontWeight: "800", lineHeight: 15, letterSpacing: 0.6, textTransform: "uppercase", paddingLeft: 4 },
  recentWindow: { flexGrow: 0 },
  recentRows: { paddingHorizontal: RECENT_IN, paddingTop: RECENT_PAD, paddingBottom: SLAB_EDGE + 6, gap: LIST.gap },
  // The window's screen: a little wider than the list, like the main list's, with the rows inside its edge; what scrolls past its edge is cut off there.
  recentFrame: { marginHorizontal: -SCREEN.out },
  recentScreen: { borderRadius: SCREEN.radius, borderWidth: SCREEN.edge, overflow: "hidden" },
  // The name over the Trending feed, like Recent Reviews' own.
  forYou: { marginTop: 8, marginBottom: -4 },
  // The main list's screen: its bottom edge is below the page.
  listScreen: { position: "absolute", top: 0, bottom: -40, left: LIST.padX - SCREEN.out, right: LIST.padX - SCREEN.out, borderRadius: SCREEN.radius, borderWidth: SCREEN.edge },
  recentNone: { fontSize: 14, lineHeight: 19, paddingHorizontal: RECENT_IN, paddingVertical: 8 },
  search: { flexDirection: "row", alignItems: "center", gap: 8, height: 40, borderRadius: 20, borderWidth: 1, paddingLeft: 13, paddingRight: 10 },
  lens: { width: 16, height: 16 },
  lensRing: { position: "absolute", left: 0, top: 0, width: 11.5, height: 11.5, borderRadius: 6, borderWidth: 2 },
  lensHandle: { position: "absolute", left: 9.4, top: 11, width: 6, height: 2.2, borderRadius: 1.1, transform: [{ rotate: "45deg" }] },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: 0, height: 40 },
  clear: { width: 22, height: 22, alignItems: "center", justifyContent: "center" },
  clearText: { fontSize: 15, fontWeight: "700" },
  error: { fontSize: 15, marginTop: 6 },
  empty: { textAlign: "center", marginTop: 18 },
  slab: { position: "relative" },
  edge: { position: "absolute", left: 0, right: 0, borderRadius: 10, borderWidth: 1 },
  more: { alignItems: "center", gap: 6, paddingTop: 14, paddingBottom: 6 },
  adding: { alignItems: "center", paddingTop: 18, paddingBottom: 10 },
  moreText: { fontSize: 14, fontWeight: "600" },
  waitingText: { textAlign: "center", paddingHorizontal: 24, lineHeight: 20 },
  // A story on the Trending feed: its picture, then its headline, what it's about, and where it's from.
  story: { flexDirection: "row", alignItems: "center", gap: 10, padding: 7, borderRadius: 10, borderWidth: 1 },
  storyThumb: { width: 62, height: 62, borderRadius: 8 },
  art: { alignItems: "center", justifyContent: "center", borderWidth: 1, overflow: "hidden" },
  storyText: { flex: 1, gap: 1 },
  storyTitle: { fontSize: 15, lineHeight: 19, fontWeight: "700" },
  storyWhat: { fontSize: 13, lineHeight: 17 },
  storyLine: { fontSize: 12.5, lineHeight: 16, fontWeight: "600" },
  // A new review's sparkle, over the row's top-left corner.
  sparkle: { position: "absolute", left: -8, top: -11, width: 30, height: 26 },
  sparkleBig: { position: "absolute", left: 0, top: 0, fontSize: 17, lineHeight: 20, color: "#ffffff" },
  sparkleSmall: { position: "absolute", left: 15, top: 11, fontSize: 9, lineHeight: 11, color: "#ffffff" },
  row: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 4, paddingLeft: 5, paddingRight: 6, borderRadius: 10, borderWidth: 1 },
  thumb: { width: 28, height: 28, borderRadius: 6 },
  rowLine: { flex: 1, lineHeight: 19 },
  rowTime: { fontSize: 13, fontWeight: "500", fontVariant: ["tabular-nums"] },
  rowHeadline: { fontSize: 15, fontWeight: "600" },
  pill: { minWidth: 34, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  pillText: { fontSize: 14, fontWeight: "800" },
});
