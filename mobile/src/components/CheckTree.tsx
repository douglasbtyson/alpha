import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Image, LayoutAnimation, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
import { Sway } from "./Sway";
import { hostOf } from "../lib/labels";
import { useColors } from "../lib/theme";
import { branchColor, type TreeLeaf, type TreeTopic } from "../lib/tree";

/** The score circle at the top of the trunk. */
const ROOT_D = 56;
const LINE = 2;
/** The trunk runs down from the middle of the score circle. */
const TRUNK_LEFT = ROOT_D / 2 - LINE / 2;
/** Each branch's column: the trunk, then the link out to the branch. */
const TRUNK_W = 22;
const TRUNK_X = 6;
const BUBBLE = 34;
/** The column under a branch's icon, where its findings hang. */
const RAIL_W = BUBBLE;
const RAIL_X = BUBBLE / 2 - LINE / 2;
/** Space above each branch's icon. */
const TOPIC_TOP = 8;
/** Vertical centre of a branch's icon, and of the first line of a row under it. */
const BRANCH_Y = TOPIC_TOP + BUBBLE / 2;
const LEAF_Y = 14.5;

export interface TreeHead {
  /** In the circle: the score, or "…" while checking. */
  value: string;
  color: string;
  soft: string;
  /** What was checked. */
  subject: string;
  /** A small line under the subject (while checking: how long it has taken). */
  sub?: string;
  thumbnail?: string;
  /** Read out for the circle, e.g. "Trust score 72, Mostly trustworthy". */
  label: string;
  /** A check still running: the circle pulses. */
  working?: boolean;
}

interface Props {
  head: TreeHead;
  topics: TreeTopic[];
  reduceMotion: boolean;
  onOpenUrl(url: string): void;
  onOpenReport(id: string): void;
  /** Explain the branch colours under the tree. */
  legend?: boolean;
  /** Shown after the tree, e.g. "Report a problem". */
  footer?: ReactNode;
}

/**
 * A check as a tree, all facing you: what was checked at the top, a trunk down from its score, and a
 * branch for each part of the check. Tap a branch and its findings open right underneath it. The
 * whole tree sways very slightly in 3D.
 */
export function CheckTree({ head, topics, reduceMotion, onOpenUrl, onOpenReport, legend, footer }: Props) {
  const c = useColors();
  const scroll = useRef<ScrollViewInstance>(null);
  const scrollY = useRef(0);
  const viewH = useRef(0);
  const treeY = useRef(0);
  const rowY = useRef(new Map<string, number>());
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [openLeaf, setOpenLeaf] = useState<string | null>(null);

  const animate = useCallback(() => {
    if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.create(200, "easeInEaseOut", "opacity"));
    if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
  }, [reduceMotion]);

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
      // A branch opened low on the screen moves up, so what opened under it is in view.
      const y = rowY.current.get(id);
      if (opening && y !== undefined && viewH.current) {
        const top = treeY.current + y;
        if (top - scrollY.current > viewH.current * 0.5) scroll.current?.scrollTo({ y: Math.max(0, top - viewH.current * 0.18), animated: !reduceMotion });
      }
    },
    [animate, open, reduceMotion],
  );

  const toggleLeaf = useCallback(
    (id: string) => {
      animate();
      setOpenLeaf((prev) => (prev === id ? null : id));
    },
    [animate],
  );

  return (
    <Sway still={reduceMotion}>
      <ScrollView
        ref={scroll}
        style={styles.flex}
        contentContainerStyle={styles.content}
        scrollEventThrottle={64}
        onScroll={(e) => (scrollY.current = e.nativeEvent.contentOffset.y)}
        onLayout={(e) => (viewH.current = e.nativeEvent.layout.height)}
      >
        <Head head={head} trunk={topics.length > 0} reduceMotion={reduceMotion} />
        <View style={styles.tree} onLayout={(e) => (treeY.current = e.nativeEvent.layout.y)}>
          {topics.map((topic, i) => (
            <View key={topic.id} onLayout={(e) => rowY.current.set(topic.id, e.nativeEvent.layout.y)}>
              <TopicRow
                topic={topic}
                last={i === topics.length - 1}
                open={open.has(topic.id)}
                openLeaf={openLeaf}
                onToggle={toggleTopic}
                onToggleLeaf={toggleLeaf}
                onOpenUrl={onOpenUrl}
                onOpenReport={onOpenReport}
              />
            </View>
          ))}
        </View>
        {legend && topics.length > 1 ? (
          <Text style={[styles.legend, { color: c.text3 }]}>
            Tap a branch to open it. Colours: <Text style={{ color: c.tone.good }}>green</Text> reassuring, <Text style={{ color: c.tone.caution }}>amber</Text> mixed,{" "}
            <Text style={{ color: c.tone.bad }}>red</Text> concerning. Information branches have their own colours.
          </Text>
        ) : null}
        {footer}
      </ScrollView>
    </Sway>
  );
}

/** The top of the tree: the score in a circle, and what was checked beside it. */
function Head({ head, trunk, reduceMotion }: { head: TreeHead; trunk: boolean; reduceMotion: boolean }) {
  const c = useColors();
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!head.working || reduceMotion) return;
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [pulse, head.working, reduceMotion]);
  return (
    <View style={[styles.head, trunk ? styles.headTrunk : null]}>
      {trunk ? <View style={[styles.headTrunkLine, { backgroundColor: c.borderStrong }]} /> : null}
      <View style={styles.circleBox}>
        {head.working && !reduceMotion ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.circle,
              styles.ring,
              {
                borderColor: head.color,
                opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
                transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) }],
              },
            ]}
          />
        ) : null}
        <View style={[styles.circle, styles.lifted, { borderColor: head.color, backgroundColor: head.soft }]} accessible accessibilityLabel={head.label}>
          <Text style={[styles.value, { color: head.color }]} numberOfLines={1} adjustsFontSizeToFit>
            {head.value}
          </Text>
        </View>
      </View>
      <View style={styles.headText}>
        <Text style={[styles.subject, { color: c.text }]} accessibilityRole="header" numberOfLines={3}>
          {head.subject}
        </Text>
        {head.sub ? (
          <Text style={[styles.sub, { color: c.text3 }]} accessibilityLiveRegion="polite">
            {head.sub}
          </Text>
        ) : null}
      </View>
      {head.thumbnail ? <Image source={{ uri: head.thumbnail }} style={[styles.thumb, { backgroundColor: c.surface2 }]} accessibilityLabel="What was checked" /> : null}
    </View>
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
  const color = topic.glow ? c.tone.caution : branchColor(topic, c);
  const canOpen = Boolean(topic.leaves.length || topic.url || topic.note || topic.warning || (topic.detail && !topic.lead));
  const showDetail = Boolean(topic.detail) && (open || topic.lead || !canOpen);
  // Everything under the branch hangs off one rail; the last item ends it. A description runs
  // alongside the rail; findings and links get their own short twig out to a dot.
  const below: { key: string; twig: boolean; node: ReactNode }[] = [];
  if (showDetail)
    below.push({
      key: "detail",
      twig: false,
      node: (
        <Text style={[styles.body, styles.indent, { color: topic.lead ? c.text : c.text2 }, topic.lead ? styles.leadText : null]} numberOfLines={open ? undefined : 3}>
          {topic.detail}
        </Text>
      ),
    });
  if (open) {
    if (topic.url) below.push({ key: "site", twig: true, node: <Action color={color} label={`Visit ${hostOf(topic.url)} ›`} onPress={() => onOpenUrl(topic.url!)} /> });
    topic.leaves.forEach((leaf) =>
      below.push({
        key: leaf.id,
        twig: true,
        node: <LeafRow leaf={leaf} open={openLeaf === leaf.id} onToggle={onToggleLeaf} onOpenUrl={onOpenUrl} onOpenReport={onOpenReport} />,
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
  }

  const header = (
    <>
      <View style={styles.railCol}>
        <View
          style={[
            styles.bubble,
            styles.lifted,
            { borderColor: color, backgroundColor: topic.glow ? c.toneSoft.caution : open ? c.surface2 : c.surface, borderWidth: open || topic.glow ? 3 : LINE },
          ]}
        >
          <Text style={styles.icon}>{topic.icon}</Text>
        </View>
        {below.length ? <View style={[styles.railFill, { backgroundColor: color }]} /> : null}
      </View>
      <View style={[styles.flex, styles.headLabel]}>
        <Text style={[styles.topicTitle, { color: c.text }]} numberOfLines={open ? undefined : 2}>
          {topic.title}
        </Text>
        {topic.badge ? (
          <Text style={[styles.small, { color }]} numberOfLines={open ? undefined : 1}>
            {topic.badge}
          </Text>
        ) : null}
      </View>
      {canOpen ? <Text style={[styles.chevron, { color: c.text3 }]}>{open ? "▾" : "▸"}</Text> : null}
    </>
  );

  return (
    <View style={styles.row}>
      {/* The trunk, and the link out to this branch. */}
      <View style={styles.trunkCol}>
        <View style={[styles.trunk, { backgroundColor: c.borderStrong }, last ? { bottom: undefined, height: BRANCH_Y + LINE / 2 } : null]} />
        <View style={[styles.elbow, { backgroundColor: color }]} />
      </View>
      <View style={[styles.flex, styles.topic]}>
        {canOpen ? (
          <Pressable
            onPress={() => onToggle(topic.id)}
            style={styles.header}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            accessibilityLabel={`${topic.title}${topic.badge ? `, ${topic.badge}` : ""}`}
            accessibilityHint={open ? "Hides the details" : "Shows the details underneath"}
          >
            {header}
          </Pressable>
        ) : (
          <View style={styles.header} accessible accessibilityLabel={`${topic.title}${topic.badge ? `, ${topic.badge}` : ""}`}>
            {header}
          </View>
        )}
        {below.map((item, i) => (
          <Rail key={item.key} color={color} twig={item.twig} last={i === below.length - 1}>
            {item.node}
          </Rail>
        ))}
      </View>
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
              <Text style={[styles.action, { color: c.accent }]}>Open this check ›</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 56 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  headTrunk: { paddingBottom: 10 },
  headTrunkLine: { position: "absolute", left: TRUNK_LEFT, top: ROOT_D, bottom: 0, width: LINE },
  circleBox: { width: ROOT_D, height: ROOT_D },
  circle: { position: "absolute", left: 0, top: 0, width: ROOT_D, height: ROOT_D, borderRadius: ROOT_D / 2, borderWidth: 3, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  ring: { backgroundColor: "transparent" },
  // A soft shadow lifts the circles off the page, like the parts of a model.
  lifted: { boxShadow: "0px 3px 6px rgba(0, 0, 0, 0.16)" },
  value: { fontSize: 21, fontWeight: "800", fontVariant: ["tabular-nums"] },
  headText: { flex: 1, minHeight: ROOT_D, justifyContent: "center", gap: 3 },
  subject: { fontSize: 19, fontWeight: "800", lineHeight: 24 },
  sub: { fontSize: 13.5, lineHeight: 18 },
  thumb: { width: 52, height: 52, borderRadius: 10 },
  tree: { paddingLeft: TRUNK_LEFT - TRUNK_X },
  row: { flexDirection: "row" },
  trunkCol: { width: TRUNK_W },
  trunk: { position: "absolute", left: TRUNK_X, top: 0, bottom: 0, width: LINE },
  elbow: { position: "absolute", left: TRUNK_X, top: BRANCH_Y - LINE / 2, width: TRUNK_W - TRUNK_X, height: LINE + 0.5 },
  topic: { paddingTop: TOPIC_TOP, paddingBottom: 6 },
  header: { flexDirection: "row", alignItems: "stretch", minHeight: BUBBLE + 4 },
  headLabel: { paddingLeft: 10, paddingTop: 2, paddingBottom: 4, justifyContent: "center", minHeight: BUBBLE },
  topicTitle: { fontSize: 16.5, fontWeight: "700", lineHeight: 21 },
  railCol: { width: RAIL_W },
  bubble: { width: BUBBLE, height: BUBBLE, borderRadius: BUBBLE / 2, borderWidth: LINE, alignItems: "center", justifyContent: "center" },
  icon: { fontSize: 15 },
  railFill: { flex: 1, width: LINE, marginLeft: RAIL_X, minHeight: 4 },
  chevron: { fontSize: 15, lineHeight: 18, paddingTop: BUBBLE / 2 - 9, paddingLeft: 8, width: 24 },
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
  legend: { fontSize: 13, lineHeight: 18, marginTop: 18, paddingLeft: TRUNK_LEFT + TRUNK_W - TRUNK_X },
});
