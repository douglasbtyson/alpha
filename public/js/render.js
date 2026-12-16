import { externalLink, h, hostOf, safeHref } from "./dom.js";

const OVERALL = {
  trustworthy: ["Trustworthy", "good"],
  mostly_trustworthy: ["Mostly trustworthy", "ok"],
  mixed: ["Mixed", "caution"],
  questionable: ["Questionable", "warn"],
  untrustworthy: ["Untrustworthy", "bad"],
  unverifiable: ["Unverifiable", "neutral"],
  nothing_to_check: ["Nothing to verify", "neutral"],
};

/**
 * The trust score as people see it (the owner asked in December 2026 for scores weighted upward, so
 * that 50 reads as 75): below 50 it's half again (30 → 45), above 50 it's halfway to 100 (70 → 85).
 * The same curve as `shownScore` on the server and in the app; colors follow Claude's own score.
 */
export function shownScore(score) {
  const s = Math.max(0, Math.min(100, Number.isFinite(score) ? score : 0));
  return Math.round(s <= 50 ? s * 1.5 : 75 + (s - 50) / 2);
}

/** The score as shown; "Nothing to verify" verdicts have no meaningful number, so they show a dash. */
export function scoreText(score, rating) {
  return rating === "nothing_to_check" ? "\u2013" : String(shownScore(score));
}

export function scoreAria(score, rating) {
  return rating === "nothing_to_check" ? "Nothing to verify" : `Trust score ${shownScore(score)}`;
}

const NEWS = {
  verified: ["Verified", "good"],
  likely_true: ["Likely true", "ok"],
  mixed: ["Mixed", "caution"],
  unverified: ["Unverified", "neutral"],
  misleading: ["Misleading", "warn"],
  likely_false: ["Likely false", "bad"],
  false: ["False", "bad"],
  satire: ["Satire", "neutral"],
  opinion: ["Opinion", "neutral"],
};

const CLAIM = {
  supported: ["Supported", "good"],
  partly_supported: ["Partly supported", "caution"],
  unsupported: ["Unsupported", "warn"],
  contradicted: ["Contradicted", "bad"],
  unverifiable: ["Unverifiable", "neutral"],
  opinion: ["Opinion", "neutral"],
};

const VENDOR = {
  reputable: ["Reputable", "good"],
  established: ["Established", "ok"],
  mixed: ["Mixed reputation", "caution"],
  caution: ["Use caution", "warn"],
  high_risk: ["High risk", "bad"],
  likely_scam: ["Likely scam", "bad"],
  unknown: ["Unknown", "neutral"],
};

const PRODUCT = {
  excellent: ["Excellent", "good"],
  good: ["Good", "ok"],
  mixed: ["Mixed", "caution"],
  poor: ["Poor", "bad"],
  unknown: ["Not enough info", "neutral"],
};

const MEDIA = {
  likely_authentic: ["Likely authentic", "good"],
  edited: ["Edited", "caution"],
  manipulated: ["Manipulated", "bad"],
  ai_generated: ["AI-generated", "bad"],
  out_of_context: ["Out of context", "warn"],
  fabricated_screenshot: ["Fabricated screenshot", "bad"],
  inconclusive: ["Inconclusive", "neutral"],
};

const SEVERITY = {
  critical: ["Critical", "bad"],
  high: ["High", "warn"],
  medium: ["Medium", "caution"],
  low: ["Low", "neutral"],
};

const CONTENT_TYPES = {
  social_post: "Social media post",
  news_article: "News article",
  advertisement: "Advertisement",
  marketplace_listing: "Marketplace listing",
  online_store: "Online store",
  web_page: "Web page",
  image: "Image",
  video: "Video",
  message: "Message",
  other: "Other",
};

const LIKELIHOOD_STEPS = { very_low: 1, low: 2, moderate: 3, high: 4, very_high: 5, unknown: 0 };
const LIKELIHOOD_LABEL = {
  very_low: "Very low",
  low: "Low",
  moderate: "Moderate",
  high: "High",
  very_high: "Very high",
  unknown: "Unknown",
};

export function scoreTone(score, rating) {
  if (rating === "unverifiable" || rating === "nothing_to_check") return "neutral";
  if (score >= 85) return "good";
  if (score >= 70) return "ok";
  if (score >= 50) return "caution";
  if (score >= 30) return "warn";
  return "bad";
}

/**
 * The trust score's color by the score as shown (the owner asked for these in December 2026): 0–50
 * red, 51–70 orange, 71–85 yellow, 86–100 green, each shading from its deeper to its brighter shade
 * across its band (--score-*-lo and -hi in styles.css). Gray when there's nothing to verify or it
 * couldn't be verified. The same as `scoreColor` in mobile/src/lib/scoreColor.ts.
 */
const SCORE_BANDS = [
  [50, "red"],
  [70, "orange"],
  [85, "yellow"],
  [100, "green"],
];
export function scoreColor(score, rating) {
  if (rating === "unverifiable" || rating === "nothing_to_check") return "var(--neutral)";
  const s = shownScore(score);
  let from = 0;
  for (const [to, name] of SCORE_BANDS) {
    if (s <= to) {
      const at = Math.round(((s - from) / (to - from)) * 100);
      return `color-mix(in srgb, var(--score-${name}-hi) ${at}%, var(--score-${name}-lo))`;
    }
    from = to + 1;
  }
  return "var(--score-green-hi)";
}

/** A soft wash of the score's color, for behind it. */
function scoreSoft(score, rating) {
  if (rating === "unverifiable" || rating === "nothing_to_check") return "var(--neutral-soft)";
  return `color-mix(in srgb, ${scoreColor(score, rating)} 14%, var(--surface))`;
}

const TONE_VAR = {
  good: "var(--good)",
  ok: "var(--ok)",
  caution: "var(--caution)",
  warn: "var(--warn)",
  bad: "var(--bad)",
  neutral: "var(--neutral)",
};

function badge(map, key, extra = "") {
  const [label, tone] = map[key] ?? [key, "neutral"];
  return h("span", { class: `badge tone-${tone} ${extra}`.trim() }, label);
}

/** The overall trust score as a horizontal bar (or a neutral line when there is nothing to verify). */
function trustMeter(score, rating) {
  if (rating === "nothing_to_check") {
    return h(
      "div",
      { class: "trust-meter trust-none", role: "img", "aria-label": "Nothing to verify" },
      h("span", { class: "trust-check", "aria-hidden": "true" }, "\u2713"),
      h("span", {}, "Nothing to verify"),
    );
  }
  const color = scoreColor(score, rating);
  const fill = h("span", { class: "trust-fill", style: { width: "0%", background: color } });
  const shown = shownScore(score);
  requestAnimationFrame(() => requestAnimationFrame(() => (fill.style.width = `${shown}%`)));
  return h(
    "div",
    { class: "trust-meter", role: "img", "aria-label": `Trust score ${shown} out of 100` },
    h(
      "div",
      { class: "trust-top" },
      h("span", { class: "trust-label" }, "Trust score"),
      h("span", { class: "trust-value", style: { color } }, h("strong", {}, shown), h("span", { class: "trust-out-of" }, "/100")),
    ),
    h("div", { class: "trust-track" }, fill),
    h("div", { class: "trust-scale", "aria-hidden": "true" }, h("span", {}, "Untrustworthy"), h("span", {}, "Trustworthy")),
  );
}

/**
 * Red and green flags from the whole review, side by side, in the Full Review.
 * Reports made before overall green flags existed fall back to the seller's.
 */
function renderFlags(rep) {
  const red = rep.red_flags.length ? rep.red_flags : (rep.vendor?.red_flags ?? []).map((d) => ({ severity: "medium", description: d }));
  const green = rep.green_flags ?? rep.vendor?.green_flags ?? [];
  if (!red.length && !green.length) return null;
  const urgent = (s) => s === "critical" || s === "high";
  const title = [
    "Red & green flags",
    h("span", { class: "badge tone-bad" }, `${red.length} red`),
    h("span", { class: "badge tone-good" }, `${green.length} green`),
  ];
  return section("flags", title, h(
    "div",
    { class: "two-col" },
    h(
      "div",
      { class: "flag-col bad" },
      h("h3", {}, "Red flags"),
      red.length
        ? h(
            "ul",
            { class: "list" },
            red.map((f) => h("li", {}, urgent(f.severity) ? h("span", { class: "sev" }, SEVERITY[f.severity][0]) : null, f.description)),
          )
        : h("p", { class: "muted" }, "None found"),
    ),
    h("div", { class: "flag-col good" }, h("h3", {}, "Green flags"), green.length ? list(green) : h("p", { class: "muted" }, "None found")),
  ));
}

/* ---------- The briefing: what the review opens with, under its one score ---------- */

const REVIEW_WORDS = {
  customer_reviews: { positive: "Positive", mixed: "Mixed", negative: "Negative", none: "" },
  coverage: { positive: "Backed up", mixed: "Disputed", negative: "Debunked", none: "" },
};
const REVIEW_TONES = { positive: "good", mixed: "caution", negative: "bad", none: "neutral" };
/** What an older report's red flag is about, as a key issue's label. */
const FLAG_ABOUT = { news: "Claims", vendor: "Seller", media: "Image", general: "" };
const SEVERITY_RANK = { critical: 4, high: 3, medium: 2, low: 1 };
const MAX_ISSUES = 3;

/** A site's short name, for the small link after a finding: "https://www.scamraven.com/x" → "scamraven". */
export function siteName(url) {
  const parts = hostOf(url).toLowerCase().split(".").filter(Boolean);
  const n = parts.length;
  if (n < 2) return parts[0] ?? "";
  // "bbc.co.uk", "abc.net.au": the name comes before the two-part ending.
  const twoPart = n >= 3 && parts[n - 1].length === 2 && /^(?:co|com|net|org|gov|ac|edu)$/.test(parts[n - 2]);
  return parts[twoPart ? n - 3 : n - 2];
}

function linkOf(url) {
  const u = (url ?? "").trim();
  if (!/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(u)) return null;
  const name = siteName(u);
  return name ? { name, url: u } : null;
}

/** Shown scores below this get a warning by a product review's link (as in the app): anything but green. */
const PRODUCT_WARN_BELOW = 86;
/** Social sites, whose home page says nothing about the product. */
const SOCIAL = ["facebook.com", "fb.com", "instagram.com", "tiktok.com", "x.com", "twitter.com", "youtube.com", "reddit.com", "pinterest.com", "threads.net", "threads.com", "snapchat.com", "linkedin.com"];

/** The warning by a product review's link, by the score as shown: "" at 86 and over (as in the app). */
export function productWarning(score, rating) {
  if (rating === "nothing_to_check") return "";
  const shown = shownScore(score);
  if (shown >= PRODUCT_WARN_BELOW) return "";
  if (shown <= 50) return `Scored ${shown}: troonooz advises against buying here.`;
  if (shown <= 70) return `Scored ${shown}: be careful buying here.`;
  return `Scored ${shown}: check the details before you buy.`;
}

/** A store's site ("acme.com" or its address) as a link to open, or "" for none or a social site. */
function storeUrl(site) {
  const s = (site ?? "").trim();
  if (!s || /\s/.test(s)) return "";
  const url = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  const host = hostOf(url).toLowerCase();
  const social = SOCIAL.some((x) => host === x || host.endsWith(`.${x}`));
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) && !social ? url : "";
}

/**
 * A product review's link to the product's page, as in the app: the page the report found it sold
 * on, or else the seller's or store's website, with a warning when it scored below 86.
 */
export function productLinkOf(rep) {
  const selling = Boolean(rep.vendor || rep.product) || SELLING.has(rep.content?.type);
  if (rep.verdict.rating === "nothing_to_check" || !selling) return null;
  const page = /^https?:\/\/\S+$/i.test((rep.product_page ?? "").trim()) ? rep.product_page.trim() : "";
  const url = page || storeUrl(rep.vendor?.website) || storeUrl(rep.site?.domain);
  if (!url || !safeHref(url)) return null;
  return { label: page ? "Product page" : "Store website", url, host: hostOf(url), warning: productWarning(rep.verdict.trust_score, rep.verdict.rating), color: scoreColor(rep.verdict.trust_score, rep.verdict.rating) };
}

/** The most links at the bottom of a briefing (as in the app). */
const MAX_TOP = 3;
/** Two addresses for the same page: without the scheme, "www.", anything after "#", or a slash at the end. */
const pageKey = (url) =>
  String(url ?? "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, "")
    .replace(/#.*$/, "")
    .replace(/\/+$/, "");

/**
 * The links at the bottom of the briefing, as in the app: Top Sources on a post review (up to 3
 * sources that give the best account of the story, only pages the research surfaced), Top
 * Alternatives on a product review (up to 3 vendors with a trustworthy history, each linked to its
 * site, or to a web search for it when its page didn't come up in the research).
 */
export function topOf(rep) {
  if (rep.verdict.rating === "nothing_to_check") return null;
  const selling = Boolean(rep.vendor || rep.product) || SELLING.has(rep.content?.type);
  if (selling) {
    const items = [];
    for (const a of rep.alternatives ?? []) {
      const name = (a.name ?? "").trim();
      if (!name || items.some((x) => x.name.toLowerCase() === name.toLowerCase())) continue;
      const link = linkOf(a.url);
      items.push({
        name,
        why: (a.why ?? "").trim().replace(/[.\s]+$/, ""),
        link: link ?? { name: "web search", url: `https://www.google.com/search?q=${encodeURIComponent(name)}` },
      });
      if (items.length >= MAX_TOP) break;
    }
    return items.length ? { title: "Top Alternatives", items } : null;
  }
  const seen = (rep.sources ?? []).filter((s) => s.seen !== false && linkOf(s.url));
  let chosen = [];
  if (rep.top_sources) {
    for (const u of rep.top_sources) {
      const s = seen.find((x) => pageKey(x.url) === pageKey(u));
      if (s && !chosen.includes(s)) chosen.push(s);
    }
  } else {
    // Reports from before top sources: their first sources, one from each site.
    const sites = new Set();
    chosen = seen.filter((s) => {
      const site = hostOf(s.url).toLowerCase();
      if (sites.has(site)) return false;
      sites.add(site);
      return true;
    });
  }
  const items = chosen.slice(0, MAX_TOP).map((s) => ({ name: (s.title || hostOf(s.url)).trim(), why: "", link: linkOf(s.url) }));
  return items.length ? { title: "Top Sources", items } : null;
}

/** Where reviews come from, with the rating and how many: "Trustpilot 4.0/5 · ~300 reviews". */
function reviewsFrom(v) {
  const where = [v.source?.trim(), v.rating?.trim()].filter(Boolean).join(" ");
  let count = (v.count ?? "").trim();
  if (count && v.kind === "customer_reviews" && !/[a-z]{3,}/i.test(count)) count = `${count} reviews`;
  return [where, count].filter(Boolean).join(" · ");
}

/**
 * The review as a short briefing, the same as the app's: the headline, a brief synopsis, the key
 * issues, what people say, and the bottom line. Reports made before the briefing existed get one
 * built from the rest of the report.
 */
export function briefOf(rep) {
  const verdictTone = scoreTone(rep.verdict.trust_score, rep.verdict.rating);
  const concern = verdictTone === "bad" || verdictTone === "warn" ? verdictTone : "caution";
  let issues = (rep.key_issues ?? [])
    .filter((k) => k.text?.trim())
    .slice(0, MAX_ISSUES)
    .map((k) => ({
      label: (k.label ?? "").trim().replace(/[\s:]+$/, ""),
      text: k.text.trim(),
      tone: k.signal === "concern" ? concern : k.signal === "reassuring" ? "good" : "neutral",
      link: linkOf(k.source_url),
    }));
  if (!issues.length) {
    const red = [...rep.red_flags].sort((a, b) => (SEVERITY_RANK[b.severity] ?? 0) - (SEVERITY_RANK[a.severity] ?? 0));
    issues = red.length
      ? red.slice(0, MAX_ISSUES).map((f) => {
          const tone = SEVERITY[f.severity]?.[1] ?? "caution";
          return { label: FLAG_ABOUT[f.category] ?? "", text: f.description, tone: tone === "neutral" ? "caution" : tone, link: null };
        })
      : (rep.green_flags ?? []).filter((g) => g.trim()).slice(0, MAX_ISSUES).map((g) => ({ label: "", text: g, tone: "good", link: null }));
  }

  let reviews = null;
  const own = rep.reviews;
  if (own?.text?.trim()) {
    const kind = own.kind === "customer_reviews" ? "customer_reviews" : "coverage";
    reviews = {
      title: kind === "customer_reviews" ? "Reviews" : "What others say",
      from: reviewsFrom({ ...own, kind }),
      verdict: REVIEW_WORDS[kind][own.tone] ?? "",
      tone: REVIEW_TONES[own.tone] ?? "neutral",
      text: own.text.trim(),
      link: linkOf(own.source_url),
    };
  } else {
    // Older reports: what independent sources said about the product, or else the seller.
    const older = (map, rating, text) => {
      if (!text?.trim()) return null;
      const [word, tone] = map[rating] ?? [rating, "neutral"];
      const known = rating !== "unknown";
      return { title: "Reviews", from: "", verdict: known ? word : "", tone: known ? tone : "neutral", text: text.trim(), link: null };
    };
    reviews = (rep.product && older(PRODUCT, rep.product.rating, rep.product.summary)) || (rep.vendor && older(VENDOR, rep.vendor.rating, rep.vendor.reputation_summary)) || null;
  }

  return {
    headline: rep.verdict.headline,
    synopsis: rep.synopsis?.trim() || rep.background?.simple?.trim() || rep.content?.description?.trim() || "",
    issuesTitle: !issues.length || issues.some((k) => k.tone !== "good" && k.tone !== "neutral") ? "Key issues" : "Key findings",
    issues,
    reviews,
    bottomLine: (rep.summary ?? "").trim(),
    product: productLinkOf(rep),
    top: topOf(rep),
  };
}

/** The site that backs a finding, as a small link after it. */
function chip(link) {
  if (!link) return null;
  const href = safeHref(link.url);
  return href ? h("a", { class: "chip", href, target: "_blank", rel: "noopener noreferrer nofollow", title: link.url }, link.name) : null;
}

/** A trending post's headline line, linking to its page (just the line when its link isn't safe). */
function postLink(url, content) {
  const href = safeHref(url);
  return href ? h("a", { class: "post-link", href, target: "_blank", rel: "noopener noreferrer nofollow", title: url }, content) : content;
}

/** The briefing, under the trust score and headline, in the same card. */
/**
 * What the review found, or already knew, that changes everything, at the top of the briefing (the
 * owner asked for these near the top of the review in December 2026): "⚠ False claim: …".
 */
function renderAlerts(alerts) {
  const shown = (Array.isArray(alerts) ? alerts : []).filter((a) => a && a.text && a.label).slice(0, 3);
  if (!shown.length) return null;
  return h(
    "ul",
    { class: "brief-alerts" },
    shown.map((a) => {
      const good = a.tone === "good";
      const since = a.known_since ? new Date(a.known_since).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
      return h(
        "li",
        {},
        h("strong", { style: { color: TONE_VAR[good ? "good" : "bad"] } }, `${good ? "\u2713" : "\u26A0\uFE0E"} ${a.label}: `),
        a.text,
        since ? h("span", { class: "brief-from" }, ` \u00b7 known since ${since}`) : null,
      );
    }),
  );
}

function renderBrief(b) {
  const part = (title, from, ...body) =>
    h("div", { class: "brief-part" }, h("h2", {}, title, from ? h("span", { class: "brief-from" }, ` · ${from}`) : null), ...body);
  return [
    b.synopsis ? h("p", { class: "brief-synopsis" }, b.synopsis) : null,
    b.issues.length
      ? part(
          b.issuesTitle,
          "",
          h(
            "ul",
            { class: "brief-issues" },
            b.issues.map((k) =>
              h(
                "li",
                {},
                h("span", { class: "issue-dot", style: { background: TONE_VAR[k.tone] }, "aria-hidden": "true" }),
                h("span", {}, k.label ? h("strong", {}, `${k.label}: `) : null, k.text, chip(k.link)),
              ),
            ),
          ),
        )
      : null,
    b.reviews
      ? part(
          b.reviews.title,
          b.reviews.from,
          h("p", {}, b.reviews.verdict ? h("strong", { style: { color: TONE_VAR[b.reviews.tone] } }, `${b.reviews.verdict}. `) : null, b.reviews.text, chip(b.reviews.link)),
        )
      : null,
    b.bottomLine ? part("Bottom line", "", h("p", { class: "brief-bottom" }, b.bottomLine)) : null,
    b.product
      ? h(
          "div",
          { class: "brief-product" },
          h(
            "a",
            { class: "product-link", href: safeHref(b.product.url), target: "_blank", rel: "noopener noreferrer nofollow", title: b.product.url },
            h("span", { "aria-hidden": "true" }, "\u{1F6D2} "),
            h("strong", {}, b.product.label),
            h("span", { class: "product-host" }, ` ${b.product.host} \u203A`),
          ),
          b.product.warning ? h("p", { class: "product-warn", style: { color: b.product.color } }, `\u26A0\uFE0E ${b.product.warning}`) : null,
        )
      : null,
    // At the bottom, as in the app: Top Sources (a post review) or Top Alternatives (a product review).
    b.top
      ? part(
          b.top.title,
          "",
          h(
            "ul",
            { class: "brief-issues" },
            b.top.items.map((x) =>
              h(
                "li",
                {},
                h("span", { class: "issue-dot", style: { background: "var(--link)" }, "aria-hidden": "true" }),
                h("span", {}, postLink(x.link.url, h("strong", {}, x.name)), x.why ? `: ${x.why}` : "", chip(x.link)),
              ),
            ),
          ),
        )
      : null,
  ];
}

const SECTIONS_KEY = "troonooz.sections";

function savedSections() {
  try {
    return JSON.parse(localStorage.getItem(SECTIONS_KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

function rememberSection(key, open) {
  try {
    localStorage.setItem(SECTIONS_KEY, JSON.stringify({ ...savedSections(), [key]: open }));
  } catch {
    // Private browsing or blocked storage: sections just use their defaults next time.
  }
}

/**
 * A report section that opens and closes when you tap its heading. Summary-level sections start
 * open and detailed ones closed; whatever you choose for a kind of section is remembered.
 */
function section(key, title, body, opts = {}) {
  const el = h(
    "details",
    { class: `card section ${opts.class ?? ""}`.trim(), id: opts.id, "data-section": key },
    h(
      "summary",
      { onclick: () => rememberSection(key, !el.open) },
      h("h2", {}, ...[title].flat()),
      h("span", { class: "chevron", "aria-hidden": "true" }),
    ),
    h("div", { class: "section-body" }, ...[body].flat()),
  );
  el.open = savedSections()[key] ?? Boolean(opts.open);
  return el;
}

function list(items) {
  return h("ul", { class: "list" }, items.map((i) => h("li", {}, i)));
}

function likelihoodMeter(label, value) {
  const steps = LIKELIHOOD_STEPS[value] ?? 0;
  const color = steps >= 4 ? "var(--bad)" : steps === 3 ? "var(--caution)" : steps > 0 ? "var(--good)" : "var(--neutral)";
  return h(
    "div",
    { class: "meter" },
    h("div", { class: "meter-label" }, h("span", {}, label), h("strong", {}, LIKELIHOOD_LABEL[value] ?? value)),
    h(
      "div",
      { class: "meter-steps", "aria-hidden": "true" },
      [1, 2, 3, 4, 5].map((i) => h("span", { style: i <= steps ? { background: color } : {} })),
    ),
  );
}

function renderNews(news, sourceSeen) {
  const claims = news.claims.length
    ? h(
        "ol",
        { class: "claims" },
        news.claims.map((c) =>
          h(
            "li",
            { class: "claim" },
            h("div", { class: "claim-head" }, h("p", { class: "claim-text" }, c.claim), badge(CLAIM, c.rating)),
            h("p", {}, c.explanation),
            c.source_urls.length
              ? h(
                  "div",
                  { class: "claim-sources" },
                  c.source_urls.map((u) => h("span", {}, externalLink(u, hostOf(u)), sourceSeen(u) ? null : " (not in research results)")),
                )
              : null,
          ),
        ),
      )
    : h("p", { class: "muted" }, "No specific verifiable claims were identified.");

  return section(
    "news",
    ["News & claims", badge(NEWS, news.rating)],
    [
      h("h3", {}, "Claims checked"),
      claims,
      news.source_assessment ? [h("h3", {}, "Who published it"), h("p", {}, news.source_assessment)] : null,
      news.context ? [h("h3", {}, "Missing context"), h("p", {}, news.context)] : null,
      news.manipulation_tactics.length ? [h("h3", {}, "Manipulation tactics"), list(news.manipulation_tactics)] : null,
    ],
    { id: "sec-news" },
  );
}

function renderVendor(v) {
  const identity = [v.name, v.website].filter(Boolean).join(" · ");
  return section(
    "vendor",
    ["Seller / vendor", badge(VENDOR, v.rating)],
    [
      identity ? h("p", {}, h("strong", {}, identity)) : null,
      v.reputation_summary ? [h("h3", {}, "Reputation"), h("p", {}, v.reputation_summary)] : null,
      v.offer_assessment ? [h("h3", {}, "The offer"), h("p", {}, v.offer_assessment)] : null,
    ],
    { id: "sec-vendor" },
  );
}

function renderProduct(p) {
  return section(
    "product",
    ["Product quality", badge(PRODUCT, p.rating)],
    [
    p.name ? h("p", {}, h("strong", {}, p.name)) : null,
    p.summary ? h("p", {}, p.summary) : null,
    p.pros.length || p.cons.length
      ? h(
          "div",
          { class: "two-col" },
          h("div", { class: "flag-col good" }, h("h3", {}, "What's good"), p.pros.length ? list(p.pros) : h("p", { class: "muted" }, "Nothing notable")),
          h("div", { class: "flag-col bad" }, h("h3", {}, "Drawbacks"), p.cons.length ? list(p.cons) : h("p", { class: "muted" }, "None found")),
        )
      : null,
    ],
    { id: "sec-product" },
  );
}

function renderMedia(media) {
  return section(
    "media",
    ["Image & video authenticity", media.items.length > 1 ? h("span", { class: "badge tone-neutral" }, `${media.items.length} items`) : null],
    media.items.map((m) =>
      h(
        "div",
        { class: "media-item" },
        h(
          "div",
          { class: "media-head" },
          h("h3", {}, m.label),
          badge(MEDIA, m.rating),
          h("span", { class: "badge tone-neutral" }, m.ref),
        ),
        h("div", { class: "meters" }, likelihoodMeter("AI-generated", m.ai_generated_likelihood), likelihoodMeter("Edited or manipulated", m.manipulation_likelihood)),
        m.findings.length
          ? h(
              "ul",
              { class: "findings" },
              m.findings.map((f) =>
                h("li", { class: "finding" }, h("span", { class: `dot ${f.signal}`, title: f.signal, "aria-label": f.signal }), h("span", {}, f.observation)),
              ),
            )
          : null,
        m.provenance ? h("p", {}, h("strong", {}, "Origin: "), m.provenance) : null,
      ),
    ),
  );
}

function renderSignals(record) {
  const items = [];
  for (const s of record.signals ?? []) {
    items.push(
      h(
        "li",
        {},
        h("strong", {}, `${s.id} `),
        `${s.label}: `,
        s.provenance.length ? h("span", { class: "signal-provenance" }, s.provenance.join("; ")) : "no embedded provenance",
        s.notes.length ? ` · ${s.notes.join("; ")}` : "",
      ),
    );
  }
  for (const d of record.domains ?? []) {
    let text;
    if (d.error) text = `registration data unavailable`;
    else if (d.ageDays === null) text = "registration date not published";
    else {
      const age = d.ageDays < 365 ? `${d.ageDays} days` : `${(d.ageDays / 365.25).toFixed(1)} years`;
      text = `registered ${d.registered} (${age} ago)${d.registrar ? ` via ${d.registrar}` : ""}`;
    }
    const young = d.ageDays !== null && d.ageDays < 180;
    items.push(h("li", {}, h("strong", {}, `${d.domain}: `), young ? h("span", { class: "signal-provenance" }, text) : text));
  }
  if (!items.length) return null;
  return section("signals", "Automated signals", [h("p", { class: "muted" }, "Looked at before the AI analysis. Missing metadata is normal."), h("ul", { class: "signals" }, items)]);
}

/** What moved the score, and what would raise it. Older reports have neither. */
function scoreWhy(verdict) {
  if (!verdict.score_reason && !verdict.would_raise) return null;
  const none = verdict.rating === "nothing_to_check";
  return h(
    "div",
    { class: "score-why" },
    verdict.score_reason ? h("p", {}, h("strong", {}, none ? "Why there's no score: " : "Why this score: "), verdict.score_reason) : null,
    !none && verdict.would_raise ? h("p", {}, h("strong", {}, "What would raise it: "), verdict.would_raise) : null,
  );
}

/**
 * Plain-language background (the bottom line is in the briefing), why the score is what it is, and
 * deeper sections behind "Explain more". Older reports have no background.
 */
function renderWhatsGoingOn(rep) {
  const bg = rep.background;
  if (!bg?.simple && !bg?.sections?.length && !rep.verdict.score_reason && !rep.verdict.would_raise) return null;
  return section("background", "What's going on", [
    bg?.simple ? h("p", { class: "background-simple" }, bg.simple) : null,
    scoreWhy(rep.verdict),
    bg?.sections?.length
      ? h(
          "details",
          { class: "explain" },
          h("summary", {}, h("span", { class: "explain-more" }, "Explain more"), h("span", { class: "explain-less" }, "Show less")),
          h(
            "div",
            { class: "explain-body" },
            bg.sections.map((s) => h("div", { class: "explain-section" }, h("h3", {}, s.title), h("p", {}, s.body))),
          ),
        )
      : null,
  ], { class: "background" });
}

/** Other reviews of the same story (claim, event, media, or offer). */
function renderStory(record) {
  const story = record.story;
  if (!story || story.members.length < 2) return null;
  const others = story.members.filter((m) => m.id !== record.id);
  return section("related", ["Related reviews", h("span", { class: "badge tone-neutral" }, `${story.checks} reviews of this story`)], [
    h("p", { class: "muted" }, "Other submissions of the same story. Verdicts can change as it develops."),
    h(
      "ul",
      { class: "related" },
      others.slice(0, 10).map((m) =>
        h(
          "li",
          {},
          h(
            "a",
            { href: `#/report/${m.id}` },
            h("span", { class: "score-pill", style: { color: scoreColor(m.trust_score, m.rating), background: scoreSoft(m.trust_score, m.rating) }, "aria-label": scoreAria(m.trust_score, m.rating) }, scoreText(m.trust_score, m.rating)),
            h("span", { class: "related-text" }, h("span", { class: "related-title" }, m.headline), h("span", { class: "related-date" }, new Date(m.created_at).toLocaleString(), m.disputed ? " \u00b7 flagged as possibly wrong" : "")),
          ),
        ),
      ),
    ),
  ]);
}

function renderSources(report) {
  if (!report.sources.length) return null;
  return section(
    "sources",
    ["Sources", h("span", { class: "badge tone-neutral" }, String(report.sources.length))],
    h(
      "ol",
      { class: "sources" },
      report.sources.map((s) =>
        h(
          "li",
          { class: "source" },
          externalLink(s.url, s.title || s.url),
          h(
            "span",
            { class: "source-host" },
            hostOf(s.url),
            s.seen
              ? h("span", { class: "badge tone-good" }, "Found in research")
              : h("span", { class: "badge tone-caution", title: "This URL did not appear in the search or fetch results for this review. Verify it before relying on it." }, "Not in research results"),
          ),
          s.supports ? h("p", {}, s.supports) : null,
        ),
      ),
    ),
  );
}

/** Kinds of material that sell or promote something: their alternatives are products and sellers (as in the app). */
const SELLING = new Set(["advertisement", "marketplace_listing", "online_store"]);

/**
 * As in the app: Similar Products (the product on its maker's site, then similar products from other
 * brands, with price and AI Value) for something sold or promoted, Trending Posts (pages and social
 * posts people are sharing about similar stories) for an article, post, or claim. What the app found
 * after the review (`record.products`, `record.trending`) when it has looked, else the report's own
 * alternatives. Reports made before December 2026 have none.
 */
function renderAlternatives(record) {
  const report = record.report;
  const selling = Boolean(report.vendor || report.product) || SELLING.has(report.content?.type);
  const dot = h("span", { class: "issue-dot", style: { background: "var(--accent)" }, "aria-hidden": "true" });
  let items;
  if (selling && record.products) {
    const p = record.products;
    // Each its picture, and "Brand: type" as in the app (the full name for lists found before types).
    const label = (x) => (x.brand && x.type ? `${x.brand}: ${x.type}` : x.name);
    items = [...(p.original ? [{ ...p.original, first: true }] : []), ...p.products].map((x) =>
      h(
        "li",
        {},
        x.image ? h("img", { class: "alt-thumb", src: x.image, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : dot.cloneNode(true),
        h(
          "span",
          {},
          h("strong", {}, label(x)),
          x.first ? " (the reviewed product)" : "",
          x.price ? ` \u00b7 ${x.price}` : "",
          x.ai_value ? ` \u00b7 AI Value ${x.ai_value}/10` : "",
          x.why ? `: ${x.why}` : "",
          chip(linkOf(x.url)),
        ),
      ),
    );
  } else if (!selling && record.trending?.posts?.length) {
    // As in the app: its headline, then who posted it, then when it was posted, what it adds, and how widely it's shared.
    items = record.trending.posts.map((x) => {
      const source = (x.source ?? "").trim().replace(/[\s:]+$/, "");
      const sub = [x.posted, (x.what ?? "").trim().replace(/[.\s]+$/, ""), x.engagement].filter((t) => t && String(t).trim()).join(" \u00b7 ");
      return h(
        "li",
        {},
        dot.cloneNode(true),
        // The headline line is the link: who posted it shows only once, with no site tag after it.
        h("span", {}, postLink(x.url, h("strong", {}, x.title, source ? h("span", { class: "post-source" }, ` \u2014 ${source}`) : "")), sub ? h("span", { class: "post-sub" }, sub) : ""),
      );
    });
  } else {
    items = (report.alternatives ?? [])
      .filter((a) => a.name?.trim())
      .map((a) => h("li", {}, dot.cloneNode(true), h("span", {}, h("strong", {}, a.name), a.why ? `: ${a.why}` : "", chip(linkOf(a.url)))));
  }
  if (!items.length) return null;
  return section("alternatives", selling ? "Similar Products" : "Trending Posts", h("ul", { class: "brief-issues" }, items), { open: true });
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** When a review ran: "Dec 4, 9:08 PM" (with the year when it isn't this year), as in the app. */
function scoopTime(iso) {
  const t = Date.parse(iso ?? "");
  if (!Number.isFinite(t)) return "";
  const d = new Date(t);
  const hr = d.getHours();
  const clock = `${hr % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${hr < 12 ? "AM" : "PM"}`;
  const year = d.getFullYear() === new Date().getFullYear() ? "" : `, ${d.getFullYear()}`;
  return `${MONTHS[d.getMonth()]} ${d.getDate()}${year}, ${clock}`;
}

function timingText(t) {
  const s = (ms) => `${Math.round(ms / 1000)}s`;
  const parts = [`researching ${s(t.research_ms)}`, `writing the report ${s(t.writing_ms)}`, `preparing ${s(t.prepare_ms)}`];
  if (t.reuse_ms >= 500) parts.push(`looking up earlier results ${s(t.reuse_ms)}`);
  // The story check runs alongside the review, so it isn't added to the total.
  if (t.triage_ms >= 500) parts.push(`comparing with earlier stories ${s(t.triage_ms)} (alongside)`);
  return `${s(t.total_ms)} in total: ${parts.join(", ")}`;
}

function renderResearch(record) {
  const r = record.research ?? { queries: [], fetched: [] };
  const u = record.usage ?? {};
  const secs = record.duration_ms ? Math.round(record.duration_ms / 1000) : null;
  const done = `${record.input?.mode === "quick" ? "Quick review \u00b7 " : ""}${r.queries.length} search${r.queries.length === 1 ? "" : "es"}, ${r.fetched.length} page${r.fetched.length === 1 ? "" : "s"} read${record.zooms ? `, ${record.zooms} zoom-in${record.zooms === 1 ? "" : "s"}` : ""}${r.lookups?.length ? `, ${r.lookups.length} earlier-findings lookup${r.lookups.length === 1 ? "" : "s"}` : ""}`;
  return section(
    "research",
    ["How this review was done", h("span", { class: "badge tone-neutral" }, done)],
    h(
      "div",
      { class: "research-body" },
      r.lookups?.length ? h("div", {}, h("strong", {}, "Earlier findings searched: "), r.lookups.map((q, i) => [i ? ", " : "", h("code", {}, q)])) : null,
      r.queries.length ? h("div", {}, h("strong", {}, "Searches: "), r.queries.map((q, i) => [i ? ", " : "", h("code", {}, q)])) : null,
      r.fetched.length ? h("div", {}, h("strong", {}, "Pages read: "), r.fetched.map((f, i) => [i ? ", " : "", externalLink(f, hostOf(f))])) : null,
      h(
        "div",
        {},
        `Model: ${record.model}`,
        secs !== null ? ` · ${secs}s` : "",
        u.input_tokens !== undefined ? ` · ${(u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)).toLocaleString()} input / ${u.output_tokens.toLocaleString()} output tokens` : "",
        record.input?.web_research === false ? " · web research off" : "",
      ),
      record.timing ? h("div", {}, h("strong", {}, "Time: "), timingText(record.timing)) : null,
      record.input?.notes?.length ? h("div", {}, h("strong", {}, "Processing notes: "), record.input.notes.join(" ")) : null,
    ),
  );
}

/** Render a full analysis record into `root`. */
export function renderReport(root, record, actions) {
  const rep = record.report;
  const seen = new Set(rep.sources.filter((s) => s.seen).map((s) => s.url));
  const unseen = new Set(record.research?.unseenCitedUrls ?? []);
  const sourceSeen = (u) => seen.has(u) || !unseen.has(u);
  const children = [
    record.demo ? h("div", { class: "demo-flag", role: "note" }, "Demo mode: this is a fixed sample report, not an analysis of what was submitted.") : null,
    record.disputed
      ? h(
          "div",
          { class: "demo-flag", role: "note" },
          `A user flagged this result as possibly wrong (${new Date(record.disputed.at).toLocaleDateString()})${record.disputed.note ? `: \u201c${record.disputed.note}\u201d` : ""}. It won't be reused for other people's reviews.`,
        )
      : null,
    h(
      "section",
      { class: "card verdict" },
      trustMeter(rep.verdict.trust_score, rep.verdict.rating),
      h(
        "div",
        {},
        h(
          "div",
          { class: "verdict-rating" },
          badge(OVERALL, rep.verdict.rating, "badge-lg"),
          rep.verdict.rating === "nothing_to_check"
            ? null
            : h("span", { class: "badge tone-neutral" }, `${rep.verdict.confidence[0].toUpperCase()}${rep.verdict.confidence.slice(1)} confidence`),
          // When the review ran, next to how sure it is.
          scoopTime(record.created_at) ? h("span", { class: "badge tone-neutral" }, scoopTime(record.created_at)) : null,
        ),
        h("h1", {}, rep.verdict.headline),
      ),
      // The briefing: synopsis, key issues, what people say, and the bottom line.
      h("div", { class: "brief" }, renderAlerts(record.alerts), renderBrief(briefOf(rep))),
    ),
    // Everything else is the Full Review, each section folded until opened (with no scores of its own).
    h("h2", { class: "full-audit-title" }, "Full Review"),
    renderFlags(rep),
    renderWhatsGoingOn(rep),

    rep.news ? renderNews(rep.news, sourceSeen) : null,
    rep.vendor ? renderVendor(rep.vendor) : null,
    rep.product ? renderProduct(rep.product) : null,
    rep.media && rep.media.items.length ? renderMedia(rep.media) : null,
    rep.recommendations.length ? section("next", "What to do", list(rep.recommendations)) : null,
    renderStory(record),
    renderSignals(record),
    renderSources(rep),
    renderAlternatives(record),
    rep.limitations.length ? section("limitations", "Limitations", list(rep.limitations)) : null,
    renderResearch(record),
    h(
      "div",
      { class: "report-actions" },
      h("a", { class: "btn btn-primary", href: "#/" }, "Review something else"),
      h("button", { type: "button", class: "btn", onclick: actions.copyLink }, "Copy link"),
      h("button", { type: "button", class: "btn", onclick: actions.copySummary }, "Copy summary"),
      h("button", { type: "button", class: "btn", onclick: actions.dispute, disabled: Boolean(record.disputed) }, record.disputed ? "Flagged as possibly wrong" : "Report a problem"),
      h("button", { type: "button", class: "btn", onclick: actions.remove }, "Delete"),
    ),
  ];
  // replaceChildren would render null as the text "null".
  root.replaceChildren(...children.filter(Boolean));
}

/** The briefing as plain text, for Copy summary. */
export function summaryText(record) {
  const r = record.report;
  const b = briefOf(r);
  const [label] = OVERALL[r.verdict.rating] ?? [r.verdict.rating];
  const score = r.verdict.rating === "nothing_to_check" ? "" : ` (${shownScore(r.verdict.trust_score)}/100)`;
  const lines = [`troonooz: ${label}${score}`, r.verdict.headline];
  if (b.synopsis) lines.push("", b.synopsis);
  if (b.issues.length) {
    lines.push("", `${b.issuesTitle}:`);
    for (const k of b.issues) lines.push(`- ${k.label ? `${k.label}: ` : ""}${k.text}`);
  }
  if (b.reviews) lines.push("", `${b.reviews.title}${b.reviews.from ? ` (${b.reviews.from})` : ""}: ${b.reviews.verdict ? `${b.reviews.verdict}. ` : ""}${b.reviews.text}`);
  if (b.bottomLine) lines.push("", `Bottom line: ${b.bottomLine}`);
  if (r.sources.length) {
    lines.push("", "Sources:");
    for (const s of r.sources) lines.push(`- ${s.title}: ${s.url}`);
  }
  return lines.join("\n");
}

export { OVERALL, CONTENT_TYPES };
