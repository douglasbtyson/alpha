/**
 * Turns a report into the evidence tree: what was audited at the top, then three branches, each
 * made of sections that hold the findings:
 *
 * - Insight: the verdict, the claims, and related audits.
 * - Signals: red flags and green flags. Its card shows the most significant ones in a few words.
 * - Authenticity: images and video, the seller, the product, the websites, and the sources. Its
 *   card shows every score that applies (Images, Vendor, Product, and Site for little-known sites).
 *
 * Claims also list the sources that back them.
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

/** What a branch's card shows before it is opened, under its name. */
export interface TreeSummary {
  /** "scores": short label and number pairs that sit side by side; "lines": one short line each. */
  kind: "scores" | "lines";
  /** A line in the branch's color above the items: the verdict and its score on Insight ("Mixed · 55"). */
  head?: string;
  items: { label: string; value?: string; tone: Tone }[];
}

export interface TreeTopic extends TreeGroup {
  /** Shown first when the branch is open, in larger type (the verdict's headline). */
  lead?: boolean;
  /** Highlight this branch (the step a running check is on). */
  glow?: boolean;
  /** The branch's sections, each of which opens on its own. */
  groups?: TreeGroup[];
  /** Shown on the card instead of the badge. */
  summary?: TreeSummary;
  /** Another audit this branch stands for (a parent's audits): tapping its screen in the list opens it. */
  reportId?: string;
  /** On a parent's list, gray words before the badge: when the audit ran, or why it's alike. */
  meta?: string;
}

export interface TreeRoot {
  /** What was audited, as its title, e.g. "Post: shark on a flooded I-95" (see title.ts). */
  subject: string;
  verdict: string;
  /** The trust score ("–" when there was nothing to score). */
  value: string;
  tone: Tone;
  headline: string;
  /** Up to three key points, each on one line. */
  bullets: TreeLeaf[];
  /** The one or two main reasons in a few words, under the verdict on the Insight card. */
  points: string[];
  /** "High confidence" etc. */
  confidence: string;
  /** Why the score is what it is. */
  why: string;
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

/**
 * How much shows. Every finding is a bullet that fits on one line of a phone (about 38 characters),
 * two only when it must (`bullet`); a cut one shows in full when tapped. `line` is for names, such
 * as a source's title.
 */
const LIMITS = { claims: 6, media: 4, flags: 6, sources: 10, pros: 3, related: 6, bullet: 80, line: 46, cardFlags: 3, cardFlag: 26, points: 2 };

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

/** Cuts at a word boundary, for titles and bullets. */
export function clipWords(s: string, n: number): string {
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

/**
 * A finding as a bullet: one line, two at most (cut at a word, with the rest when tapped). `more` is
 * what tapping it shows besides the full text.
 */
function bullet(id: string, text: string, tone: Tone, more = "", badge?: string, n = LIMITS.bullet): TreeLeaf {
  const full = text.trim().replace(/\s+/g, " ");
  const title = clipWords(full, n);
  const detail = [title === full ? "" : full, more].filter(Boolean).join("\n");
  return { id, title, badge, tone, detail: detail || title };
}

/**
 * The few points worth reading before anything else, one line each: why the score, the top worry,
 * the top reassurance.
 */
export function keyBullets(r: Report): TreeLeaf[] {
  const out: TreeLeaf[] = [];
  const why = r.verdict.score_reason || firstSentence(r.summary || "");
  if (why) out.push(bullet("verdict-why", why, scoreTone(r.verdict.trust_score, r.verdict.rating)));
  const worst = [...r.red_flags].sort((a, b) => rank(b.severity) - rank(a.severity))[0];
  if (worst) out.push({ ...bullet("verdict-concern", worst.short?.trim() || succinct(worst.description, LIMITS.line), "bad", "", "Concern"), detail: worst.description });
  const good = r.green_flags?.[0];
  if (good) out.push(bullet("verdict-good", good, "good", "", "Reassuring", LIMITS.line));
  return out.slice(0, 3);
}

/**
 * The one or two main reasons for the verdict in a few words, for the Insight card under the
 * verdict: the report's own points, or (for older reports) the verdict's headline and worst flag.
 */
export function verdictPoints(r: Report): string[] {
  const own = (r.verdict.points ?? []).map((p) => clipWords(p, LIMITS.cardFlag)).filter(Boolean);
  if (own.length) return own.slice(0, LIMITS.points);
  const out: string[] = [];
  const after = /^[^:]{2,40}:\s*(.+)$/.exec(r.verdict.headline ?? "");
  if (after) out.push(succinct(after[1]!));
  const worst = [...r.red_flags].sort((a, b) => rank(b.severity) - rank(a.severity))[0];
  if (worst) out.push(clipWords(worst.short?.trim() || succinct(worst.description), LIMITS.cardFlag));
  else if (r.green_flags?.[0]) out.push(succinct(r.green_flags[0]));
  if (!out.length && r.verdict.score_reason) out.push(succinct(r.verdict.score_reason));
  const seen = new Set<string>();
  return out.filter((p) => p && !seen.has(p.toLowerCase()) && seen.add(p.toLowerCase())).slice(0, LIMITS.points);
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
        return { ...bullet(`claim-${i}`, c.claim, t, c.explanation, b), links: links.length ? links : undefined };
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
        ...v.red_flags.slice(0, LIMITS.pros).map((f, i) => bullet(`seller-con-${i}`, f, "warn", "", "Concern")),
        ...v.green_flags.slice(0, LIMITS.pros).map((g, i) => bullet(`seller-pro-${i}`, g, "good", "", "Good sign")),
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
        ...r.product.cons.slice(0, LIMITS.pros).map((c, i) => bullet(`con-${i}`, c, "warn", "", "Con")),
        ...r.product.pros.slice(0, LIMITS.pros).map((p, i) => bullet(`pro-${i}`, p, "good", "", "Pro")),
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
        return bullet(`media-${i}`, m.label || m.ref, t, [odds, m.provenance, ...findings].filter(Boolean).join("\n"), b, LIMITS.line);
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
          // On one line: the flag's short label when it has one; the whole flag when tapped.
          const short = f.short?.trim();
          const leaf = bullet(`red-${i}`, short || f.description, t === "neutral" ? "caution" : t, "", b);
          return short && short !== f.description ? { ...leaf, detail: f.description } : leaf;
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
      leaves: green.slice(0, LIMITS.flags).map((g, i) => bullet(`green-${i}`, g, "good")),
    });
  }

  // The main website's own assessment (newer reports), then how old each website is.
  const site = siteOf(r);
  const sites = (record.domains ?? []).filter((d) => d.domain);
  const siteAge = site ? sites.find((d) => bareDomain(d.domain) === site.domain) : undefined;
  const ages = sites.filter((d) => d !== siteAge);
  if (site || ages.length) {
    const count = (site ? 1 : 0) + ages.length;
    const leaves = ages.map((d, i) => websiteLeaf(d, i));
    if (site) leaves.unshift(siteLeaf(site, siteAge));
    topics.push({
      id: "websites",
      title: count === 1 ? "Website" : "Websites",
      badge: site && !site.well_known ? `Site ${site.score}` : `${count} audited`,
      tone: site && !site.well_known ? scoreTone(site.score) : "neutral",
      icon: "\u{1F310}",
      detail: site ? "Who runs the website and how long it has existed. Brand-new sites selling things are a common scam sign." : "How long each website has existed. Brand-new sites selling things are a common scam sign.",
      leaves,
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
        ...bullet(
          `source-${i}`,
          s.title || hostOf(s.url),
          s.seen === false ? "caution" : "neutral",
          s.seen === false ? `${s.supports} (This link didn't come up in this audit's research, so treat it with care.)` : s.supports,
          hostOf(s.url),
          LIMITS.line,
        ),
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
        ...bullet(`related-${m.id}`, m.headline, scoreTone(m.trust_score, m.rating), label(OVERALL, m.rating)[0], scoreText(m.trust_score, m.rating)),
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
  const root: TreeRoot = {
    subject: subjectOf(r.content),
    verdict,
    value: scoreText(r.verdict.trust_score, r.verdict.rating),
    tone: scoreTone(r.verdict.trust_score, r.verdict.rating),
    headline: r.verdict.headline,
    bullets: keyBullets(r),
    points: verdictPoints(r),
    confidence: conf ? `${conf[0]!.toUpperCase()}${conf.slice(1)} confidence` : "",
    why: r.verdict.score_reason ?? "",
    meta: meta.join(" · "),
    disputed: Boolean(record.disputed),
    thumbnail: record.input?.thumbnails.find((t) => t.dataUrl)?.dataUrl ?? undefined,
  };
  return { root, topics: branches(root, topics, r) };
}

type Site = NonNullable<Report["site"]>;

/** "https://www.Shop.example/sale" → "shop.example". */
function bareDomain(d: string): string {
  return d.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

/** The report's main website, when it names one. */
function siteOf(r: Report): Site | null {
  const domain = bareDomain(r.site?.domain ?? "");
  return r.site && domain ? { ...r.site, domain } : null;
}

/** The main website: its score (unless it's a well-known site) and why, with its age when known. */
function siteLeaf(site: Site, age: NonNullable<TreeRecord["domains"]>[number] | undefined): TreeLeaf {
  const aged = age ? websiteLeaf(age, 0) : null;
  return {
    id: "site-main",
    title: site.domain,
    badge: site.well_known ? "Well-known site" : `Site ${site.score}`,
    tone: site.well_known ? "good" : scoreTone(site.score),
    detail: [site.summary, aged && aged.badge && !aged.detail.startsWith("Registration data") ? `${aged.badge}: ${aged.detail}` : ""].filter(Boolean).join(" "),
    url: `https://${site.domain}`,
  };
}

/**
 * A flag in a few words, for a small card: "The image is a known composite that has been debunked
 * repeatedly." → "Image is a known composite". Prefers the report's own short label.
 */
export function succinct(text: string, max = LIMITS.cardFlag): string {
  let t = text.trim().replace(/\s+/g, " ").replace(/[.!]+$/, "");
  t = t.replace(/^(?:the|a|an)\s+/i, "");
  const cut = t.search(/[,;:(]|\s[–—-]\s|\s(?:that|which|because|while|so|but|who|since|as)\s/i);
  if (cut >= 8) t = t.slice(0, cut);
  t = t.trim();
  return t ? clipWords(`${t[0]!.toUpperCase()}${t.slice(1)}`, max) : "";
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

/** The verdict and its score, e.g. "Mixed · 55" ("Nothing to verify" has no score). */
const verdictText = (root: TreeRoot) => [root.verdict, root.value !== "–" ? root.value : ""].filter(Boolean).join(" · ");

/** The verdict as a section of Insight: the key points, then how sure and how it was audited. */
function verdictGroup(root: TreeRoot): TreeGroup {
  return {
    id: "verdict",
    title: "Verdict",
    badge: verdictText(root),
    tone: root.tone,
    icon: "⚖️",
    detail: "",
    leaves: root.bullets,
    note: [root.confidence, root.meta].filter(Boolean).join(" · ") || undefined,
    warning: root.disputed ? "You flagged this result as possibly wrong." : undefined,
  };
}

const SEVERE = new Set(["Critical", "High"]);

/** The most significant flags in a few words each: the worst red flags first, then the best green ones. */
function flagLines(r: Report): TreeSummary["items"] {
  const red = [...r.red_flags].sort((a, b) => rank(b.severity) - rank(a.severity));
  const green = r.green_flags ?? [];
  const reds = red.slice(0, green.length ? LIMITS.cardFlags - 1 : LIMITS.cardFlags);
  const items: TreeSummary["items"] = reds.map((f) => {
    const [, t] = label(SEVERITY, f.severity);
    return { label: clipWords(f.short?.trim() || succinct(f.description), LIMITS.cardFlag), tone: t === "neutral" ? "caution" : t };
  });
  for (const g of green.slice(0, LIMITS.cardFlags - items.length)) items.push({ label: succinct(g), tone: "good" });
  return items.filter((x) => x.label);
}

/** Gathers the sections into the three branches, in the order they show on the audit's screen: Insight, Authenticity, Signals. */
function branches(root: TreeRoot, parts: TreeGroup[], r: Report): TreeTopic[] {
  const part = (id: string) => parts.find((p) => p.id === id);
  const some = (...ids: string[]) => ids.map(part).filter((p): p is TreeGroup => Boolean(p));
  const out: TreeTopic[] = [
    {
      id: "insight",
      title: "Insight",
      badge: verdictText(root),
      tone: root.tone,
      icon: "⚖️",
      detail: root.headline,
      lead: true,
      leaves: [],
      groups: [verdictGroup(root), ...some("news", "related")],
      // On the card: the verdict and its score, with the one or two main reasons under it.
      summary: { kind: "lines", head: verdictText(root), items: root.points.map((p) => ({ label: p, tone: root.tone })) },
    },
  ];

  const checks = some("media", "seller", "product", "websites", "sources");
  if (checks.length) {
    // Every score that applies, on the card: a website's only when it's a little-known site.
    const site = siteOf(r);
    const scores = [
      { label: "Images", score: scoreIn(part("media")) },
      { label: "Vendor", score: scoreIn(part("seller")) },
      { label: "Product", score: scoreIn(part("product")) },
      { label: "Site", score: site && !site.well_known ? site.score : null },
    ].filter((x): x is { label: string; score: number } => x.score !== null);
    const lowest = scores.length ? Math.min(...scores.map((x) => x.score)) : null;
    const sources = part("sources");
    out.push({
      id: "authenticity",
      title: "Authenticity",
      badge: scores.length ? scores.map((x) => `${x.label} ${x.score}`).join(" · ") : sources?.badge,
      tone: lowest !== null ? scoreTone(lowest) : "neutral",
      icon: "\u{1F50D}",
      detail: "",
      leaves: [],
      groups: checks,
      summary: scores.length ? { kind: "scores", items: scores.map((x) => ({ label: x.label, value: String(x.score), tone: scoreTone(x.score) })) } : undefined,
    });
  }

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
      summary: { kind: "lines", items: flagLines(r) },
    });
  }
  return out;
}

/** The score in a section's badge ("Authenticity 6", "Likely scam · 12"). */
function scoreIn(g: TreeGroup | undefined): number | null {
  const m = g?.badge ? /(\d+)\s*$/.exec(g.badge) : null;
  return m ? Number(m[1]) : null;
}
