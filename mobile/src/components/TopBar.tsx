import { router, type NativeStackHeaderProps } from "expo-router";
import { useSyncExternalStore, type ReactNode } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Logo3D } from "./Logo";
import { MenuBars } from "./MenuBars";
import { SectionOrbs } from "./SectionOrbs";
import { StarField } from "./StarField";
import { useActiveChecks } from "../lib/activeChecks";
import { openStack, placeBelow } from "../lib/backForward";
import { keepSection, keptSection, onSection, sectionForWord, type Section } from "../lib/sections";
import { useBarWordOf } from "../lib/barWord";
import { useSettings } from "../lib/settings";
import { openSettings } from "../lib/settingsPanel";
import { worldSky } from "../lib/stars";
import { tap } from "../lib/tap";
import { leaverOf } from "../lib/travel";
import { useColors } from "../lib/theme";

const LINE = 20;
/** The strip of sky at the top of every page, with the spheres in its middle and the cube at its right: its height under the status bar. */
export const SECTION_BAR_HEIGHT = 66;
/** The pages that float in the starry sky: the strip at their top is that sky's color, so it joins it. */
const IN_THE_SKY = new Set(["index", "report/[id]", "history"]);
/** Buttons keep a full-size touch area. */
const HIT = { top: 12, bottom: 12, left: 16, right: 16 };

/** While a move along HQ's arm plays, the title bar's HQ waits for it. */
let moving = false;

/**
 * HQ (called Home, and My Scoops before that, until the owner renamed it in December 2026): the
 * list of past reviews. The title bar shows it on the left of every screen but HQ itself. HQ
 * lives on the left of the reviews, so from a review's screen the view moves left along the arm
 * joining them (lib/travel.ts); if HQ is open just underneath, it's returned to as it was left.
 */
/** The longest the move to HQ is waited for before HQ just opens (ms): the move takes under a second and a half. */
const LEAVE_WAIT_MS = 3000;

export async function goToMyScoops(): Promise<boolean> {
  if (moving) return false;
  moving = true;
  try {
    // Open just underneath, HQ is returned to as it was left; otherwise it opens fresh.
    const below = placeBelow(openStack())?.name === "history";
    // (If the move never reports back, HQ opens anyway: nothing is left waiting on it.)
    const leave = leaverOf("scoop")?.({ id: null, fresh: !below }) ?? null;
    const trip = leave ? await Promise.race([leave, new Promise<null>((resolve) => setTimeout(() => resolve(null), LEAVE_WAIT_MS))]) : null;
    if (below) router.back();
    else router.push(trip ? { pathname: "/history", params: { via: "arm" } } : "/history");
    return true;
  } finally {
    moving = false;
  }
}

/**
 * Shows HQ in place of the screen on top: a review in progress's own page, or the Back Tap or Share
 * screen once it has sent its review. Reviews in progress show on HQ's in-progress line, with no
 * screen of their own (the owner asked for this in December 2026, in place of the Getting the review
 * screen). Back to HQ when it's open just underneath, else HQ in its place.
 */
export function showMyHq(): void {
  if (placeBelow(openStack())?.name === "history") router.back();
  else router.replace("/history");
}

/**
 * The spheres menu, locked at the top of every page under the title row (the owner asked for this
 * in December 2026; until then the trio was in HQ's in-progress block): blue for Posts, green
 * for HQ and purple for Products, the one for the section you're on enlarged with its name above
 * it (`SectionOrbs`). On HQ, a tap or a swipe across them changes section there. On any other
 * page, it chooses the section and goes to HQ: back to it when it's open just underneath, else
 * HQ opens; a tap on the enlarged sphere goes to HQ as the title bar's HQ does, along the
 * review's arm. While a review is in progress they grow and shrink one after another, on every page.
 * Settings, a sheet with the iPhone's own title bar, has none.
 */
/** When a sphere last sent a page off to HQ. */
let leftAt = 0;

function SectionBar({ routeName, routeKey }: { routeName: string; routeKey?: string }) {
  const { width } = useWindowDimensions();
  const { reduceMotion } = useSettings();
  const { jobs } = useActiveChecks();
  const kept = useSyncExternalStore(onSection, keptSection, keptSection);
  const onHq = routeName === "history";
  // On a review's page the enlarged sphere is the review's own section, Posts or Products (the owner
  // asked for this in December 2026: troonooz opened on the newest review with HQ's sphere enlarged).
  const own = sectionForWord(useBarWordOf(onHq ? undefined : routeKey));
  const section = own ?? kept;
  const choose = (next: Section) => {
    if (next === section && !onHq) return;
    if (onHq && next === keptSection()) return;
    // HQ listens, and changes section with its rows sliding (app/history.tsx).
    keepSection(next);
    // One trip to HQ for a swipe across several spheres: the rest of the swipe just chooses.
    if (onHq || Date.now() - leftAt < 800) return;
    leftAt = Date.now();
    // (Just the tick: the review minimizing has its whoosh, and any other page changing to HQ its warp.)
    tap(null);
    // From a review's page, the view moves to HQ along the arm, like every other way there: screens never slide over one another.
    void goToMyScoops();
  };
  return (
    <Floating style={styles.sections}>
      <SectionOrbs
        section={section}
        onSection={choose}
        onCurrent={
          onHq
            ? undefined
            : () => {
                // To HQ, on the review's own section, where its row is.
                if (own) keepSection(own);
                void goToMyScoops();
              }
        }
        away={false}
        pulsing={jobs.some((j) => j.status === "running")}
        width={width}
        height={SECTION_BAR_HEIGHT}
        reduceMotion={reduceMotion}
      />
    </Floating>
  );
}

/**
 * Something floating in the sky at the top of the page: the spheres, and the menu's bars. They hold
 * still while the tree under them is dragged round or tipped (the stars behind them still sweep with
 * it). Until December 2026 they moved a little with the front of the tree, which showed as a shake
 * of the spheres and the bars each time a swipe turned the tree and it turned back: the owner
 * reported that as a bug, so they stay put.
 */
function Floating({ style, children }: { style?: object; children: ReactNode }) {
  return (
    <View pointerEvents="box-none" style={style}>
      {children}
    </View>
  );
}

/**
 * The top of every page (the owner asked in December 2026 to remove the title bar, the "hero bar",
 * and for the navigation spheres to exist within the 3D environment): no bar, no title and no line
 * under it, just a strip of the starry sky, its stars turning with the tree's, with the spheres
 * floating in its middle and, at the top right, the menu button, three thick gray bars that open
 * Settings, a glass screen in the same sky (`MenuBars`, `SettingsPanel`). Nothing is at the top left (the owner asked to remove Upload in December 2026): the spheres go to HQ, and the pages outside the sky (Double-tap review, Connect) have
 * their own headings. The troonooz logo, and Media and Market on a review's page, went with the bar.
 */
export function TopBar({ route }: NativeStackHeaderProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useSettings();
  const name = route?.name ?? "";
  const sky = IN_THE_SKY.has(name);
  return (
    <View style={{ paddingTop: insets.top }}>
      <StarField reduceMotion={reduceMotion} sky={worldSky} flat={sky ? true : c.bg} />
      <View style={styles.strip}>
        <SectionBar routeName={name} routeKey={route?.key} />
        {/* The 3D troonooz logo, at the top left of the sky (the owner asked for it in December 2026). */}
        <Floating style={[styles.corner, styles.left]}>
          <Logo3D />
        </Floating>
        <Floating style={[styles.corner, styles.right]}>
          <MenuBars accessibilityLabel="Settings" onPress={() => { tap("whoosh"); openSettings(); }} />
        </Floating>
      </View>
    </View>
  );
}

/**
 * A yellow caret pointing left, sized to
 * sit on the title bar's line: it closes Settings (the owner asked for it there in December 2026).
 */
export function TopBarCaret({ onPress, accessibilityLabel }: { onPress(): void; accessibilityLabel: string }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} hitSlop={HIT} style={({ pressed }) => [styles.caretHit, { opacity: pressed ? 0.5 : 1 }]}>
      {/* Two sides of a square turned a quarter: its corner is the caret's point. */}
      <View style={[styles.caret, { borderColor: c.hue.yellow }]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  strip: { height: SECTION_BAR_HEIGHT },
  // The spheres menu, in the middle of the strip.
  sections: { height: SECTION_BAR_HEIGHT },
  // The menu's bars at the right, level with the spheres.
  corner: { position: "absolute", top: 0, bottom: 0, justifyContent: "center" },
  right: { right: 14 },
  left: { left: 10 },
  caretHit: { width: 28, height: LINE + 4, justifyContent: "center" },
  caret: {
    width: 13,
    height: 13,
    marginLeft: 7,
    borderLeftWidth: 3.2,
    borderBottomWidth: 3.2,
    borderBottomLeftRadius: 1.5,
    transform: [{ rotate: "45deg" }],
    // A soft shadow, so the yellow stands out on a light title bar too.
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 1,
    shadowOffset: { width: 0, height: 0.5 },
  },
});
