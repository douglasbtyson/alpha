import * as Haptics from "expo-haptics";
import { useCallback, useState, type ReactNode } from "react";
import { LayoutAnimation, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { GlassScreen } from "./Glass";
import { Tree3D, type Head3D } from "./Tree3D";
import { hostOf } from "../lib/labels";
import { useColors } from "../lib/theme";
import { branchColor, type TreeGroup, type TreeLeaf, type TreeTopic } from "../lib/tree";

export type TreeHead = Head3D;

const LINE = 2;
/** The glass screens under the tree: their distance from the sides of the phone, and their padding. */
const SCREEN_X = 12;
const SCREEN_PAD = 11;
const BUBBLE = 34;
/** The column under an open branch's icon, where its findings hang. */
const RAIL_W = BUBBLE;
const RAIL_X = BUBBLE / 2 - LINE / 2;
/** Where the line from the 3D tree comes down into the open branch's screen, onto its icon. */
const DROP_X = SCREEN_X + SCREEN_PAD + BUBBLE / 2;
const LEAF_Y = 14.5;

interface Props {
  head: TreeHead;
  topics: TreeTopic[];
  /** The open branch, when the caller chooses it (a running check opens its newest step). */
  selected?: string | null;
  onSelect?(id: string | null): void;
  reduceMotion: boolean;
  onOpenUrl(url: string): void;
  onOpenReport(id: string): void;
  /** Shown at the bottom, e.g. "Report a problem". */
  footer?: ReactNode;
}

/**
 * An audit as a tree in 3D: what was audited at the top, and every branch spreading out at the same
 * height underneath it, each on a glass screen. Tap a branch and its details open on a glass screen
 * under the tree, hanging from it. While a drag turns the tree, the page doesn't scroll.
 */
export function CheckTree({ head, topics, selected: chosen, onSelect, reduceMotion, onOpenUrl, onOpenReport, footer }: Props) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const [own, setOwn] = useState<string | null>(null);
  const selected = chosen !== undefined ? chosen : own;
  const [openLeaf, setOpenLeaf] = useState<string | null>(null);
  const [steering, setSteering] = useState(false);

  const select = useCallback(
    (id: string | null) => {
      if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.create(200, "easeInEaseOut", "opacity"));
      setOpenLeaf(null);
      setOwn(id);
      onSelect?.(id);
    },
    [onSelect, reduceMotion],
  );

  const toggleLeaf = useCallback(
    (id: string) => {
      if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.create(180, "easeInEaseOut", "opacity"));
      if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
      setOpenLeaf((prev) => (prev === id ? null : id));
    },
    [reduceMotion],
  );

  const colorOf = (t: TreeTopic) => (t.glow ? c.tone.caution : branchColor(t, c));
  // Cards are small: a long badge ("Untrustworthy · High confidence") shows its first part there.
  const short = (b?: string) => (b && b.length > 16 ? b.split(" · ")[0] : b);
  const branches = topics.map((t) => ({ id: t.id, title: t.title, badge: short(t.badge), icon: t.icon, color: colorOf(t), glow: t.glow }));
  const open = topics.find((t) => t.id === selected) ?? null;

  return (
    <ScrollView style={styles.flex} contentContainerStyle={styles.content} scrollEnabled={!steering}>
      <Tree3D
        head={head}
        branches={branches}
        selected={open ? open.id : null}
        onSelect={select}
        reduceMotion={reduceMotion}
        width={width}
        dropX={DROP_X}
        onSteering={setSteering}
      />
      {open ? (
        <BranchDetail
          key={open.id}
          topic={open}
          color={colorOf(open)}
          openLeaf={openLeaf}
          onClose={() => select(null)}
          onToggleLeaf={toggleLeaf}
          onOpenUrl={onOpenUrl}
          onOpenReport={onOpenReport}
          reduceMotion={reduceMotion}
        />
      ) : topics.length ? (
        <GlassScreen color={c.tone.neutral} strength="dim" style={styles.screenGap} contentStyle={styles.hintScreen}>
          <Text style={[styles.hint, { color: c.text3 }]}>Tap a branch to open it here.</Text>
        </GlassScreen>
      ) : null}
      {footer ? (
        <GlassScreen color={c.tone.neutral} strength="dim" style={[styles.screenGap, styles.footerGap]} contentStyle={styles.footerScreen}>
          {footer}
        </GlassScreen>
      ) : null}
    </ScrollView>
  );
}

interface DetailProps {
  topic: TreeTopic;
  color: string;
  openLeaf: string | null;
  onClose(): void;
  onToggleLeaf(id: string): void;
  onOpenUrl(url: string): void;
  onOpenReport(id: string): void;
  reduceMotion: boolean;
}

/**
 * An open branch, under the tree: its name, then everything it found, hanging off one line. A
 * branch made of sections (Take, Signals, Authenticity) shows each section as a twig that opens on
 * its own; with one or two sections they start open, with more only the first does.
 */
function BranchDetail({ topic, color, openLeaf, onClose, onToggleLeaf, onOpenUrl, onOpenReport, reduceMotion }: DetailProps) {
  const c = useColors();
  const groups = topic.groups ?? [];
  const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(() => new Set(groups.length <= 2 ? groups.map((g) => g.id) : groups.slice(0, 1).map((g) => g.id)));
  const toggleGroup = (id: string) => {
    if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.create(180, "easeInEaseOut", "opacity"));
    if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const below: { key: string; twig: boolean; node: ReactNode }[] = [];
  if (topic.detail)
    below.push({
      key: "detail",
      twig: false,
      node: <Text style={[styles.body, styles.indent, { color: topic.lead ? c.text : c.text2 }, topic.lead ? styles.leadText : null]}>{topic.detail}</Text>,
    });
  if (topic.url) below.push({ key: "site", twig: true, node: <Action color={color} label={`Visit ${hostOf(topic.url)} ›`} onPress={() => onOpenUrl(topic.url!)} /> });
  topic.leaves.forEach((leaf) =>
    below.push({
      key: leaf.id,
      twig: true,
      node: <LeafRow leaf={leaf} open={openLeaf === leaf.id} onToggle={onToggleLeaf} onOpenUrl={onOpenUrl} onOpenReport={onOpenReport} />,
    }),
  );
  groups.forEach((g) =>
    below.push({
      key: `group-${g.id}`,
      twig: true,
      node: (
        <GroupRow
          group={g}
          open={openGroups.has(g.id)}
          onToggle={() => toggleGroup(g.id)}
          openLeaf={openLeaf}
          onToggleLeaf={onToggleLeaf}
          onOpenUrl={onOpenUrl}
          onOpenReport={onOpenReport}
        />
      ),
    }),
  );
  if (topic.note || topic.warning)
    below.push({
      key: "note",
      twig: false,
      node: (
        <View style={styles.indent}>
          {topic.warning ? <Text style={[styles.small, { color: c.tone.warn }]}>{topic.warning}</Text> : null}
          {topic.note ? <Text style={[styles.small, { color: c.text3 }]}>{topic.note}</Text> : null}
        </View>
      ),
    });

  return (
    <GlassScreen color={color} style={styles.screenGap} contentStyle={styles.detail}>
      <Pressable
        onPress={onClose}
        style={styles.header}
        accessibilityRole="button"
        accessibilityState={{ expanded: true }}
        accessibilityLabel={`${topic.title}${topic.badge ? `, ${topic.badge}` : ""}`}
        accessibilityHint="Closes this branch"
      >
        <View style={styles.railCol}>
          {/* The line down from the branch on the tree. */}
          <View style={[styles.dropIn, { backgroundColor: color }]} />
          <View style={[styles.bubble, styles.lifted, { borderColor: color, backgroundColor: topic.glow ? c.toneSoft.caution : c.surface2 }]}>
            <Text style={styles.icon}>{topic.icon}</Text>
          </View>
          {below.length ? <View style={[styles.railFill, { backgroundColor: color }]} /> : null}
        </View>
        <View style={[styles.flex, styles.headLabel]}>
          <Text style={[styles.topicTitle, { color: c.text }]}>{topic.title}</Text>
          {topic.badge ? <Text style={[styles.small, { color }]}>{topic.badge}</Text> : null}
        </View>
        <Text style={[styles.close, { color: c.text3 }]}>✕</Text>
      </Pressable>
      {below.map((item, i) => (
        <Rail key={item.key} color={color} twig={item.twig} last={i === below.length - 1}>
          {item.node}
        </Rail>
      ))}
    </GlassScreen>
  );
}

/** A section of a branch: its name on a twig, and when open, its findings on a line of their own. */
function GroupRow({
  group,
  open,
  onToggle,
  openLeaf,
  onToggleLeaf,
  onOpenUrl,
  onOpenReport,
}: {
  group: TreeGroup;
  open: boolean;
  onToggle(): void;
  openLeaf: string | null;
  onToggleLeaf(id: string): void;
  onOpenUrl(url: string): void;
  onOpenReport(id: string): void;
}) {
  const c = useColors();
  const color = branchColor(group, c);
  return (
    <View>
      <Pressable
        onPress={onToggle}
        style={styles.groupHead}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${group.title}${group.badge ? `, ${group.badge}` : ""}`}
        hitSlop={4}
      >
        <View style={[styles.groupDot, { borderColor: color, backgroundColor: open ? color : "transparent" }]} />
        <Text style={styles.groupIcon}>{group.icon}</Text>
        <View style={styles.flex}>
          <Text style={[styles.groupTitle, { color: c.text }]}>{group.title}</Text>
          {group.badge ? <Text style={[styles.small, { color }]}>{group.badge}</Text> : null}
        </View>
        <Text style={[styles.chevron, { color: c.text3 }]}>{open ? "▾" : "▸"}</Text>
      </Pressable>
      {open ? (
        <View style={[styles.groupBody, { borderLeftColor: color }]}>
          {group.detail ? <Text style={[styles.body, { color: c.text2 }]}>{group.detail}</Text> : null}
          {group.url ? <Action color={color} label={`Visit ${hostOf(group.url)} ›`} onPress={() => onOpenUrl(group.url!)} /> : null}
          {group.leaves.map((leaf) => (
            <LeafRow key={leaf.id} leaf={leaf} open={openLeaf === leaf.id} onToggle={onToggleLeaf} onOpenUrl={onOpenUrl} onOpenReport={onOpenReport} />
          ))}
          {group.warning ? <Text style={[styles.small, { color: c.tone.warn }]}>{group.warning}</Text> : null}
          {group.note ? <Text style={[styles.small, { color: c.text3 }]}>{group.note}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

/** One row hanging off a branch: the branch's line on the left, with a short twig out to the row. */
function Rail({ color, twig, last, children }: { color: string; twig: boolean; last: boolean; children: ReactNode }) {
  return (
    <View style={styles.row}>
      <View style={styles.railCol}>
        <View style={[styles.rail, { backgroundColor: color }, last && twig ? { bottom: undefined, height: LEAF_Y + LINE / 2 } : null]} />
        {twig ? <View style={[styles.twig, { backgroundColor: color }]} /> : null}
      </View>
      <View style={[styles.flex, styles.railBody]}>{children}</View>
    </View>
  );
}

/** A website link hanging off a branch, with an open ring. */
function Action({ color, label, onPress }: { color: string; label: string; onPress(): void }) {
  return (
    <Pressable onPress={onPress} style={styles.leafHead} accessibilityRole="link" hitSlop={6}>
      <View style={[styles.leafDot, styles.ringDot, { borderColor: color }]} />
      <Text style={[styles.action, { color }]}>{label}</Text>
    </Pressable>
  );
}

function LeafRow({ leaf, open, onToggle, onOpenUrl, onOpenReport }: { leaf: TreeLeaf; open: boolean; onToggle(id: string): void; onOpenUrl(url: string): void; onOpenReport(id: string): void }) {
  const c = useColors();
  const tone = c.tone[leaf.tone];
  const more = Boolean((leaf.detail && leaf.detail !== leaf.title) || leaf.links?.length || leaf.url || leaf.reportId);
  const text = (
    <>
      <View style={[styles.leafDot, { backgroundColor: tone }]} />
      <Text style={[styles.body, styles.flex, { color: c.text }]} numberOfLines={open || !more ? undefined : 3}>
        {leaf.badge ? <Text style={[styles.leafBadge, { color: tone }]}>{leaf.badge} · </Text> : null}
        {leaf.title}
      </Text>
    </>
  );
  return (
    <View>
      {more ? (
        <Pressable onPress={() => onToggle(leaf.id)} style={styles.leafHead} accessibilityRole="button" accessibilityState={{ expanded: open }}>
          {text}
        </Pressable>
      ) : (
        <View style={styles.leafHead}>{text}</View>
      )}
      {open && more ? (
        <View style={styles.leafMore}>
          {leaf.detail && leaf.detail !== leaf.title ? <Text style={[styles.body, { color: c.text2 }]}>{leaf.detail}</Text> : null}
          {leaf.links?.map((l) => (
            <Pressable key={l.url} onPress={() => onOpenUrl(l.url)} accessibilityRole="link" hitSlop={4}>
              <Text style={[styles.link, { color: c.accent }]} numberOfLines={1}>
                Backed by: {l.title} ›
              </Text>
            </Pressable>
          ))}
          {leaf.url ? (
            <Pressable onPress={() => onOpenUrl(leaf.url!)} accessibilityRole="link" hitSlop={6}>
              <Text style={[styles.action, { color: c.accent }]}>Open source ›</Text>
            </Pressable>
          ) : null}
          {leaf.reportId ? (
            <Pressable onPress={() => onOpenReport(leaf.reportId!)} accessibilityRole="link" hitSlop={6}>
              <Text style={[styles.action, { color: c.accent }]}>Open this audit ›</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingBottom: 56 },
  hint: { fontSize: 14, textAlign: "center" },
  screenGap: { marginHorizontal: SCREEN_X },
  hintScreen: { paddingVertical: 14, paddingHorizontal: 16 },
  detail: { paddingHorizontal: SCREEN_PAD, paddingBottom: 12 },
  header: { flexDirection: "row", alignItems: "stretch", minHeight: BUBBLE + 10 },
  dropIn: { position: "absolute", left: RAIL_X, top: 0, height: 10, width: LINE },
  headLabel: { paddingLeft: 10, paddingTop: 12, paddingBottom: 4 },
  topicTitle: { fontSize: 18, fontWeight: "800", lineHeight: 23 },
  close: { fontSize: 16, paddingTop: 18, paddingLeft: 8, width: 26 },
  railCol: { width: RAIL_W, paddingTop: 8 },
  bubble: { width: BUBBLE, height: BUBBLE, borderRadius: BUBBLE / 2, borderWidth: 3, alignItems: "center", justifyContent: "center" },
  lifted: { boxShadow: "0px 3px 6px rgba(0, 0, 0, 0.16)" },
  icon: { fontSize: 15 },
  railFill: { flex: 1, width: LINE, marginLeft: RAIL_X, minHeight: 4 },
  row: { flexDirection: "row" },
  rail: { position: "absolute", left: RAIL_X, top: 0, bottom: 0, width: LINE },
  twig: { position: "absolute", left: RAIL_X, top: LEAF_Y - LINE / 2, width: RAIL_W - RAIL_X + 2, height: LINE },
  railBody: { paddingVertical: 4, paddingLeft: 2 },
  leafHead: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  leafDot: { width: 9, height: 9, borderRadius: 4.5, marginTop: 6 },
  ringDot: { borderWidth: 2, backgroundColor: "transparent" },
  indent: { paddingLeft: 17 },
  body: { fontSize: 15, lineHeight: 21 },
  leadText: { fontSize: 16, fontWeight: "600", lineHeight: 22 },
  small: { fontSize: 13, fontWeight: "600", lineHeight: 18 },
  leafBadge: { fontWeight: "700" },
  leafMore: { paddingLeft: 17, paddingTop: 4, gap: 6 },
  link: { fontSize: 14, fontWeight: "600" },
  action: { fontSize: 15, fontWeight: "700", lineHeight: 21 },
  groupHead: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  groupDot: { width: 11, height: 11, borderRadius: 5.5, borderWidth: 2, marginTop: 5 },
  groupIcon: { fontSize: 15, lineHeight: 21 },
  groupTitle: { fontSize: 16, fontWeight: "700", lineHeight: 21 },
  chevron: { fontSize: 14, lineHeight: 20, width: 18, textAlign: "center" },
  groupBody: { marginLeft: 4, marginTop: 6, marginBottom: 4, paddingLeft: 13, borderLeftWidth: 2, gap: 8 },
  footerGap: { marginTop: 14 },
  footerScreen: { padding: 16 },
});
