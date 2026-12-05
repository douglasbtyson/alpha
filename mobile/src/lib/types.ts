/** The parts of a troonooz server's API this app reads. Mirrors src/analysis/schema.ts on the server. */

export type OverallRating =
  | "trustworthy"
  | "mostly_trustworthy"
  | "mixed"
  | "questionable"
  | "untrustworthy"
  | "unverifiable"
  | "nothing_to_check";

export interface Claim {
  claim: string;
  rating: string;
  explanation: string;
  source_urls: string[];
}

export interface News {
  rating: string;
  score: number;
  claims: Claim[];
  source_assessment: string;
  context: string;
  manipulation_tactics: string[];
}

export interface Vendor {
  name: string;
  website: string;
  rating: string;
  score: number;
  reputation_summary: string;
  offer_assessment: string;
  green_flags: string[];
  red_flags: string[];
}

export interface Product {
  name: string;
  rating: string;
  score: number;
  summary: string;
  pros: string[];
  cons: string[];
}

export interface MediaFinding {
  observation: string;
  signal: "authentic" | "suspicious" | "neutral";
}

export interface MediaItem {
  ref: string;
  label: string;
  rating: string;
  authenticity_score: number;
  ai_generated_likelihood: string;
  manipulation_likelihood: string;
  findings: MediaFinding[];
  provenance: string;
}

export interface RedFlag {
  severity: "low" | "medium" | "high" | "critical";
  category: "news" | "vendor" | "media" | "general";
  description: string;
  /** The flag in 2-4 words, for the Signals card (reports from December 2026 on). */
  short?: string;
}

export interface Source {
  title: string;
  url: string;
  supports: string;
  /** False when the URL never appeared in this check's research. */
  seen?: boolean;
}

/** One of the findings that matter most, shown on the audit's one-screen briefing (reports from December 2026 on). */
export interface KeyIssue {
  /** 1–3 words, in bold ("Domain & owner"). */
  label: string;
  text: string;
  signal: "concern" | "reassuring" | "neutral";
  /** The page that backs it ("" when none), shown as a small link after it. */
  source_url: string;
}

/** What customers (or fact-checkers, outlets, and other people) say (reports from December 2026 on). */
export interface Reviews {
  kind: "customer_reviews" | "coverage";
  source: string;
  rating: string;
  count: string;
  tone: "positive" | "mixed" | "negative" | "none";
  /** "" when there is nothing to report. */
  text: string;
  source_url: string;
}

export interface SiteInfo {
  /** "" when there is no website. */
  domain: string;
  /** A widely known, established site (its score isn't shown on the tree). */
  well_known: boolean;
  score: number;
  summary: string;
}

export interface Report {
  verdict: {
    rating: OverallRating;
    trust_score: number;
    confidence: "low" | "medium" | "high";
    headline: string;
    /** The verdict in a few plain words, under the title: "True story • wrong date" (reports made before December 2026 have none). */
    tag?: string;
    /** It really happened, but it's an old story shared as new or given the wrong date (it then scores at least 50). */
    true_story_wrong_date?: boolean;
    /** The 1–2 main reasons in a few words (reports made before December 2026 have none). */
    points?: string[];
    score_reason?: string;
    would_raise?: string;
  };
  /** The briefing's parts (reports made before December 2026 have none; the app builds them from the rest). */
  synopsis?: string;
  key_issues?: KeyIssue[];
  reviews?: Reviews;
  /** The bottom line. */
  summary: string;
  background?: { simple: string; sections: { title: string; body: string }[] };
  /** `subject` (a short title for what was checked) is missing from reports made before it existed. */
  content: { type: string; platform: string; author: string; published: string; description: string; subject?: string };
  news: News | null;
  vendor: Vendor | null;
  product?: Product | null;
  media: { items: MediaItem[] } | null;
  /** The main website involved and how trustworthy it is (reports from December 2026 on). */
  site?: SiteInfo;
  red_flags: RedFlag[];
  green_flags?: string[];
  recommendations: string[];
  sources: Source[];
  limitations: string[];
}

export interface Thumbnail {
  id: string;
  label: string;
  kind: string;
  dataUrl: string | null;
  url: string | null;
}

export interface StoryMember {
  id: string;
  created_at: string;
  headline: string;
  rating: string;
  trust_score: number;
}

export interface AnalysisRecord {
  id: string;
  created_at: string;
  duration_ms: number;
  demo: boolean;
  model: string;
  input: { source: string; mode?: "quick" | "thorough"; thumbnails: Thumbnail[] };
  report: Report;
  disputed?: { at: string; note: string } | null;
  story?: { id: string; title: string; checks: number; members: StoryMember[] } | null;
  /** Registration records of the websites involved (how long each has existed). */
  domains?: DomainInfo[];
}

export interface DomainInfo {
  domain: string;
  registered: string | null;
  ageDays: number | null;
  registrar: string | null;
  error: string | null;
}

export interface RecordSummary {
  id: string;
  created_at: string;
  demo: boolean;
  /** What was audited, as its title ("Dallas Airport iPad Theft"); servers before December 2026 leave it out. */
  subject?: string;
  headline: string;
  rating: OverallRating;
  trust_score: number;
  content_type: string;
  platform: string;
  thumbnail: string | null;
  /** Where to load the preview image from, when the list was asked for small payloads. */
  thumbnail_url?: string | null;
  disputed: boolean;
}

export interface ReportDraft {
  rating: string | null;
  trust_score: number | null;
  confidence: string | null;
  headline: string;
  summary: string;
  explanation: string;
  /** What was checked, in a few words, once it's written. */
  subject?: string;
  /** The brief high-level synopsis, once it has started (servers from December 2026 on). */
  synopsis?: string;
}

export type ProgressEvent =
  | { type: "status"; message: string }
  | { type: "thinking" }
  | { type: "search"; query: string }
  | { type: "fetch"; url: string }
  | { type: "results"; count: number }
  | { type: "zoom"; image: string; reason: string }
  | { type: "lookup"; query: string }
  | { type: "writing" }
  | { type: "fallback"; from: string; to: string }
  | { type: "draft"; draft: ReportDraft };

export interface MatchInfo {
  id: string;
  created_at: string;
  matched_on: string[];
  headline: string;
  rating: string;
  trust_score: number;
  thumbnail: string | null;
  story?: { id: string; title: string; checks: number; reason: string };
}

export type JobEvent =
  | { type: "progress"; at: string; event: ProgressEvent }
  | { type: "done"; at: string; id: string }
  | { type: "match"; at: string; match: MatchInfo }
  | { type: "error"; at: string; code: string; message: string };

export interface JobState {
  id: string;
  status: "running" | "done" | "matched" | "error";
  events: JobEvent[];
  /** The verdict so far while the report is being written (servers before the app was added omit it). */
  draft?: ReportDraft | null;
}

export interface JobLinks {
  id: string;
  open_url: string;
  app_url?: string;
}

/** One audit on an umbrella tree (GET /api/reports/:id/related). */
export interface RelatedAudit {
  id: string;
  created_at: string;
  subject: string;
  headline: string;
  summary: string;
  rating: OverallRating;
  trust_score: number;
  content_type: string;
  platform: string;
  thumbnail_url: string | null;
  disputed: boolean;
  /** For Similar Audits: what it shares with the audit being viewed, most telling first. */
  reasons: string[];
}

/** The two umbrella trees an audit belongs to. */
export interface RelatedAudits {
  /** The audit they were asked for. */
  audit: RelatedAudit;
  recent: RelatedAudit[];
  similar: RelatedAudit[];
  /** When the oldest of the recent audits was made. */
  recent_since: string | null;
  recent_hours?: number;
}

/** A check running now, or finished in the last couple of minutes (GET /api/jobs). */
export interface ActiveJob {
  id: string;
  status: "running" | "done" | "matched" | "error";
  started_at: string;
  finished_at: string | null;
  /** The check's latest line of progress (older servers send its newest event, which can be a search's result count). */
  last_event: ProgressEvent | null;
  result?: { report_id: string; rating?: string; trust_score?: number; headline?: string; matched?: boolean } | null;
  error?: string;
}

/** The one-tap setup a troonooz server offers (GET /api/setup; servers from before it answer 404). */
export interface SetupInfo {
  /** iCloud link to the Back Tap shortcut made for this server, once someone saved one. */
  shortcut_url: string | null;
  /** When the shortcut last sent something to audit (ISO time), or null if never. Missing from older servers. */
  last_shortcut_at?: string | null;
}

export interface Health {
  ok: boolean;
  app: string;
  base_url?: string;
  demo: boolean;
  model: string;
  quick_model?: string;
  claude_configured: boolean;
  auth_required: boolean;
}
