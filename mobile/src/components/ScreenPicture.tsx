import { useState } from "react";
import { LayoutAnimation, Pressable, StyleSheet, Text, View } from "react-native";
import { useSettings } from "../lib/settings";
import { iosVersion } from "../lib/device";
import { changesIn, lookFor, type Look, type Shot, type ShotRow } from "../lib/setupPictures";
import { tap } from "../lib/tap";
import { useColors } from "../lib/theme";

/** The iPhone's own colors, so a picture looks like the screen it stands for whatever troonooz's theme. */
const IOS = { page: "#000000", row: "#1C1C1E", line: "#38383A", text: "#FFFFFF", gray: "#8E8E93", blue: "#0A84FF", green: "#30D158", mark: "#FF9F0A" };

/**
 * A light-blue "Show me" under a thing to do, which folds out pictures of the screens it leads to:
 * each a small drawn iPhone screen with the row to tap or change outlined in orange and what to do
 * written on it (the owner asked for these on December 18, 2026). Folded until asked for, so the
 * card stays short. They're drawn, not photos, and a line under them says so.
 */
export function Pictures({ shots }: { shots: Shot[] }) {
  const c = useColors();
  const { reduceMotion } = useSettings();
  const [open, setOpen] = useState(false);
  // Drawn the way this iPhone's iOS draws its screens.
  const look = lookFor(iosVersion());
  if (shots.length === 0) return null;
  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={open ? "Hide the pictures" : "Show me what it looks like"}
        hitSlop={8}
        onPress={() => {
          tap();
          if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.create(400, "easeInEaseOut", "opacity"));
          setOpen(!open);
        }}
      >
        <Text style={[styles.link, { color: c.link }]}>{open ? "Hide pictures" : "Show me"}</Text>
      </Pressable>
      {open ? (
        <View accessible accessibilityLabel={changesIn(shots).join(". ")} style={styles.shots}>
          {shots.map((s, i) => (
            <ScreenPicture key={i} shot={s} look={look} n={shots.length > 1 ? i + 1 : null} of={shots.length} />
          ))}
          <Text style={[styles.note, { color: c.text3 }]}>Drawn by troonooz. Your iPhone may look a little different.</Text>
        </View>
      ) : null}
    </View>
  );
}

/** One screen: its number, the app it's in, its title bar, its rows, and a line under it. */
function ScreenPicture({ shot, look, n, of }: { shot: Shot; look: Look; n: number | null; of: number }) {
  const c = useColors();
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Text style={[styles.count, { color: c.text3 }]}>{n ? `${n} of ${of} · ${shot.app}` : shot.app}</Text>
      <View style={styles.phone}>
        {look === "glass" && shot.back ? (
          // iOS 26: a round back button with only an arrow, and the title in the middle.
          <View style={styles.bar}>
            <View style={styles.glassBar}>
              <View style={[styles.round, shot.backChange ? styles.roundMarked : null]}>
                <Text style={styles.roundArrow}>‹</Text>
              </View>
              <Text style={[styles.title, styles.glassTitle]}>{shot.title}</Text>
            </View>
            {shot.backChange ? <Badge text={shot.backChange} /> : null}
            {shot.titleChange ? <Badge text={shot.titleChange} /> : null}
          </View>
        ) : (
          <View style={styles.bar}>
            {shot.back ? (
              <View style={shot.backChange ? styles.marked : styles.plain}>
                <Text style={styles.back}>‹ {shot.back}</Text>
                {shot.backChange ? <Badge text={shot.backChange} /> : null}
              </View>
            ) : null}
            <View style={shot.titleChange ? styles.marked : styles.plain}>
              <Text style={[styles.title, shot.sheet || look === "glass" ? styles.sheetTitle : null]}>{shot.title}</Text>
              {shot.titleChange ? <Badge text={shot.titleChange} /> : null}
            </View>
          </View>
        )}
        <View style={styles.rows}>
          {shot.rows.map((r, i) => (
            <Row key={i} row={r} />
          ))}
        </View>
      </View>
      {shot.caption ? <Text style={[styles.caption, { color: c.text2 }]}>{shot.caption}</Text> : null}
    </View>
  );
}

/** The words on a marked row: what to do there. */
function Badge({ text }: { text: string }) {
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>{text}</Text>
    </View>
  );
}

/** A plain "Tap" or "Choose" needs no words: the orange outline and an arrow say it (the owner asked for arrows in place of those labels in December 2026). */
const POINTED = new Set(["Tap", "Choose"]);

/** An orange arrow at the end of a marked row, pointing at it. Drawn from two views, so it looks the same on every iPhone. */
function Arrow() {
  return (
    <View style={styles.arrow}>
      <View style={styles.arrowHead} />
      <View style={styles.arrowShaft} />
    </View>
  );
}

function Row({ row }: { row: ShotRow }) {
  if (row.kind === "header") return <Text style={styles.header}>{row.text}</Text>;
  // A shared shortcut's tile, as the Shortcuts app shows it: a colored card with its name at the bottom.
  if (row.kind === "tile") {
    return (
      <View style={styles.tile}>
        <View style={styles.tileIcon} />
        <Text style={styles.tileText}>{row.text}</Text>
      </View>
    );
  }
  const marked = row.change ? styles.marked : styles.plain;
  const pointed = row.change !== undefined && POINTED.has(row.change);
  if (row.kind === "primary") {
    return (
      <View style={[marked, styles.primaryWrap]}>
        <View style={styles.primary}>
          <Text style={styles.primaryText}>⊕ {row.text}</Text>
          {pointed ? <Arrow /> : null}
        </View>
        {row.change && !pointed ? <Badge text={row.change} /> : null}
      </View>
    );
  }
  return (
    <View style={[styles.row, marked, row.apart ? styles.apart : null]}>
      <View style={styles.rowLine}>
        {row.kind === "action" || row.icon ? <View style={[styles.icon, row.icon ? { backgroundColor: row.icon } : null]} /> : null}
        <View style={styles.rowWords}>
          <Text style={[styles.rowText, row.kind === "button" ? styles.button : null, row.kind === "field" ? styles.field : null]}>{row.text}</Text>
          {row.sub ? <Text style={styles.sub}>{row.sub}</Text> : null}
        </View>
        {row.kind === "check" && row.change ? <Text style={styles.tick}>✓</Text> : null}
        {row.value ? <Text style={row.kind === "action" ? styles.token : styles.value}>{row.value}</Text> : null}
        {row.kind === "nav" ? <Text style={styles.chevron}>›</Text> : null}
        {row.kind === "toggle" ? (
          <View style={[styles.switch, row.off ? styles.switchOff : null]}>
            <View style={styles.knob} />
          </View>
        ) : null}
        {pointed ? <Arrow /> : null}
      </View>
      {row.change && !pointed ? <Badge text={row.change} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: -2, marginBottom: 6, marginLeft: 18 },
  link: { fontSize: 14, fontWeight: "600" },
  shots: { marginTop: 8, gap: 12 },
  count: { fontSize: 12, fontWeight: "700", letterSpacing: 0.4, marginBottom: 4 },
  phone: { backgroundColor: IOS.page, borderRadius: 16, borderWidth: 2, borderColor: IOS.line, padding: 10 },
  // The back button over the title, so a marked back button has the screen's width for its words.
  bar: { gap: 4, marginBottom: 8 },
  back: { color: IOS.blue, fontSize: 15 },
  title: { color: IOS.text, fontSize: 18, fontWeight: "700" },
  sheetTitle: { textAlign: "center", marginTop: 4 },
  rows: { gap: 4 },
  tile: { alignSelf: "center", width: 132, height: 84, borderRadius: 14, backgroundColor: "#B79E7E", padding: 10, justifyContent: "space-between", marginBottom: 6 },
  tileIcon: { width: 22, height: 22, borderRadius: 6, backgroundColor: "#FFFFFF" },
  tileText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },
  primaryWrap: { borderRadius: 22, marginTop: 4 },
  primary: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: IOS.blue, borderRadius: 18, paddingVertical: 9, paddingHorizontal: 12 },
  primaryText: { color: "#FFFFFF", fontSize: 15, fontWeight: "600" },
  header: { color: IOS.gray, fontSize: 11, letterSpacing: 0.4, marginTop: 6, marginLeft: 4 },
  row: { backgroundColor: IOS.row, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10 },
  // Every row has a border, so a marked one is no bigger than the rest.
  plain: { borderWidth: 2, borderColor: "transparent", borderRadius: 10 },
  marked: { borderWidth: 2, borderColor: IOS.mark, borderRadius: 10, padding: 4 },
  rowLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowWords: { flex: 1 },
  rowText: { color: IOS.text, fontSize: 15 },
  sub: { color: IOS.gray, fontSize: 12, marginTop: 1 },
  apart: { marginTop: 10 },
  glassBar: { flexDirection: "row", alignItems: "center" },
  round: { width: 34, height: 34, borderRadius: 17, backgroundColor: IOS.row, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "transparent" },
  roundMarked: { borderColor: IOS.mark },
  roundArrow: { color: IOS.text, fontSize: 22, lineHeight: 24, fontWeight: "600" },
  // As far from the right edge as the button is wide, so the title is in the middle of the screen.
  glassTitle: { flex: 1, textAlign: "center", fontSize: 16, marginRight: 34 },
  button: { color: IOS.blue, textAlign: "center", fontWeight: "600" },
  field: { color: IOS.gray },
  value: { color: IOS.gray, fontSize: 15 },
  token: { color: IOS.blue, fontSize: 14, backgroundColor: "#0A84FF33", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: "hidden" },
  chevron: { color: IOS.gray, fontSize: 18 },
  icon: { width: 20, height: 20, borderRadius: 5, backgroundColor: IOS.blue },
  tick: { color: IOS.blue, fontSize: 15, fontWeight: "700" },
  switch: { width: 40, height: 24, borderRadius: 12, backgroundColor: IOS.green, alignItems: "flex-end", justifyContent: "center", padding: 2 },
  switchOff: { backgroundColor: "#39393D", alignItems: "flex-start" },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: "#fff" },
  arrow: { flexDirection: "row", alignItems: "center", marginLeft: 2 },
  arrowHead: { width: 0, height: 0, borderTopWidth: 8, borderBottomWidth: 8, borderRightWidth: 12, borderTopColor: "transparent", borderBottomColor: "transparent", borderRightColor: IOS.mark },
  arrowShaft: { width: 18, height: 5, backgroundColor: IOS.mark, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  badge: { alignSelf: "flex-start", backgroundColor: IOS.mark, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, marginTop: 6 },
  badgeText: { color: "#000", fontSize: 13, fontWeight: "700" },
  caption: { fontSize: 13, lineHeight: 18, marginTop: 4 },
  note: { fontSize: 12 },
});
