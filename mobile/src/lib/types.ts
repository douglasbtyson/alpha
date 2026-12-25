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

/** One of the findings that matter most, shown on the review's one-screen briefing (reports from December 2026 on). */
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

/** A similar product (a better product or seller) or a trending post (a page or social post about a similar story), with why (reports from December 2026 on). */
export interface Alternative {
  /** A product or seller ("Apple Store"), or a post's headline ("Shark photo on flooded highway is fake"). */
  name: string;
  /** "Official seller; same iPad from $329", or who published a post and what it adds ("AP News: traces the photo to 2011"). */
  why: string;
  /** Its page ("" when the research didn't find one), shown as a small link. */
  url: string;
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
  /** Similar Products (products, sellers) or Trending Posts (pages and social posts about similar stories); reports made before December 2026 have none. */
  /** The sources that give the best account of the story, by their addresses in `sources` (post reviews; reports from mid-December 2026). */
  top_sources?: string[];
  alternatives?: Alternative[];
  /** Three questions the reader might ask next, offered under Ask AI (reports made before December 2026 have none). */
  questions?: string[];
  /** 1–3 other things the material might have been meant to be about, offered by Refocus under Ask AI (reports before December 10, 2026 have none). */
  other_foci?: string[];
  /** For something sold: the page where this product or offer is sold ("" when none turned up; reports before December 10, 2026 have none). */
  product_page?: string;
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
  /**
   * What this review found, or already knew, that changes everything, listed near its top (the owner asked for this in
   * December 2026; servers from then on keep them with the review; older reviews get them from their report).
   */
  alerts?: JobAlert[];
  /** Where to load the review's portrait from (servers from mid-December 2026 on). */
  portrait_url?: string | null;
  id: string;
  created_at: string;
  duration_ms: number;
  demo: boolean;
  model: string;
  input: {
    source: string;
    mode?: "quick" | "thorough";
    thumbnails: Thumbnail[];
    /** A refocused review: what the reader said it should be about, and the review it corrects. */
    refocus?: { focus: string; from: string };
  };
  report: Report;
  disputed?: { at: string; note: string } | null;
  story?: { id: string; title: string; checks: number; members: StoryMember[] } | null;
  /** Registration records of the websites involved (how long each has existed). */
  domains?: DomainInfo[];
  /** Similar Products, once looked up (GET /api/reports/:id/products); servers before then leave it out. */
  products?: ProductFinds | null;
  /** Trending Posts, once looked up (GET /api/reports/:id/trending). */
  trending?: TrendingFinds | null;
}

/** A product on the Similar Products screen: the reviewed one, or a similar one from another brand. */
export interface FoundProduct {
  /** Brand and product, short: "COOFANDY Crew Neck Sweater". */
  name: string;
  brand: string;
  /** What kind of product it is, without the brand: "crew neck sweater". The table shows "Brand: type". */
  type?: string;
  /** As found: "$32.99"; null when not found. */
  price: string | null;
  price_value: number | null;
  currency: string | null;
  /** Its page, or a shopping search for it when its page didn't come up in troonooz's searches (`link`). */
  url: string;
  site: string;
  link: "page" | "search";
  rating: number | null;
  reviews: number | null;
  quality: number | null;
  /** Why it's worth a look, in about 8 words. */
  why: string;
  /** The picture its own page names for itself, when it has one. */
  image?: string | null;
  /** troonooz's 1-10 score for what you get for the price, against the rest of the list. */
  ai_value?: number;
}

export interface ProductFinds {
  /** The reviewed product on its maker's own site, when it was found. */
  original: FoundProduct | null;
  /** The similar products shown so far. */
  products: FoundProduct[];
  found_at: string;
  /** How many are shown. */
  shown?: number;
  /** How many more are found ahead, waiting for Show More. */
  ready?: number;
  /** Show More can add more (missing from servers before December 2026's batches). */
  more?: boolean;
}

/** A page or social post people are sharing about a different but similar story. */
export interface TrendingPost {
  title: string;
  /** About this very story (at most one, first), or a different but similar subject. */
  about?: "same_story" | "related";
  /** Who posted it and where: "AP News", "r/weather on Reddit". */
  source: string;
  what: string;
  url: string;
  site: string;
  kind: "news" | "social" | "video" | "forum" | "blog" | "other";
  posted: string | null;
  engagement: string | null;
}

export interface TrendingFinds {
  /** The posts shown so far. */
  posts: TrendingPost[];
  found_at: string;
  /** How many are shown. */
  shown?: number;
  /** How many more are found ahead, waiting for Show More. */
  ready?: number;
  /** Show More can add more (missing from servers before Trending Posts had Show More). */
  more?: boolean;
}

/** What GET /api/reports/:id/products or /trending answers: what was found, or that it's being found (start=view). */
export interface FindsAnswer {
  status: "done" | "finding" | "waiting";
  products?: ProductFinds;
  trending?: TrendingFinds;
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
  /** What was reviewed, as its title ("Dallas Airport iPad Theft"); servers before December 2026 leave it out. */
  subject?: string;
  headline: string;
  rating: OverallRating;
  trust_score: number;
  content_type: string;
  platform: string;
  thumbnail: string | null;
  /** Where to load the preview image from, when the list was asked for small payloads. */
  thumbnail_url?: string | null;
  /** Where to load the review's portrait from: the upright picture of its subject (servers from mid-December 2026 on). */
  portrait_url?: string | null;
  disputed: boolean;
  /** Something sold or promoted, a post or story, or nothing to verify (servers before December 2026 leave it out: see `scoopKind`). */
  kind?: "products" | "posts" | "nothing";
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
  /** The verdict in a few words ("Likely scam store"), once it's written (servers from December 2026 on). */
  tag?: string;
  /** The key issues written so far; the last may still be being written, and its signal is "" until it arrives. */
  key_issues?: { label: string; text: string; signal: string; source_url: string }[];
  /** What people say, once its text has started (its other fields are "" until they arrive). */
  reviews?: { kind: string; source: string; rating: string; count: string; tone: string; text: string; source_url: string };
  /** The verdict is written in full: its rating, score and headline won't change. Missing from older servers. */
  settled?: boolean;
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

/** A check running now, or finished in the last couple of minutes (GET /api/jobs). */
/** One message of an Ask AI conversation. */
export interface AskTurn {
  role: "user" | "assistant";
  text: string;
}

/** Ask AI's answer: its text, and the pages it drew on (from its searches). */
export interface AskAnswer {
  answer: string;
  links: { title: string; url: string }[];
}

/** Something a review in progress already knows that changes everything ("False claim: …"). */
export interface JobAlert {
  kind: "claim" | "seller" | "product" | "media" | "site";
  /** bad: counts against trusting it; good: a claim confirmed true. */
  tone: "bad" | "good";
  /** What it is, in a few words ("False claim", "Likely scam seller"). */
  label: string;
  /** The claim, seller, product, or picture it's about. */
  text: string;
  /** When an earlier review established it (ISO time); absent when this review found it. */
  known_since?: string;
  source_url?: string;
}

export interface ActiveJob {
  id: string;
  status: "running" | "done" | "matched" | "error";
  started_at: string;
  finished_at: string | null;
  /** The check's latest line of progress (older servers send its newest event, which can be a search's result count). */
  last_event: ProgressEvent | null;
  result?: { report_id: string; rating?: string; trust_score?: number; headline?: string; matched?: boolean } | null;
  /** While it runs: the verdict, once it's written in full and the rest of the report is still being written (servers from December 2026 on). */
  verdict?: { rating: string; trust_score: number; headline: string; tag?: string };
  /** While it runs: what it's about, as soon as the report names it, for HQ's in-progress line (servers from mid-December 2026 on). */
  subject?: string;
  /** While it runs: its key findings as they're written (the last perhaps still being written), for HQ's in-progress line (servers from mid-December 2026 on). */
  findings?: { label: string; text: string }[];
  /**
   * While it runs: what it already knows that changes everything, the moment it's known (the owner asked for these in
   * December 2026; servers from then on): a claim confirmed false or true, an untrustworthy seller, a poor product,
   * a manipulated picture, a website registered days ago.
   */
  alerts?: JobAlert[];
  /** While it runs: where to load the screenshot's portrait from; its address changes once it's cropped to the subject (servers from mid-December 2026 on). */
  portrait_url?: string;
  error?: string;
  /** Why it didn't finish ("cancelled": you cancelled it from HQ; "irrelevant": it was stopped because there was nothing to verify, and nothing was kept; servers from mid-December 2026 on). */
  error_code?: string;
}

/** The one-tap setup a troonooz server offers (GET /api/setup; servers from before it answer 404). */
export interface SetupInfo {
  /** iCloud link to the Back Tap shortcut made for this server, once someone saved one. */
  shortcut_url: string | null;
  /** When the shortcut last sent something to review (ISO time), or null if never. Missing from older servers. */
  last_shortcut_at?: string | null;
  /** How that review was sent: "app" (the shortcut opened troonooz) or "direct" (straight to the server). Missing when not known. */
  shortcut_way?: "app" | "direct";
  /** True when this troonooz has a public address: a shortcut with no key only works with Tailscale on. */
  needs_key?: boolean;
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
  /** Whether this iPhone is the owner's, or someone's they share troonooz with (servers from December 2026 on), and how the server knows: this iPhone's own key, Tailscale, or neither. */
  you?: { owner: boolean; name: string; blocked: boolean; via?: "key" | "token" | "tailscale" | "local" | null };
  /** The server gives each iPhone its own key, so it works without Tailscale (servers from mid-December 2026 on). */
  keys?: boolean;
  /** The server has a public address: no Tailscale needed, but a key is. */
  public?: boolean;
  /** The server doesn't know who is asking: it takes an invite (a connect link from its owner). */
  key_required?: boolean;
}

/** How many reviews someone has made. */
export interface ScoopCounts {
  scoops: number;
  last_30_days: { quick: number; thorough: number };
}

/** Someone the owner shares troonooz with through Tailscale (each has their own reviews). */
export interface SharedPerson extends ScoopCounts {
  id: string;
  name: string;
  /** Their Tailscale account. */
  login: string;
  first_seen: string;
  last_seen: string;
  blocked: boolean;
}

/** Who uses this troonooz (GET /api/people; servers from before December 2026 answer 404). */
export interface PeopleInfo {
  you: ScoopCounts & { owner: boolean; name: string; account?: string | null };
  /** Whether troonooz can tell the owner from the people they share it with. */
  separating: boolean;
  /** Everyone the owner shares troonooz with (empty for anyone but the owner). */
  people: SharedPerson[];
  /** The server has a public address: people join with an invite link and need no Tailscale. */
  public?: boolean;
  /** How many invites are waiting to be used (the owner only). */
  invites?: number;
}

/** One story on HQ's Trending feed (GET /api/feed): a recent story chosen by what you've reviewed. */
export interface FeedStory {
  title: string;
  /** Who published or posted it: "AP News". */
  source: string;
  /** What it's about, in about 12 words. */
  what: string;
  /** The interest of yours it was chosen for, in a few words ("Storm Hoaxes"). */
  topic: string;
  url: string;
  site: string;
  kind: string;
  /** When it was published, as found ("2 days ago"), when known. */
  posted: string | null;
  /** The picture its page names for itself, when it has one. */
  image: string | null;
  /** One emoji that pictures what it's about, drawn in place of a missing picture (newer servers). */
  icon?: string | null;
}

/** HQ's Trending feed as your troonooz server keeps it. */
export interface FeedAnswer {
  stories: FeedStory[];
  found_at: string | null;
  /** New stories are being found now: ask again in a moment. */
  finding: boolean;
  /** More stories are being added to the end of the feed now: ask again in a moment (newer servers). */
  adding?: boolean;
  /** Whether scrolling past the bottom can add more stories (newer servers; false once the feed is full). */
  more?: boolean;
  problem: string | null;
}

/** The headline another source used for a story on the Trending feed. */
export interface StoryHeadline {
  title: string;
  source: string;
  url: string;
  site: string;
  /** How its headline frames the story differently, in a few words. */
  angle: string;
}

/** A story on the Trending feed, opened (GET /api/feed/story): what it says, and how other sources headlined it. */
export interface StoryBrief {
  url: string;
  bullets: string[];
  /** Whether sources take opposing sides on it: only then are its headlines shown (newer servers). */
  contested?: boolean;
  headlines: StoryHeadline[];
}

export interface StoryAnswer {
  brief: StoryBrief | null;
  /** It's being looked up now: ask again in a moment. */
  finding: boolean;
  problem: string | null;
}

/** This week's stories for Troolies, as the server sends them (read carefully by lib/troolies/fresh.ts). */
export interface TrooliesAnswer {
  stories: { claims: unknown[]; trios: unknown[]; bosses?: unknown[] };
  /** When they were found; null before the first time. */
  found_at: string | null;
  finding: boolean;
}
