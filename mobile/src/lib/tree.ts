/**
 * Turns a report into the evidence tree: what was audited at the top, then three branches, each
 * made of sections that hold the findings:
 *
 * - Insight: the verdict, what's going on, the claims, what to do, and related audits.
 * - Signals: red flags and green flags.
 * - Authenticity: images and video, the seller, the product, the websites, and the sources.
 *
 * Claims also list the sources that back them. Everything the report says is somewhere in the tree.
 */
import { CLAIM, CONTENT_TYPES, LIKELIHOOD, MEDIA, NEWS, OVERALL, PRODUCT, SEVERITY, VENDOR, hostOf, label, scoreText, scoreTone, timeAgo, type Tone } from "./labels";
import type { Colors } from "./theme";
import { titleOf } from "./title";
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

/** A section of a branch, e.g. "Red flags" in Signals. */
export interface TreeGroup {
  id: string;
  title: string;
  badge?: string;
  tone: Tone;
  /** An emoji shown on the section. */
  icon: string;
  detail: string;
  url?: string;
  leaves: TreeLeaf[];
  /** A small line at the end of the open section, e.g. "Quick check · 5 minutes ago". */
  note?: string;
  /** A warning at the end of the open section. */
  warning?: string;
}

export interface TreeTopic extends TreeGroup {
  /** Shown first when the branch is open, in larger type (the verdict's headline). */
  lead?: boolean;
  /** Highlight this branch (the step a running check is on). */
  glow?: boolean;
  /** The branch's sections, each of which opens on its own. */
  groups?: TreeGroup[];
}

export interface TreeRoot {
  /** What was audited, as its title, e.g. "Post: shark on a flooded I-95" (see title.ts). */
  subject: string;
  /** The kind of thing audited and where it was, e.g. "Social media post on Facebook". */
  title: string;
  verdict: string;
  /** The trust score ("–" when there was nothing to score). */
  value: string;
  tone: Tone;
  headline: string;
  /** Up to three key points. */
  bullets: string[];
  /** "High confidence" etc. */
  confidence: string;
  /** Why the score is what it is, and what would raise it. */
  why: string;
  wouldRaise: string;
  /** Quick or thorough, when, how long it took. */
  meta: string;
  disputed: boolean;
  /** A small picture of what was checked, when the server kept one. */
  thumbnail?: string;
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

/** The color of a branch or section: its verdict color, or a distinct color for information-only ones. */
export function branchColor(topic: Pick<TreeGroup, "id" | "tone">, c: Colors): string {
  if (topic.tone !== "neutral") return c.tone[topic.tone];
  if (topic.id === "sources" || topic.id === "websites") return c.hue.sky;
  if (topic.id === "related") return c.hue.violet;
  if (topic.id === "story") return c.hue.rose;
  if (topic.id === "next") return c.accent;
  return c.tone.neutral;
}

/**
 * Takes out any mention that the material is a screenshot or which device it came from ("iPhone
 * screenshot of …"): what matters is what it shows.
 */
export function withoutDevice(s: string): string {
  let t = s.trim().replace(/\s+/g, " ");
  const shot = String.raw`(?:screen\s?shot|screen\s?grab|screen\s?capture|screen\s?recording)s?`;
  const device = String.raw`(?:apple\s+)?(?:iphone|ipad|ios|android|phone|mobile|smartphone|cell\s?phone)`;
  const joiner = String.raw`(?:\s+(?:of|showing|from|with|taken\s+(?:of|on)))?\s*[:\-–—]?\s*`;
  t = t.replace(new RegExp(String.raw`\b(?:an?\s+|the\s+)?${device}\s+${shot}${joiner}`, "gi"), "");
  t = t.replace(new RegExp(String.raw`^(?:an?\s+|the\s+)?${shot}${joiner}`, "i"), "");
  t = t.replace(new RegExp(String.raw`\s*\(?\b(?:on|from|via)\s+(?:an?\s+)?${device}\)?\s*$`, "i"), "");
  t = t.replace(new RegExp(String.raw`\s*\(?\b${shot}\)?\s*$`, "i"), "");
  t = t.replace(/\(\s*\)|\[\s*\]/g, "").replace(/\s{2,}/g, " ");
  t = t.replace(/^(?:an?|the)\s+/i, "").replace(/^[\s:,\-–—]+|[\s:,\-–—]+$/g, "");
  return t ? `${t[0]!.toUpperCase()}${t.slice(1)}` : "";
}

/** A platform name, unless it's really the device or "screenshot". */
function cleanPlatform(p: string): string {
  return /screen\s?shot|iphone|ipad|\bios\b|android|\bphone\b/i.test(p) ? "" : p.trim();
}

/** Cuts at a word boundary, for titles. */
function clipWords(s: string, n: number): string {
  const t = s.trim().replace(/\s+/g, " ");
  if (t.length <= n) return t;
  const cut = t.slice(0, n - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > n * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.\-–—]+$/, "")}…`;
}

/**
 * What was audited, as its title: the kind of thing, then what it's about, never the site it was on
 * ("Post: shark on a flooded I-95"; see title.ts). From the report's own subject, or (for reports
 * made before it existed) the start of its description, or else the kind of content.
 */
export function subjectOf(content: Report["content"]): string {
  const own = withoutDevice(content.subject ?? "");
  if (own) return clipWords(titleOf(own, content), 70);
  let d = withoutDevice(content.description ?? "");
  d = d.replace(/^(?:this is\s+)?(?:an?|the)\s+(?:photo(?:graph)?|picture|image)\s+(?:of|showing)\s+/i, "");
  d = d.replace(/^(?:an?|the)\s+/i, "");
  // The first clause is usually enough: "Facebook post showing a flooded highway, captioned …".
  const comma = d.indexOf(", ");
  if (comma >= 20) d = d.slice(0, comma);
  d = d.replace(/[.\s]+$/, "");
  if (d) return clipWords(titleOf(`${d[0]!.toUpperCase()}${d.slice(1)}`, content), 70);
  return CONTENT_TYPES[content.type] ?? "Content";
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

type TreeRecord = Pick<AnalysisRecord, "id" | "report"> & Partial<Pick<AnalysisRecord, "story" | "input" | "created_at" | "duration_ms" | "demo" | "disputed" | "domains">>;

export function buildTree(record: TreeRecord, now = Date.now()): Tree {
  const r = record.report;
  // Every section of the check, gathered into three branches at the end.
  const topics: TreeGroup[] = [];
  const sources = r.sources.slice(0, LIMITS.sources);

  const about = [CONTENT_TYPES[r.content.type], cleanPlatform(r.content.platform), r.content.author && `by ${r.content.author}`, r.content.published].filter(Boolean).join(" · ");
  const story = [r.summary, r.background?.simple].filter(Boolean).join("\n\n");
  if (story || r.background?.sections.length) {
    topics.push({
      id: "story",
      title: "What's going on",
      badge: about ? clip(about, 60) : undefined,
      tone: "neutral",
      icon: "\u{1F4A1}",
      detail: story,
      leaves: (r.background?.sections ?? []).map((sec, i) => ({ id: `story-${i}`, title: clip(sec.title, 90), tone: "neutral" as Tone, detail: sec.body })),
    });
  }

  if (r.news) {
    const [badge] = label(NEWS, r.news.rating);
    topics.push({
      id: "news",
      title: "Claims",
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
      detail: `${media.length} item${media.length === 1 ? "" : "s"} audited for editing, AI generation, and original context.`,
      leaves: media.slice(0, LIMITS.media).map((m, i) => {
        const [b, t] = label(MEDIA, m.rating);
        const findings = m.findings.slice(0, 4).map((f) => `• ${f.observation}`);
        const odds = `AI-generated: ${LIKELIHOOD[m.ai_generated_likelihood] ?? m.ai_generated_likelihood}. Edited: ${LIKELIHOOD[m.manipulation_likelihood] ?? m.manipulation_likelihood}.`;
        return { id: `media-${i}`, title: clip(m.label || m.ref, 80), badge: b, tone: t, detail: [odds, m.provenance, ...findings].filter(Boolean).join("\n") };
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

  if (r.recommendations.length || r.limitations.length) {
    topics.push({
      id: "next",
      title: "What to do",
      badge: r.recommendations.length ? `${r.recommendations.length} step${r.recommendations.length === 1 ? "" : "s"}` : undefined,
      tone: "neutral",
      icon: "\u{1F9ED}",
      detail: "",
      leaves: [
        ...r.recommendations.map((x, i) => ({ id: `next-${i}`, title: clip(x, 110), badge: `${i + 1}`, tone: "neutral" as Tone, detail: x })),
        ...r.limitations.map((x, i) => ({ id: `limit-${i}`, title: clip(x, 110), badge: "Couldn't verify", tone: "caution" as Tone, detail: x })),
      ],
    });
  }

  const sites = (record.domains ?? []).filter((d) => d.domain);
  if (sites.length) {
    topics.push({
      id: "websites",
      title: sites.length === 1 ? "Website" : "Websites",
      badge: `${sites.length} audited`,
      tone: "neutral",
      icon: "\u{1F310}",
      detail: "How long each website has existed. Brand-new sites selling things are a common scam sign.",
      leaves: sites.map((d, i) => websiteLeaf(d, i)),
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
        detail: s.seen === false ? `${s.supports} (This link didn't come up in this audit's research, so treat it with care.)` : s.supports,
        url: s.url,
      })),
    });
  }

  const related = (record.story?.members ?? []).filter((m) => m.id !== record.id).slice(0, LIMITS.related);
  if (related.length) {
    topics.push({
      id: "related",
      title: "Related audits",
      badge: `${related.length} more`,
      tone: "neutral",
      icon: "\u{1F9E9}",
      detail: record.story?.title ? `Other audits of the same story: ${record.story.title}` : "Other audits of the same story.",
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
  const meta = [
    record.input?.mode === "quick" ? "Quick audit" : record.input?.mode === "thorough" ? "Thorough audit" : "",
    record.created_at ? timeAgo(record.created_at, now) : "",
    record.duration_ms ? `took ${Math.round(record.duration_ms / 1000)}s` : "",
    record.demo ? "sample data" : "",
  ].filter(Boolean);
  const conf = r.verdict.confidence;
  const platform = cleanPlatform(r.content.platform);
  const content = [CONTENT_TYPES[r.content.type] ?? "Content", platform && `on ${platform}`].filter(Boolean).join(" ");
  const root: TreeRoot = {
    subject: subjectOf(r.content),
    title: content,
    verdict,
    value: scoreText(r.verdict.trust_score, r.verdict.rating),
    tone: scoreTone(r.verdict.trust_score, r.verdict.rating),
    headline: r.verdict.headline,
    bullets: keyBullets(r),
    confidence: conf ? `${conf[0]!.toUpperCase()}${conf.slice(1)} confidence` : "",
    why: r.verdict.score_reason ?? "",
    wouldRaise: r.verdict.rating === "nothing_to_check" ? "" : (r.verdict.would_raise ?? ""),
    meta: meta.join(" · "),
    disputed: Boolean(record.disputed),
    thumbnail: record.input?.thumbnails.find((t) => t.dataUrl)?.dataUrl ?? undefined,
  };
  return { root, topics: branches(root, topics) };
}

/** How long a website has existed, from its registration record. */
function websiteLeaf(d: NonNullable<TreeRecord["domains"]>[number], i: number): TreeLeaf {
  const url = `https://${d.domain}`;
  if (d.error) return { id: `site-${i}`, title: d.domain, badge: "No registration data", tone: "neutral", detail: `Registration data for ${d.domain} wasn't available.`, url };
  if (d.ageDays === null) return { id: `site-${i}`, title: d.domain, badge: "Date not published", tone: "neutral", detail: `${d.domain} doesn't publish when it was registered.`, url };
  const age = d.ageDays < 60 ? `${d.ageDays} days old` : d.ageDays < 730 ? `${Math.round(d.ageDays / 30.4)} months old` : `${Math.floor(d.ageDays / 365.25)} years old`;
  const tone: Tone = d.ageDays < 180 ? "warn" : d.ageDays < 365 ? "caution" : "good";
  const detail = `${d.domain} was registered ${d.registered ?? ""}${d.registrar ? ` with ${d.registrar}` : ""}.`.replace(" .", ".");
  return { id: `site-${i}`, title: d.domain, badge: age, tone, detail, url };
}

/** The verdict as a section of Insight: the key points, what would raise the score, and how it was audited. */
function verdictGroup(root: TreeRoot): TreeGroup {
  const leaves: TreeLeaf[] = root.bullets.map((b, i) => ({
    id: `verdict-${i}`,
    title: b,
    tone: b.startsWith("Concern: ") ? "bad" : b.startsWith("Reassuring: ") ? "good" : root.tone,
    detail: b,
  }));
  if (root.wouldRaise) leaves.push({ id: "verdict-raise", title: root.wouldRaise, badge: "Would raise the score", tone: "good", detail: root.wouldRaise });
  return {
    id: "verdict",
    title: "Verdict",
    badge: [root.verdict, root.value !== "–" ? root.value : ""].filter(Boolean).join(" · "),
    tone: root.tone,
    icon: "⚖️",
    detail: "",
    leaves,
    note: [root.title, root.meta].filter(Boolean).join(" · ") || undefined,
    warning: root.disputed ? "You flagged this result as possibly wrong." : undefined,
  };
}

const SEVERE = new Set(["Critical", "High"]);

/** Gathers the sections into the three branches: Insight, Signals, Authenticity. */
function branches(root: TreeRoot, parts: TreeGroup[]): TreeTopic[] {
  const part = (id: string) => parts.find((p) => p.id === id);
  const some = (...ids: string[]) => ids.map(part).filter((p): p is TreeGroup => Boolean(p));
  const out: TreeTopic[] = [
    {
      id: "insight",
      title: "Insight",
      badge: [root.verdict, root.confidence].filter(Boolean).join(" · "),
      tone: root.tone,
      icon: "⚖️",
      detail: root.headline,
      lead: true,
      leaves: [],
      groups: [verdictGroup(root), ...some("story", "news", "next", "related")],
    },
  ];

  const red = part("red");
  const green = part("green");
  if (red || green) {
    const severe = red?.leaves.some((l) => SEVERE.has(l.badge ?? "")) ?? false;
    out.push({
      id: "signals",
      title: "Signals",
      badge: [red && `${red.leaves.length} red`, green && `${green.leaves.length} green`].filter(Boolean).join(" · "),
      tone: red ? (severe ? "bad" : "caution") : "good",
      icon: "\u{1F6A6}",
      detail: "",
      leaves: [],
      groups: some("red", "green"),
    });
  }

  const checks = some("media", "seller", "product", "websites", "sources");
  if (checks.length) {
    // The lowest score leads the badge, so the card shows the weakest part.
    const scores = [
      { id: "media", label: "Images" },
      { id: "seller", label: "Seller" },
      { id: "product", label: "Product" },
    ]
      .map((x) => ({ ...x, score: scoreIn(part(x.id)) }))
      .filter((x): x is { id: string; label: string; score: number } => x.score !== null)
      .sort((a, b) => a.score - b.score);
    const sources = part("sources");
    out.push({
      id: "authenticity",
      title: "Authenticity",
      badge: scores.length ? scores.map((x) => `${x.label} ${x.score}`).join(" · ") : sources?.badge,
      tone: scores.length ? scoreTone(scores[0]!.score) : "neutral",
      icon: "\u{1F50D}",
      detail: "",
      leaves: [],
      groups: checks,
    });
  }
  return out;
}

/** The score in a section's badge ("Authenticity 6", "Likely scam · 12"). */
function scoreIn(g: TreeGroup | undefined): number | null {
  const m = g?.badge ? /(\d+)\s*$/.exec(g.badge) : null;
  return m ? Number(m[1]) : null;
}
