import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Image, LayoutAnimation, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
import { hostOf } from "../lib/labels";
import { useColors } from "../lib/theme";
import { branchColor, type Tree, type TreeLeaf, type TreeTopic } from "../lib/tree";


/** Findings shown under a branch before "+N more". */
const PREVIEW = 2;
/** Widths of the trunk and branch columns, and where their lines sit. */
const TRUNK_W = 22;
const TRUNK_X = 6;
const RAIL_W = 30;
const RAIL_X = 14;
const LINE = 2;
const BUBBLE = 30;
/** Space above each branch's icon. */
const TOPIC_TOP = 6;
/** Vertical centre of a branch's icon, and of the first line of a row under it. */
const BRANCH_Y = TOPIC_TOP + BUBBLE / 2;
const LEAF_Y = 14.5;

interface Props {
  tree: Tree;
  /** The branch chosen on the 3D tree (or here): it opens and scrolls into view. */
  selected: string | null;
  onSelect(id: string | null): void;
  reduceMotion: boolean;
  onOpenUrl(url: string): void;
  onOpenReport(id: string): void;
  /** Shown after the branches, e.g. "Report a problem". */
  footer?: ReactNode;
}

/**
 * Everything under the 3D tree: the verdict's key points, then each branch of the check, collapsed
 * to its top findings. Tap a branch to expand it; it also turns to the front on the 3D tree.
 */
export function TreePanel({ tree, selected, onSelect, reduceMotion, onOpenUrl, onOpenReport, footer }: Props) {
  const c = useColors();
  const scroll = useRef<ScrollViewInstance>(null);
  const treeY = useRef(0);
  const rowY = useRef(new Map<string, number>());
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [openLeaf, setOpenLeaf] = useState<string | null>(null);

  const animate = useCallback(() => {
    if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.create(180, "easeInEaseOut", "opacity"));
    if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
  }, [reduceMotion]);

  // A branch chosen on the 3D tree opens here and scrolls to the top of the panel.
  useEffect(() => {
    if (!selected) return;
    setOpen((prev) => (prev.has(selected) ? prev : new Set(prev).add(selected)));
    const y = rowY.current.get(selected);
    if (y !== undefined) scroll.current?.scrollTo({ y: Math.max(0, treeY.current + y - 4), animated: !reduceMotion });
  }, [selected, reduceMotion]);

  const toggleTopic = useCallback(
    (id: string) => {
      animate();
      const opening = !open.has(id);
      setOpen((prev) => {
        const next = new Set(prev);
        if (opening) next.add(id);
        else next.delete(id);
        return next;
      });
      if (opening) onSelect(id);
      else if (selected === id) onSelect(null);
    },
    [animate, open, selected, onSelect],
  );

  const toggleLeaf = useCallback(
    (id: string) => {
      animate();
      setOpenLeaf((prev) => (prev === id ? null : id));
    },
    [animate],
  );

  const { root, topics } = tree;
  return (
    <ScrollView ref={scroll} style={styles.flex} contentContainerStyle={styles.content}>
      <View style={[styles.root, { backgroundColor: c.surface, borderColor: c.tone[root.tone] }]}>
        <View style={styles.rootHead}>
          <View style={styles.flex}>
            <Text style={[styles.verdict, { color: c.tone[root.tone] }]}>
              {root.verdict}
              {root.value && root.value !== "–" ? ` · ${root.value}` : ""}
            </Text>
            <Text style={[styles.small, { color: c.text3 }]} numberOfLines={2}>
              {[root.title, root.confidence].filter(Boolean).join(" · ")}
            </Text>
          </View>
          {root.thumbnail ? <Image source={{ uri: root.thumbnail }} style={[styles.thumb, { backgroundColor: c.surface2 }]} accessibilityLabel="What was checked" /> : null}
        </View>
        {root.headline ? <Text style={[styles.headline, { color: c.text }]}>{root.headline}</Text> : null}
        {root.bullets.map((b, i) => (
          <View key={i} style={styles.bullet}>
            <View style={[styles.bulletDot, { backgroundColor: c.tone[root.tone] }]} />
            <Text style={[styles.body, styles.flex, { color: c.text2 }]}>{b}</Text>
          </View>
        ))}
        {root.wouldRaise ? (
          <View style={styles.bullet}>
            <View style={[styles.bulletDot, { backgroundColor: c.tone.good }]} />
            <Text style={[styles.body, styles.flex, { color: c.text2 }]}>What would raise the score: {root.wouldRaise}</Text>
          </View>
        ) : null}
        {root.meta ? <Text style={[styles.meta, { color: c.text3 }]}>{root.meta}</Text> : null}
        {root.disputed ? <Text style={[styles.meta, { color: c.tone.warn }]}>You flagged this result as possibly wrong.</Text> : null}
      </View>

      {topics.length ? (
        <View style={styles.tree} onLayout={(e) => (treeY.current = e.nativeEvent.layout.y)}>
          {topics.map((topic, i) => (
            <View key={topic.id} onLayout={(e) => rowY.current.set(topic.id, e.nativeEvent.layout.y)}>
              <TopicRow
                topic={topic}
                last={i === topics.length - 1}
                open={open.has(topic.id)}
                selected={selected === topic.id}
                openLeaf={openLeaf}
                onToggle={toggleTopic}
                onToggleLeaf={toggleLeaf}
                onOpenUrl={onOpenUrl}
                onOpenReport={onOpenReport}
              />
            </View>
          ))}
          <Text style={[styles.legend, { color: c.text3 }]}>
            Branch colours: <Text style={{ color: c.tone.good }}>green</Text> reassuring, <Text style={{ color: c.tone.caution }}>amber</Text> mixed,{" "}
            <Text style={{ color: c.tone.bad }}>red</Text> concerning. Information branches have their own colours.
          </Text>
        </View>
      ) : (
        <Text style={[styles.body, styles.empty, { color: c.text3 }]}>Nothing more to show for this check.</Text>
      )}
      {footer}
    </ScrollView>
  );
}

interface TopicProps {
  topic: TreeTopic;
  last: boolean;
  open: boolean;
  selected: boolean;
  openLeaf: string | null;
  onToggle(id: string): void;
  onToggleLeaf(id: string): void;
  onOpenUrl(url: string): void;
  onOpenReport(id: string): void;
}

function TopicRow({ topic, last, open, selected, openLeaf, onToggle, onToggleLeaf, onOpenUrl, onOpenReport }: TopicProps) {
  const c = useColors();
  const color = branchColor(topic, c);
  const leaves = open ? topic.leaves : topic.leaves.slice(0, PREVIEW);
  const hidden = topic.leaves.length - leaves.length;
  // "What's going on" leads with its summary even when collapsed.
  const showDetail = Boolean(topic.detail) && (open || topic.leaves.length === 0 || topic.id === "story");
  const canShowLess = open && topic.leaves.length > PREVIEW;
  const showSite = open && topic.url;
  // Everything under the header hangs off one rail; the last item ends it. A description runs
  // alongside the rail; findings and actions get their own short link out to a dot.
  const below: { key: string; twig: boolean; node: ReactNode }[] = [];
  if (showDetail)
    below.push({
      key: "detail",
      twig: false,
      node: (
        <Text style={[styles.body, styles.indent, { color: c.text2 }]} numberOfLines={open ? undefined : 2}>
          {topic.detail}
        </Text>
      ),
    });
  if (showSite)
    below.push({ key: "site", twig: true, node: <Action color={color} label={`Visit ${hostOf(topic.url!)} ›`} role="link" onPress={() => onOpenUrl(topic.url!)} /> });
  leaves.forEach((leaf) =>
    below.push({
      key: leaf.id,
      twig: true,
      node: <LeafRow leaf={leaf} open={openLeaf === leaf.id} onToggle={onToggleLeaf} onOpenUrl={onOpenUrl} onOpenReport={onOpenReport} />,
    }),
  );
  if (hidden > 0 || canShowLess)
    below.push({ key: "more", twig: true, node: <Action color={color} label={hidden > 0 ? `+${hidden} more` : "Show less"} onPress={() => onToggle(topic.id)} /> });

  return (
    <View style={styles.row}>
      {/* The trunk, and the link out to this branch. */}
      <View style={styles.trunkCol}>
        <View style={[styles.trunk, { backgroundColor: c.borderStrong }, last ? { bottom: undefined, height: BRANCH_Y + LINE / 2 } : null]} />
        <View style={[styles.elbow, { backgroundColor: color }]} />
      </View>
      <View style={[styles.flex, styles.topic]}>
        <Pressable
          onPress={() => onToggle(topic.id)}
          style={styles.header}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${topic.title}${topic.badge ? `, ${topic.badge}` : ""}`}
          accessibilityHint={open ? "Shows fewer details" : "Shows all details"}
        >
          <View style={styles.railCol}>
            <View style={[styles.bubble, { borderColor: color, backgroundColor: selected ? c.surface2 : c.surface, borderWidth: selected ? 3 : LINE }]}>
              <Text style={styles.icon}>{topic.icon}</Text>
            </View>
            {below.length ? <View style={[styles.railFill, { backgroundColor: color }]} /> : null}
          </View>
          <View style={[styles.flex, styles.headText]}>
            <Text style={[styles.topicTitle, { color: c.text }]} numberOfLines={2}>
              {topic.title}
            </Text>
            {topic.badge ? (
              <Text style={[styles.small, { color }]} numberOfLines={1}>
                {topic.badge}
              </Text>
            ) : null}
          </View>
          <Text style={[styles.chevron, { color: c.text3 }]}>{open ? "▾" : "▸"}</Text>
        </Pressable>
        {below.map((item, i) => (
          <Rail key={item.key} color={color} twig={item.twig} last={i === below.length - 1}>
            {item.node}
          </Rail>
        ))}
      </View>
    </View>
  );
}

/** One row hanging off a branch: the branch's line on the left, with a short link out to the row. */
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

/** "+2 more", "Show less" or a website link, hanging off a branch with an open ring. */
function Action({ color, label, role = "button", onPress }: { color: string; label: string; role?: "button" | "link"; onPress(): void }) {
  return (
    <Pressable onPress={onPress} style={styles.leafHead} accessibilityRole={role} hitSlop={6}>
      <View style={[styles.leafDot, styles.ring, { borderColor: color }]} />
      <Text style={[styles.action, { color }]}>{label}</Text>
    </Pressable>
  );
}

function LeafRow({ leaf, open, onToggle, onOpenUrl, onOpenReport }: { leaf: TreeLeaf; open: boolean; onToggle(id: string): void; onOpenUrl(url: string): void; onOpenReport(id: string): void }) {
  const c = useColors();
  const tone = c.tone[leaf.tone];
  return (
    <View>
      <Pressable onPress={() => onToggle(leaf.id)} style={styles.leafHead} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <View style={[styles.leafDot, { backgroundColor: tone }]} />
        <Text style={[styles.body, styles.flex, { color: c.text }]} numberOfLines={open ? undefined : 2}>
          {leaf.badge ? <Text style={[styles.leafBadge, { color: tone }]}>{leaf.badge} · </Text> : null}
          {leaf.title}
        </Text>
      </Pressable>
      {open ? (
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
              <Text style={[styles.action, { color: c.accent }]}>Open this check ›</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48 },
  flex: { flex: 1 },
  root: { borderRadius: 16, borderWidth: 1.5, padding: 14 },
  rootHead: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 8 },
  thumb: { width: 56, height: 56, borderRadius: 10 },
  meta: { fontSize: 13, marginTop: 10 },
  verdict: { fontSize: 17, fontWeight: "800" },
  headline: { fontSize: 17, fontWeight: "700", lineHeight: 23, marginBottom: 6 },
  bullet: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 4 },
  bulletDot: { width: 6, height: 6, borderRadius: 3, marginTop: 8 },
  body: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13, fontWeight: "600" },
  empty: { marginTop: 16, textAlign: "center" },
  tree: { paddingLeft: 12 },
  row: { flexDirection: "row" },
  trunkCol: { width: TRUNK_W },
  trunk: { position: "absolute", left: TRUNK_X, top: 0, bottom: 0, width: LINE },
  elbow: { position: "absolute", left: TRUNK_X, top: BRANCH_Y - LINE / 2, width: TRUNK_W - TRUNK_X, height: LINE + 0.5 },
  topic: { paddingTop: TOPIC_TOP, paddingBottom: 10 },
  header: { flexDirection: "row", alignItems: "stretch", minHeight: BUBBLE + 6 },
  headText: { paddingLeft: 8, paddingTop: 1, paddingBottom: 4 },
  topicTitle: { fontSize: 16, fontWeight: "700", lineHeight: 21 },
  railCol: { width: RAIL_W },
  bubble: { width: BUBBLE, height: BUBBLE, borderRadius: BUBBLE / 2, borderWidth: LINE, alignItems: "center", justifyContent: "center" },
  icon: { fontSize: 14 },
  railFill: { flex: 1, width: LINE, marginLeft: RAIL_X, minHeight: 4 },
  chevron: { fontSize: 15, lineHeight: 18, paddingTop: BUBBLE / 2 - 9, paddingLeft: 8, width: 24 },
  rail: { position: "absolute", left: RAIL_X, top: 0, bottom: 0, width: LINE },
  twig: { position: "absolute", left: RAIL_X, top: LEAF_Y - LINE / 2, width: RAIL_W - RAIL_X + 2, height: LINE },
  railBody: { paddingVertical: 4, paddingLeft: 2 },
  leafHead: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  leafDot: { width: 9, height: 9, borderRadius: 4.5, marginTop: 6 },
  ring: { borderWidth: 2, backgroundColor: "transparent" },
  indent: { paddingLeft: 17 },
  leafBadge: { fontWeight: "700" },
  leafMore: { paddingLeft: 17, paddingTop: 4, gap: 6 },
  link: { fontSize: 14, fontWeight: "600" },
  action: { fontSize: 15, fontWeight: "700", lineHeight: 21 },
  legend: { fontSize: 13, lineHeight: 18, marginTop: 14, paddingLeft: TRUNK_W },
});
