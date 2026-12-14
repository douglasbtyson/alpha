import { router, type NativeStackHeaderProps } from "expo-router";
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MenuCube } from "./MenuCube";
import { SectionOrbs } from "./SectionOrbs";
import { StarField } from "./StarField";
import { useActiveChecks } from "../lib/activeChecks";
import { openStack, placeBelow } from "../lib/backForward";
import { keepSection, keptSection, onSection, type Section } from "../lib/sections";
import { useSettings } from "../lib/settings";
import { floatShift, worldSky } from "../lib/stars";
import { tap } from "../lib/tap";
import { leaverOf } from "../lib/travel";
import { useColors } from "../lib/theme";
import { usePickCheck } from "../lib/usePickCheck";

/** The words at the top of the page (Upload, a page's name) are this size. */
const FONT = 15.6;
const LINE = 20;
/** The strip of sky at the top of every page, with the spheres in its middle and the cube at its right: its height under the status bar. */
export const SECTION_BAR_HEIGHT = 66;
/** The pages that float in the starry sky: the strip at their top is that sky's color, so it joins it. */
const IN_THE_SKY = new Set(["index", "report/[id]", "history"]);
/** Buttons keep a full-size touch area. */
const HIT = { top: 12, bottom: 12, left: 16, right: 16 };

/** While a move along My HQ's arm plays, the title bar's My HQ waits for it. */
let moving = false;

/**
 * My HQ (called Home, and My Scoops before that, until the owner renamed it in December 2026): the
 * list of past scoops. The title bar shows it on the left of every screen but My HQ itself. My HQ
 * lives on the left of the scoops, so from a scoop's screen the view moves left along the arm
 * joining them (lib/travel.ts); if My HQ is open just underneath, it's returned to as it was left.
 */
export async function goToMyScoops(): Promise<void> {
  if (moving) return;
  moving = true;
  try {
    // Open just underneath, My HQ is returned to as it was left; otherwise it opens fresh.
    const below = placeBelow(openStack())?.name === "history";
    const trip = (await leaverOf("scoop")?.({ id: null, fresh: !below })) ?? null;
    if (below) router.back();
    else router.push(trip ? { pathname: "/history", params: { via: "arm" } } : "/history");
  } finally {
    moving = false;
  }
}

/**
 * Shows My HQ in place of the screen on top: a scoop in progress's own page, or the Back Tap or Share
 * screen once it has sent its scoop. Scoops in progress show on My HQ's in-progress line, with no
 * screen of their own (the owner asked for this in December 2026, in place of the Getting the scoop
 * screen). Back to My HQ when it's open just underneath, else My HQ in its place.
 */
export function showMyHq(): void {
  if (placeBelow(openStack())?.name === "history") router.back();
  else router.replace("/history");
}

/**
 * The spheres menu, locked at the top of every page under the title row (the owner asked for this
 * in December 2026; until then the trio was in My HQ's in-progress block): blue for Posts, green
 * for My HQ and purple for Products, the one for the section you're on enlarged with its name above
 * it (`SectionOrbs`). On My HQ, a tap or a swipe across them changes section there. On any other
 * page, it chooses the section and goes to My HQ: back to it when it's open just underneath, else
 * My HQ opens; a tap on the enlarged sphere goes to My HQ as the title bar's My HQ does, along the
 * scoop's arm. While a scoop is in progress they grow and shrink one after another, on every page.
 * Settings, a sheet with the iPhone's own title bar, has none.
 */
/** When a sphere last sent a page off to My HQ. */
let leftAt = 0;

function SectionBar({ routeName }: { routeName: string }) {
  const { width } = useWindowDimensions();
  const { reduceMotion } = useSettings();
  const { jobs } = useActiveChecks();
  const section = useSyncExternalStore(onSection, keptSection, keptSection);
  const onHq = routeName === "history";
  const choose = (next: Section) => {
    if (next === keptSection()) return;
    // My HQ listens, and changes section with its rows sliding (app/history.tsx).
    keepSection(next);
    // One trip to My HQ for a swipe across several spheres: the rest of the swipe just chooses.
    if (onHq || Date.now() - leftAt < 800) return;
    leftAt = Date.now();
    tap();
    if (placeBelow(openStack())?.name === "history") router.back();
    else router.push("/history");
  };
  return (
    <Floating style={styles.sections} reduceMotion={reduceMotion}>
      <SectionOrbs
        section={section}
        onSection={choose}
        onCurrent={onHq ? undefined : () => void goToMyScoops()}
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
 * Something floating in the sky at the top of the page: when the tree is dragged round or tipped, it
 * moves a little with the front of the tree while the stars behind it sweep the other way, so it
 * sits in the same 3D sky as the tree (`worldSky`, `floatShift` in lib/stars.ts). Still with Reduce Motion.
 */
function Floating({ style, reduceMotion, children }: { style?: object; reduceMotion: boolean; children: ReactNode }) {
  const at = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  useEffect(() => {
    if (reduceMotion) {
      at.setValue({ x: 0, y: 0 });
      return;
    }
    return worldSky.subscribe((turn, tip) => at.setValue(floatShift(turn, tip)));
  }, [reduceMotion, at]);
  return (
    <Animated.View pointerEvents="box-none" style={[style, { transform: at.getTranslateTransform() }]}>
      {children}
    </Animated.View>
  );
}

/**
 * The top of every page (the owner asked in December 2026 to remove the title bar, the "hero bar",
 * and for the navigation spheres to exist within the 3D environment): no bar, no title and no line
 * under it, just a strip of the starry sky, its stars turning with the tree's, with the spheres
 * floating in its middle and, at the top right, the menu button, a cube of small gray spheres that
 * opens Settings (`MenuCube`). At the top left, My HQ has **Upload**; every other page has nothing
 * there: the spheres go to My HQ, and the pages outside the sky (Double-tap scoop, Connect) have
 * their own headings. The troonooz logo, and Media and Market on a scoop's page, went with the bar. The yellow
 * arrows at the bottom go back.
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
        <SectionBar routeName={name} />
        <View style={[styles.corner, styles.left]}>
          {name === "history" ? <TopBarUpload /> : null}
        </View>
        <Floating style={[styles.corner, styles.right]} reduceMotion={reduceMotion}>
          <MenuCube accessibilityLabel="Settings" onPress={() => router.push("/settings")} reduceMotion={reduceMotion} />
        </Floating>
      </View>
    </View>
  );
}

/**
 * Upload, at the top left of My HQ (the owner asked for it on the left of My HQ's title bar in
 * December 2026, first as Upload Scoop, then just Upload; it kept its place when the bar went):
 * picks a screenshot or photo to scoop. The new scoop
 * shows in progress on My HQ's top line, right there, and moves into the list when it's done (the
 * owner asked for this in December 2026). While the picture is being sent, a spinner shows in place
 * of the word.
 */
export function TopBarUpload() {
  const c = useColors();
  const { pick, busy, ready } = usePickCheck();
  if (!ready) return null;
  const upload = async () => {
    await pick();
  };
  return (
    <Pressable
      onPress={() => void upload()}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel="Upload"
      accessibilityHint="Pick a screenshot or photo to scoop"
      accessibilityState={{ busy, disabled: busy }}
      hitSlop={HIT}
      style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
    >
      {busy ? (
        <ActivityIndicator size="small" color={c.accent} />
      ) : (
        <Text style={[styles.word, styles.button, { color: c.accent }]} numberOfLines={1}>
          Upload
        </Text>
      )}
    </Pressable>
  );
}

/**
 * A yellow caret pointing left, the same yellow as the arrows at the bottom of the screen, sized to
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
  // Upload (or a page's name) at the left and the cube at the right, level with the spheres.
  corner: { position: "absolute", top: 0, bottom: 0, justifyContent: "center" },
  left: { left: 16, maxWidth: "30%" },
  right: { right: 14 },
  word: { fontSize: FONT, lineHeight: LINE },
  button: { fontWeight: "600" },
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
