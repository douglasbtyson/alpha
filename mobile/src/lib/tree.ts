/**
 * Turns a report into the evidence tree: the checked post at the top with a few key points, and a
 * branch below it for each part of the check (claims, seller, product, media, flags, sources,
 * related checks), each holding its findings. Claims also list the sources that back them.
 */
import { CLAIM, CONTENT_TYPES, MEDIA, NEWS, OVERALL, PRODUCT, SEVERITY, VENDOR, hostOf, label, scoreText, scoreTone, type Tone } from "./labels";
import type { Colors } from "./theme";
import type { AnalysisRecord, Report } from "./types";

export interface TreeLink {
  title: string;
  url: string;
}

export interface TreeLeaf {
  id: string;
  title: string;
  /** A short tag shown next to the title, e.g. "Supported" or "High". */
  badge?: string;
  tone: Tone;
  detail: string;
  url?: string;
  /** Another check to open (related checks). */
  reportId?: string;
  /** Sources that back this finding (a claim's citations). */
  links?: TreeLink[];
}

export interface TreeTopic {
  id: string;
  title: string;
  badge?: string;
  tone: Tone;
  /** An emoji shown on the branch. */
  icon: string;
  detail: string;
  url?: string;
  leaves: TreeLeaf[];
}

export interface TreeRoot {
  /** What was checked, e.g. "Social media post on Facebook". */
  title: string;
  verdict: string;
  /** The trust score ("–" when there was nothing to score). */
  value: string;
  tone: Tone;
  headline: string;
  /** Up to three key points. */
  bullets: string[];
}

export interface Tree {
  root: TreeRoot;
  topics: TreeTopic[];
}

const LIMITS = { claims: 6, media: 4, flags: 6, sources: 10, pros: 3, related: 6, bullet: 150 };

function clip(s: string, n: number): string {
  const t = s.trim().replace(/\s+/g, " ");
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
}

const sameUrl = (a: string, b: string) => a.trim().replace(/\/+$/, "").toLowerCase() === b.trim().replace(/\/+$/, "").toLowerCase();

/** The colour of a branch's links: its verdict colour, or a distinct colour for information-only branches. */
export function branchColor(topic: Pick<TreeTopic, "id" | "tone">, c: Colors): string {
  if (topic.tone !== "neutral") return c.tone[topic.tone];
  if (topic.id === "sources") return c.hue.sky;
  if (topic.id === "related") return c.hue.violet;
  return c.tone.neutral;
}

/** The first sentence of a paragraph (or the whole thing, if it's short). */
function firstSentence(s: string): string {
  const t = s.trim().replace(/\s+/g, " ");
  const m = /^(.{40,}?[.!?])\s/.exec(t);
  return m ? m[1]! : t;
}

/** The few points worth reading before anything else: why the score, the top worry, the top reassurance. */
export function keyBullets(r: Report): string[] {
  const out: string[] = [];
  const why = r.verdict.score_reason || firstSentence(r.summary || "");
  if (why) out.push(clip(why, LIMITS.bullet));
  const worst = [...r.red_flags].sort((a, b) => rank(b.severity) - rank(a.severity))[0];
  if (worst) out.push(`Concern: ${clip(worst.description, LIMITS.bullet)}`);
  const good = r.green_flags?.[0];
  if (good) out.push(`Reassuring: ${clip(good, LIMITS.bullet)}`);
  return out.slice(0, 3);
}

function rank(severity: string): number {
  return ({ critical: 4, high: 3, medium: 2, low: 1 } as Record<string, number>)[severity] ?? 0;
}

export function buildTree(record: Pick<AnalysisRecord, "id" | "report" | "story">): Tree {
  const r = record.report;
  const topics: TreeTopic[] = [];
  const sources = r.sources.slice(0, LIMITS.sources);

  if (r.news) {
    const [badge] = label(NEWS, r.news.rating);
    topics.push({
      id: "news",
      title: "The claims",
      badge: `${badge} · ${r.news.score}`,
      tone: scoreTone(r.news.score),
      icon: "\u{1F4F0}",
      detail: [r.news.source_assessment, r.news.context].filter(Boolean).join(" "),
      leaves: r.news.claims.slice(0, LIMITS.claims).map((c, i) => {
        const [b, t] = label(CLAIM, c.rating);
        const links = r.sources.filter((s) => c.source_urls.some((u) => sameUrl(u, s.url))).map((s) => ({ title: s.title || hostOf(s.url), url: s.url }));
        return { id: `claim-${i}`, title: clip(c.claim, 110), badge: b, tone: t, detail: c.explanation, links: links.length ? links : undefined };
      }),
    });
  }

  if (r.vendor) {
    const [badge] = label(VENDOR, r.vendor.rating);
    const v = r.vendor;
    topics.push({
      id: "seller",
      title: v.name || "The seller",
      badge: `${badge} · ${v.score}`,
      tone: scoreTone(v.score),
      icon: "\u{1F6CD}️",
      detail: [v.reputation_summary, v.offer_assessment].filter(Boolean).join(" "),
      url: v.website ? (/^https?:\/\//i.test(v.website) ? v.website : `https://${v.website}`) : undefined,
      leaves: [
        ...v.red_flags.slice(0, LIMITS.pros).map((f, i) => ({ id: `seller-con-${i}`, title: clip(f, 90), badge: "Concern", tone: "warn" as Tone, detail: f })),
        ...v.green_flags.slice(0, LIMITS.pros).map((g, i) => ({ id: `seller-pro-${i}`, title: clip(g, 90), badge: "Good sign", tone: "good" as Tone, detail: g })),
      ],
    });
  }

  if (r.product) {
    const [badge] = label(PRODUCT, r.product.rating);
    topics.push({
      id: "product",
      title: r.product.name || "The product",
      badge: `${badge} · ${r.product.score}`,
      tone: scoreTone(r.product.score),
      icon: "\u{1F4E6}",
      detail: r.product.summary,
      leaves: [
        ...r.product.cons.slice(0, LIMITS.pros).map((c, i) => ({ id: `con-${i}`, title: clip(c, 90), badge: "Con", tone: "warn" as Tone, detail: c })),
        ...r.product.pros.slice(0, LIMITS.pros).map((p, i) => ({ id: `pro-${i}`, title: clip(p, 90), badge: "Pro", tone: "good" as Tone, detail: p })),
      ],
    });
  }

  const media = r.media?.items ?? [];
  if (media.length) {
    const avg = Math.round(media.reduce((s, m) => s + m.authenticity_score, 0) / media.length);
    topics.push({
      id: "media",
      title: "Images & video",
      badge: `Authenticity ${avg}`,
      tone: scoreTone(avg),
      icon: "\u{1F5BC}️",
      detail: `${media.length} item${media.length === 1 ? "" : "s"} checked for editing, AI generation, and original context.`,
      leaves: media.slice(0, LIMITS.media).map((m, i) => {
        const [b, t] = label(MEDIA, m.rating);
        const findings = m.findings.slice(0, 3).map((f) => `• ${f.observation}`);
        return { id: `media-${i}`, title: clip(m.label || m.ref, 80), badge: b, tone: t, detail: [m.provenance, ...findings].filter(Boolean).join("\n") };
      }),
    });
  }

  if (r.red_flags.length) {
    topics.push({
      id: "red",
      title: "Red flags",
      badge: `${r.red_flags.length} found`,
      tone: "bad",
      icon: "\u{1F6A9}",
      detail: "What raised concerns, most serious first.",
      leaves: [...r.red_flags]
        .sort((a, b) => rank(b.severity) - rank(a.severity))
        .slice(0, LIMITS.flags)
        .map((f, i) => {
          const [b, t] = label(SEVERITY, f.severity);
          return { id: `red-${i}`, title: clip(f.description, 110), badge: b, tone: t === "neutral" ? "caution" : t, detail: f.description };
        }),
    });
  }

  const green = r.green_flags ?? [];
  if (green.length) {
    topics.push({
      id: "green",
      title: "Green flags",
      badge: `${green.length} found`,
      tone: "good",
      icon: "✅",
      detail: "What was reassuring.",
      leaves: green.slice(0, LIMITS.flags).map((g, i) => ({ id: `green-${i}`, title: clip(g, 110), tone: "good" as Tone, detail: g })),
    });
  }

  if (sources.length) {
    topics.push({
      id: "sources",
      title: "Sources",
      badge: `${r.sources.length} cited`,
      tone: "neutral",
      icon: "\u{1F517}",
      detail: "Where the evidence came from.",
      leaves: sources.map((s, i) => ({
        id: `source-${i}`,
        title: clip(s.title || hostOf(s.url), 90),
        badge: hostOf(s.url),
        tone: s.seen === false ? "caution" : "neutral",
        detail: s.seen === false ? `${s.supports} (This link didn't come up in this check's research, so treat it with care.)` : s.supports,
        url: s.url,
      })),
    });
  }

  const related = (record.story?.members ?? []).filter((m) => m.id !== record.id).slice(0, LIMITS.related);
  if (related.length) {
    topics.push({
      id: "related",
      title: "Related checks",
      badge: `${related.length} more`,
      tone: "neutral",
      icon: "\u{1F9E9}",
      detail: record.story?.title ? `Other checks of the same story: ${record.story.title}` : "Other checks of the same story.",
      leaves: related.map((m) => ({
        id: `related-${m.id}`,
        title: clip(m.headline, 110),
        badge: scoreText(m.trust_score, m.rating),
        tone: scoreTone(m.trust_score, m.rating),
        detail: label(OVERALL, m.rating)[0],
        reportId: m.id,
      })),
    });
  }

  const [verdict] = label(OVERALL, r.verdict.rating);
  const content = [CONTENT_TYPES[r.content.type] ?? "Content", r.content.platform && `on ${r.content.platform}`].filter(Boolean).join(" ");
  return {
    root: {
      title: content,
      verdict,
      value: scoreText(r.verdict.trust_score, r.verdict.rating),
      tone: scoreTone(r.verdict.trust_score, r.verdict.rating),
      headline: r.verdict.headline,
      bullets: keyBullets(r),
    },
    topics,
  };
}
