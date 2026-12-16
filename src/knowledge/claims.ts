import type { AnalysisRecord } from "../server/store.js";
import { normalizeText } from "./fingerprint.js";

/**
 * The claim database (the owner asked for it in December 2026): every factual claim a review
 * checked, kept with its rating and the sources that settled it, so a later review that meets the
 * same claim can start from what is already confirmed instead of researching it again, and the
 * reader can be told at once ("False claim: …") while the review is still in progress.
 *
 * Like the rest of the knowledge base it is derived from the stored reports (no model call) and is
 * rebuilt from them. This file is the logic: which claims count as the same, and when one counts as
 * confirmed. `KnowledgeBase` in base.ts keeps the rows and searches them.
 */

/** What a confirmed claim was confirmed as. */
export type ClaimStance = "true" | "false";

/** A claim as one review rated it. */
export interface ClaimRow {
  /** Normalized text, for exact matches. */
  key: string;
  text: string;
  rating: string;
  /** Set when the review settled it one way: supported → true, contradicted → false. */
  stance: ClaimStance | null;
  explanation: string;
  /** Pages the review's research really surfaced that back the rating. */
  sources: string[];
  /** Solid enough to confirm the claim by: settled, sourced, and not from a low-confidence review. */
  solid: boolean;
}

/** A claim as the database knows it: every review of the same claim, taken together. */
export interface KnownClaim {
  text: string;
  /** Null when its reviews didn't settle it, or disagree. */
  stance: ClaimStance | null;
  /** Settled the same way by every review that rated it, sourced, undisputed, and recent enough to rely on. */
  confirmed: boolean;
  explanation: string;
  sources: string[];
  firstSeen: string;
  lastChecked: string;
  /** How many reviews rated it. */
  checks: number;
  /** The reviews that rated it, newest first. */
  reportIds: string[];
  disputed: boolean;
}

/** How long a confirmed claim is relied on (days); twice as long when two or more reviews agree. */
export const CLAIM_FRESH_DAYS = 90;
/** The most confirmed claims a review is given, and the most sources shown for each. */
export const MAX_KNOWN_CLAIMS = 6;
const MAX_SOURCES = 3;

const STANCE: Record<string, ClaimStance> = { supported: "true", contradicted: "false" };
/** Ratings that say something about whether the claim holds (the rest, unverifiable and opinion, say nothing). */
const RATED = new Set(["supported", "partly_supported", "unsupported", "contradicted"]);

export function stanceOf(rating: string): ClaimStance | null {
  return STANCE[rating] ?? null;
}

/** The claims a finished review rated, as rows for the database. */
export function extractClaims(rec: AnalysisRecord): ClaimRow[] {
  const r = rec.report;
  const unseen = new Set(rec.research?.unseenCitedUrls ?? []);
  const reportSources = r.sources.filter((s) => s.seen && s.url).map((s) => s.url);
  const confidence = r.verdict.confidence;
  const rows: ClaimRow[] = [];
  for (const c of r.news?.claims ?? []) {
    const key = normalizeText(c.claim).slice(0, 400);
    if (!key) continue;
    const own = c.source_urls.filter((u) => u && !unseen.has(u));
    // A claim with no link of its own is backed by the review's sources only when the review was sure.
    const sources = (own.length ? own : confidence === "high" ? reportSources : []).slice(0, MAX_SOURCES);
    const stance = stanceOf(c.rating);
    rows.push({
      key,
      text: c.claim.trim(),
      rating: c.rating,
      stance,
      explanation: c.explanation.trim(),
      sources,
      solid: stance !== null && sources.length > 0 && confidence !== "low" && rec.input.web_research,
    });
  }
  return rows;
}

const STOP = new Set(
  "a an the and or but of to in on at by for from with as is are was were be been being it its this that these those has have had do does did will would can could may might about into over after before than then so such their there his her he she they we you your our i".split(
    " ",
  ),
);
/** Words that turn a claim around: two claims that differ in these are never the same claim. */
const NEGATORS = new Set(["not", "no", "never", "none", "without", "isn", "aren", "wasn", "weren", "don", "doesn", "didn", "won", "cannot", "fake", "false", "hoax", "untrue", "debunked", "denies", "denied"]);

export interface ClaimWords {
  words: Set<string>;
  numbers: Set<string>;
  negated: boolean;
}

/** A claim's content words (lightly stemmed), its numbers, and whether it is negated. */
export function claimWords(text: string): ClaimWords {
  const words = new Set<string>();
  const numbers = new Set<string>();
  let negations = 0;
  for (const raw of normalizeText(text).split(" ")) {
    const t = raw.replace(/^[$./-]+|[%./-]+$/g, "");
    if (!t || t === "t" || t === "s") continue;
    if (NEGATORS.has(t)) {
      negations++;
      continue;
    }
    if (/\d/.test(t)) {
      numbers.add(t.replace(/,/g, ""));
      continue;
    }
    if (STOP.has(t) || t.length < 2) continue;
    words.add(t.length > 4 ? t.replace(/(?:ies|es|s|ed|ing)$/, "") : t);
  }
  return { words, numbers, negated: negations % 2 === 1 };
}

function shared(a: Set<string>, b: Set<string>): number {
  let n = 0;
  for (const x of a) if (b.has(x)) n++;
  return n;
}

const sameSet = (a: Set<string>, b: Set<string>) => a.size === b.size && shared(a, b) === a.size;

/**
 * Whether two wordings are the same claim: mostly the same content words, exactly the same numbers
 * ("5 dead" is not "50 dead"), and the same way round ("is real" is not "is not real"). Strict on
 * purpose: a miss only costs a search, a wrong match would pass one claim's result off as another's.
 */
export function sameClaim(a: ClaimWords, b: ClaimWords): boolean {
  if (a.negated !== b.negated || !sameSet(a.numbers, b.numbers)) return false;
  const small = Math.min(a.words.size, b.words.size);
  if (small === 0) return false;
  const both = shared(a.words, b.words);
  if (small < 3) return a.words.size === b.words.size && both === small;
  const union = a.words.size + b.words.size - both;
  return both / union >= 0.6 || (small >= 4 && both / small >= 0.85);
}

/**
 * Whether a longer passage (a sentence of a post, a description of the material) makes the claim:
 * nearly all the claim's words and all its numbers are in it, the same way round.
 */
export function makesClaim(passage: ClaimWords, claim: ClaimWords): boolean {
  if (sameClaim(passage, claim)) return true;
  if (claim.words.size < 4 || passage.negated !== claim.negated) return false;
  if (shared(claim.numbers, passage.numbers) !== claim.numbers.size) return false;
  return shared(claim.words, passage.words) / claim.words.size >= 0.85;
}

/** A review's rating of a claim, as kept in the database. */
export interface StoredClaim extends ClaimRow {
  reportId: string;
  createdAt: string;
  disputed: boolean;
}

/** Puts ratings of the same claim together (newest first within each). */
export function groupClaims(rows: StoredClaim[]): StoredClaim[][] {
  const groups: Array<{ words: ClaimWords; rows: StoredClaim[] }> = [];
  for (const row of [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    const words = claimWords(row.text);
    const g = groups.find((x) => x.rows[0]!.key === row.key || sameClaim(x.words, words));
    if (g) g.rows.push(row);
    else groups.push({ words, rows: [row] });
  }
  return groups.map((g) => g.rows);
}

/**
 * What the database knows about one claim, from every review that rated it. Confirmed only when
 * every review that rated it settled it the same way, at least one of those is solid, none was
 * flagged as possibly wrong, and the newest solid one is recent enough.
 */
export function knownClaim(rows: StoredClaim[], now = new Date()): KnownClaim {
  const newestFirst = [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const rated = newestFirst.filter((r) => RATED.has(r.rating));
  const stances = new Set(rated.map((r) => r.stance));
  const stance = stances.size === 1 ? (rated[0]!.stance ?? null) : null;
  const solid = rated.filter((r) => r.solid);
  const disputed = newestFirst.some((r) => r.disputed);
  const best = solid[0] ?? rated[0] ?? newestFirst[0]!;
  const reports = new Set(solid.map((r) => r.reportId));
  const days = (now.getTime() - new Date(best.createdAt).getTime()) / 86_400_000;
  const fresh = days <= CLAIM_FRESH_DAYS * (reports.size >= 2 ? 2 : 1);
  const sources = [...new Set(solid.flatMap((r) => r.sources))].slice(0, MAX_SOURCES);
  return {
    text: best.text,
    stance,
    confirmed: stance !== null && solid.length > 0 && !disputed && fresh,
    explanation: best.explanation,
    sources,
    firstSeen: newestFirst.at(-1)!.createdAt,
    lastChecked: newestFirst[0]!.createdAt,
    checks: new Set(rated.map((r) => r.reportId)).size,
    reportIds: [...new Set(newestFirst.map((r) => r.reportId))],
    disputed,
  };
}

/** Sentences and lines of submitted text, as passages to look for known claims in. */
export function passagesOf(text: string, max = 40): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12)
    .slice(0, max);
}

/** Website domains named in free text ("soulisfree.com"), for looking up sellers reviewed before. */
export function domainsIn(text: string): string[] {
  const found = text.toLowerCase().match(/\b(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}\b/g) ?? [];
  return [...new Set(found)].slice(0, 10);
}

function when(iso: string, now: Date): string {
  const days = Math.round((now.getTime() - new Date(iso).getTime()) / 86_400_000);
  return `${iso.slice(0, 10)} (${days < 1 ? "today" : `${days} day${days === 1 ? "" : "s"} ago`})`;
}

/** The confirmed claims, as the review's evidence gives them to Claude. */
export function formatKnownClaims(claims: KnownClaim[], now = new Date()): string {
  return claims
    .map((c, i) => {
      const lines = [
        `${i + 1}. CONFIRMED ${c.stance === "false" ? "FALSE" : "TRUE"}: "${c.text}". ${c.explanation}`.trim(),
        `   Confirmed by ${c.checks} review${c.checks === 1 ? "" : "s"}, most recently ${when(c.lastChecked, now)}.`,
      ];
      if (c.sources.length) lines.push(`   Sources: ${c.sources.join(", ")}`);
      return lines.join("\n");
    })
    .join("\n");
}

/** What the evidence says over the confirmed claims. */
export const KNOWN_CLAIMS_INTRO =
  "Claim database: claims that earlier troonooz reviews already confirmed, with the sources that settled them. " +
  "When the material makes one of these claims (the very same claim, not just the same topic), rely on the confirmed result and its sources " +
  "instead of searching for it again, and spend your searches on what isn't settled here. Check again only if the material adds something new " +
  "or the story could have changed since the date shown. One the material doesn't actually make is no concern of this review: leave it out.";
