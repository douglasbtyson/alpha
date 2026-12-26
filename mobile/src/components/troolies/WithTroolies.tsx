import { usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NewReviewNotice } from "../NewReviewNotice";
import { useSettings } from "../../lib/settings";
import { setGameSounds } from "../../lib/sound";
import { sampled } from "../../lib/travel";
import { FLY, appOpacity, appScale, closeTroolies, closesOn, gameOpacity, outAt, wayOut } from "../../lib/troolies/panel";
import { fell, guard, lastSnag, onSnag } from "../../lib/troolies/snag";
import { useFresh } from "../../lib/troolies/useFresh";
import { useTrooliesOpen } from "../../lib/troolies/useOpen";
import { feel } from "./feel";
import { Fence } from "./Fence";
import { Game } from "./Game";
import { HAND } from "./hand";

/**
 * Troolies in the 3D sky (the owner asked for the game in December 2026, reached from the bottom of
 * Settings): around the whole app, Settings included. Opening it flies you forward: everything on
 * screen comes toward you, passes, and you're among the stars, in the game. Leaving backs you out of it:
 * the game's screen shrinks into its card in Settings, its name landing on the card's own name, with Settings
 * coming back around it (`wayOut` in lib/troolies/panel.ts). It runs on the phone's animation thread; with Reduce Motion it just
 * shows and goes. Only a flat scale is used (never native 3D transforms), and none at all while the
 * game is closed, so the app is drawn exactly as it always was. Going to another page (a notification
 * tapped, a review shared) closes the game; where you were in it is kept.
 */
export function WithTroolies({ children }: { children: ReactNode }) {
  const open = useTrooliesOpen();
  const { reduceMotion } = useSettings();
  const insets = useSafeAreaInsets();
  const { width: w, height: h } = useWindowDimensions();
  const path = usePathname();
  const fresh = useFresh(open);
  // Drawn while it's open and while you fly out of it.
  const [shown, setShown] = useState(open);
  const t = useRef(new Animated.Value(open ? 1 : 0)).current;
  // Closed while it's still flying in, it goes back the way it came, for as long as it has been coming.
  const arrived = useRef(open);
  const since = useRef(0);

  useEffect(() => {
    if (open) setShown(true);
    setGameSounds(open);
    if (reduceMotion) {
      arrived.current = open;
      t.setValue(open ? 1 : 0);
      if (!open) setShown(false);
      return;
    }
    const early = !open && !arrived.current;
    const back = early ? Math.max(260, Math.min(FLY.inMs, Date.now() - since.current)) : FLY.outMs;
    if (open) {
      arrived.current = false;
      since.current = Date.now();
    }
    const move = Animated.timing(t, {
      toValue: open ? 1 : 0,
      duration: open ? FLY.inMs : back,
      // (The way out has its own pace, in outAt.)
      easing: open || early ? Easing.inOut(Easing.quad) : Easing.linear,
      useNativeDriver: true,
    });
    move.start(({ finished }) => {
      if (!finished) return;
      if (open) arrived.current = true;
      else setShown(false);
    });
    // The game's screen touches down in its card.
    const down = open || early ? null : setTimeout(feel.tick, FLY.outMs * FLY.backBy * 0.8);
    return () => {
      move.stop();
      if (down) clearTimeout(down);
    };
  }, [open, reduceMotion, t]);

  // While any of it is on screen, what goes wrong in it closes the game, never the app. (Not while it's being worked on: the errors are for reading then.)
  useEffect(() => (shown && !__DEV__ ? guard() : undefined), [shown]);
  const broken = useSyncExternalStore(onSnag, lastSnag, lastSnag) !== null;

  const openedOn = useRef(path);
  useEffect(() => {
    if (open && closesOn(openedOn.current, path)) closeTroolies(false);
    openedOn.current = path;
  }, [open, path]);

  const [curves] = useState(() => ({
    behind: t.interpolate({ ...sampled(appOpacity, 24), extrapolate: "clamp" }),
    through: t.interpolate({ ...sampled(appScale, 24), extrapolate: "clamp" }),
    game: t.interpolate({ ...sampled(gameOpacity, 24), extrapolate: "clamp" }),
  }));
  const leaving = shown && !open && !reduceMotion && arrived.current;
  const out = useMemo(() => {
    if (!leaving) return null;
    const way = wayOut({ w, h });
    const curve = (f: (at: ReturnType<typeof outAt>) => number) => t.interpolate({ ...sampled((v) => f(outAt(way, 1 - v)), 60), extrapolate: "clamp" });
    // Cut on the sides too (a screen far wider than the card), its corners would only be round here and there.
    const round = outAt(way, 1).side > 2 ? 0 : FLY.round / way.k;
    return {
      app: { opacity: curve(() => 1), transform: [{ translateX: curve((o) => (way.at.x - w / 2) * (1 - o.behind)) }, { translateY: curve((o) => (way.at.y - h / 2) * (1 - o.behind)) }, { scale: curve((o) => o.behind) }] },
      game: { opacity: curve((o) => o.opacity), transform: [{ translateX: curve((o) => o.x) }, { translateY: curve((o) => o.y) }, { scale: curve((o) => o.scale) }] },
      // Two windows, one over the other, each moved off what it cuts away while what's in them stays where it is:
      // sizes can't change on the phone's animation thread, but this can.
      over: { overflow: "hidden", borderTopLeftRadius: round, borderTopRightRadius: round, transform: [{ translateX: curve((o) => o.side) }, { translateY: curve((o) => o.top) }] },
      under: { overflow: "hidden", borderBottomLeftRadius: round, borderBottomRightRadius: round, transform: [{ translateX: curve((o) => -2 * o.side) }, { translateY: curve((o) => -o.top - o.bottom) }] },
      inside: { transform: [{ translateX: curve((o) => o.side) }, { translateY: curve((o) => o.bottom) }] },
    } as const;
  }, [leaving, w, h, t]);
  const frame = { w, h, top: insets.top, bottom: insets.bottom };
  return (
    <View style={styles.flex}>
      <Animated.View
        pointerEvents={open ? "none" : "auto"}
        importantForAccessibility={open ? "no-hide-descendants" : "auto"}
        accessibilityElementsHidden={open}
        style={[styles.flex, out ? out.app : shown ? { opacity: curves.behind, transform: [{ scale: curves.through }] } : null]}
      >
        {children}
      </Animated.View>
      {/* (Around all of it, and still there once it's gone: an error as the game is taken down has to end up here too. After one, none of it is drawn, only Settings coming back.) */}
      <Fence open={open} onFall={fell}>
        {shown && !broken ? (
          <Animated.View pointerEvents={open ? "auto" : "none"} accessibilityViewIsModal={open} style={[StyleSheet.absoluteFill, out ? out.game : { opacity: curves.game }]}>
            <Animated.View collapsable={false} style={[StyleSheet.absoluteFill, out?.over]}>
              <Animated.View collapsable={false} style={[StyleSheet.absoluteFill, out?.under]}>
                <Animated.View collapsable={false} {...HAND} style={[StyleSheet.absoluteFill, out?.inside]}>
                  {/* Always night in the game, whatever the app's colors. */}
                  {open ? <StatusBar style="light" /> : null}
                  <Game
                    frame={frame}
                    still={reduceMotion}
                    fresh={fresh}
                    leaving={!open}
                    onClose={() => {
                      feel.hop();
                      closeTroolies();
                    }}
                  />
                  {/* A review that finishes while you play: its notice, over the game. A tap leaves for it. */}
                  <NewReviewNotice />
                </Animated.View>
              </Animated.View>
            </Animated.View>
          </Animated.View>
        ) : null}
      </Fence>
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
