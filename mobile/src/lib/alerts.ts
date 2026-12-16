/**
 * What a review found, or already knew, that changes everything (the owner asked for these in
 * December 2026): a false claim, an untrustworthy seller, a poor product, a manipulated picture, a
 * website registered days ago. Shown on HQ's in-progress block while the review runs, and near the
 * top of the finished review's briefing. Pure, so it is unit-tested.
 */
import { auditDay } from "./labels";
import type { JobAlert, Report } from "./types";

/** An alert as it's shown: "⚠ False claim: Shark swam on I-95 · known since Dec 9". */
export interface ShownAlert {
  tone: "bad" | "good";
  label: string;
  text: string;
  /** "known since Dec 9", when the claim database or an earlier review had it; "" when this review found it. */
  since: string;
}

/** The most alerts a finished review's briefing lists, so it still fits on one phone screen. */
export const BRIEF_ALERTS = 3;

/** The mark before an alert's label: a warning sign, or a check for a claim confirmed true. */
export const alertMark = (tone: ShownAlert["tone"]) => (tone === "good" ? "✓" : "⚠︎");

/** The server's alerts as they're shown, at most `max`: none without words, each with since when. */
export function shownAlerts(alerts: readonly JobAlert[] | null | undefined, max: number, now = Date.now()): ShownAlert[] {
  return (Array.isArray(alerts) ? alerts : [])
    .filter((a) => a && typeof a.text === "string" && a.text.trim() && typeof a.label === "string" && a.label.trim())
    .slice(0, max)
    .map((a) => {
      const day = a.known_since ? auditDay(a.known_since, now) : "";
      return { tone: a.tone === "good" ? "good" : "bad", label: a.label.trim(), text: a.text.trim().replace(/\s+/g, " "), since: day ? `known since ${day}` : "" };
    });
}

const SELLER: Record<string, string> = { likely_scam: "Likely scam seller", high_risk: "High-risk seller" };
const MEDIA: Record<string, string> = { manipulated: "Manipulated", fabricated_screenshot: "Fabricated", out_of_context: "Out-of-context" };

/**
 * What a report itself found that changes everything, for reviews made before the server kept alerts
 * with them: each claim it rated contradicted, a likely-scam or high-risk seller, a poor product, a
 * manipulated, fabricated, or out-of-context picture or video (as the server's `ratedAlerts`). Not an
 * AI-generated picture, and not being an ad.
 */
export function reportAlerts(report: Report): JobAlert[] {
  const out: JobAlert[] = [];
  for (const c of report.news?.claims ?? []) {
    if (c.rating === "contradicted" && c.claim?.trim()) out.push({ kind: "claim", tone: "bad", label: "False claim", text: c.claim });
  }
  const v = report.vendor;
  if (v && SELLER[v.rating] && (v.name?.trim() || v.website?.trim())) out.push({ kind: "seller", tone: "bad", label: SELLER[v.rating]!, text: v.name?.trim() || v.website });
  const p = report.product;
  if (p && p.rating === "poor" && p.name?.trim()) out.push({ kind: "product", tone: "bad", label: "Poor product", text: p.name });
  for (const m of report.media?.items ?? []) {
    const what = MEDIA[m.rating];
    if (what && m.label?.trim()) out.push({ kind: "media", tone: "bad", label: `${what} ${/^vid/i.test(m.ref ?? "") ? "video" : "picture"}`, text: m.label });
  }
  return out;
}

/**
 * The alerts a finished review lists near its top: the ones the server kept with it, or, for a
 * review from before that, what its report itself found.
 */
export function reviewAlerts(record: { alerts?: JobAlert[]; report: Report }, now = Date.now()): ShownAlert[] {
  return shownAlerts(Array.isArray(record.alerts) ? record.alerts : reportAlerts(record.report), BRIEF_ALERTS, now);
}
