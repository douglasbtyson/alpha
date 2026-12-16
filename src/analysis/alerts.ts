import type { KnownSeller } from "../knowledge/base.js";
import { claimWords, sameClaim, type KnownClaim } from "../knowledge/claims.js";
import { isPlatformDomain, type DomainInfo } from "./domain.js";
import type { ReportDraft } from "./draft.js";
import { lessViral } from "./wording.js";

/**
 * What a review in progress already knows that changes everything (the owner asked for these in
 * December 2026: "display whenever game changing realizations are known such as false claims or
 * untrustworthy products"): a claim the claim database has confirmed false or true, a seller
 * earlier reviews found untrustworthy, a store website registered days ago, and, as the report is
 * written, each claim it finds false, an untrustworthy seller, a poor product, a manipulated
 * picture. HQ's in-progress block shows them the moment they're known (`alerts` in GET /api/jobs).
 */

export type AlertKind = "claim" | "seller" | "product" | "media" | "site";

export interface Alert {
  kind: AlertKind;
  /** bad: counts against trusting it; good: a claim confirmed true. */
  tone: "bad" | "good";
  /** What it is, in a few words, shown in bold in the tone's color ("False claim"). */
  label: string;
  /** The claim, seller, product, or picture it's about. */
  text: string;
  /** When an earlier review established it (ISO time); absent when this review found it. */
  known_since?: string;
  /** The page that best backs it, when there is one. */
  source_url?: string;
}

/** The most alerts a review in progress shows. */
export const MAX_ALERTS = 4;
/** A store's or outlet's own website younger than this is worth saying at once (days). */
export const NEW_SITE_DAYS = 60;

const clean = (s: string) => lessViral(s.trim().replace(/\s+/g, " "));

/** Claims the claim database has confirmed, as alerts. */
export function claimAlerts(known: KnownClaim[]): Alert[] {
  return known
    .filter((c) => c.confirmed && c.stance)
    .map((c) => ({
      kind: "claim" as const,
      tone: c.stance === "false" ? ("bad" as const) : ("good" as const),
      label: c.stance === "false" ? "False claim" : "Confirmed claim",
      text: clean(c.text),
      known_since: c.lastChecked,
      ...(c.sources[0] ? { source_url: c.sources[0] } : {}),
    }));
}

const SELLER_LABEL: Record<string, string> = { likely_scam: "Likely scam seller", high_risk: "High-risk seller" };

/** Sellers earlier reviews found untrustworthy, as alerts. */
export function sellerAlerts(sellers: KnownSeller[]): Alert[] {
  return sellers.map((s) => ({
    kind: "seller" as const,
    tone: "bad" as const,
    label: SELLER_LABEL[s.verdict] ?? "Untrustworthy seller",
    text: clean(s.name.toLowerCase().includes(s.domain) ? s.name : `${s.name} (${s.domain})`),
    known_since: s.lastChecked,
  }));
}

/** Websites of their own (not big platforms) that were registered only days ago. */
export function siteAlerts(domains: DomainInfo[]): Alert[] {
  return domains
    .filter((d) => d.ageDays !== null && d.ageDays >= 0 && d.ageDays < NEW_SITE_DAYS && !isPlatformDomain(d.domain))
    .map((d) => ({
      kind: "site" as const,
      tone: "bad" as const,
      label: "New website",
      text: `${d.domain} was registered ${d.ageDays === 0 ? "today" : d.ageDays === 1 ? "yesterday" : `${d.ageDays} days ago`}`,
    }));
}

const MEDIA_LABEL: Record<string, string> = { manipulated: "Manipulated", fabricated_screenshot: "Fabricated", out_of_context: "Out-of-context" };

/**
 * What the report has found so far, as it's written: each claim it rates contradicted, a seller it
 * rates likely scam or high risk, a product it rates poor, a manipulated, fabricated, or
 * out-of-context picture or video. Not an AI-generated picture: for a story about something that
 * happened, that barely matters (see the rubric).
 */
export function draftAlerts(draft: ReportDraft): Alert[] {
  const rated = draft.rated;
  if (!rated) return [];
  const out: Alert[] = [];
  for (const c of rated.claims) {
    if (c.rating === "contradicted" && c.claim.trim()) out.push({ kind: "claim", tone: "bad", label: "False claim", text: clean(c.claim) });
  }
  const v = rated.vendor;
  if (v && SELLER_LABEL[v.rating] && (v.name.trim() || v.website.trim())) {
    out.push({ kind: "seller", tone: "bad", label: SELLER_LABEL[v.rating]!, text: clean(v.name || v.website) });
  }
  const p = rated.product;
  if (p && p.rating === "poor" && p.name.trim()) out.push({ kind: "product", tone: "bad", label: "Poor product", text: clean(p.name) });
  for (const m of rated.media) {
    const what = MEDIA_LABEL[m.rating];
    if (what && m.label.trim()) out.push({ kind: "media", tone: "bad", label: `${what} ${/^vid/i.test(m.ref) ? "video" : "picture"}`, text: clean(m.label) });
  }
  return out;
}

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Whether two alerts say the same thing (the same claim in other words counts). */
export function sameAlert(a: Alert, b: Alert): boolean {
  if (a.kind !== b.kind) return false;
  if (sameText(a.text, b.text)) return true;
  if (a.kind === "claim") return sameClaim(claimWords(a.text), claimWords(b.text));
  // One seller or product under a longer and a shorter name ("Soulisfree" and "Soulisfree (soulisfree.com)").
  const [x, y] = [a.text.toLowerCase(), b.text.toLowerCase()];
  return a.kind !== "media" && (x.includes(y) || y.includes(x));
}

/**
 * The alerts with `more` added: one already there isn't repeated (what an earlier review
 * established stays, with its date), and never more than `MAX_ALERTS`.
 */
export function withAlerts(alerts: Alert[], more: Alert[]): Alert[] {
  const out = [...alerts];
  for (const a of more) if (a.text && !out.some((x) => sameAlert(x, a))) out.push(a);
  return out.slice(0, MAX_ALERTS);
}

/**
 * The alerts without the known claims this review's own report now rates the other way: what the
 * review in progress finds counts for more than what an earlier one did.
 */
export function withoutOverturned(alerts: Alert[], draft: ReportDraft): Alert[] {
  const settled = (draft.rated?.claims ?? []).filter((c) => c.rating === "supported" || c.rating === "contradicted");
  if (!settled.length) return alerts;
  return alerts.filter((a) => {
    if (a.kind !== "claim" || !a.known_since) return true;
    const words = claimWords(a.text);
    return !settled.some((c) => (c.rating === "supported") !== (a.tone === "good") && sameClaim(words, claimWords(c.claim)));
  });
}
