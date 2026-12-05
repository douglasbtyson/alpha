import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { LayoutAnimation, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StarField } from "./StarField";
import { Tree3D, type Branch3D, type Head3D, type Parent3D } from "./Tree3D";
import { withAlpha } from "../lib/glass";
import { hostOf } from "../lib/labels";
import { createSky } from "../lib/stars";
import { useColors } from "../lib/theme";
import { branchColor, type Brief, type BriefLink, type TreeGroup, type TreeLeaf, type TreeTopic } from "../lib/tree";

export type TreeHead = Head3D;
export type TreeParent = Parent3D;

/** The glass screens under the tree: their distance from the sides of the phone. An open branch's padding. */
const SCREEN_X = 12;
const SCREEN_PAD = 11;
const BUBBLE = 34;
/** The column under an open branch's icon: its findings line up to the right of it (no lines join them). */
const RAIL_W = BUBBLE;

interface Props {
  head: TreeHead;
  /**
   * Above the audit, joined to it by diagonal arms: the Recent Audits and Similar Audits trees it
   * belongs to. While one is chosen, `topics` are its audits, each hanging from it by an arm.
   */
  parents?: TreeParent[];
  topics: TreeTopic[];
  /** The open branch, when the caller chooses it. */
  selected?: string | null;
  onSelect?(id: string | null): void;
  reduceMotion: boolean;
  onOpenUrl(url: string): void;
  onOpenReport(id: string): void;
  /** Shown under the tree, scrolling with it (e.g. when a parent has no other audits, a line saying so). */
  extra?: ReactNode;
  /** Kept at the bottom of the screen, over the starry sky, e.g. Feedback / Input. */
  footer?: ReactNode;
  /** False: sideways drags don't turn the tree (a new audit's screen). */
  steerable?: boolean;
  /** Tapping what was audited, with no branch open (e.g. to go back from a parent's audits to this audit's branches). */
  onHead?(): void;
  /**
   * A finished audit: everything is on the audit's own screen, under its title, instead of on a ring
   * of screens: its briefing (`brief`), with every branch (Insight, Authenticity, Signals, in the
   * order given) folded under it as the full audit. A parent's audits still show as a list under it.
   */
  merged?: boolean;
  /** With `merged`: the audit's one-screen briefing (synopsis, key issues, reviews, bottom line). */
  brief?: Brief;
}

/**
 * An audit as a tree in 3D: what was audited at the top, and every branch spreading out at the same
 * height underneath it, each on a glass screen, in a starry sky that turns with it. Tap a branch and
 * the tree turns it to the front, then its screen grows with its details under its title. While a
 * drag turns the tree, the page doesn't scroll.
 */
export function CheckTree({ head, parents, topics, selected: chosen, onSelect, reduceMotion, onOpenUrl, onOpenReport, extra, footer, steerable = true, onHead, merged = false, brief }: Props) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [own, setOwn] = useState<string | null>(null);
  const selected = chosen !== undefined ? chosen : own;
  const [openLeaf, setOpenLeaf] = useState<string | null>(null);
  const [steering, setSteering] = useState(false);
  // The starry sky turns with the tree, like the whole universe turning around it.
  const sky = useMemo(createSky, []);

  // The tree animates opening and closing itself.
  const select = useCallback(
    (id: string | null) => {
      setOpenLeaf(null);
      setOwn(id);
      onSelect?.(id);
    },
    [onSelect],
  );

  const toggleLeaf = useCallback(
    (id: string) => {
      if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.create(180, "easeInEaseOut", "opacity"));
      if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
      setOpenLeaf((prev) => (prev === id ? null : id));
    },
    [reduceMotion],
  );

  // While a parent is chosen, the topics are its audits, shown as a list under the audit.
  const hang = parents?.find((p) => p.chosen)?.id ?? null;
  const colorOf = (t: TreeTopic) => (t.glow ? c.tone.caution : branchColor(t, c));
  // Cards are small: a long badge ("Untrustworthy · High confidence") shows its first part there.
  const short = (b?: string) => (b && b.length > 16 ? b.split(" · ")[0] : b);
  // With everything on the audit's own screen, only a parent's audits are screens of their own.
  const branches: Branch3D[] = (merged && !hang ? [] : topics).map((t) => ({
    id: t.id,
    title: t.title,
    // A parent's list has room for the whole badge ("Untrustworthy · 8").
    badge: hang ? t.badge : short(t.badge),
    meta: t.meta,
    icon: t.icon,
    color: colorOf(t),
    glow: t.glow,
    summary: t.summary && { kind: t.summary.kind, head: t.summary.head, items: t.summary.items.map((x) => ({ label: x.label, value: x.value, color: c.tone[x.tone] })) },
  }));
  const open = topics.find((t) => t.id === selected) ?? null;

  // Choosing a parent (or going back) closes any open branch: the branches change.
  useEffect(() => {
    select(null);
  }, [hang]); // eslint-disable-line react-hooks/exhaustive-deps
  // On a parent's list, tapping an audit opens it.
  const pick = (id: string | null) => {
    const audit = hang && id ? topics.find((t) => t.id === id)?.reportId : undefined;
    if (audit) onOpenReport(audit);
    else select(id);
  };

  return (
    <View style={styles.flex}>
      <StarField reduceMotion={reduceMotion} sky={sky} />
      <ScrollView style={styles.flex} contentContainerStyle={styles.content} scrollEnabled={!steering}>
      <Tree3D
        head={head}
        parents={parents}
        onHead={onHead}
        branches={branches}
        selected={open ? open.id : null}
        onSelect={pick}
        reduceMotion={reduceMotion}
        width={width}
        inside={
          merged ? (
            hang ? null : brief ? (
              <BriefView brief={brief} topics={topics} openLeaf={openLeaf} onToggleLeaf={toggleLeaf} onOpenUrl={onOpenUrl} onOpenReport={onOpenReport} reduceMotion={reduceMotion} />
            ) : (
              <Sections topics={topics} openLeaf={openLeaf} onToggleLeaf={toggleLeaf} onOpenUrl={onOpenUrl} onOpenReport={onOpenReport} reduceMotion={reduceMotion} />
            )
          ) : undefined
        }
        detail={
          open ? (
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
          ) : undefined
        }
        onSteering={setSteering}
        steerable={steerable}
        onTurn={sky.set}
      />
      {extra ? <View style={[styles.screenGap, styles.extraGap]}>{extra}</View> : null}
      </ScrollView>
      {footer ? <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 10) }]}>{footer}</View> : null}
    </View>
  );
}

/**
 * A finished audit's branches, one after another on its own screen, under its title: Insight,
 * Authenticity, then Signals, each with everything it found.
 */
function Sections({
  topics,
  openLeaf,
  onToggleLeaf,
  onOpenUrl,
  onOpenReport,
  reduceMotion,
}: {
  topics: TreeTopic[];
  openLeaf: string | null;
  onToggleLeaf(id: string): void;
  onOpenUrl(url: string): void;
  onOpenReport(id: string): void;
  reduceMotion: boolean;
}) {
  const c = useColors();
  return (
    <View>
      {topics.map((t, i) => (
        <View key={t.id}>
          {i ? <View style={[styles.between, { backgroundColor: c.border }]} /> : null}
          <BranchDetail
            topic={t}
            color={branchColor(t, c)}
            openLeaf={openLeaf}
            onToggleLeaf={onToggleLeaf}
            onOpenUrl={onOpenUrl}
            onOpenReport={onOpenReport}
            reduceMotion={reduceMotion}
          />
        </View>
      ))}
    </View>
  );
}

/** How many lines each part of the briefing shows before it's tapped, so the whole briefing fits on one phone screen. */
const BRIEF_LINES = { synopsis: 3, issue: 2, reviews: 2, bottom: 3 };

/**
 * A finished audit's briefing, on its own screen under its title and its one score, made to fit on
 * one phone screen: the verdict's headline, a brief synopsis, the key issues (each with the site that
 * backs it, as a small link), what people say, and the bottom line. Each part shows a few lines; tap
 * one to read all of it. Under it: how the audit was done, and the full audit (Insight, Authenticity,
 * Signals, with no scores of their own), folded away until "Full audit" is tapped.
 */
function BriefView({
  brief,
  topics,
  openLeaf,
  onToggleLeaf,
  onOpenUrl,
  onOpenReport,
  reduceMotion,
}: {
  brief: Brief;
  topics: TreeTopic[];
  openLeaf: string | null;
  onToggleLeaf(id: string): void;
  onOpenUrl(url: string): void;
  onOpenReport(id: string): void;
  reduceMotion: boolean;
}) {
  const c = useColors();
  // The parts tapped open to read in full, and whether the full audit shows.
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const [full, setFull] = useState(false);
  const animate = () => {
    if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.create(180, "easeInEaseOut", "opacity"));
    if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
  };
  const toggle = (id: string) => {
    animate();
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const lines = (id: string, n: number) => (open.has(id) ? undefined : n);
  // The site that backs a finding, as a small gray link after it (like "scamraven").
  const link = (l: BriefLink | undefined) =>
    l ? (
      <>
        {"  "}
        <Text
          onPress={() => onOpenUrl(l.url)}
          accessibilityRole="link"
          accessibilityLabel={`Source: ${l.name}`}
          style={[styles.chip, { color: c.text2, backgroundColor: withAlpha(c.text3, 0.16) }]}
        >
          {` ${l.name} `}
        </Text>
      </>
    ) : null;
  const heading = (title: string, from?: string) => (
    <Text style={[styles.partTitle, { color: c.text3 }]} numberOfLines={1} accessibilityRole="header">
      {title}
      {from ? <Text style={styles.partFrom}>{`  ·  ${from}`}</Text> : null}
    </Text>
  );
  const r = brief.reviews;
  return (
    <View>
      <View style={styles.brief}>
        {brief.headline ? <Text style={[styles.briefHeadline, { color: c.text }]}>{brief.headline}</Text> : null}
        {brief.synopsis ? (
          <Text
            style={[styles.briefText, { color: c.text }]}
            numberOfLines={lines("synopsis", BRIEF_LINES.synopsis)}
            onPress={() => toggle("synopsis")}
            suppressHighlighting
          >
            {brief.synopsis}
          </Text>
        ) : null}
        {brief.issues.length ? (
          <View style={styles.part}>
            {heading(brief.issuesTitle)}
            {brief.issues.map((k) => (
              <View key={k.id} style={styles.issue}>
                <View style={[styles.issueDot, { backgroundColor: c.tone[k.tone] }]} />
                <Text
                  style={[styles.briefText, styles.flex, { color: c.text }]}
                  numberOfLines={lines(k.id, BRIEF_LINES.issue)}
                  onPress={() => toggle(k.id)}
                  suppressHighlighting
                >
                  {k.label ? <Text style={styles.strong}>{k.label}: </Text> : null}
                  {k.text}
                  {link(k.link)}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {r ? (
          <View style={styles.part}>
            {heading(r.title, r.from)}
            <Text
              style={[styles.briefText, { color: c.text }]}
              numberOfLines={lines("reviews", BRIEF_LINES.reviews)}
              onPress={() => toggle("reviews")}
              suppressHighlighting
            >
              {r.verdict ? <Text style={[styles.strong, { color: c.tone[r.tone] }]}>{r.verdict}. </Text> : null}
              {r.text}
              {link(r.link)}
            </Text>
          </View>
        ) : null}
        {brief.bottomLine ? (
          <View style={styles.part}>
            {heading("Bottom line")}
            <Text
              style={[styles.briefText, { color: c.text }]}
              numberOfLines={lines("bottom", BRIEF_LINES.bottom)}
              onPress={() => toggle("bottom")}
              suppressHighlighting
            >
              {brief.bottomLine}
            </Text>
          </View>
        ) : null}
        <View style={styles.briefFoot}>
          {brief.warning ? <Text style={[styles.small, { color: c.tone.warn }]}>{brief.warning}</Text> : null}
          <View style={styles.footRow}>
            <Text style={[styles.footNote, { color: c.text3 }]} numberOfLines={1}>
              {brief.note}
            </Text>
            {topics.length ? (
              <Pressable
                onPress={() => {
                  animate();
                  setFull((f) => !f);
                }}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityState={{ expanded: full }}
                accessibilityLabel="Full audit"
                accessibilityHint={full ? "Folds the full audit away" : "Shows every finding and source"}
              >
                <Text style={[styles.fullLink, { color: c.accent }]}>Full audit {full ? "▾" : "▸"}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
      {full ? (
        <View style={[styles.fullAudit, { borderTopColor: c.border }]}>
          <Sections topics={topics} openLeaf={openLeaf} onToggleLeaf={onToggleLeaf} onOpenUrl={onOpenUrl} onOpenReport={onOpenReport} reduceMotion={reduceMotion} />
        </View>
      ) : null}
    </View>
  );
}

interface DetailProps {
  topic: TreeTopic;
  color: string;
  openLeaf: string | null;
  /** Closes an open branch's screen (none: it's a section of the audit's own screen, always open). */
  onClose?(): void;
  onToggleLeaf(id: string): void;
  onOpenUrl(url: string): void;
  onOpenReport(id: string): void;
  reduceMotion: boolean;
}

/**
 * An open branch, on its own screen on the tree: its name, then everything it found, lined up under
 * it (no lines join them). A branch made of sections (Insight, Signals, Authenticity) shows each
 * section on its own row that opens by itself; with one or two sections they start open, with more
 * only the first does. A branch that stands for another audit (a parent's audits) links to it.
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
  const below: { key: string; node: ReactNode }[] = [];
  if (topic.detail)
    below.push({
      key: "detail",
      node: <Text style={[styles.body, styles.indent, { color: topic.lead ? c.text : c.text2 }, topic.lead ? styles.leadText : null]}>{topic.detail}</Text>,
    });
  if (topic.reportId) below.push({ key: "open", node: <Action color={c.accent} label="Open this audit ›" onPress={() => onOpenReport(topic.reportId!)} /> });
  if (topic.url) below.push({ key: "site", node: <Action color={color} label={`Visit ${hostOf(topic.url)} ›`} onPress={() => onOpenUrl(topic.url!)} /> });
  topic.leaves.forEach((leaf) =>
    below.push({
      key: leaf.id,
      node: <LeafRow leaf={leaf} open={openLeaf === leaf.id} onToggle={onToggleLeaf} onOpenUrl={onOpenUrl} onOpenReport={onOpenReport} />,
    }),
  );
  groups.forEach((g) =>
    below.push({
      key: `group-${g.id}`,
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
      node: (
        <View style={styles.indent}>
          {topic.warning ? <Text style={[styles.small, { color: c.tone.warn }]}>{topic.warning}</Text> : null}
          {topic.note ? <Text style={[styles.small, { color: c.text3 }]}>{topic.note}</Text> : null}
        </View>
      ),
    });

  const title = (
    <>
      <View style={styles.railCol}>
        <View style={[styles.bubble, styles.lifted, { borderColor: color, backgroundColor: topic.glow ? c.toneSoft.caution : c.surface2 }]}>
          <Text style={styles.icon}>{topic.icon}</Text>
        </View>
      </View>
      <View style={[styles.flex, styles.headLabel]}>
        <Text style={[styles.topicTitle, { color: c.text }]}>{topic.title}</Text>
        {topic.badge ? <Text style={[styles.small, { color }]}>{topic.badge}</Text> : null}
      </View>
    </>
  );
  return (
    <View style={styles.detail}>
      {onClose ? (
        <Pressable
          onPress={onClose}
          style={styles.header}
          accessibilityRole="button"
          accessibilityState={{ expanded: true }}
          accessibilityLabel={`${topic.title}${topic.badge ? `, ${topic.badge}` : ""}`}
          accessibilityHint="Closes this branch"
        >
          {title}
          <Text style={[styles.close, { color: c.text3 }]}>✕</Text>
        </Pressable>
      ) : (
        <View style={styles.header} accessible accessibilityRole="header" accessibilityLabel={`${topic.title}${topic.badge ? `, ${topic.badge}` : ""}`}>
          {title}
        </View>
      )}
      {below.map((item) => (
        <Row key={item.key}>{item.node}</Row>
      ))}
    </View>
  );
}

/** A section of a branch: its name, and when open, its findings under it. */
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
        <View style={styles.groupBody}>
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

/** One row of an open branch, lined up under its title. */
function Row({ children }: { children: ReactNode }) {
  return (
    <View style={styles.row}>
      <View style={styles.railCol} />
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
      <Text style={[styles.body, styles.flex, { color: c.text }]} numberOfLines={open ? undefined : 2}>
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
  content: { paddingBottom: 28 },
  screenGap: { marginHorizontal: SCREEN_X },
  detail: { paddingHorizontal: SCREEN_PAD, paddingBottom: 12 },
  header: { flexDirection: "row", alignItems: "stretch", minHeight: BUBBLE + 10 },
  headLabel: { paddingLeft: 10, paddingTop: 12, paddingBottom: 4 },
  topicTitle: { fontSize: 18, fontWeight: "800", lineHeight: 23 },
  close: { fontSize: 16, paddingTop: 18, paddingLeft: 8, width: 26 },
  railCol: { width: RAIL_W, paddingTop: 8 },
  bubble: { width: BUBBLE, height: BUBBLE, borderRadius: BUBBLE / 2, borderWidth: 3, alignItems: "center", justifyContent: "center" },
  lifted: { boxShadow: "0px 3px 6px rgba(0, 0, 0, 0.16)" },
  icon: { fontSize: 15 },
  row: { flexDirection: "row" },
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
  groupBody: { marginLeft: 4, marginTop: 6, marginBottom: 4, paddingLeft: 15, gap: 8 },
  extraGap: { marginTop: 14 },
  // Between the sections on an audit's own screen.
  between: { height: StyleSheet.hairlineWidth, marginHorizontal: SCREEN_PAD },
  // A finished audit's briefing, made to fit on one phone screen.
  brief: { paddingHorizontal: SCREEN_PAD + 2, paddingTop: 10, paddingBottom: 10 },
  briefHeadline: { fontSize: 16.5, fontWeight: "800", lineHeight: 21, marginBottom: 3 },
  briefText: { fontSize: 15, lineHeight: 20 },
  strong: { fontWeight: "700" },
  part: { marginTop: 11 },
  partTitle: { fontSize: 11.5, fontWeight: "800", lineHeight: 15, letterSpacing: 0.6, textTransform: "uppercase", marginBottom: 3 },
  partFrom: { fontWeight: "600", letterSpacing: 0, textTransform: "none" },
  issue: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 3 },
  issueDot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  chip: { fontSize: 12, fontWeight: "600" },
  briefFoot: { marginTop: 11, gap: 2 },
  footRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  footNote: { flex: 1, fontSize: 12.5, lineHeight: 17 },
  fullLink: { fontSize: 13.5, fontWeight: "800", lineHeight: 18 },
  fullAudit: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 2 },
  // Kept at the bottom of the screen, see-through, so the starry sky shows behind it.
  bottom: { alignItems: "center", paddingTop: 6, paddingHorizontal: SCREEN_X },
});
