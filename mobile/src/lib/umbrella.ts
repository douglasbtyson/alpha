/**
 * The two umbrella trees every audit belongs to, its parents on the tree: Recent Audits (the last
 * 5–10 from the past 24 hours, or the newest 5) and Similar Audits (ones that share a story, picture,
 * seller, website, topic, or kind of thing with it). Tapping a parent shows its other audits as a list
 * under this one, hanging from the parent; tapping one opens it. No React Native imports, so it is
 * unit-tested.
 */
import { OVERALL, auditTime, label, scoreText, scoreTone } from "./labels";
import { titleOf } from "./title";
import type { TreeTopic } from "./tree";
import type { RelatedAudit, RelatedAudits } from "./types";

export type UmbrellaKind = "recent" | "similar";

export const UMBRELLA: Record<UmbrellaKind, { title: string }> = {
  recent: { title: "Recent Audits" },
  similar: { title: "Similar Audits" },
};

export const UMBRELLA_KINDS: UmbrellaKind[] = ["recent", "similar"];

export function umbrellaKind(value: unknown): UmbrellaKind | null {
  return value === "recent" || value === "similar" ? value : null;
}

/** An emoji for each kind of thing an audit's title names ("Ad: …" → 📣). */
const KIND_ICON: Record<string, string> = {
  Ad: "📣",
  Post: "💬",
  Article: "📰",
  Video: "🎬",
  Image: "🖼️",
  Photo: "🖼️",
  Message: "✉️",
  Email: "📧",
  Product: "🛍️",
  Vendor: "🏪",
  Website: "🌐",
  Event: "📅",
  Claim: "🗣️",
};

/** An audit's title split into its kind and what it's about: "Ad: 90%-off handbags" → ["Ad", "90%-off handbags"]. */
export function titleParts(a: Pick<RelatedAudit, "subject" | "headline" | "content_type" | "platform">): { kind: string; about: string; full: string } {
  const full = titleOf(a.subject || a.headline, { type: a.content_type, platform: a.platform }) || a.headline || "Audit";
  const m = /^([^:]{1,24}):\s+(.+)$/.exec(full);
  return m ? { kind: m[1]!, about: capitalize(m[2]!), full } : { kind: "", about: full, full };
}

const capitalize = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

/** A reason short enough for a card: "Same seller: Luxe Bags" → "Same seller", "Also about shark, flood" → "About shark". */
export function shortReason(reason: string): string {
  const about = /^Also about ([^,]+)/.exec(reason);
  if (about) return `About ${about[1]}`;
  if (reason === "Same picture or video") return "Same picture";
  if (reason === "Also a news story") return "Also news";
  return reason.split(":")[0]!.trim();
}

/**
 * The parent's other audits, in the server's order (Recent newest first, Similar most alike first),
 * each a screen in the list under the audit you're on (`from`, which stays where it is, so it isn't
 * one of them). Each shows its title, when it ran (Recent) or why it's alike (Similar), and its
 * verdict and score; tapping it opens that audit.
 */
export function umbrellaTopics(kind: UmbrellaKind, data: RelatedAudits, from: string, now = Date.now()): TreeTopic[] {
  const list = (kind === "recent" ? data.recent : data.similar).filter((a) => a.id !== from);
  return list.map((a) => {
    const [verdict, tone] = label(OVERALL, a.rating);
    const t = scoreTone(a.trust_score, a.rating);
    const { kind: k, about, full } = titleParts(a);
    const score = scoreText(a.trust_score, a.rating);
    return {
      id: a.id,
      title: about,
      icon: KIND_ICON[k] ?? "🔎",
      tone: tone === "neutral" ? "neutral" : t,
      meta: kind === "recent" ? auditTime(a.created_at, now) : a.reasons[0] ? shortReason(a.reasons[0]) : undefined,
      badge: `${verdict}${score !== "–" ? ` · ${score}` : ""}${a.disputed ? " · Disputed" : ""}`,
      detail: a.headline || full,
      reportId: a.id,
      leaves: [],
    };
  });
}
