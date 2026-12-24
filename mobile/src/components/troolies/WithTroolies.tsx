import { usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NewReviewNotice } from "../NewReviewNotice";
import { useSettings } from "../../lib/settings";
import { setGameSounds } from "../../lib/sound";
import { sampled } from "../../lib/travel";
import { FLY, appOpacity, appScale, closeTroolies, gameOpacity } from "../../lib/troolies/panel";
import { useFresh } from "../../lib/troolies/useFresh";
import { useTrooliesOpen } from "../../lib/troolies/useOpen";
import { feel } from "./feel";
import { Game } from "./Game";

/**
 * Troolies in the 3D sky (the owner asked for the game in December 2026, reached from the bottom of
 * Settings): around the whole app, Settings included. Opening it flies you forward: everything on
 * screen comes toward you, passes, and you're among the stars, in the game. Leaving runs it backward,
 * onto Settings as you left it. It runs on the phone's animation thread; with Reduce Motion it just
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

  useEffect(() => {
    if (open) setShown(true);
    setGameSounds(open);
    if (reduceMotion) {
      t.setValue(open ? 1 : 0);
      if (!open) setShown(false);
      return;
    }
    const move = Animated.timing(t, {
      toValue: open ? 1 : 0,
      duration: open ? FLY.inMs : FLY.outMs,
      easing: open ? Easing.inOut(Easing.quad) : Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    });
    move.start(({ finished }) => {
      if (finished && !open) setShown(false);
    });
    return () => move.stop();
  }, [open, reduceMotion, t]);

  // (A link that opens the game comes through a page of its own, which gives way to the one under it: app/troolies.tsx.)
  const openedOn = useRef(path);
  useEffect(() => {
    if (!open || openedOn.current === "/troolies") openedOn.current = path;
    else if (openedOn.current !== path) closeTroolies();
  }, [open, path]);

  const [curves] = useState(() => ({
    behind: t.interpolate({ ...sampled(appOpacity, 24), extrapolate: "clamp" }),
    through: t.interpolate({ ...sampled(appScale, 24), extrapolate: "clamp" }),
    game: t.interpolate({ ...sampled(gameOpacity, 24), extrapolate: "clamp" }),
  }));
  const frame = { w, h, top: insets.top, bottom: insets.bottom };
  return (
    <View style={styles.flex}>
      <Animated.View
        pointerEvents={open ? "none" : "auto"}
        importantForAccessibility={open ? "no-hide-descendants" : "auto"}
        accessibilityElementsHidden={open}
        style={[styles.flex, shown ? { opacity: curves.behind, transform: [{ scale: curves.through }] } : null]}
      >
        {children}
      </Animated.View>
      {shown ? (
        <Animated.View pointerEvents={open ? "auto" : "none"} accessibilityViewIsModal style={[StyleSheet.absoluteFill, { opacity: curves.game }]}>
          {/* Always night in the game, whatever the app's colors. */}
          <StatusBar style="light" />
          <Game
            frame={frame}
            still={reduceMotion}
            fresh={fresh}
            onClose={() => {
              feel.hop();
              closeTroolies();
            }}
          />
          {/* A review that finishes while you play: its notice, over the game. A tap leaves for it. */}
          <NewReviewNotice />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
