/**
 * The two umbrella trees every audit belongs to: Recent Audits (the last 5–10 from the past 24
 * hours, or the newest 5) and Similar Audits (ones that share a story, picture, seller, website,
 * topic, or kind of thing with it). Each audit is a branch of the umbrella; opening a branch shows
 * its verdict, why it's similar, and a link to open it. No React Native imports, so it is unit-tested.
 */
import { OVERALL, label, scoreText, scoreTone, timeAgo } from "./labels";
import { titleOf } from "./title";
import { clipWords, type TreeTopic } from "./tree";
import type { RelatedAudit, RelatedAudits } from "./types";

export type UmbrellaKind = "recent" | "similar";

export const UMBRELLA: Record<UmbrellaKind, { title: string; icon: string }> = {
  recent: { title: "Recent Audits", icon: "🕘" },
  similar: { title: "Similar Audits", icon: "🧭" },
};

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

/** Each audit as a branch of the umbrella tree. `from` is the audit you came from. */
export function umbrellaTopics(kind: UmbrellaKind, data: RelatedAudits, from: string, now = Date.now()): TreeTopic[] {
  const list = kind === "recent" ? data.recent : data.similar;
  return list.map((a) => {
    const [verdict, tone] = label(OVERALL, a.rating);
    const t = scoreTone(a.trust_score, a.rating);
    const { kind: k, about, full } = titleParts(a);
    const here = a.id === from;
    const score = scoreText(a.trust_score, a.rating);
    const when = timeAgo(a.created_at, now);
    return {
      id: a.id,
      title: about,
      icon: KIND_ICON[k] ?? "🔎",
      tone: tone === "neutral" ? "neutral" : t,
      // On the card: whether it's the audit you came from, why it's similar, or its verdict.
      badge: here ? "This audit" : kind === "similar" && a.reasons[0] ? shortReason(a.reasons[0]) : verdict,
      // Open: its verdict, why it's similar, when, and a link to open it.
      detail: a.headline || full,
      lead: true,
      reportId: here ? undefined : a.id,
      leaves: [
        { id: `${a.id}-verdict`, title: `${verdict}${score !== "–" ? ` · ${score}` : ""}${k ? ` · ${k}` : ""}`, tone: tone === "neutral" ? "neutral" : t, detail: "" },
        // One line, two at most; the rest when tapped.
        ...(a.summary ? [{ id: `${a.id}-summary`, title: clipWords(a.summary, 80), tone: "neutral" as const, detail: a.summary }] : []),
        ...a.reasons.map((r, i) => ({ id: `${a.id}-why-${i}`, title: r, tone: "neutral" as const, detail: "" })),
      ],
      note: [here ? "The audit you came from" : "", when ? `Audited ${when}` : "", a.disputed ? "Marked as disputed" : ""].filter(Boolean).join(" · "),
    };
  });
}

/** How the tree is named and described on an audit's parent screen ("Recent Audits", "8 audits"); `data` is null until it loads. */
export function parentSub(kind: UmbrellaKind, data: RelatedAudits | null): string {
  if (!data) return kind === "recent" ? "The latest audits" : "Audits like this";
  const n = (kind === "recent" ? data.recent : data.similar).length;
  if (!n) return kind === "recent" ? "No audits yet" : "None yet";
  return `${n} audit${n === 1 ? "" : "s"}`;
}

/** The words at the top of an umbrella tree, under its name. */
export function umbrellaSub(kind: UmbrellaKind, data: RelatedAudits, now = Date.now()): string {
  if (kind === "similar") {
    const like = titleParts(data.audit).full;
    if (!data.similar.length) return `Nothing like ${like} yet`;
    return `Like ${like}`;
  }
  const n = data.recent.length;
  if (!n) return "No audits yet";
  const since = data.recent_since ? Date.parse(data.recent_since) : NaN;
  const hours = data.recent_hours ?? 24;
  const within = Number.isFinite(since) && now - since <= hours * 3_600_000;
  return within ? `The last ${hours} hours · ${n} audit${n === 1 ? "" : "s"}` : `The newest ${n} audit${n === 1 ? "" : "s"}`;
}
