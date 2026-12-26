import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useSciFi } from "../../lib/fonts";
import { mix, withAlpha } from "../../lib/glass";
import type { Layout } from "../../lib/troolies/layout";
import { LOOKS, fitted, inItsDays, lookOf, lookProgress, toEarn, wornOn, type Look, type LookId } from "../../lib/troolies/looks";
import type { Progress } from "../../lib/troolies/progress";
import { TRICKS, trickInLine } from "../../lib/troolies/tricks";
import type { Trick } from "../../lib/troolies/types";
import { BigType } from "./BigType";
import { feel } from "./feel";
import { Close } from "./Hud";
import { HuntPill } from "./HuntPill";
import { GOLD, LOCKED, N, glassOf, sciFi } from "./look";
import { useFloat, useLater } from "./motion";
import { Dots } from "./NewLooks";
import { Oo, ooWidth } from "./Oo";
import { Poke } from "./Poke";
import { useScrolled } from "./TopFade";

/** Across, and between them; and over the first row. */
const ACROSS = 4;
const GAP = 9;
const OVER = 8;

/**
 * Oo's looks: Oo on a stage, and everything it can wear under it. Tap one you've earned and Oo puts
 * it on and does its act (antics.ts; tap Oo itself for the words to it); tap one you haven't, only a
 * shape yet, to see what it takes. Each trick has one, so this is
 * also where to read how all ten of them work.
 */
export function Looks({ l, still, progress, today, onHunt, onWear, onSeen, onHome }: { l: Layout; still: boolean; progress: Progress; today: string; /** Off after one more lie of a kind; null when there's none to find. */ onHunt(trick: Trick): (() => void) | null; /** Puts one on; "none": nothing, by choice; null: whatever the season brings. */ onWear(id: LookId | "none" | null): void; onSeen(): void; onHome(): void }) {
  const loaded = useSciFi();
  const later = useLater();
  const worn = wornOn(progress, today);
  // What was earned since the last time here: marked, and the last of them is up on the stage.
  const [news] = useState(() => progress.looks.slice(progress.seen));
  const [at, setAt] = useState<LookId | null>(news[news.length - 1] ?? worn);
  // Put on, it does its act.
  const [cue, setCue] = useState(0);
  const float = useFloat(still, 3200);
  // They've been looked at: the ones that come from now on are new.
  useEffect(onSeen, []); // eslint-disable-line react-hooks/exhaustive-deps

  const s = l.small;
  const look = at ? lookOf(at) : null;
  const p = look ? lookProgress(look, progress) : null;
  // The season's is there to wear, too, before it's earned.
  const has = !look || p!.earned || inItsDays(look, today);
  // One you haven't earned, for a kind of lie: there's a hunt for it.
  const go = useMemo(() => (look?.trick && !has ? onHunt(look.trick) : null), [look?.trick, has]); // eslint-disable-line react-hooks/exhaustive-deps
  const eye = s ? 58 : 84;
  const room = s ? 46 : 70;
  const fit = fitted(eye, look?.up ?? 0, room);
  const top = l.hud.y + l.hud.h + (s ? 2 : 10);
  const feet = top + room + eye;
  const words = feet + (s ? 26 : 40);
  // Room for the longest of them, so the grid stays put; larger text pushes it down.
  const wordsH = s ? 116 : 122;
  const grid = l.left + 16;
  const tile = Math.floor((l.cw - 32 - GAP * (ACROSS - 1)) / ACROSS);

  const pick = useCallback(
    (id: LookId | null, earned: boolean, here: boolean) => {
      feel.tap();
      setAt(id);
      if (!here) return;
      onWear(id === null ? "none" : earned ? id : null);
      setCue((c) => c + 1);
    },
    [onWear],
  );
  const tiles = useMemo(() => [null, ...LOOKS], []);
  // A row at a time as the place comes in: all of them at once would hold up the tap that opens it.
  const [rows, setRows] = useState(2);
  useEffect(() => {
    if (rows * ACROSS < tiles.length) later(() => setRows(rows + 1), 50);
  }, [rows, tiles, later]);
  // And each fades as it slides away under what Oo has on, rather than being cut off there.
  const scrolled = useScrolled();
  const fades = useMemo(
    () => Array.from({ length: Math.ceil(tiles.length / ACROSS) }, (_, r) => scrolled.y.interpolate({ inputRange: [OVER + r * (tile + GAP) - 4, OVER + r * (tile + GAP) + tile * 0.7], outputRange: [1, 0], extrapolate: "clamp" })),
    [scrolled.y, tiles, tile],
  );
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Close l={l} label="Back to the start" onPress={onHome} />
      <View pointerEvents="none" style={{ position: "absolute", left: l.left + 60, width: l.cw - 120, top: l.hud.y, height: l.hud.h, alignItems: "center", justifyContent: "center" }}>
        <Text accessibilityRole="header" allowFontScaling={false} style={[sciFi(loaded, 2), { color: "#ffffff", fontSize: 17 }]}>
          LOOKS FOR Oo
        </Text>
        <Text maxFontSizeMultiplier={1.15} style={{ color: N.text2, fontSize: 13.5, marginTop: 2 }}>
          {progress.looks.length} of {LOOKS.length} earned
        </Text>
      </View>

      <Stage x={l.cx} y={feet + (s ? 7 : 11)} wide={eye * 2.9} color={!has ? LOCKED.oo : look?.trick ? N.hue.violet : look ? GOLD : N.accent} />
      <Animated.View pointerEvents="box-none" style={{ position: "absolute", left: l.cx - ooWidth(fit.eye) / 2, top: feet - fit.eye, transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [-3.5, 3.5] }) }] }}>
        <Poke still={still} size={fit.eye} wear={at} cue={cue} locked={!has} rise={0.15}>
          {(poked) => <Oo size={fit.eye} still={still} mood={poked ?? "calm"} wear={at} color={has ? undefined : LOCKED.oo} ink={has ? null : LOCKED.ink} />}
        </Poke>
      </Animated.View>

      {go && look?.trick ? (
        <View pointerEvents="box-none" style={{ position: "absolute", right: l.w - l.left - l.cw + 20, top: feet - fit.eye / 2 - 17 }}>
          <HuntPill trick={look.trick} color={N.hue.violet} onPress={go} />
        </View>
      ) : null}

      <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, top: words, bottom: 0 }}>
        <View pointerEvents="none" accessible accessibilityLiveRegion="polite" style={{ marginLeft: l.left + 22, width: l.cw - 44, minHeight: wordsH, alignItems: "center" }}>
          <BigType text={(look?.name ?? "Just Oo").toUpperCase()} size={s ? 17 : 20} color={!has ? "#8fa0c8" : look ? GOLD : N.accent} glow={has} silent />
          {look && p && !has ? (
            <>
              <Text maxFontSizeMultiplier={1.15} style={[styles.line, { color: "#ffffff" }]}>
                {toEarn(look, progress)}
              </Text>
              {look.trick ? <TipOf trick={look.trick} /> : p.goal > 1 ? <View style={{ marginTop: 9 }}><Dots have={p.have} goal={p.goal} /></View> : null}
            </>
          ) : (
            <>
              <Text maxFontSizeMultiplier={1.15} style={[styles.line, { color: "#ffffff" }]}>
                {look?.line ?? "A classic. Goes with everything."}
              </Text>
              {look?.trick ? (
                <TipOf trick={look.trick} />
              ) : look ? (
                <Text maxFontSizeMultiplier={1.15} style={styles.tip}>
                  {look.how}
                </Text>
              ) : null}
            </>
          )}
        </View>

        <Animated.ScrollView style={{ flex: 1 }} onScroll={scrolled.onScroll} scrollEventThrottle={scrolled.scrollEventThrottle} contentContainerStyle={{ paddingLeft: grid, paddingTop: OVER, paddingBottom: Math.max(l.bottom, 14) + 14, gap: GAP }} showsVerticalScrollIndicator={false}>
          {fades.slice(0, rows).map((opacity, r) => (
            <Animated.View key={r} style={{ flexDirection: "row", gap: GAP, opacity }}>
              {tiles.slice(r * ACROSS, (r + 1) * ACROSS).map((k) => {
                const q = k ? lookProgress(k, progress) : null;
                return <Tile key={k?.id ?? "none"} look={k} size={tile} earned={!q || q.earned} here={!k || !q || q.earned || inItsDays(k, today)} have={q?.have ?? 0} goal={q?.goal ?? 0} on={(k?.id ?? null) === worn} picked={(k?.id ?? null) === at} fresh={Boolean(k && news.includes(k.id))} onPick={pick} />;
              })}
            </Animated.View>
          ))}
        </Animated.ScrollView>
      </View>
    </View>
  );
}

/** Where Oo stands: a flat disc of light, seen from a little above. */
export function Stage({ x, y, wide, color }: { x: number; y: number; wide: number; color: string }) {
  const disc = (w: number, alpha: number, fill: number) => <View key={w} style={{ position: "absolute", left: -w / 2, top: -w / 2, width: w, height: w, borderRadius: w / 2, borderWidth: 2, borderColor: withAlpha(color, alpha), backgroundColor: withAlpha(color, fill), transform: [{ scaleY: 0.2 }] }} />;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: x, top: y, width: 0, height: 0 }}>
      <View style={{ position: "absolute", left: -wide * 0.6, top: -wide * 0.6, width: wide * 1.2, height: wide * 1.2, transform: [{ scaleY: 0.34 }], backgroundImage: `radial-gradient(circle at 50% 50%, ${withAlpha(color, 0.5)} 0%, ${withAlpha(color, 0)} 68%)` }} />
      {disc(wide, 0.55, 0.06)}
      {disc(wide * 0.76, 0.85, 0.14)}
    </View>
  );
}

/** How the trick that earns a look works, after its name: the tip goes on from there. */
const TipOf = ({ trick }: { trick: Trick }) => (
  <Text maxFontSizeMultiplier={1.15} style={styles.tip}>
    <Text style={{ color: mix(N.hue.violet, "#ffffff", 0.45), fontWeight: "800" }}>{TRICKS[trick].name}: </Text>
    {TRICKS[trick].tip}
  </Text>
);

/** One of them, small: worn (✓), there to wear, or only its shape with how far along it is. */
const Tile = memo(function Tile({ look, size, earned, here, have, goal, on, picked, fresh, onPick }: { look: Look | null; size: number; earned: boolean; /** Earned, or this season's. */ here: boolean; have: number; goal: number; on: boolean; picked: boolean; /** New since the last time here. */ fresh: boolean; onPick(id: LookId | null, earned: boolean, here: boolean): void }) {
  const loaded = useSciFi();
  const eye = size * 0.36;
  const fit = fitted(eye, look?.up ?? 0, size * 0.27);
  const color = on ? GOLD : picked ? "#ffffff" : here ? N.hue.sky : LOCKED.oo;
  const name = look?.name ?? "Just Oo";
  return (
    <Pressable
      onPress={() => onPick(look?.id ?? null, earned, here)}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={here ? `${name}${fresh ? ", new" : ""}${on ? ", on Oo now" : ""}` : `${name}, not earned yet${look?.trick ? `, for ${trickInLine(look.trick)}` : ""}${goal > 1 ? `: ${have} of ${goal}` : ""}`}
      style={({ pressed }) => [styles.tile, { width: size, height: size, borderColor: withAlpha(color, on || picked ? 1 : here ? 0.55 : 0.4), backgroundColor: withAlpha(glassOf(color, here ? 0.12 : 0.06), on ? 0.94 : 0.74), boxShadow: on || picked ? `0px 0px 12px ${withAlpha(color, 0.45)}` : undefined, transform: [{ scale: pressed ? 0.95 : 1 }] }]}
    >
      <View pointerEvents="none" style={{ position: "absolute", left: (size - ooWidth(fit.eye)) / 2 - 1.2, top: size * 0.33 + fit.down }}>
        <Oo size={fit.eye} still wear={look?.id ?? null} thick={false} color={here ? undefined : LOCKED.oo} ink={here ? null : LOCKED.ink} />
      </View>
      {here ? null : (
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 7, alignItems: "center" }}>
          {goal > 1 ? <Dots have={have} goal={goal} size={goal > 5 ? 6 : 7} /> : null}
        </View>
      )}
      {fresh ? (
        <View pointerEvents="none" style={[styles.fresh, { bottom: Math.round(size * 0.05), height: Math.max(12, Math.round(size * 0.18)) }]}>
          <Text allowFontScaling={false} style={[sciFi(loaded, 0.4), { color: "#231a02", fontSize: Math.max(7.5, Math.min(9.5, size * 0.107)) }]}>
            NEW
          </Text>
        </View>
      ) : null}
      {on ? (
        <Text allowFontScaling={false} style={styles.on}>
          ✓
        </Text>
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  line: { fontSize: 16, lineHeight: 21, fontWeight: "700", textAlign: "center", marginTop: 7 },
  tip: { color: N.text2, fontSize: 14.5, lineHeight: 19.5, textAlign: "center", marginTop: 5 },
  tile: { borderWidth: 1.2, borderRadius: 16, overflow: "hidden" },
  // (At its foot, clear of the hat it's about: only the ones still to earn have anything there.)
  fresh: { position: "absolute", alignSelf: "center", paddingHorizontal: 5, borderRadius: 5, backgroundColor: GOLD, justifyContent: "center" },
  on: { position: "absolute", right: 7, top: 4, color: GOLD, fontSize: 13, fontWeight: "900" },
});
