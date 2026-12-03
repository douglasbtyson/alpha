import * as Haptics from "expo-haptics";
import { useCallback, useState, type ReactNode } from "react";
import { LayoutAnimation, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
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
  reduceMotion: boolean;
  onOpenUrl(url: string): void;
  onOpenReport(id: string): void;
}

/**
 * The evidence tree: the checked post at the top with its key points, and a coloured branch running
 * down to each part of the check. Each branch shows its top findings; tap it for the rest.
 */
export function EvidenceTree({ tree, reduceMotion, onOpenUrl, onOpenReport }: Props) {
  const c = useColors();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [openLeaf, setOpenLeaf] = useState<string | null>(null);

  const animate = useCallback(() => {
    if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.create(180, "easeInEaseOut", "opacity"));
    if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
  }, [reduceMotion]);

  const toggleTopic = useCallback(
    (id: string) => {
      animate();
      setOpen((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    },
    [animate],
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
    <ScrollView contentContainerStyle={styles.content}>
      <View style={[styles.root, { backgroundColor: c.surface, borderColor: c.tone[root.tone] }]}>
        <View style={styles.rootHead}>
          <View style={[styles.score, { backgroundColor: c.toneSoft[root.tone], borderColor: c.tone[root.tone] }]}>
            <Text style={[styles.scoreText, { color: c.tone[root.tone] }]}>{root.value}</Text>
          </View>
          <View style={styles.flex}>
            <Text style={[styles.verdict, { color: c.tone[root.tone] }]}>{root.verdict}</Text>
            <Text style={[styles.small, { color: c.text3 }]} numberOfLines={1}>
              {root.title}
            </Text>
          </View>
        </View>
        {root.headline ? <Text style={[styles.headline, { color: c.text }]}>{root.headline}</Text> : null}
        {root.bullets.map((b, i) => (
          <View key={i} style={styles.bullet}>
            <View style={[styles.bulletDot, { backgroundColor: c.tone[root.tone] }]} />
            <Text style={[styles.body, styles.flex, { color: c.text2 }]}>{b}</Text>
          </View>
        ))}
      </View>

      {topics.length ? (
        <View style={styles.tree}>
          {topics.map((topic, i) => (
            <TopicRow
              key={topic.id}
              topic={topic}
              last={i === topics.length - 1}
              open={open.has(topic.id)}
              openLeaf={openLeaf}
              onToggle={toggleTopic}
              onToggleLeaf={toggleLeaf}
              onOpenUrl={onOpenUrl}
              onOpenReport={onOpenReport}
            />
          ))}
          <Text style={[styles.legend, { color: c.text3 }]}>
            Branch colours: <Text style={{ color: c.tone.good }}>green</Text> reassuring, <Text style={{ color: c.tone.caution }}>amber</Text> mixed,{" "}
            <Text style={{ color: c.tone.bad }}>red</Text> concerning, <Text style={{ color: c.hue.sky }}>blue</Text> and{" "}
            <Text style={{ color: c.hue.violet }}>purple</Text> for sources and related checks.
          </Text>
        </View>
      ) : (
        <Text style={[styles.body, styles.empty, { color: c.text3 }]}>Nothing more to show for this check.</Text>
      )}
    </ScrollView>
  );
}

interface TopicProps {
  topic: TreeTopic;
  last: boolean;
  open: boolean;
  openLeaf: string | null;
  onToggle(id: string): void;
  onToggleLeaf(id: string): void;
  onOpenUrl(url: string): void;
  onOpenReport(id: string): void;
}

function TopicRow({ topic, last, open, openLeaf, onToggle, onToggleLeaf, onOpenUrl, onOpenReport }: TopicProps) {
  const c = useColors();
  const color = branchColor(topic, c);
  const leaves = open ? topic.leaves : topic.leaves.slice(0, PREVIEW);
  const hidden = topic.leaves.length - leaves.length;
  const showDetail = Boolean(topic.detail) && (open || topic.leaves.length === 0);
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
            <View style={[styles.bubble, { borderColor: color, backgroundColor: c.surface }]}>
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
  score: { width: 52, height: 52, borderRadius: 26, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  scoreText: { fontSize: 20, fontWeight: "800" },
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
