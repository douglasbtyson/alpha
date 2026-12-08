import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Image, LayoutAnimation, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { Client } from "../lib/api";
import { AI_VALUE_NOTE, BATCH, loadFinds, loadMore, moreState, productRows, remembered, rowTag, trendingItems, valueText, type ProductRow } from "../lib/finds";
import { withAlpha } from "../lib/glass";
import { useColors } from "../lib/theme";
import type { ProductFinds, TrendingFinds } from "../lib/types";

const PAD = 13;
/** A product picture's size in the table. */
const THUMB = 36;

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

/**
 * Similar Products (the owner asked for this in December 2026, in place of a list with Show More
 * and Compare Products screens): straight away a table of the scooped product on its maker's own
 * site, then similar products from other brands, each its picture, "Brand: type", price, and AI
 * Value (see AI_VALUE_NOTE), the scooped product first and marked, the best value marked. Tap a row
 * to open its page. Under it, a Show More button adds the next five, which the server has usually
 * found ahead already.
 */
export function ProductsScreen({
  reportId,
  client,
  color,
  reduceMotion,
  scoopedPicture,
  onOpenUrl,
  fallback,
}: {
  reportId: string;
  client: Client | null;
  color: string;
  reduceMotion: boolean;
  /** The scoop's own picture, for the scooped product when its page names none. */
  scoopedPicture?: string;
  onOpenUrl(url: string): void;
  fallback: ReactNode;
}) {
  const c = useColors();
  const finds = useFind<ProductFinds>(() => (client ? loadFinds(client, reportId, "products") : Promise.reject(new Error("Connect to your troonooz computer first."))), remembered(reportId, "products"));
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [lastAdded, setLastAdded] = useState<number | null>(null);

  if (!finds.value) {
    if (finds.error) return <Failed text={finds.error} onRetry={finds.retry}>{fallback}</Failed>;
    return <Waiting text="Finding similar products from other brands…" />;
  }
  const f = finds.value;
  const rows = productRows(f);
  const more = moreState(f, loadingMore, lastAdded);

  const showMore = async () => {
    if (!client || !more.enabled) return;
    if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
    setLoadingMore(true);
    setMoreError(null);
    try {
      const before = f.products.length;
      const next = await loadMore(client, reportId);
      if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.create(220, "easeInEaseOut", "opacity"));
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
      {rows.length ? (
        <View style={styles.table}>
          <View style={[styles.tr, styles.th, { borderColor: c.border }]}>
            <View style={styles.colThumb} />
            <Text style={[styles.thText, styles.colName, { color: c.text3 }]}>Name</Text>
            <Text style={[styles.thText, styles.colPrice, { color: c.text3 }]}>Price</Text>
            <Text style={[styles.thText, styles.colValue, { color: c.text3 }]}>AI Value</Text>
          </View>
          {rows.map((r, i) => (
            <ProductRowView key={r.id} row={r} color={color} picture={r.scooped ? r.image ?? scoopedPicture ?? null : r.image} last={i === rows.length - 1} onOpenUrl={onOpenUrl} />
          ))}
        </View>
      ) : null}
      {f.products.length === 0 ? <Text style={[styles.waitText, styles.failed, { color: c.text2 }]}>No similar products from other brands turned up.</Text> : null}
      {moreError ? <Text style={[styles.waitText, styles.failed, { color: c.text2 }]}>{moreError}</Text> : null}
      {f.products.length ? (
        <Pressable
          onPress={showMore}
          disabled={!more.enabled}
          accessibilityRole="button"
          accessibilityLabel={more.label}
          accessibilityHint={more.enabled ? `Adds up to ${BATCH} more similar products` : undefined}
          accessibilityState={{ disabled: !more.enabled, busy: loadingMore }}
          style={({ pressed }) => [
            styles.moreButton,
            { borderColor: withAlpha(c.link, 0.55), backgroundColor: withAlpha(c.link, pressed ? 0.22 : 0.1), opacity: more.enabled || loadingMore ? 1 : 0.5 },
          ]}
        >
          {loadingMore ? <ActivityIndicator size="small" color={c.link} /> : null}
          <Text style={[styles.moreText, { color: c.link }]}>{more.label}</Text>
        </Pressable>
      ) : null}
      <Text style={[styles.note, { color: c.text3 }]}>{AI_VALUE_NOTE}</Text>
    </View>
  );
}

/** One product: its picture, "Brand: type" (with Scooped or Best value under it), price, and AI Value. Tap to open its page. */
function ProductRowView({ row: r, color, picture, last, onOpenUrl }: { row: ProductRow; color: string; picture: string | null; last: boolean; onOpenUrl(url: string): void }) {
  const c = useColors();
  const tag = rowTag(r);
  const tone = (r.value ?? 0) >= 7 ? c.tone.good : (r.value ?? 0) >= 4 ? c.tone.caution : c.tone.bad;
  return (
    <Pressable
      onPress={r.link ? () => onOpenUrl(r.link!.url) : undefined}
      disabled={!r.link}
      style={({ pressed }) => [styles.tr, { borderColor: c.border, backgroundColor: r.scooped ? withAlpha(c.text3, 0.1) : "transparent" }, last ? styles.last : null, pressed ? styles.pressed : null]}
      accessibilityRole={r.link ? "link" : undefined}
      accessibilityLabel={`${r.scooped ? "The scooped product, " : ""}${r.name}: ${r.price === "–" ? "price not found" : r.price}, AI Value ${valueText(r.value)}${r.best ? ", best value" : ""}`}
      accessibilityHint={r.link ? `Opens ${r.link.name}` : undefined}
    >
      <Thumb uri={picture} initial={r.initial} color={r.scooped ? c.text3 : color} cover={r.scooped && !r.image} />
      <View style={styles.colName}>
        <Text style={[styles.cellName, { color: r.link ? c.link : c.text }]} numberOfLines={2}>
          {r.label}
        </Text>
        {tag ? (
          <Text style={[styles.tag, { color: r.best ? c.tone.good : c.text3 }]} numberOfLines={1}>
            {tag}
          </Text>
        ) : null}
      </View>
      <Text style={[styles.cell, styles.colPrice, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        {r.price}
      </Text>
      <View style={styles.colValue}>
        <Text style={[styles.cell, styles.valueNum, { color: c.text }]}>{valueText(r.value)}</Text>
        <View style={[styles.bar, { backgroundColor: withAlpha(c.text3, 0.18) }]}>
          <View style={[styles.barFill, { width: `${((r.value ?? 0) / 10) * 100}%`, backgroundColor: tone }]} />
        </View>
      </View>
    </Pressable>
  );
}

/** A product's small picture, or its brand's initial when it has none (or it won't load). */
function Thumb({ uri, initial, color, cover }: { uri: string | null; initial: string; color: string; cover: boolean }) {
  const [failed, setFailed] = useState(false);
  if (uri && !failed) {
    return <Image source={{ uri }} style={[styles.thumb, styles.thumbPhoto]} resizeMode={cover ? "cover" : "contain"} onError={() => setFailed(true)} accessibilityIgnoresInvertColors />;
  }
  return (
    <View style={[styles.thumb, styles.thumbBlank, { backgroundColor: withAlpha(color, 0.16), borderColor: withAlpha(color, 0.4) }]}>
      <Text style={[styles.initial, { color }]}>{initial || "?"}</Text>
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
  why: { fontSize: 13, lineHeight: 17 },
  table: { marginTop: 2 },
  tr: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  th: { paddingVertical: 4 },
  last: { borderBottomWidth: 0 },
  thText: { fontSize: 11, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase" },
  colThumb: { width: THUMB },
  colName: { flex: 1 },
  colPrice: { width: 66, textAlign: "right" },
  colValue: { width: 62, alignItems: "flex-end" },
  thumb: { width: THUMB, height: THUMB, borderRadius: 8 },
  thumbPhoto: { backgroundColor: "#fff" },
  thumbBlank: { borderWidth: 1, alignItems: "center", justifyContent: "center" },
  initial: { fontSize: 16, fontWeight: "800" },
  cellName: { fontSize: 14, fontWeight: "700", lineHeight: 18 },
  cell: { fontSize: 14, lineHeight: 18, fontVariant: ["tabular-nums"] },
  valueNum: { fontWeight: "800" },
  tag: { fontSize: 11.5, fontWeight: "700", lineHeight: 15, marginTop: 1 },
  bar: { width: 50, height: 4, borderRadius: 2, marginTop: 3, overflow: "hidden" },
  barFill: { height: 4, borderRadius: 2 },
  moreButton: { alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10, paddingHorizontal: 22, paddingVertical: 8, borderRadius: 18, borderWidth: 1.5 },
  moreText: { fontSize: 15, fontWeight: "800", lineHeight: 20 },
  note: { fontSize: 12, lineHeight: 16, paddingHorizontal: 12, paddingTop: 10 },
  feed: { paddingHorizontal: PAD + 1, paddingTop: 8 },
  rule: { height: StyleSheet.hairlineWidth, marginVertical: 10 },
  feedSite: { fontSize: 12, fontWeight: "700", lineHeight: 16, letterSpacing: 0.3, textTransform: "uppercase" },
  feedTitle: { fontSize: 15.5, fontWeight: "800", lineHeight: 20, marginTop: 1, marginBottom: 2 },
  meta: { fontSize: 12.5, lineHeight: 17, marginTop: 2 },
});
