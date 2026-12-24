import { existsSync } from "node:fs";

/** Effort levels accepted by `output_config.effort`. */
export type Effort = "low" | "medium" | "high" | "xhigh" | "max";
const EFFORTS: readonly Effort[] = ["low", "medium", "high", "xhigh", "max"];

export interface Config {
  port: number;
  host: string;
  /** Claude model used for analysis. */
  model: string;
  /** Reasoning effort. Verification is intelligence-sensitive, so the default is `high`. */
  effort: Effort;
  /** Server-side refusal fallbacks (`fallbacks: "default"`). Disable for proxies that reject the beta. */
  fallbacks: boolean;
  /** Model for quick checks (thorough checks use `model`). */
  quickModel: string;
  /** Effort for quick checks. Low: quick reviews are about speed, and thinking was most of their wait. */
  quickEffort: Effort;
  /** Max web searches for quick checks. */
  quickSearches: number;
  /**
   * The largest picture a quick check sends Claude, in pixels (thorough checks send up to 3.75
   * million). A phone screenshot is about 3 million; at 1.2 million its text is still easy to read,
   * and it uploads in about a third of the time.
   */
  quickImagePixels: number;
  /** Model that answers Ask AI questions about a finished review. */
  askModel: string;
  /** Effort for Ask AI answers. Low: they are short chat replies, mostly from the report. */
  askEffort: Effort;
  /** Model that finds Similar Products (with prices and AI Value) and Trending Posts for a finished review. */
  findModel: string;
  /** Effort for Trending Posts. Low: they are a few searches and a list. */
  findEffort: Effort;
  /** Effort for Similar Products. High: picking good matches from other brands takes more thought (the owner asked for more in December 2026). */
  productsEffort: Effort;
  /**
   * Find them ahead of time: the first five Similar Products as soon as a review is done, Trending
   * Posts as soon as it's opened, and five more similar products ahead of each Show More, so each is
   * ready when tapped. Off: only when tapped (cheaper, but the reader waits).
   */
  findEarly: boolean;
  /**
   * How many hours HQ's Trending feed is kept before it's found again the next time it's opened
   * (each look-up costs a few cents, mostly its web searches). 0 turns the feed off.
   */
  feedHours: number;
  /**
   * How many hours pass between look-ups of this week's stories for Troolies, the game in the
   * iPhone app, and only on days when someone plays (each costs up to about 12 cents, nearly all
   * web searches). 0: the game plays with the stories it comes with.
   */
  trooliesHours: number;
  /** Model that finds them, and that checks them without being told the answers. */
  trooliesModel: string;
  /** Run Opus 5.5 (thorough reviews, and a quick review's retry on Opus) in fast mode: faster writing, about twice the price. */
  fastMode: boolean;
  /** Max web searches Claude may run per analysis (0 disables web search). */
  webSearchMaxUses: number;
  /** Max pages Claude may fetch per analysis (0 disables web fetch). */
  webFetchMaxUses: number;
  /** Max zoom-in crops Claude may request per analysis (0 disables the inspect tool). */
  maxZooms: number;
  /** Look up domain registration age via RDAP. */
  rdap: boolean;
  /** Shared knowledge base: instant matches and findings from earlier checks. */
  knowledge: boolean;
  /** Short story check, alongside each review, that recognizes a story already reviewed from a different screenshot. */
  storyTriage: boolean;
  /** Notify the troonooz iPhone app when checks started from it finish (Expo push service). */
  push: boolean;
  /** While such a check runs, update its notification at each new stage, at most this often (0: only the verdict). */
  pushStageSeconds: number;
  /** Model for story triage (low effort). It runs alongside the review, so a fast model lets a match cut in early. */
  triageModel: string;
  /** Where finished reports are persisted as JSON. */
  dataDir: string;
  /** Optional bearer token required on /api requests. */
  apiToken: string | null;
  /** Keep the reviews of people you share this computer with (through Tailscale) apart from yours and each other's. */
  people: boolean;
  /** Your Tailscale account(s), when troonooz can't read them from Tailscale itself. */
  ownerLogins: string[];
  /**
   * troonooz has a public address (off the VPN): a request with neither a personal key nor a
   * Tailscale identity is refused, instead of being taken as the owner's.
   */
  public: boolean;
  /** The most reviews someone other than the owner can start in 24 hours (0: no limit). They're paid from the owner's Claude account. */
  dailyReviews: number;
  /** Public base URL for links handed to other apps (e.g. the iPhone shortcut). Derived from the request when unset. */
  publicUrl: string | null;
  /** Serve canned sample reports instead of calling Claude (UI development only). */
  demo: boolean;
  maxFiles: number;
  maxFileBytes: number;
  /** Max images (after tiling / frame extraction) sent to Claude in one analysis. */
  maxImages: number;
  /** Frames sampled from each uploaded video when the server extracts them. */
  videoFrames: number;
  /** Reviews allowed to run at once; further requests get HTTP 429. */
  maxConcurrent: number;
  /** On a stop or restart, how long running reviews may take to finish before troonooz exits anyway. */
  shutdownSeconds: number;
}

function int(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 0) throw new Error(`${name} must be a non-negative integer (got "${raw}")`);
  return n;
}

/** A size in megapixels ("1.2"), as pixels. */
function megapixels(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return Math.round(fallback * 1_000_000);
  const n = Number.parseFloat(raw);
  if (!Number.isFinite(n) || n < 0.3 || n > 3.75) throw new Error(`${name} must be a number of megapixels from 0.3 to 3.75 (got "${raw}")`);
  return Math.round(n * 1_000_000);
}

function bool(name: string, fallback: boolean): boolean {
  const raw = process.env[name]?.trim().toLowerCase();
  if (!raw) return fallback;
  if (["1", "true", "yes", "on"].includes(raw)) return true;
  if (["0", "false", "no", "off"].includes(raw)) return false;
  throw new Error(`${name} must be a boolean (got "${raw}")`);
}

export function loadConfig(): Config {
  if (existsSync(".env")) process.loadEnvFile(".env");

  const effort = (name: string, fallback: Effort): Effort => {
    const raw = (process.env[name] ?? fallback).trim() as Effort;
    if (!EFFORTS.includes(raw)) throw new Error(`${name} must be one of ${EFFORTS.join(", ")}`);
    return raw;
  };
  const effortRaw = effort("TROONOOZ_EFFORT", "high");

  return {
    port: int("PORT", 8787),
    host: process.env.HOST ?? "127.0.0.1",
    model: process.env.TROONOOZ_MODEL?.trim() || "claude-opus-5-5",
    effort: effortRaw,
    quickModel: process.env.TROONOOZ_QUICK_MODEL?.trim() || "claude-haiku-5-5",
    quickEffort: effort("TROONOOZ_QUICK_EFFORT", "low"),
    quickSearches: int("TROONOOZ_QUICK_SEARCHES", 2),
    quickImagePixels: megapixels("TROONOOZ_QUICK_IMAGE_MP", 1.2),
    askModel: process.env.TROONOOZ_ASK_MODEL?.trim() || "claude-opus-5-5",
    askEffort: effort("TROONOOZ_ASK_EFFORT", "low"),
    findModel: process.env.TROONOOZ_FIND_MODEL?.trim() || process.env.TROONOOZ_QUICK_MODEL?.trim() || "claude-haiku-5-5",
    findEffort: effort("TROONOOZ_FIND_EFFORT", "low"),
    productsEffort: effort("TROONOOZ_PRODUCTS_EFFORT", "high"),
    findEarly: bool("TROONOOZ_FIND_EARLY", true),
    feedHours: int("TROONOOZ_FEED_HOURS", 8),
    trooliesHours: int("TROONOOZ_TROOLIES_HOURS", 20),
    trooliesModel: process.env.TROONOOZ_TROOLIES_MODEL?.trim() || process.env.TROONOOZ_FIND_MODEL?.trim() || process.env.TROONOOZ_QUICK_MODEL?.trim() || "claude-haiku-5-5",
    fastMode: bool("TROONOOZ_FAST_MODE", true),
    fallbacks: bool("TROONOOZ_FALLBACKS", true),
    webSearchMaxUses: int("TROONOOZ_WEB_SEARCH_MAX_USES", 8),
    webFetchMaxUses: int("TROONOOZ_WEB_FETCH_MAX_USES", 5),
    maxZooms: int("TROONOOZ_MAX_ZOOMS", 6),
    rdap: bool("TROONOOZ_RDAP", true),
    knowledge: bool("TROONOOZ_KNOWLEDGE", true),
    storyTriage: bool("TROONOOZ_STORY_TRIAGE", true),
    push: bool("TROONOOZ_PUSH", true),
    pushStageSeconds: int("TROONOOZ_PUSH_STAGE_SECONDS", 5),
    triageModel: process.env.TROONOOZ_TRIAGE_MODEL?.trim() || "claude-haiku-5-5",
    dataDir: process.env.TROONOOZ_DATA_DIR ?? "data",
    apiToken: process.env.TROONOOZ_API_TOKEN?.trim() || null,
    people: bool("TROONOOZ_PEOPLE", true),
    public: bool("TROONOOZ_PUBLIC", false),
    dailyReviews: Math.max(0, int("TROONOOZ_DAILY_REVIEWS", 40)),
    ownerLogins: String(process.env.TROONOOZ_OWNER_LOGIN ?? "")
      .split(",")
      .map((l: string) => l.trim())
      .filter(Boolean),
    publicUrl: process.env.TROONOOZ_PUBLIC_URL?.trim() || null,
    demo: bool("TROONOOZ_DEMO", false),
    maxFiles: int("TROONOOZ_MAX_FILES", 20),
    maxFileBytes: int("TROONOOZ_MAX_FILE_MB", 100) * 1024 * 1024,
    maxImages: int("TROONOOZ_MAX_IMAGES", 40),
    videoFrames: int("TROONOOZ_VIDEO_FRAMES", 8),
    maxConcurrent: int("TROONOOZ_MAX_CONCURRENT", 6),
    shutdownSeconds: int("TROONOOZ_SHUTDOWN_SECONDS", 120),
  };
}
