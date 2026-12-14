import { router, type NativeStackHeaderProps } from "expo-router";
import { useSyncExternalStore } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BarWordTitle } from "./Logo";
import { SectionOrbs } from "./SectionOrbs";
import { useActiveChecks } from "../lib/activeChecks";
import { openStack, placeBelow } from "../lib/backForward";
import { useBarWordOf } from "../lib/barWord";
import { keepSection, keptSection, onSection, type Section } from "../lib/sections";
import { useSettings } from "../lib/settings";
import { tap } from "../lib/tap";
import { leaverOf } from "../lib/travel";
import { useColors } from "../lib/theme";
import { usePickCheck } from "../lib/usePickCheck";

/** The words in the bar are 20% larger than they first were (13 points). */
const GROW = 1.2;
/** The bar is 50% taller than the compact 26-point bar it replaced: about 40 points (the standard iOS bar is 44). */
export const TOP_BAR_HEIGHT = Math.round(22 * GROW * 1.5);
/** Every word in the bar (the title and the buttons) is the same size and line height, so they all sit on one line. */
const FONT = 13 * GROW;
const LINE = 20;
/** My HQ's title is 30% larger than the bar's other words (the owner asked for this in December 2026). */
export const BIG_TITLE = Math.round(FONT * 1.3 * 10) / 10;
/** The trio of spheres under the title row, at the top of every page (the owner asked for this in December 2026): its height. */
export const SECTION_BAR_HEIGHT = 66;
/** Buttons keep a full-size touch area even though the bar is short. */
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
    <View style={styles.sections}>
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
    </View>
  );
}

/**
 * A compact title bar: the screen's title in the middle (or, where a screen gives `headerTitle` as a
 * function, what it draws there, such as the troonooz logo), and the screen's own buttons (headerLeft /
 * headerRight) at the sides, all on one horizontal line. The two sides are always the same width, so
 * the title sits exactly in the middle. The left side says My HQ, never Back (the owner asked for
 * this in December 2026), even while a scoop's Trending Posts or Similar Products screen is open (the
 * owner asked for My HQ there in December 2026, in place of a yellow back arrow), except on My HQ
 * itself, where it says Upload; the yellow arrows at the bottom go back. A scoop's screen shows Media
 * or Market in place of the logo (lib/barWord.ts).
 */
export function TopBar({ options, back, route }: NativeStackHeaderProps) {
  const c = useColors();
  // A post scoop's title bar says Media, a product scoop's Market, in place of the logo (the owner asked for this in December 2026).
  const word = useBarWordOf(route?.key);
  const insets = useSafeAreaInsets();
  const title = typeof options.headerTitle === "string" ? options.headerTitle : (options.title ?? "");
  // A screen can make its title larger (My HQ's is): its line grows with it, and stays centered on the bar's line.
  const size = (options.headerTitleStyle as { fontSize?: number } | undefined)?.fontSize;
  const titleSize = size ? { fontSize: size, lineHeight: Math.round((size * LINE) / FONT) } : null;
  const drawn = word ? <BarWordTitle word={word} /> : typeof options.headerTitle === "function" ? options.headerTitle({ children: title, tintColor: c.accent }) : null;
  const item = { tintColor: c.accent, canGoBack: Boolean(back), backgroundColor: c.surface };
  const left = options.headerLeft?.(item);
  const right = options.headerRight?.(item);
  return (
    <View style={[styles.bar, { paddingTop: insets.top, backgroundColor: c.surface, borderBottomColor: c.border }]}>
      <View style={styles.row}>
        <View style={[styles.side, styles.left]}>
          {left}
        </View>
        {drawn ? (
          <View style={styles.drawn}>{drawn}</View>
        ) : (
          <Text style={[styles.title, titleSize, { color: c.text }]} numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
        )}
        <View style={[styles.side, styles.right]}>{right}</View>
      </View>
      <SectionBar routeName={route?.name ?? ""} />
    </View>
  );
}

/** A word in the title bar that does something (My HQ), the same size as the title and on its line. */
export function TopBarButton({ label, onPress, accessibilityLabel }: { label: string; onPress(): void; accessibilityLabel?: string }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} hitSlop={HIT}>
      <Text style={[styles.word, styles.button, { color: c.accent }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Upload, on the left of My HQ's title bar in place of Back (the owner asked for this in December
 * 2026, first as Upload Scoop, then just Upload): picks a screenshot or photo to scoop. The new scoop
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

/**
 * The menu button: three bars, drawn as lines so they sit on the title's line at the same color as
 * the buttons. It opens Settings, and VoiceOver reads it by `accessibilityLabel`.
 */
export function TopBarMenuButton({ onPress, accessibilityLabel }: { onPress(): void; accessibilityLabel: string }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} hitSlop={HIT} style={styles.menu}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={[styles.menuBar, { backgroundColor: c.accent }]} />
      ))}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { borderBottomWidth: StyleSheet.hairlineWidth },
  // The spheres menu, under the title row.
  sections: { height: SECTION_BAR_HEIGHT },
  row: { height: TOP_BAR_HEIGHT, flexDirection: "row", alignItems: "center", paddingHorizontal: 16 },
  // Both sides share the room left over by the title equally, which keeps the title centered.
  side: { flex: 1, flexDirection: "row", alignItems: "center", gap: 14 },
  left: { justifyContent: "flex-start" },
  right: { justifyContent: "flex-end" },
  title: { flexShrink: 1, maxWidth: "50%", paddingHorizontal: 8, textAlign: "center", fontSize: FONT, lineHeight: LINE, fontWeight: "700" },
  drawn: { flexShrink: 1, maxWidth: "50%", paddingHorizontal: 8, alignItems: "center" },
  word: { fontSize: FONT, lineHeight: LINE },
  button: { fontWeight: "600" },
  // As tall as a capital letter in the bar's words, on the same line.
  menu: { width: 21, height: LINE, paddingVertical: 4, justifyContent: "space-between" },
  menuBar: { height: 2.2, borderRadius: 1.1 },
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
