import { useMemo, useRef } from "react";
import { Animated, Image, Pressable, StyleSheet, Text, TextInput, View, type HostInstance } from "react-native";
import { Orbs } from "./Orbs";
import { useActiveChecks } from "../lib/activeChecks";
import { progressLine, type ProgressLine as LineState } from "../lib/banner";
import { glassLook, withAlpha } from "../lib/glass";
import { OVERALL, auditTime, label, rowTime, scoreText } from "../lib/labels";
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
 * My HQ's header: the line saying whether any scoops are in progress, the three filters, the search
 * box, and any problem reaching the server (Upload is on the left of the title bar: `TopBarUpload`).
 * Drawn without its handlers (a stand-in), nothing in it does anything.
 */
export function HqHeader({
  server,
  filter,
  search,
  error,
  onToggle,
  onSearch,
  onProgress,
  onHeight,
  line,
}: {
  server: boolean;
  filter: ScoopFilter;
  search: string;
  error: string | null;
  onToggle?(key: keyof ScoopFilter): void;
  onSearch?(text: string): void;
  /** Tapping the in-progress line: the scoop in progress (the newest, when there are several), and the line, where its arm leaves from. */
  onProgress?(id: string, view: HostInstance | null): void;
  /** Told the header's height, with the room under it. */
  onHeight?(h: number): void;
  /** While a scoop that has just finished moves from the in-progress line into the list (`LineArrival`). */
  line?: LineArrival | null;
}) {
  const c = useColors();
  return (
    <View style={styles.head} onLayout={onHeight ? (e) => onHeight(e.nativeEvent.layout.height + LIST.headGap) : undefined}>
      {server ? <ProgressLine onOpen={onProgress} arrival={line ?? null} /> : null}
      {/* Which scoops to list: Products and Posts start checked, Score 70+ unchecked (the owner asked for these in December 2026). */}
      {server ? (
        <View style={styles.filters} accessibilityRole="toolbar" accessibilityLabel="Filter scoops">
          <FilterBox label="Products" checked={filter.products} color={c.hue.violet} onPress={onToggle ? () => onToggle("products") : undefined} />
          <FilterBox label="Posts" checked={filter.posts} color={c.hue.sky} onPress={onToggle ? () => onToggle("posts") : undefined} />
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
 * "Scoop in progress" (or how many) in teal, then each one's title as soon as its report names it
 * ("Scoop in progress: Shark on Flooded I-95"; the owner asked for this in December 2026), with
 * small spheres circling at its end. Tapping it moves along the arm to the scoop (the newest, when
 * there are several). With none in progress, no words: just the three spheres in the middle of the
 * line, floating where they are instead of circling, since circling means something is loading (the
 * owner asked for this in December 2026). It's always there, one line tall, so the list never moves
 * when a scoop starts or finishes. When one finishes while My HQ is on screen, the line holds it until
 * its row is ready, and the scoop then moves down into the list (`LineArrival`, `ArrivingLine`).
 */
function ProgressLine({ onOpen, arrival }: { onOpen?(id: string, view: HostInstance | null): void; arrival: LineArrival | null }) {
  const c = useColors();
  const { reduceMotion } = useSettings();
  const { jobs } = useActiveChecks();
  const view = useRef<HostInstance>(null);
  // Held as it was while the scoop that has just finished waits for its row; then as it is now,
  // fading in as the scoop moves away.
  const line = arrival?.held ?? progressLine(jobs, keptTitle);
  const titles = line ? line.titles.join(", ") : "";
  const said = !line ? "No scoops in progress" : titles ? `${line.label}: ${titles}` : line.label;
  const tappable = Boolean(line && onOpen && !arrival?.held);
  return (
    <Animated.View style={arrival?.fade ? { opacity: arrival.fade } : null}>
      <Pressable
        ref={view}
        onPress={tappable ? () => onOpen!(line!.id, view.current) : undefined}
        disabled={!tappable}
        accessibilityRole={line ? "button" : "text"}
        accessibilityLabel={said}
        accessibilityHint={line ? "Opens the scoop in progress" : undefined}
        hitSlop={{ top: 4, bottom: 4 }}
        style={({ pressed }) => [styles.progress, line ? null : styles.progressIdle, { opacity: pressed ? 0.55 : 1 }]}
      >
        {line ? (
          <Text ref={arrival?.textRef} style={[styles.progressText, { color: c.accent }]} numberOfLines={1}>
            {titles ? `${line.label}: ` : line.label}
            {titles ? <Text style={[styles.progressTitle, { color: c.text }]}>{titles}</Text> : null}
          </Text>
        ) : null}
        <Orbs reduceMotion={reduceMotion} small floating={!line} />
      </Pressable>
    </Animated.View>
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
 * December 2026): they leave the line as it said ("Scoop in progress: Shark on Flooded I-95"), and
 * arrive as the new row's own line ("12/10 10:13pm  Shark on Flooded I-95"), crossing over on the
 * way, while the row's glass fades in behind them. `t` runs from 0 to 1 on the phone's animation thread.
 */
export function ArrivingLine({ t, from, to, held, row }: { t: Animated.Value; from: Spot; to: Spot; held: LineState; row: RecordSummary }) {
  const c = useColors();
  const titles = held.titles.join(", ");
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
      <Animated.Text style={[styles.progressText, styles.arrivingText, { width: from.w, color: c.accent }, move.leaving]} numberOfLines={1}>
        {titles ? `${held.label}: ` : held.label}
        {titles ? <Text style={[styles.progressTitle, { color: c.text }]}>{titles}</Text> : null}
      </Animated.Text>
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
  // Red, orange, yellow or green by the score as shown, shaded within each (the owner asked for these in December 2026).
  const paint = scorePaint(item.trust_score, item.rating, c);
  const [ratingLabel] = label(OVERALL, item.rating);
  // The scoop's own title ("Dallas Airport iPad Theft"), never the verdict words ("Recycled hoax: …").
  const title = auditTitle(item);
  // Product scoops are light purple, post scoops light blue (the owner asked for this in December 2026).
  const what = scoopKind(item);
  const tint = what === "nothing" ? null : c.kind[what];
  const look = glassLook(what === "products" ? c.hue.violet : what === "posts" ? c.hue.sky : c.text3, c.glass);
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
          accessibilityLabel={`${what === "products" ? "Product scoop" : what === "posts" ? "Post scoop" : "Scoop"}, ${auditTime(item.created_at)}. ${title}. ${ratingLabel}${item.rating === "nothing_to_check" ? "" : `, trust score ${scoreText(item.trust_score, item.rating)}`}${item.disputed ? ", disputed" : ""}.`}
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
      </Animated.View>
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

// One-line rows (the owner asked for these in December 2026): a small picture, when it ran, the
// title, and the score, with small margins, each on a glass slab with room under it for its edge.
export const styles = StyleSheet.create({
  list: { paddingHorizontal: LIST.padX, paddingTop: LIST.padTop, paddingBottom: 80, gap: LIST.gap },
  head: { gap: 8, marginBottom: LIST.headGap },
  // The in-progress line: always one line tall, so the list under it never moves.
  progress: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, height: 34, paddingHorizontal: 4 },
  // With no scoop in progress: just the spheres, in the middle.
  progressIdle: { justifyContent: "center" },
  progressText: { flexShrink: 1, fontSize: 16, lineHeight: 21, fontWeight: "600" },
  progressTitle: { fontWeight: "500" },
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
  row: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 4, paddingLeft: 5, paddingRight: 6, borderRadius: 10, borderWidth: 1 },
  thumb: { width: 28, height: 28, borderRadius: 6 },
  rowLine: { flex: 1, lineHeight: 19 },
  rowTime: { fontSize: 13, fontWeight: "500", fontVariant: ["tabular-nums"] },
  rowHeadline: { fontSize: 15, fontWeight: "600" },
  pill: { minWidth: 34, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  pillText: { fontSize: 14, fontWeight: "800" },
});
