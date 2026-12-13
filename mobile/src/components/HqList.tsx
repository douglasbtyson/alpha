import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Image, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions, type HostInstance } from "react-native";
import { CancelPopup, CancelX, useCancelScoop } from "./CancelScoop";
import { useNow } from "./scoopParts";
import { PulsingTrio, SectionOrbs } from "./SectionOrbs";
import { useActiveChecks } from "../lib/activeChecks";
import { progressLine, progressStatus, runningTitle, type ProgressLine as LineState } from "../lib/banner";
import { brighten, glassLook, withAlpha } from "../lib/glass";
import { OVERALL, auditTime, label, rowTime, scoreText } from "../lib/labels";
import { dropCancelled, useCancelledLines, useUnviewed } from "../lib/marksStore";
import { keptTitle } from "../lib/scoopCache";
import { keptSearch } from "../lib/scoopFilter";
import { scorePaint } from "../lib/scoreColor";
import { SECTION_SAID, keptSection, trioRoom, type Section } from "../lib/sections";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";
import { auditTitle } from "../lib/title";
import { hqLook, rowsInView } from "../lib/travel";
import { scoopKind } from "../lib/tree";
import type { RecordSummary } from "../lib/types";

/**
 * My HQ's parts (app/history.tsx): its header (the in-progress block with the trio of spheres for its
 * three sections, and the search box) and its one-line rows, each on a glass slab. A scoop's screen draws My HQ with these same parts while the
 * view moves between them (`HqStandIn`), so My HQ looks exactly as it is, whole, the whole way.
 */

/** How My HQ's glass rows look in 3D: each leans back a little, so its thickness shows along its bottom edge. */
export const SLAB = { lean: 12, depth: 22, slices: 3 };
export const SLAB_EDGE = SLAB.depth * Math.sin((SLAB.lean * Math.PI) / 180);
/** The list's padding at the top and sides, the room between rows, and the room under the header. */
export const LIST = { padTop: 10, padX: 12, gap: 5 + SLAB_EDGE, headGap: 6 };

/** A row's picture: from the server (with its key), or sent with the list. */
export function rowImage(item: RecordSummary, client: { image(path: string): { uri: string; headers?: Record<string, string> } } | null) {
  return item.thumbnail_url && client ? client.image(item.thumbnail_url) : item.thumbnail ? { uri: item.thumbnail } : null;
}

/**
 * My HQ's header: the block saying whether any scoops are in progress (or that one was cancelled),
 * with the trio of spheres that stands for its three sections, Posts, My HQ and Products (the owner
 * asked for these in December 2026, in place of the Posts, Products and Score 70+ checkboxes), the
 * search box, and any problem reaching the server (Upload is on the left of the title bar:
 * `TopBarUpload`). Drawn as a stand-in (not `interactive`, without its handlers), nothing in it does
 * anything.
 */
export function HqHeader({
  server,
  section,
  search,
  error,
  onSection,
  onSearch,
  onHeight,
  line,
  interactive = false,
}: {
  server: boolean;
  /** The section listed: Posts, My HQ (every scoop) or Products. */
  section: Section;
  search: string;
  error: string | null;
  onSection?(next: Section): void;
  onSearch?(text: string): void;
  /** Told the header's height, with the room under it. */
  onHeight?(h: number): void;
  /** While a scoop that has just finished moves from the in-progress line into the list (`LineArrival`). */
  line?: LineArrival | null;
  /** My HQ itself (not a stand-in): the orange ✕ cancels, and the floating spheres jostle when tapped. */
  interactive?: boolean;
}) {
  const c = useColors();
  return (
    <View style={styles.head} onLayout={onHeight ? (e) => onHeight(e.nativeEvent.layout.height + LIST.headGap) : undefined}>
      {server ? <ProgressLine arrival={line ?? null} interactive={interactive} section={section} onSection={interactive ? onSection : undefined} /> : null}
      {server ? <SearchBox value={search} onChange={onSearch} section={section} /> : null}
      {error ? (
        <Text style={[styles.error, { color: c.tone.bad }]} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * The block at the top of My HQ saying whether any scoops are in progress (the owner asked for it in
 * December 2026, in place of the status banner there, whose coming and going made the list jump):
 * five lines tall (the owner asked for three in December 2026, and for five soon after). While one
 * runs: an orange ✕, then "Scoop in progress" (or how many) in teal and each one's title as soon as
 * its report names it ("Scoop in progress: Shark on Flooded I-95"); under that, on three lines, the
 * newest one's key findings as they're written, the newest first (before any, the verdict's
 * headline); and on the fifth, how long it has run and what it's doing ("24s · Searched: “shark
 * flooded highway”"). Scoops in progress have no screen of their own: they process here, and move
 * into the list when they're done (the owner asked for this in December 2026). The orange ✕ asks
 * "Cancel Scoop?" and cancels the newest one (`CancelScoop.tsx`); the block then says "Cancelled
 * scoop: …" until its ✕ is tapped again.
 *
 * The trio of spheres lives here too (`SectionOrbs`; the owner asked for it in December 2026): blue
 * for Posts, green for My HQ, purple for Products, lined up side by side, the one for the section
 * you're on enlarged with its name above it; tap one or swipe across them to change section. With
 * no scoop in progress there are no words, just the trio in the middle, floating; with one in
 * progress the trio is smaller, on the right of the words, its spheres growing and shrinking one
 * after another. The block is always there, always five lines tall, so the list never moves when a
 * scoop starts, finishes or is cancelled. When one finishes while My HQ is on screen, the block holds
 * it until its row is ready, and the scoop then moves down into the list (`LineArrival`,
 * `ArrivingLine`).
 */
function ProgressLine({ arrival, interactive, section, onSection }: { arrival: LineArrival | null; interactive: boolean; section: Section; onSection?(next: Section): void }) {
  const c = useColors();
  const { reduceMotion } = useSettings();
  const { jobs } = useActiveChecks();
  const cancelled = useCancelledLines();
  const cancel = useCancelScoop();
  // The block is as wide as the list.
  const { width: windowW } = useWindowDimensions();
  const blockW = windowW - 2 * LIST.padX;
  const [asking, setAsking] = useState<{ id: string; title: string | null } | null>(null);
  // A scoop just cancelled leaves the line at once, before the server's list catches up.
  const live = useMemo(() => (cancelled.length ? jobs.filter((j) => !cancelled.some((x) => x.id === j.id)) : jobs), [jobs, cancelled]);
  // Held as it was while the scoop that has just finished waits for its row; then as it is now,
  // fading in as the scoop moves away.
  const line = arrival?.held ?? progressLine(live, keptTitle);
  // How long it has run ticks on every second.
  const now = useNow(Boolean(line) && !arrival?.held);
  // A scoop you cancelled says so on the line, the newest first, until its ✕ is tapped again.
  const notice = arrival?.held ? null : (cancelled[0] ?? null);
  const said = notice ? `Cancelled scoop${notice.title ? `: ${notice.title}` : ""}` : !line ? "No scoops in progress" : progressSaid(line, now);
  const newest = line ? live.find((j) => j.id === line.id) : undefined;
  const canCancel = Boolean(line && interactive && !arrival?.held);
  return (
    <View style={styles.progress}>
      <Animated.View style={[styles.progressRow, arrival?.fade ? { opacity: arrival.fade } : null]}>
        {notice ? (
          <>
            <CancelX label={`Remove the line for the cancelled scoop${notice.title ? `, ${notice.title}` : ""}`} onPress={interactive ? () => dropCancelled(notice.id) : undefined} />
            <Text style={[styles.progressText, styles.progressFill, { color: c.text3 }]} numberOfLines={2} accessibilityLabel={said}>
              {notice.title ? "Cancelled scoop: " : "Cancelled scoop"}
              {notice.title ? <Text style={[styles.progressTitle, { color: c.text2 }]}>{notice.title}</Text> : null}
            </Text>
          </>
        ) : line ? (
          <>
            {/* Beside the first line, the title's. */}
            <View style={styles.progressX}>
              <CancelX
                label={line.ids.length > 1 ? "Cancel the newest scoop in progress" : "Cancel this scoop"}
                onPress={canCancel ? () => setAsking({ id: line.id, title: newest ? runningTitle(newest, keptTitle) : null }) : undefined}
              />
            </View>
            <View style={styles.progressFill} accessible accessibilityRole="text" accessibilityLabel={said}>
              <ProgressWords line={line} now={now} textRef={arrival?.textRef} />
            </View>
          </>
        ) : (
          // Nothing in progress: no words, only the spheres (VoiceOver still says so).
          <View accessible accessibilityRole="text" accessibilityLabel={said} style={styles.progressQuiet} />
        )}
      </Animated.View>
      {/* The trio of spheres for My HQ's three sections: in the middle at rest, on the right of the words while a scoop is in progress. */}
      <SectionOrbs
        section={section}
        onSection={onSection}
        away={Boolean(line || notice)}
        pulsing={Boolean(line)}
        width={blockW}
        height={PROGRESS.height}
        reduceMotion={reduceMotion}
      />
      {interactive ? (
        <CancelPopup
          visible={asking !== null}
          onClose={() => setAsking(null)}
          onYes={() => {
            const which = asking;
            setAsking(null);
            if (which) void cancel(which.id, which.title);
          }}
        />
      ) : null}
    </View>
  );
}

/** What VoiceOver reads for the in-progress block: its lines, in words. */
function progressSaid(line: LineState, now: number): string {
  const titles = line.titles.join(", ");
  const found = line.findings.length ? line.findings.map((f) => `${f.label ? `${f.label}: ` : ""}${f.text}`).join(". ") : "No key findings yet";
  return `${titles ? `${line.label}: ${titles}` : line.label}. ${found}. ${progressStatus(line, now)}`;
}

/**
 * The in-progress block's five lines of words (the owner asked for three in December 2026, and for
 * five soon after): what's being scooped ("Scoop in progress: Shark on Flooded I-95"), on two lines
 * when the title needs them; then the newest one's key findings, the newest first, each starting a
 * line of its own and running on as far as there's room (three lines, or two under a two-line
 * title: "Photo origin: First posted in 2011", or the verdict's headline before any key finding is
 * written); and on the last line, how far it has got ("24s · Writing the report"), each cut with "…"
 * when it doesn't fit. The first and last lines keep their places, so nothing jumps as findings come
 * in. `textRef`: the first line, where a finished scoop's move into the list starts.
 */
function ProgressWords({ line, now, textRef }: { line: LineState; now: number; textRef?: (view: HostInstance | null) => void }) {
  const c = useColors();
  const titles = line.titles.join(", ");
  const found = line.findings;
  // How many lines the title takes (the iPhone says; a browser doesn't, and the findings are then cut where their room ends).
  const [titleLines, setTitleLines] = useState(1);
  return (
    <View style={styles.progressWords}>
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
        <Text style={[styles.progressSub, { color: found.length ? c.text2 : c.text3 }]} numberOfLines={PROGRESS.found - (titleLines - 1)}>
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
      <Text style={[styles.progressSub, styles.progressStatus, { color: c.text3 }]} numberOfLines={1}>
        {progressStatus(line, now)}
      </Text>
    </View>
  );
}

/**
 * A scoop in progress that has just finished, on its way from My HQ's in-progress line into the list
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
 * The words moving from My HQ's in-progress line down into the list (the owner asked for this in
 * December 2026): they leave the line as it said ("Scoop in progress: Shark on Flooded I-95", with its
 * key finding and progress under it), and arrive as the new row's own line ("12/10 10:13pm  Shark on
 * Flooded I-95"), crossing over on the way, while the row's glass fades in behind them. `t` runs from 0 to 1 on the phone's animation thread.
 */
export function ArrivingLine({ t, from, to, held, row }: { t: Animated.Value; from: Spot; to: Spot; held: LineState; row: RecordSummary }) {
  const c = useColors();
  // The line's clock stops where it was as the scoop leaves it.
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
        <ProgressWords line={held} now={now} />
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
  const what = section === "hq" ? "Search scoops" : `Search ${SECTION_SAID[section].toLowerCase()}`;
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
        accessibilityHint="Finds scoops by title, headline, site or date"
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
 * One past scoop, on one line (the owner asked for this in December 2026): a small picture, when it
 * ran ("12/09 5:34pm"), the scoop's title, and its score. VoiceOver also reads the verdict. It sits
 * on a glass slab, light purple for products and light blue for posts, that leans back a little so
 * its thickness shows below it, like the scoops' own glass screens. Without `onOpen` (a stand-in),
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
  /** A scoop that has just finished, arriving from the in-progress line (`RowArrival`). */
  arrive?: RowArrival | null;
}) {
  const slab = useRef<HostInstance>(null);
  const c = useColors();
  const { reduceMotion } = useSettings();
  // Red, orange, yellow or green by the score as shown, shaded within each (the owner asked for these in December 2026).
  const paint = scorePaint(item.trust_score, item.rating, c);
  const [ratingLabel] = label(OVERALL, item.rating);
  // The scoop's own title ("Dallas Airport iPad Theft"), never the verdict words ("Recycled hoax: …").
  const title = auditTitle(item);
  // Product scoops are light purple, post scoops light blue (the owner asked for this in December 2026).
  const what = scoopKind(item);
  const hue = what === "products" ? c.hue.violet : what === "posts" ? c.hue.sky : c.text3;
  // A new scoop not yet opened glows 50% brighter, with a sparkle, until it's opened (the owner asked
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
          accessibilityLabel={`${fresh ? "New. " : ""}${what === "products" ? "Product scoop" : what === "posts" ? "Post scoop" : "Scoop"}, ${auditTime(item.created_at)}. ${title}. ${ratingLabel}${item.rating === "nothing_to_check" ? "" : `, trust score ${scoreText(item.trust_score, item.rating)}`}${item.disputed ? ", disputed" : ""}.`}
          onPress={onOpen ? () => onOpen(item.id, slab.current) : undefined}
          style={({ pressed }) => [
            styles.row,
            {
              // As see-through as a scoop's own glass screen (the owner asked for this in December 2026).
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
 * At the bottom of My HQ's list while 20 more scoops come from your troonooz server (the owner asked
 * for this in December 2026): the three spheres in a row, growing and shrinking one after another
 * (in place of circling, as the owner asked in December 2026), with "More loading..." under them.
 */
export function MoreLoading({ reduceMotion }: { reduceMotion: boolean }) {
  const c = useColors();
  return (
    <View style={styles.more} accessible accessibilityRole="progressbar" accessibilityLabel="More loading">
      <PulsingTrio reduceMotion={reduceMotion} />
      <Text style={[styles.moreText, { color: c.text2 }]}>More loading...</Text>
    </View>
  );
}

/** How much brighter a new scoop's row is until it has been opened (the owner asked for 50% brighter, December 2026). */
const BRIGHTER = 1.5;
/** One twinkle of a new scoop's sparkle (ms). */
const SPARKLE_MS = 1700;

/**
 * The sparkle at the top-left corner of a new scoop's row until the scoop has been opened (the owner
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
 * My HQ as it was last seen (lib/travel.ts: `hqLook`), for a scoop's screen to draw during the move:
 * its header and the rows in view, scrolled `scroll` points, each where it was, made of the same
 * parts as My HQ itself. Nothing in it can be tapped.
 */
export function HqStandIn({ scroll, height }: { scroll: number; height: number }) {
  const { server, client } = useSettings();
  const look = hqLook();
  const rows = rowsInView(look, scroll, height);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={[styles.standIn, { top: look.padTop - scroll }]}>
        <HqHeader server={Boolean(server)} section={keptSection()} search={keptSearch()} error={look.error} />
      </View>
      {rows.map(({ row, top }) => (
        <View key={row.id} style={[styles.standIn, { top }]}>
          <ReportRow item={row} image={rowImage(row, client)} />
        </View>
      ))}
    </View>
  );
}

/**
 * The in-progress block's five lines (points; the owner asked for five in place of three in December
 * 2026): the title's (one or two), the key findings' (three, or two under a two-line title) and the
 * one for how far it has got, all five, the ✕'s box, and the block's height.
 */
const PROGRESS = { title: 20, titleLines: 2, sub: 19, found: 3, words: 20 * 2 + 19 * 3, x: 24, height: 20 * 2 + 19 * 3 + 10 };
/** The room the words leave on the right for the trio of spheres while a scoop is in progress. */
const TRIO_ROOM = trioRoom() + 10;

// One-line rows (the owner asked for these in December 2026): a small picture, when it ran, the
// title, and the score, with small margins, each on a glass slab with room under it for its edge.
export const styles = StyleSheet.create({
  list: { paddingHorizontal: LIST.padX, paddingTop: LIST.padTop, paddingBottom: 80, gap: LIST.gap },
  head: { gap: 8, marginBottom: LIST.headGap },
  // The in-progress block: always five lines tall (the owner asked for five in December 2026), so the list under it never moves.
  progress: { height: PROGRESS.height },
  // Its words, leaving room on the right for the trio of spheres.
  progressRow: { flexDirection: "row", alignItems: "center", gap: 8, height: PROGRESS.height, paddingLeft: 4, paddingRight: TRIO_ROOM },
  // With no scoop in progress: no words, just the spheres.
  progressQuiet: { width: 1, height: 1 },
  // The ✕ beside the first line (the title's), with the five lines centered in the block's height.
  progressX: { alignSelf: "flex-start", marginTop: (PROGRESS.height - PROGRESS.words) / 2 + (PROGRESS.title - PROGRESS.x) / 2 },
  // Right after the ✕, taking the room up to the spheres.
  progressFill: { flex: 1 },
  // The five lines: the title's one or two at the top, how far it has got at the bottom, and the key findings in the room between.
  progressWords: { height: PROGRESS.words },
  progressFound: { flex: 1, overflow: "hidden" },
  progressText: { fontSize: 16, lineHeight: PROGRESS.title, fontWeight: "600" },
  progressTitle: { fontWeight: "500" },
  // The key finding, and how far it has got.
  progressSub: { fontSize: 14, lineHeight: PROGRESS.sub, fontWeight: "500" },
  progressLabel: { fontWeight: "700" },
  progressStatus: { fontVariant: ["tabular-nums"] },
  // The words moving from the in-progress line into the list: placed by their move, one over the other.
  arriving: { position: "absolute", left: 0, top: 0 },
  arrivingText: { position: "absolute", left: 0, top: 0 },
  standIn: { position: "absolute", left: LIST.padX, right: LIST.padX },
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
  moreText: { fontSize: 14, fontWeight: "600" },
  // A new scoop's sparkle, over the row's top-left corner.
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
