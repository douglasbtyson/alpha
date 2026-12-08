import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, LayoutAnimation, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { Client } from "../lib/api";
import {
  AI_VALUE_NOTE,
  loadFinds,
  loadMore,
  moreState,
  productRows,
  remembered,
  scoopedWhere,
  trendingItems,
  valueText,
  type ProductRow,
} from "../lib/finds";
import { GLASS, glassLook, panePose, withAlpha, type PanePose } from "../lib/glass";
import { useColors } from "../lib/theme";
import type { BriefLink } from "../lib/tree";
import type { ProductFinds, TrendingFinds } from "../lib/types";

const PAD = 13;

/** Why a look-up failed, in a sentence. */
function failure(err: unknown): string {
  const code = (err as { code?: string })?.code;
  const status = (err as { status?: number })?.status;
  if (status === 404 && (err as Error)?.message === "Unknown API route.") return "The computer running troonooz needs updating to find these. Run its update, then try again.";
  if (code === "timeout") return "That took too long. Try again in a moment.";
  if (code === "network") return "Couldn't reach troonooz. Check that Tailscale is connected, then try again.";
  return (err as Error)?.message || "troonooz couldn't find these just now.";
}

function useFind<T>(start: () => Promise<T | null>, have: T | null): { value: T | null; error: string | null; retry(): void; set(v: T): void } {
  const [value, setValue] = useState<T | null>(have);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (value) return;
    setError(null);
    start().then(
      (v) => alive.current && (v ? setValue(v) : setError("Nothing turned up.")),
      (e) => alive.current && setError(failure(e)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tries]);
  return { value, error, retry: () => setTries((t) => t + 1), set: setValue };
}

function Waiting({ text }: { text: string }) {
  const c = useColors();
  return (
    <View style={styles.waiting} accessible accessibilityLabel={text}>
      <ActivityIndicator color={c.link} />
      <Text style={[styles.waitText, { color: c.text2 }]}>{text}</Text>
    </View>
  );
}

function Failed({ text, onRetry, children }: { text: string; onRetry(): void; children?: ReactNode }) {
  const c = useColors();
  return (
    <View>
      <Text style={[styles.waitText, styles.failed, { color: c.text2 }]}>
        {text}{" "}
        <Text onPress={onRetry} accessibilityRole="button" style={[styles.strong, { color: c.link }]}>
          Try again
        </Text>
      </Text>
      {children}
    </View>
  );
}

/** A small light-blue link to a site, after a line of text, with nothing behind it. */
function Site({ link, onOpenUrl }: { link?: BriefLink; onOpenUrl(url: string): void }) {
  const c = useColors();
  if (!link) return null;
  return (
    <Text onPress={() => onOpenUrl(link.url)} accessibilityRole="link" accessibilityLabel={`Opens ${link.name}`} style={[styles.chip, { color: c.link }]} numberOfLines={1}>
      {link.name}
    </Text>
  );
}

/**
 * Similar Products: the scooped product on its maker's own site, then similar products from other
 * brands, each one line with its price and one with why and its site, so the first list fits on one
 * screen. Tap a product to open its page. Under the list hang Show More and Compare Products.
 */
export function ProductsScreen({ reportId, client, color, reduceMotion, onOpenUrl, fallback }: { reportId: string; client: Client | null; color: string; reduceMotion: boolean; onOpenUrl(url: string): void; fallback: ReactNode }) {
  const c = useColors();
  const finds = useFind<ProductFinds>(() => (client ? loadFinds(client, reportId, "products") : Promise.reject(new Error("Connect to your troonooz computer first."))), remembered(reportId, "products"));
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [lastAdded, setLastAdded] = useState<number | null>(null);
  const [comparing, setComparing] = useState(false);
  const animate = () => {
    if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.create(220, "easeInEaseOut", "opacity"));
    if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
  };

  if (!finds.value) {
    if (finds.error) return <Failed text={finds.error} onRetry={finds.retry}>{fallback}</Failed>;
    return <Waiting text="Finding it on its maker's site, and similar products from other brands…" />;
  }
  const f = finds.value;
  const rows = productRows(f);
  const scooped = rows.filter((r) => r.scooped);
  const similar = rows.filter((r) => !r.scooped);
  const more = moreState(f, loadingMore, lastAdded);

  const showMore = async () => {
    if (!client || !more.enabled) return;
    if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
    setLoadingMore(true);
    setMoreError(null);
    try {
      const before = f.products.length;
      const next = await loadMore(client, reportId);
      animate();
      if (next) {
        finds.set(next);
        setLastAdded(next.products.length - before);
      }
    } catch (e) {
      setMoreError(failure(e));
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <View>
      {scooped.length ? (
        <>
          <Text style={[styles.label, { color: c.text3 }]}>
            The scooped product{scoopedWhere(f) ? <Text style={styles.labelFrom}>{` · ${scoopedWhere(f)}`}</Text> : null}
          </Text>
          {scooped.map((r) => (
            <ProductLine key={r.id} row={r} color={color} onOpenUrl={onOpenUrl} />
          ))}
        </>
      ) : null}
      <Text style={[styles.label, { color: c.text3 }]}>{similar.length ? "Similar, from other brands" : "No similar products from other brands turned up."}</Text>
      {similar.map((r) => (
        <ProductLine key={r.id} row={r} color={color} onOpenUrl={onOpenUrl} />
      ))}
      {moreError ? <Text style={[styles.waitText, styles.failed, { color: c.text2 }]}>{moreError}</Text> : null}
      <SubKids
        kids={[
          { id: "more", title: more.label, enabled: more.enabled, busy: loadingMore, on: false, onPress: showMore },
          {
            id: "compare",
            title: "Compare Products",
            enabled: rows.length > 1,
            busy: false,
            on: comparing,
            onPress: () => {
              animate();
              setComparing((v) => !v);
            },
          },
        ]}
      />
      {comparing ? (
        <CompareTable
          rows={rows}
          onOpenUrl={onOpenUrl}
          onClose={() => {
            animate();
            setComparing(false);
          }}
        />
      ) : null}
    </View>
  );
}

/** One product: its name and price on one line, why and its site on the next. */
function ProductLine({ row: r, color, onOpenUrl }: { row: ProductRow; color: string; onOpenUrl(url: string): void }) {
  const c = useColors();
  const body = (
    <>
      <View style={[styles.dot, { backgroundColor: r.scooped ? c.text3 : color }]} />
      <View style={styles.flex}>
        <View style={styles.nameRow}>
          <Text style={[styles.name, { color: c.text }]} numberOfLines={1}>
            {r.name}
          </Text>
          <Text style={[styles.price, { color: c.text }]}>{r.price}</Text>
        </View>
        {/* Why, cut with "…" when it's long, and its site always showing after it. */}
        <View style={styles.whyRow}>
          {r.why ? (
            <Text style={[styles.why, styles.shrink, { color: c.text2 }]} numberOfLines={1}>
              {r.why}
            </Text>
          ) : null}
          <Site link={r.link} onOpenUrl={onOpenUrl} />
        </View>
      </View>
    </>
  );
  return r.link ? (
    <Pressable
      onPress={() => onOpenUrl(r.link!.url)}
      style={({ pressed }) => [styles.line, pressed ? styles.pressed : null]}
      accessibilityRole="link"
      accessibilityLabel={`${r.scooped ? "The scooped product: " : ""}${r.name}, ${r.price === "–" ? "price not found" : r.price}. ${r.why}`}
      accessibilityHint={`Opens ${r.link.name}`}
    >
      {body}
    </Pressable>
  ) : (
    <View style={styles.line}>{body}</View>
  );
}

interface SubKid {
  id: string;
  title: string;
  enabled: boolean;
  busy: boolean;
  /** Its screen is open: it lights up and its arm turns violet to blue, the way you came. */
  on: boolean;
  onPress(): void;
}

const SUB = { h: 38, armTop: 6, top: 27, gap: 12, radius: 12, yaw: 9, depth: 8, slices: 4 };

/**
 * Two small glass screens hanging under the list on diagonal arms from the middle of its bottom
 * edge, like the scoop's own child screens: Show More and Compare Products. They lean back a
 * little and turn slightly away from each other, so their thickness shows.
 */
function SubKids({ kids }: { kids: SubKid[] }) {
  const c = useColors();
  const [w, setW] = useState(0);
  const boxW = w ? (w - SUB.gap * 3) / 2 : 0;
  const foot = { x: w / 2, y: SUB.armTop };
  const lit = kids.some((k) => k.on);
  return (
    <View style={[styles.subKids, { height: SUB.top + SUB.h + 10 }]} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w
        ? kids.map((k, i) => {
            const x = SUB.gap + boxW / 2 + i * (boxW + SUB.gap);
            const end = { x, y: SUB.top };
            const pose = panePose((i ? 1 : -1) * SUB.yaw, -GLASS.leanBack * 0.6, SUB.depth);
            const look = glassLook(c.hue.sky, c.glass, k.on ? "strong" : lit ? "dim" : "normal");
            const left = x - boxW / 2;
            const o = k.enabled || k.busy ? 1 : 0.45;
            return (
              <View key={k.id} style={StyleSheet.absoluteFill} pointerEvents="box-none">
                <Arm a={foot} b={end} color={c.borderStrong} gradient={k.on ? [c.hue.violet, c.hue.blue] : undefined} opacity={lit && !k.on ? 0.4 : 1} />
                <View pointerEvents="none" style={[styles.joint, { left: end.x - 4, top: end.y - 4, backgroundColor: k.on ? c.hue.blue : c.borderStrong }]} />
                <SubEdge left={left} top={SUB.top} width={boxW} pose={pose} color={look.edge} back={look.back} opacity={o * (lit && !k.on ? 0.4 : 1)} />
                <Pressable
                  onPress={k.onPress}
                  disabled={!k.enabled}
                  hitSlop={4}
                  accessibilityRole="button"
                  accessibilityLabel={k.title}
                  accessibilityState={{ disabled: !k.enabled, busy: k.busy, expanded: k.id === "compare" ? k.on : undefined }}
                  style={({ pressed }) => [
                    styles.subKid,
                    {
                      left,
                      top: SUB.top,
                      width: boxW,
                      height: SUB.h,
                      borderColor: look.border,
                      borderWidth: k.on ? 2.5 : 1.5,
                      backgroundColor: look.fill,
                      backgroundImage: look.sheen,
                      boxShadow: look.shadow,
                      opacity: (pressed ? 0.7 : 1) * o * (lit && !k.on ? 0.4 : 1),
                      transform: turnOf(pose),
                      transformOrigin: "50% 0%",
                    },
                  ]}
                >
                  {k.busy ? <ActivityIndicator size="small" color={c.link} style={styles.subSpin} /> : null}
                  <Text style={[styles.subTitle, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15}>
                    {k.title}
                  </Text>
                </Pressable>
              </View>
            );
          })
        : null}
      {w ? <View pointerEvents="none" style={[styles.foot, { left: foot.x - 5, top: foot.y - 5, backgroundColor: lit ? c.hue.violet : c.borderStrong }]} /> : null}
    </View>
  );
}

function turnOf(pose: PanePose) {
  return [{ skewY: `${pose.skewY.toFixed(3)}deg` }, { scaleX: pose.scaleX }, { scaleY: pose.scaleY }];
}

/** A small screen's thickness: its outline stepping back behind it. */
function SubEdge({ left, top, width, pose, color, back, opacity }: { left: number; top: number; width: number; pose: PanePose; color: string; back: string; opacity: number }) {
  return (
    <>
      {Array.from({ length: SUB.slices }, (_, i) => {
        const f = (i + 1) / SUB.slices;
        return (
          <View
            key={i}
            pointerEvents="none"
            style={{
              position: "absolute",
              left: left + pose.edgeX * f,
              top: top + pose.edgeY * f,
              width,
              height: SUB.h,
              borderRadius: SUB.radius,
              borderWidth: 1.2,
              borderColor: color,
              backgroundColor: i === SUB.slices - 1 ? back : "transparent",
              opacity,
              transform: turnOf(pose),
              transformOrigin: "50% 0%",
            }}
          />
        );
      })}
    </>
  );
}

/** A straight arm from a to b; lit, it runs violet to blue. */
function Arm({ a, b, color, gradient, opacity = 1 }: { a: { x: number; y: number }; b: { x: number; y: number }; color: string; gradient?: [string, string]; opacity?: number }) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const width = 3;
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: (a.x + b.x) / 2 - len / 2,
        top: (a.y + b.y) / 2 - width / 2,
        width: len,
        height: width,
        borderRadius: width / 2,
        backgroundColor: gradient ? "transparent" : color,
        backgroundImage: gradient ? `linear-gradient(to right, ${gradient[0]}, ${gradient[1]})` : undefined,
        opacity,
        transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
      }}
    />
  );
}

/**
 * Compare Products: a full-width glass screen grown out of its child, joined by a short blue stem,
 * with a table of every product in the list: its name, price, and AI Value (see AI_VALUE_NOTE). The
 * scooped product is first and marked; the best value is marked too. Tap a name to open its page.
 */
function CompareTable({ rows, onOpenUrl, onClose }: { rows: ProductRow[]; onOpenUrl(url: string): void; onClose(): void }) {
  const c = useColors();
  const look = glassLook(c.hue.blue, c.glass, "strong");
  return (
    <View style={styles.compareWrap}>
      <View style={[styles.stem, { backgroundColor: c.hue.blue }]} />
      <View style={[styles.compare, { borderColor: look.border, backgroundColor: look.fill, backgroundImage: look.sheen, boxShadow: look.shadow }]}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.smoke, { backgroundColor: withAlpha(c.glass.tint, 0.55) }]} />
        <Pressable onPress={onClose} style={styles.compareHead} accessibilityRole="button" accessibilityLabel="Compare Products" accessibilityHint="Closes the table">
          <Text style={[styles.compareTitle, { color: c.text }]}>Compare Products</Text>
          <Text style={[styles.close, { color: c.text3 }]}>✕</Text>
        </Pressable>
        <View style={[styles.tr, styles.th, { borderColor: c.border }]}>
          <Text style={[styles.thText, styles.colName, { color: c.text3 }]}>Name</Text>
          <Text style={[styles.thText, styles.colPrice, { color: c.text3 }]}>Price</Text>
          <Text style={[styles.thText, styles.colValue, { color: c.text3 }]}>AI Value</Text>
        </View>
        {rows.map((r, i) => (
          <View
            key={r.id}
            style={[styles.tr, { borderColor: c.border, backgroundColor: r.scooped ? withAlpha(c.text3, 0.1) : "transparent" }, i === rows.length - 1 ? styles.last : null]}
            accessible
            accessibilityLabel={`${r.scooped ? "The scooped product, " : ""}${r.name}: ${r.price === "–" ? "price not found" : r.price}, AI Value ${valueText(r.value)}${r.best ? ", best value" : ""}`}
          >
            <View style={styles.colName}>
              <Text style={[styles.cellName, { color: r.link ? c.link : c.text }]} numberOfLines={2} onPress={r.link ? () => onOpenUrl(r.link!.url) : undefined}>
                {r.name}
              </Text>
              {r.scooped || r.best ? (
                <Text style={[styles.tag, { color: r.best ? c.tone.good : c.text3 }]}>{[r.scooped ? "Scooped" : "", r.best ? "Best value" : ""].filter(Boolean).join(" · ")}</Text>
              ) : null}
            </View>
            <Text style={[styles.cell, styles.colPrice, { color: c.text }]}>{r.price}</Text>
            <View style={styles.colValue}>
              <Text style={[styles.cell, styles.valueNum, { color: c.text }]}>{valueText(r.value)}</Text>
              <View style={[styles.bar, { backgroundColor: withAlpha(c.text3, 0.18) }]}>
                <View style={[styles.barFill, { width: `${((r.value ?? 0) / 10) * 100}%`, backgroundColor: (r.value ?? 0) >= 7 ? c.tone.good : (r.value ?? 0) >= 4 ? c.tone.caution : c.tone.bad }]} />
              </View>
            </View>
          </View>
        ))}
        <Text style={[styles.note, { color: c.text3 }]}>{AI_VALUE_NOTE}</Text>
      </View>
    </View>
  );
}

/**
 * Trending Posts: a feed of pages and social posts people are sharing about the same story, each its
 * site in light blue over its headline in bold, then who posted it and what it adds, and when and how
 * widely it's shared. Tap one to open it.
 */
export function TrendingScreen({ reportId, client, onOpenUrl, fallback }: { reportId: string; client: Client | null; onOpenUrl(url: string): void; fallback: ReactNode }) {
  const c = useColors();
  const finds = useFind<TrendingFinds>(() => (client ? loadFinds(client, reportId, "trending") : Promise.reject(new Error("Connect to your troonooz computer first."))), remembered(reportId, "trending"));
  if (!finds.value) {
    if (finds.error) return <Failed text={finds.error} onRetry={finds.retry}>{fallback}</Failed>;
    return <Waiting text="Finding what people are sharing about this…" />;
  }
  const items = trendingItems(finds.value);
  if (!items.length) return <>{fallback}</>;
  return (
    <View style={styles.feed}>
      {items.map((t, i) => (
        <View key={t.id}>
          {i ? <View style={[styles.rule, { backgroundColor: c.border }]} /> : null}
          <Pressable
            onPress={t.link ? () => onOpenUrl(t.link!.url) : undefined}
            disabled={!t.link}
            style={({ pressed }) => [pressed ? styles.pressed : null]}
            accessibilityRole="link"
            accessibilityLabel={`${t.title}. ${t.source}. ${t.what}`}
            accessibilityHint={t.link ? `Opens ${t.link.name}` : undefined}
          >
            {t.link ? <Text style={[styles.feedSite, { color: c.link }]}>{t.link.name}</Text> : null}
            <Text style={[styles.feedTitle, { color: c.text }]}>{t.title}</Text>
            <Text style={[styles.why, { color: c.text2 }]}>
              <Text style={styles.strong}>{t.source}</Text>
              {t.what ? `: ${t.what}` : ""}
            </Text>
            {t.meta ? <Text style={[styles.meta, { color: c.text3 }]}>{t.meta}</Text> : null}
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  strong: { fontWeight: "700" },
  pressed: { opacity: 0.6 },
  waiting: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: PAD, paddingVertical: 14 },
  waitText: { flex: 1, fontSize: 14.5, lineHeight: 20 },
  failed: { paddingHorizontal: PAD, paddingTop: 10, paddingBottom: 4 },
  label: { fontSize: 11, fontWeight: "800", lineHeight: 14, letterSpacing: 0.6, textTransform: "uppercase", paddingHorizontal: PAD, marginTop: 7, marginBottom: 1 },
  labelFrom: { fontWeight: "600", letterSpacing: 0, textTransform: "none" },
  line: { flexDirection: "row", alignItems: "flex-start", gap: 8, paddingHorizontal: PAD, paddingVertical: 2.5 },
  dot: { width: 7, height: 7, borderRadius: 3.5, marginTop: 6 },
  nameRow: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  name: { flex: 1, fontSize: 14.5, fontWeight: "800", lineHeight: 18 },
  price: { fontSize: 14, fontWeight: "700", lineHeight: 18, fontVariant: ["tabular-nums"] },
  why: { fontSize: 13, lineHeight: 17 },
  whyRow: { flexDirection: "row", alignItems: "baseline", gap: 7 },
  shrink: { flexShrink: 1 },
  chip: { fontSize: 11.5, fontWeight: "700" },
  subKids: { marginTop: 4 },
  joint: { position: "absolute", width: 8, height: 8, borderRadius: 4 },
  foot: { position: "absolute", width: 10, height: 10, borderRadius: 5 },
  subKid: { position: "absolute", borderRadius: SUB.radius, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingHorizontal: 10, gap: 6 },
  subSpin: { transform: [{ scale: 0.8 }] },
  subTitle: { fontSize: 14, fontWeight: "800", lineHeight: 18, textAlign: "center", flexShrink: 1 },
  compareWrap: { alignItems: "center", marginTop: -6, marginBottom: 4 },
  stem: { width: 3, height: 12, borderRadius: 1.5, alignSelf: "flex-end", marginRight: "25%" },
  compare: { alignSelf: "stretch", marginHorizontal: 4, borderRadius: 16, borderWidth: 2, overflow: "hidden", paddingBottom: 10 },
  smoke: { borderRadius: 16 },
  compareHead: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingTop: 10, paddingBottom: 6 },
  compareTitle: { flex: 1, fontSize: 17, fontWeight: "800", lineHeight: 22 },
  close: { fontSize: 16, paddingLeft: 8 },
  tr: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth },
  th: { paddingVertical: 5 },
  last: { borderBottomWidth: 0 },
  thText: { fontSize: 11, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase" },
  colName: { flex: 1 },
  colPrice: { width: 72, textAlign: "right" },
  colValue: { width: 70, alignItems: "flex-end" },
  cellName: { fontSize: 14, fontWeight: "700", lineHeight: 18 },
  cell: { fontSize: 14, lineHeight: 18, fontVariant: ["tabular-nums"] },
  valueNum: { fontWeight: "800" },
  tag: { fontSize: 11.5, fontWeight: "700", lineHeight: 15, marginTop: 1 },
  bar: { width: 54, height: 4, borderRadius: 2, marginTop: 3, overflow: "hidden" },
  barFill: { height: 4, borderRadius: 2 },
  note: { fontSize: 12, lineHeight: 16, paddingHorizontal: 12, paddingTop: 8 },
  feed: { paddingHorizontal: PAD + 1, paddingTop: 8 },
  rule: { height: StyleSheet.hairlineWidth, marginVertical: 10 },
  feedSite: { fontSize: 12, fontWeight: "700", lineHeight: 16, letterSpacing: 0.3, textTransform: "uppercase" },
  feedTitle: { fontSize: 15.5, fontWeight: "800", lineHeight: 20, marginTop: 1, marginBottom: 2 },
  meta: { fontSize: 12.5, lineHeight: 17, marginTop: 2 },
});
