import { useEffect, useState, type ReactNode } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { withAlpha } from "../../lib/glass";
import { lineWidth, type Layout } from "../../lib/troolies/layout";
import { fitted } from "../../lib/troolies/looks";
import { Called, type Hat, type Score } from "../../lib/troolies/table";
import { feel } from "./feel";
import { GOLD, INK, N, glassOf } from "./look";
import { from01, useArrive, useLater } from "./motion";
import { Oo, ooWidth, upOf, type OoMood } from "./Oo";

/** Somebody at the table: Oo in their hat, and what they go by. */
export function HatTile({ hat, w, h, i, still, color, badge, mood, label, onPress }: { hat: Hat; w: number; h: number; i: number; still: boolean; /** Lit up in it. */ color: string | null; badge?: string; mood?: OoMood; label: string; onPress(): void }) {
  const v = useArrive(still, 260 + i * 45, 520, true);
  const fit = fitted(h * 0.34, upOf(hat.id), h * 0.17);
  return (
    <Animated.View style={{ opacity: from01(v, 0, 1), transform: [{ scale: from01(v, 0.6, 1, true) }] }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ selected: Boolean(color) }}
        accessibilityLabel={label}
        style={({ pressed }) => [styles.tile, { width: w, height: h, borderColor: withAlpha(color ?? N.hue.sky, color ? 1 : 0.4), backgroundColor: withAlpha(glassOf(color ?? N.hue.sky, color ? 0.24 : 0.1), color ? 0.94 : 0.8), boxShadow: color ? `0px 0px 16px ${withAlpha(color, 0.5)}` : undefined, transform: [{ scale: pressed ? 0.95 : 1 }] }]}
      >
        <View pointerEvents="none" style={{ position: "absolute", left: (w - ooWidth(fit.eye)) / 2 - 1.4, top: h * 0.21 + fit.down }}>
          <Oo size={fit.eye} still thick={false} wear={hat.id} mood={mood} />
        </View>
        <Text allowFontScaling={false} numberOfLines={1} style={[styles.who, { bottom: h * 0.09, fontSize: Math.min(12.5, (w - 6) / lineWidth(hat.name)), color: color ? "#ffffff" : N.text2 }]}>
          {hat.name}
        </Text>
        {badge ? (
          <View pointerEvents="none" style={[styles.badge, { backgroundColor: color ?? GOLD }]}>
            <Text allowFontScaling={false} style={styles.badgeText}>
              {badge}
            </Text>
          </View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

/** Everybody's points so far, side by side: Oo in each one's hat, and what they have. `now`: whose turn it is. */
export function Points({ hats, all, now, width, small }: { hats: readonly Hat[]; all: readonly Score[]; now?: number; width: number; small: boolean }) {
  const most = Math.max(...all.map((s) => s.points));
  const w = Math.min(64, width / hats.length);
  const eye = Math.min(small ? 17 : 20, (w - 6) / 1.76);
  return (
    <View pointerEvents="none" style={{ flexDirection: "row", justifyContent: "center", width }}>
      {hats.map((hat, i) => {
        const fit = fitted(eye, upOf(hat.id), eye * 0.62);
        const top = most > 0 && all[i]!.points === most;
        return (
          <View key={hat.id} accessible accessibilityLabel={`${Called(hat)}: ${all[i]!.points}`} style={{ width: w, alignItems: "center", opacity: now === undefined || now === i || top ? 1 : 0.72 }}>
            <View style={{ height: eye * 1.7, paddingTop: eye * 0.6 + fit.down, width: ooWidth(eye), alignItems: "center" }}>
              <Oo size={fit.eye} still thick={false} wear={hat.id} />
            </View>
            <Text allowFontScaling={false} style={{ color: top ? GOLD : "#ffffff", fontSize: small ? 15 : 17, lineHeight: small ? 20 : 22, fontWeight: "900" }}>
              {all[i]!.points}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** The score of two people, at the top right of what a turn has told: whoever just got something has it dropped next to their face, and then it's counted. */
export function Tally({ l, still, hats, all, to, by }: { l: Layout; still: boolean; hats: readonly Hat[]; /** With it. */ all: readonly Score[]; to: number; by: number }) {
  const later = useLater();
  const [counted, setCounted] = useState(still);
  useEffect(() => {
    if (!still)
      later(() => {
        setCounted(true);
        feel.tick();
      }, TALLY.countMs);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const v = useArrive(still, TALLY.dropMs, 420, true);
  const eye = l.small ? 13 : 15;
  return (
    <View pointerEvents="none" style={[styles.tally, { top: l.hud.y, height: l.hud.h, right: l.w - l.left - l.cw + 18 }]}>
      {hats.map((hat, i) => {
        const fit = fitted(eye, upOf(hat.id), eye * 0.6);
        const me = i === to;
        const points = all[i]!.points;
        return (
          <View key={hat.id} accessible accessibilityLabel={`${Called(hat)}: ${points}${me ? `, plus ${by}` : ""}`} style={styles.one}>
            <View style={{ width: ooWidth(eye), height: eye, alignItems: "center", paddingTop: fit.down, marginTop: eye * 0.4 }}>
              <Oo size={fit.eye} still thick={false} wear={hat.id} />
            </View>
            <Text allowFontScaling={false} style={{ minWidth: 13, textAlign: "center", color: me && counted ? GOLD : "#ffffff", fontSize: 19, lineHeight: 25, fontWeight: "900" }}>
              {me && !counted ? points - by : points}
            </Text>
            {me ? (
              <Animated.View style={[styles.plus, { opacity: from01(v, 0, 1), transform: [{ scale: from01(v, 2.2, 1, true) }] }]}>
                <Text allowFontScaling={false} style={styles.plusText}>
                  +{by}
                </Text>
              </Animated.View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
/** When what was won drops in, and when it's counted (ms). */
const TALLY = { dropMs: 620, countMs: 1350 };

/** Something that's suddenly there. */
export function Pop({ still, children }: { still: boolean; children: ReactNode }) {
  const v = useArrive(still, 0, 300, true);
  return <Animated.View style={{ opacity: from01(v, 0.3, 1), transform: [{ scale: from01(v, 1.7, 1, true) }] }}>{children}</Animated.View>;
}

/**
 * Whether it has been `what` for `ms`. The button that goes on is in the same spot on every screen of a
 * turn, and somebody of nine taps it as fast as it'll go: it waits a moment before it takes the next.
 */
export function useArmed(what: string, ms: number): boolean {
  const [armed, setArmed] = useState<string | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setArmed(what), ms);
    return () => clearTimeout(timer);
  }, [what, ms]);
  return armed === what;
}

const styles = StyleSheet.create({
  tile: { borderWidth: 1.4, borderRadius: 15 },
  who: { position: "absolute", left: 0, right: 0, fontWeight: "700", textAlign: "center" },
  badge: { position: "absolute", right: -5, top: -7, width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  badgeText: { color: "#1a1405", fontSize: 13, fontWeight: "900" },
  tally: { position: "absolute", flexDirection: "row", alignItems: "center", gap: 13 },
  one: { flexDirection: "row", alignItems: "center", gap: 6 },
  plus: { backgroundColor: GOLD, borderRadius: 9, paddingHorizontal: 6, height: 19, justifyContent: "center" },
  plusText: { color: INK, fontSize: 13.5, lineHeight: 17, fontWeight: "900" },
});
