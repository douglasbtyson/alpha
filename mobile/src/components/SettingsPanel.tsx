import { usePathname } from "expo-router";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CheckBanner } from "./CheckBanner";
import { SettingsBody } from "./SettingsBody";
import { StarField } from "./StarField";
import { TopBarCaret } from "./TopBar";
import { CardGlass } from "./ui";
import { useActiveChecks } from "../lib/activeChecks";
import { SCI_FI, useSciFi } from "../lib/fonts";
import { glassLook, withAlpha } from "../lib/glass";
import { useSettings } from "../lib/settings";
import { PANEL, closeSettings, onSettings, pageWith, panelOpacity, settingsOpen, zoomAt } from "../lib/settingsPanel";
import { sampled } from "../lib/travel";
import { tap } from "../lib/tap";
import { useColors } from "../lib/theme";
import { useTrooliesOpen } from "../lib/troolies/useOpen";

/** Whether the Settings screen is open. */
export function useSettingsOpen(): boolean {
  return useSyncExternalStore(onSettings, settingsOpen, settingsOpen);
}

/** The page on screen as the rest of the app should take it: "/settings" while the Settings screen, or the game reached from it (Troolies), is open over it. */
export function usePagePath(): string {
  const settings = useSettingsOpen();
  const troolies = useTrooliesOpen();
  return pageWith(usePathname(), settings || troolies);
}

/**
 * Settings in the 3D sky (the owner asked for this in December 2026): around the whole app
 * (`children`: every page, with its strip of sky and the yellow arrows). Tapping the three gray
 * bars zooms all of it out to half its size, in the starry sky, and the Settings screen, a glass
 * screen, fades in in front of what was being viewed. The yellow arrow at its top left, a tap
 * outside it, or going to another page closes it: the Settings screen fades away and the page
 * comes back up to full size. It runs on the phone's animation thread; with Reduce Motion it just
 * shows and goes. Only a flat scale is used (never native 3D transforms).
 */
export function WithSettings({ children }: { children: ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useSettings();
  const { viewing } = useActiveChecks();
  const sciFi = useSciFi();
  const open = useSettingsOpen();
  const path = usePathname();
  // Drawn while it's open and while it closes.
  const [shown, setShown] = useState(open);
  const t = useRef(new Animated.Value(open ? 1 : 0)).current;

  useEffect(() => {
    if (open) setShown(true);
    if (reduceMotion) {
      t.setValue(open ? 1 : 0);
      if (!open) setShown(false);
      return;
    }
    const move = Animated.timing(t, {
      toValue: open ? 1 : 0,
      duration: open ? PANEL.openMs : PANEL.closeMs,
      easing: open ? Easing.out(Easing.cubic) : Easing.inOut(Easing.quad),
      useNativeDriver: true,
    });
    move.start(({ finished }) => {
      if (finished && !open) setShown(false);
    });
    return () => move.stop();
  }, [open, reduceMotion, t]);

  // Going to another page (a link on the Settings screen, a notification) closes it.
  const openedOn = useRef(path);
  useEffect(() => {
    if (!open) openedOn.current = path;
    else if (openedOn.current !== path) closeSettings();
  }, [open, path]);

  const [curves] = useState(() => ({
    zoom: t.interpolate({ ...sampled(zoomAt, 16), extrapolate: "clamp" }),
    behind: t.interpolate({ inputRange: [0, 1], outputRange: [1, PANEL.dim] }),
    fade: t.interpolate({ ...sampled(panelOpacity, 16), extrapolate: "clamp" }),
    rise: t.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }),
    grow: t.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }),
  }));
  const close = () => {
    tap("whoosh");
    closeSettings();
  };
  const look = glassLook(c.accent, c.glass, "strong");
  const edge = c.isDark ? "#8b93a3" : "#9aa1ad";
  return (
    <View style={[styles.flex, { backgroundColor: c.bg }]}>
      {/* The sky the page pulls back into. */}
      {shown ? <StarField reduceMotion={reduceMotion} /> : null}
      <Animated.View
        pointerEvents={open ? "none" : "auto"}
        importantForAccessibility={open ? "no-hide-descendants" : "auto"}
        accessibilityElementsHidden={open}
        // (No transform at all while Settings is closed: the pages are drawn exactly as they always were.)
        style={[styles.flex, shown ? styles.pulledBack : null, shown ? { opacity: curves.behind, transform: [{ scale: curves.zoom }] } : null]}
      >
        {children}
      </Animated.View>
      {shown ? (
        <Animated.View pointerEvents={open ? "auto" : "none"} style={[StyleSheet.absoluteFill, { opacity: curves.fade }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityRole="button" accessibilityLabel="Close Settings" />
          <Animated.View
            accessibilityViewIsModal
            style={[
              styles.panel,
              {
                top: insets.top + 6,
                bottom: Math.max(insets.bottom, 10),
                // See-through enough for the page behind it to show, pulled back, and solid enough to read on.
                backgroundColor: withAlpha(c.isDark ? "#0a101c" : "#f3f5fa", c.isDark ? 0.5 : 0.6),
                backgroundImage: look.sheen,
                // A gray edge (the owner asked for gray in December 2026, in place of the accent's glow).
                borderColor: edge,
                boxShadow: `0px 0px 22px 2px ${withAlpha(edge, c.isDark ? 0.28 : 0.2)}`,
                transform: [{ translateY: curves.rise }, { scale: curves.grow }],
              },
            ]}
          >
            <View style={styles.head}>
              <TopBarCaret accessibilityLabel="Close Settings" onPress={close} />
              <Text accessibilityRole="header" style={[styles.title, sciFi ? styles.sciFi : styles.plain, { color: c.text, textShadowColor: withAlpha(c.accent, c.isDark ? 0.9 : 0.35) }]}>
                SETTINGS
              </Text>
              <View style={styles.headEnd} />
            </View>
            <CheckBanner viewing={viewing} />
            <CardGlass.Provider value={c.isDark ? 0.66 : 0.74}>
              <SettingsBody />
            </CardGlass.Provider>
          </Animated.View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // While pulled back, the page is a screen in the sky: its corners rounded.
  pulledBack: { borderRadius: 30, overflow: "hidden" },
  panel: { position: "absolute", left: 10, right: 10, borderRadius: 22, borderWidth: 1.5, overflow: "hidden" },
  head: { flexDirection: "row", alignItems: "center", paddingHorizontal: 10, paddingTop: 12, paddingBottom: 8 },
  headEnd: { width: 28 },
  title: { flex: 1, textAlign: "center", fontSize: 15, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 8 },
  sciFi: { fontFamily: SCI_FI, letterSpacing: 3 },
  plain: { fontWeight: "800", letterSpacing: 3.5 },
});
