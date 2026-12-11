import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Image, Pressable, StyleSheet, Text, TextInput, View, type HostInstance } from "react-native";
import { CancelPopup, CancelX, useCancelScoop } from "./CancelScoop";
import { FLOAT_SCALE, Orbs } from "./Orbs";
import { useNow } from "./scoopParts";
import { useActiveChecks } from "../lib/activeChecks";
import { progressLine, progressStatus, runningTitle, type ProgressLine as LineState } from "../lib/banner";
import { brighten, glassLook, withAlpha } from "../lib/glass";
import { OVERALL, auditTime, label, rowTime, scoreText } from "../lib/labels";
import { dropCancelled, useCancelledLines, useUnviewed } from "../lib/marksStore";
import { keptTitle } from "../lib/scoopCache";
import { keptFilter, keptSearch, type ScoopFilter } from "../lib/scoopFilter";
import { scorePaint } from "../lib/scoreColor";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";
import { auditTitle } from "../lib/title";
import { hqLook, rowsInView } from "../lib/travel";
import { scoopKind } from "../lib/tree";
import type { RecordSummary } from "../lib/types";

/**
 * My HQ's parts (app/history.tsx): its header (the in-progress line, the filters and the search box)
 * and its one-line rows, each on a glass slab. A scoop's screen draws My HQ with these same parts while the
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
 * My HQ's header: the line saying whether any scoops are in progress (or that one was cancelled), the
 * three filters, the search box, and any problem reaching the server (Upload is on the left of the
 * title bar: `TopBarUpload`). Drawn as a stand-in (not `interactive`, without its handlers), nothing
 * in it does anything.
 */
export function HqHeader({
  server,
  filter,
  search,
  error,
  onToggle,
  onSearch,
  onHeight,
  line,
  interactive = false,
}: {
  server: boolean;
  filter: ScoopFilter;
  search: string;
  error: string | null;
  onToggle?(key: keyof ScoopFilter): void;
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
      {server ? <ProgressLine arrival={line ?? null} interactive={interactive} /> : null}
      {/* Which scoops to list: Posts, Products and Score 70+, in that order (the owner asked for these in December 2026); Posts and Products start checked, Score 70+ unchecked. */}
      {server ? (
        <View style={styles.filters} accessibilityRole="toolbar" accessibilityLabel="Filter scoops">
          <FilterBox label="Posts" checked={filter.posts} color={c.hue.sky} onPress={onToggle ? () => onToggle("posts") : undefined} />
          <FilterBox label="Products" checked={filter.products} color={c.hue.violet} onPress={onToggle ? () => onToggle("products") : undefined} />
          <FilterBox label="Score 70+" checked={filter.high} color={c.accent} onPress={onToggle ? () => onToggle("high") : undefined} />
        </View>
      ) : null}
      {server ? <SearchBox value={search} onChange={onSearch} /> : null}
      {error ? (
        <Text style={[styles.error, { color: c.tone.bad }]} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * The line at the top of My HQ saying whether any scoops are in progress (the owner asked for it in
 * December 2026, in place of the status banner there, whose coming and going made the list jump):
 * three lines tall (the owner asked for three in December 2026). While one runs: an orange ✕, then
 * "Scoop in progress" (or how many) in teal and each one's title as soon as its report names it
 * ("Scoop in progress: Shark on Flooded I-95"); under that, the newest one's latest key finding as
 * it's written (before any, the verdict's headline); and under that, how long it has run and what
 * it's doing ("24s · Searched: “shark flooded highway”"), with small spheres circling on the right.
 * Scoops in progress have no screen of their own: they process here, and move into the list when
 * they're done (the owner asked for this in December 2026). The orange ✕ asks "Cancel Scoop?" and
 * cancels the newest one (`CancelScoop.tsx`); the line then says "Cancelled scoop: …" until its ✕ is
 * tapped again. With none in progress, no words: just the three spheres in the middle, 50% larger,
 * floating where they are instead of circling, since circling means something is loading; tap them
 * and they jostle and float the other way (the owner asked for these in December 2026). It's always
 * there, always three lines tall, so the list never moves when a scoop starts, finishes or is
 * cancelled. When one finishes while My HQ is on screen, the line holds it until its row is ready,
 * and the scoop then moves down into the list (`LineArrival`, `ArrivingLine`).
 */
function ProgressLine({ arrival, interactive }: { arrival: LineArrival | null; interactive: boolean }) {
  const c = useColors();
  const { reduceMotion } = useSettings();
  const { jobs } = useActiveChecks();
  const cancelled = useCancelledLines();
  const cancel = useCancelScoop();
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
    <Animated.View style={arrival?.fade ? { opacity: arrival.fade } : null}>
      <View style={[styles.progress, line || notice ? null : styles.progressIdle]}>
        {notice ? (
          <>
            <CancelX label={`Remove the line for the cancelled scoop${notice.title ? `, ${notice.title}` : ""}`} onPress={interactive ? () => dropCancelled(notice.id) : undefined} />
            <Text style={[styles.progressText, styles.progressFill, { color: c.text3 }]} numberOfLines={1} accessibilityLabel={said}>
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
            <Orbs reduceMotion={reduceMotion} small />
          </>
        ) : (
          <View accessible accessibilityRole="text" accessibilityLabel={said} style={styles.idleSpot}>
            <Orbs reduceMotion={reduceMotion} scale={FLOAT_SCALE} floating turnable={interactive} />
          </View>
        )}
      </View>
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
    </Animated.View>
  );
}

/** What VoiceOver reads for the in-progress line: its three lines, in words. */
function progressSaid(line: LineState, now: number): string {
  const titles = line.titles.join(", ");
  const found = line.finding ? `${line.finding.label ? `${line.finding.label}: ` : ""}${line.finding.text}` : "No key findings yet";
  return `${titles ? `${line.label}: ${titles}` : line.label}. ${found}. ${progressStatus(line, now)}`;
}

/**
 * The in-progress line's three lines of words (the owner asked for these in December 2026): what's
 * being scooped ("Scoop in progress: Shark on Flooded I-95"), the newest one's latest key finding
 * ("Photo origin: First posted in 2011", or the verdict's headline before any key finding is
 * written), and how far it has got ("24s · Writing the report"), each cut with "…" when it doesn't
 * fit. `textRef`: the first line, where a finished scoop's move into the list starts.
 */
function ProgressWords({ line, now, textRef }: { line: LineState; now: number; textRef?: (view: HostInstance | null) => void }) {
  const c = useColors();
  const titles = line.titles.join(", ");
  const found = line.finding;
  return (
    <View>
      <Text ref={textRef} style={[styles.progressText, { color: c.accent }]} numberOfLines={1}>
        {titles ? `${line.label}: ` : line.label}
        {titles ? <Text style={[styles.progressTitle, { color: c.text }]}>{titles}</Text> : null}
      </Text>
      <Text style={[styles.progressSub, { color: found ? c.text2 : c.text3 }]} numberOfLines={1}>
        {found ? (
          <>
            {found.label ? <Text style={[styles.progressLabel, { color: c.text }]}>{`${found.label}: `}</Text> : null}
            {found.text}
          </>
        ) : (
          "Looking for key findings…"
        )}
      </Text>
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
      {/* All three of the line's lines leave together, the first moving onto the row's line. */}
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

/** The search box under the filters, on glass, with a magnifying glass and the iPhone's own clear button. */
function SearchBox({ value, onChange }: { value: string; onChange?(text: string): void }) {
  const c = useColors();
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
        placeholder="Search scoops"
        placeholderTextColor={c.text3}
        style={[styles.searchInput, { color: c.text }]}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        accessibilityLabel="Search scoops"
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

/** A checkbox with its word beside it: a rounded square, filled with its color and a check when checked. */
function FilterBox({ label: word, checked, color, onPress }: { label: string; checked: boolean; color: string; onPress?(): void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={word}
      hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
      style={({ pressed }) => [styles.filter, { opacity: pressed ? 0.7 : 1 }]}
    >
      <View style={[styles.box, { borderColor: checked ? color : c.borderStrong, backgroundColor: checked ? color : "transparent" }]}>
        {checked ? <Text style={[styles.tick, { color: c.isDark ? c.bg : "#ffffff" }]}>✓</Text> : null}
      </View>
      <Text style={[styles.filterText, { color: c.text }]}>{word}</Text>
    </Pressable>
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
 * for this in December 2026): the three spheres circling, with "More loading..." under them.
 */
export function MoreLoading({ reduceMotion }: { reduceMotion: boolean }) {
  const c = useColors();
  return (
    <View style={styles.more} accessible accessibilityRole="progressbar" accessibilityLabel="More loading">
      <Orbs reduceMotion={reduceMotion} scale={MORE_SCALE} />
      <Text style={[styles.moreText, { color: c.text2 }]}>More loading...</Text>
    </View>
  );
}

/** The spheres under My HQ's list while more scoops load: half the size of a running scoop's. */
const MORE_SCALE = 0.5;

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
        <HqHeader server={Boolean(server)} filter={keptFilter()} search={keptSearch()} error={look.error} />
      </View>
      {rows.map(({ row, top }) => (
        <View key={row.id} style={[styles.standIn, { top }]}>
          <ReportRow item={row} image={rowImage(row, client)} />
        </View>
      ))}
    </View>
  );
}

/** The in-progress line's three lines (points): the title's and the two under it, all three, the ✕'s box, and the line's height. */
const PROGRESS = { title: 21, sub: 19, words: 21 + 19 * 2, x: 24, height: 66 };

// One-line rows (the owner asked for these in December 2026): a small picture, when it ran, the
// title, and the score, with small margins, each on a glass slab with room under it for its edge.
export const styles = StyleSheet.create({
  list: { paddingHorizontal: LIST.padX, paddingTop: LIST.padTop, paddingBottom: 80, gap: LIST.gap },
  head: { gap: 8, marginBottom: LIST.headGap },
  // The in-progress line: always three lines tall (the owner asked for three in December 2026), so the list under it never moves.
  progress: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, height: PROGRESS.height, paddingHorizontal: 4 },
  // With no scoop in progress: just the spheres, in the middle.
  progressIdle: { justifyContent: "center" },
  idleSpot: { alignItems: "center", justifyContent: "center" },
  // The ✕ beside the first line (the title's), with the three lines centered in the line's height.
  progressX: { alignSelf: "flex-start", marginTop: (PROGRESS.height - PROGRESS.words) / 2 + (PROGRESS.title - PROGRESS.x) / 2 },
  // Right after the ✕, taking the room up to the spheres.
  progressFill: { flex: 1 },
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
  filters: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4, paddingVertical: 2 },
  filter: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 32 },
  box: { width: 20, height: 20, borderRadius: 5, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  tick: { fontSize: 13, lineHeight: 15, fontWeight: "800" },
  filterText: { fontSize: 15, fontWeight: "600" },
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
