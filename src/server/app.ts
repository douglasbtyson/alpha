import Anthropic from "@anthropic-ai/sdk";
import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import sharp from "sharp";
import { createHash, timingSafeEqual } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { claimAlerts, draftAlerts, finalAlerts, sellerAlerts, siteAlerts } from "../analysis/alerts.js";
import { analyze, AnalysisError, type KnowledgeAccess, type Streamer, type TurnTiming } from "../analysis/analyzer.js";
import { ASK_LIMITS, askClaude, askParams, cleanHistory, demoAnswer } from "../analysis/ask.js";
import { currentTrending, productView, trendingView, type FindKind } from "../analysis/finds.js";
import { lookupDomain, type DomainInfo } from "../analysis/domain.js";
import { evidenceDomains, InputError, prepareEvidence, resolveDomains, type PreparedEvidence } from "../analysis/evidence.js";
import { focusCovers, formatGroups, formatStories, groupUrls, modeCovers, type KnowledgeBase, type KnownSeller, type StoryCard } from "../knowledge/base.js";
import { domainsIn, formatKnownClaims, KNOWN_CLAIMS_INTRO, passagesOf, type KnownClaim } from "../knowledge/claims.js";
import { signatureText, type StorySignature, type TriageRunner } from "../knowledge/triage.js";
import {
  isHttpUrl,
  PageCaptureSchema,
  parseBool,
  parseFocus,
  parseList,
  type AnalysisInput,
  type FrameUpload,
  type InputSource,
  type PageCapture,
  type UploadedFile,
} from "../analysis/input.js";
import { hasFfmpeg } from "../analysis/video.js";
import type { Config } from "../config.js";
import { JobStore, type Job, type JobEvent, type MatchInfo } from "./jobs.js";
import { finishedMessage, firstLine, isPushToken, receivingMessage, startedMessage, type PushMessage, type PushNotifier } from "./push.js";
import { OWNER, People, visitorOf, type Person } from "./people.js";
import { pickRecent, pickSimilar, RECENT, relatedAudit } from "./related.js";
import { ID_RE, ReportStore, SetupStore, shortcutLink, type AnalysisRecord, type SetupInfo } from "./store.js";
import { Finder, findKindOf } from "./finds.js";
import { FeedKeeper } from "./feed.js";
import { TrooliesKeeper } from "./troolies.js";
import { TrooliesPictures } from "./troolies-pictures.js";
import { Portraits, type PagePictures } from "./portraits.js";
import { boxFrom, screenshotPortrait } from "../analysis/portrait.js";
import { cleanFocus, refocusInput } from "./refocus.js";

/**
 * Each model turn in a few words, for the server log:
 * "1: 12.3s (sent 412 KB, API answers 0.6s, reply begins 0.8s, first block 1.1s, reads 21000, writes 840 tokens, web_search+submit_report, report fixed) · 2: …".
 */
export function describeTurns(turns: TurnTiming[]): string {
  const sec = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
  return turns
    .map((t, i) => {
      const parts = [
        t.sent_kb === undefined ? null : `sent ${t.sent_kb} KB`,
        t.answered_ms == null ? null : `API answers ${sec(t.answered_ms)}`,
        t.ready_ms == null ? null : `reply begins ${sec(t.ready_ms)}`,
        t.first_ms === null ? null : `first block ${sec(t.first_ms)}`,
        t.input_tokens === undefined ? null : `reads ${t.input_tokens}`,
        `writes ${t.output_tokens} tokens`,
        t.tools.length ? t.tools.join("+") : t.stop,
        t.report && t.report !== "accepted" ? `report ${t.report}` : null,
        t.speed === "fast" ? "fast" : null,
      ];
      return `${i + 1}: ${sec(t.ms)} (${parts.filter(Boolean).join(", ")})`;
    })
    .join(" · ");
}

/** What the story check (triage) found, once it has finished. */
interface StoryOutcome {
  signature: StorySignature | null;
  /** The story it most likely belongs to (high or medium confidence). */
  card: StoryCard | null;
  /** True when that match is high confidence. */
  high: boolean;
}

const here = dirname(fileURLToPath(import.meta.url));
/** public/ sits at the repo root, two levels up from src/server and dist/server. */
export const PUBLIC_DIR = join(here, "..", "..", "public");

/**
 * A fingerprint of the web app's files. Sent on every API response so a page
 * that was opened before an update can tell it is out of date and ask the
 * user to reload, instead of misreading responses it doesn't understand.
 */
export function uiVersion(dir = PUBLIC_DIR): string {
  const hash = createHash("sha256");
  const walk = (d: string) => {
    for (const entry of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = join(d, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (/\.(html|js|css)$/.test(entry.name)) hash.update(entry.name).update(readFileSync(p));
    }
  };
  try {
    walk(dir);
  } catch {
    return "unknown";
  }
  return hash.digest("hex").slice(0, 12);
}

export interface AppDeps {
  config: Config;
  /** Null when the Claude client could not be created; analyses then fail with a clear message. */
  streamer: Streamer | null;
  /** Whether Claude credentials appear to be configured (shown by /api/health and the UI banner). */
  claudeConfigured?: boolean;
  store: ReportStore;
  jobs: JobStore;
  /** Shared knowledge base (instant matches, earlier findings); null when disabled. */
  knowledge?: KnowledgeBase | null;
  /** Story triage before the full analysis; null when disabled. */
  triage?: TriageRunner | null;
  /** Notifies the iPhone app when checks started from it finish; null when off. */
  push?: PushNotifier | null;
  /** Who is asking: you, or someone you share troonooz with through Tailscale. Without it, everyone is you. */
  people?: People | null;
  /**
   * Reads a page's own picture, for a review's portrait and the Trending feed's stories (index.ts
   * passes the real reader). Without it, portraits come from the screenshot and stories have no picture.
   */
  pictures?: PagePictures | null;
  log?: (msg: string) => void;
}

function friendlyError(err: unknown, model: string, configured: boolean): { code: string; message: string; internal: boolean } {
  if (err instanceof InputError) return { code: "input", message: err.message, internal: false };
  if (err instanceof AnalysisError) return { code: err.code, message: err.message, internal: false };
  if (err instanceof Anthropic.AuthenticationError) {
    return { code: "auth", message: "The Anthropic API rejected the server's credentials. Check ANTHROPIC_API_KEY.", internal: false };
  }
  if (err instanceof Anthropic.PermissionDeniedError) {
    return { code: "permission", message: `This API key is not permitted to use ${model} or one of the requested features.`, internal: false };
  }
  if (err instanceof Anthropic.NotFoundError) {
    return { code: "model_not_found", message: `Model "${model}" was not found or is not available to this API key.`, internal: false };
  }
  if (err instanceof Anthropic.RateLimitError) {
    return { code: "rate_limited", message: "The Anthropic API rate limit was reached. Wait a minute and try again.", internal: false };
  }
  if (err instanceof Anthropic.BadRequestError) {
    return { code: "bad_request", message: `The Anthropic API rejected the request: ${err.message}`, internal: false };
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return { code: "network", message: "Could not reach the Anthropic API. Check the server's network connection.", internal: false };
  }
  if (err instanceof Anthropic.APIError) {
    const status = err.status ?? 0;
    if (status === 529 || status >= 500) {
      return { code: "overloaded", message: "The Anthropic API is temporarily overloaded or unavailable. Try again shortly.", internal: false };
    }
    return { code: "api", message: `Anthropic API error ${status}: ${err.message}`, internal: false };
  }
  if (err instanceof Anthropic.AnthropicError) {
    // Raised by the SDK before or after the HTTP call, e.g. when no credentials can be resolved.
    const hint = configured ? "" : " Set ANTHROPIC_API_KEY on the server and restart it.";
    // Keep it readable: some client errors quote the model's whole output.
    const text = err.message.length > 240 ? `${err.message.slice(0, 240).trimEnd()}\u2026` : err.message.replace(/\.?\s*$/, ".");
    return { code: "client", message: `Claude client error: ${text}${hint}`, internal: false };
  }
  return { code: "internal", message: "Something went wrong while analyzing. Check the server log for details.", internal: true };
}

function tokenMatches(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

interface FrameInfo {
  video?: unknown;
  time?: unknown;
  duration?: unknown;
}

export function createApp(deps: AppDeps): express.Express {
  const { config, store, jobs } = deps;
  const log = deps.log ?? ((m: string) => console.log(m));
  const kb = deps.knowledge ?? null;
  const people = deps.people ?? new People(config.dataDir, { enabled: false });
  // The app's Double-tap review page: the shared shortcut's link, and when the shortcut last sent a review.
  const setup = new SetupStore(config.dataDir);
  const setupInfo = async (person: string | null): Promise<SetupInfo> => {
    const info = await setup.get(person);
    // Reviews saved before troonooz noted the shortcut's use count too.
    const saved = store.lastShortcutAudit(person);
    const last = [info.last_shortcut_at, saved].filter((t): t is string => t !== null).sort().at(-1) ?? null;
    return { ...info, last_shortcut_at: last };
  };
  const version = uiVersion();
  const claudeConfigured = deps.claudeConfigured ?? deps.streamer !== null;
  const finder = new Finder({ config, store, streamer: deps.streamer, log });
  const portraits = new Portraits(store, deps.pictures ?? null, log);
  const feed = new FeedKeeper({ config, store, streamer: deps.streamer, log, pageImage: deps.pictures?.pageImage ?? null });
  const troolies = new TrooliesKeeper({ config, streamer: deps.streamer, log });
  const trooliesPictures = new TrooliesPictures({ dataDir: config.dataDir, pageImage: config.demo ? null : (deps.pictures?.pageImage ?? null), log });
  /** Where the app loads a review's portrait from: its version is in the address, so a better one is loaded when it arrives. */
  const portraitUrl = (id: string, v: number | null | undefined) => `/api/reports/${id}/portrait?v=${v ?? 0}`;
  const app = express();
  app.disable("x-powered-by");

  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Frame-Options", "DENY");
    // Browser extensions call the API cross-origin; allow only extension origins.
    const origin = req.headers.origin;
    if (origin && /^(chrome|moz|safari-web)-extension:\/\//.test(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    }
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    if (req.path.startsWith("/api/")) res.setHeader("X-Troonooz-UI", version);
    next();
  });

  /** Turns a new review away (and says so) while the server restarts or too many are running. */
  const refuseIfBusy = (res: Response): boolean => {
    if (jobs.draining) {
      res.setHeader("Retry-After", "30");
      res.status(503).json({ error: "restarting", message: "troonooz is restarting to update. Try again in a minute." });
      return true;
    }
    if (jobs.runningCount() >= config.maxConcurrent) {
      res.status(429).json({ error: "busy", message: `Too many reviews are running (up to ${config.maxConcurrent} at once). Try again in a minute.` });
      return true;
    }
    if (overDailyLimit(res)) {
      res.status(429).json({ error: "daily_limit", message: `You've reached this troonooz's limit of ${config.dailyReviews} reviews in 24 hours. Try again later.` });
      return true;
    }
    return false;
  };
  /**
   * Whether someone other than the owner has used up their reviews for the last 24 hours
   * (TROONOOZ_DAILY_REVIEWS; the owner pays for them, and off the VPN anyone invited can reach
   * troonooz from anywhere). Reviews in progress count too.
   */
  const overDailyLimit = (res: Response): boolean => {
    const person = who(res);
    if (person.owner || !person.id || config.dailyReviews <= 0) return false;
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const made = store.list(Number.MAX_SAFE_INTEGER, person.id).filter((r) => r.created_at >= since).length;
    const running = jobs.list().filter((j) => j.person === person.id && j.status === "running").length;
    return made + running >= config.dailyReviews;
  };

  /** The secret a request carries: a personal key, or the server's API token. */
  const givenToken = (req: Request): string => {
    const header = req.headers.authorization ?? "";
    const bearer = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    // EventSource and images cannot send headers, so ?token= is accepted too.
    return bearer || (typeof req.query.token === "string" ? req.query.token.trim() : "");
  };

  // Wrong keys and invite codes, lately: past a few dozen a minute, guessing is turned away for a while.
  const misses: number[] = [];
  const MISS_WINDOW_MS = 60_000;
  const MISS_LIMIT = 30;
  const missed = () => void misses.push(Date.now());
  const tooManyMisses = (): boolean => {
    while (misses.length && misses[0]! < Date.now() - MISS_WINDOW_MS) misses.shift();
    return misses.length >= MISS_LIMIT;
  };

  type Asker = { person: Person; via: "key" | "token" | "tailscale" | "local" } | { refuse: "unauthorized" | "key_required" | "slow_down" };
  /**
   * Who is asking (see people.ts). In order: a personal key (troonooz off the VPN); the server's
   * API token, if one is set; who Tailscale says it is; and, with none of those, the owner, on
   * this computer itself, unless troonooz has a public address (TROONOOZ_PUBLIC), where a request
   * that says nothing about who sent it could be anyone's and is refused.
   */
  const asker = async (req: Request): Promise<Asker> => {
    const given = givenToken(req);
    let via: "token" | "tailscale" | "local" = "local";
    if (given) {
      if (tooManyMisses()) return { refuse: "slow_down" };
      const keyed = people.byKey(given);
      if (keyed) return { person: keyed, via: "key" };
      if (!config.apiToken || !tokenMatches(given, config.apiToken)) {
        missed();
        return { refuse: "unauthorized" };
      }
      via = "token";
    } else if (config.apiToken) return { refuse: "unauthorized" };
    const visitor = visitorOf(req);
    if (visitor) return { person: await people.identify(visitor), via: via === "token" ? "token" : "tailscale" };
    if (config.public && via !== "token") return { refuse: "key_required" };
    return { person: OWNER, via };
  };
  const REFUSALS = {
    unauthorized: [401, "This troonooz doesn't know this key. Ask its owner for a new connect link (or check the API token)."],
    key_required: [401, "This troonooz needs an invite. Ask its owner for a connect link."],
    slow_down: [429, "Too many wrong keys were tried just now. Try again in a minute."],
  } as const;

  /**
   * Works out who is asking, and refuses anyone it can't place: every route below only shows and
   * changes that person's own reviews.
   */
  const requireAuth = (req: Request, res: Response, next: NextFunction) => {
    asker(req).then((a) => {
      if ("refuse" in a) {
        const [status, message] = REFUSALS[a.refuse];
        res.status(status).json({ error: a.refuse, message });
        return;
      }
      if (a.person.blocked) {
        res.status(403).json({ error: "blocked", message: "The owner of this troonooz has turned off your access." });
        return;
      }
      res.locals.person = a.person;
      res.locals.via = a.via;
      next();
    }, next);
  };
  /** Who is asking (set by requireAuth). */
  const who = (res: Response): Person => (res.locals.person as Person | undefined) ?? OWNER;
  /** Whether this finished review is the asker's own. */
  const mine = (res: Response, id: string): boolean => store.owns(id, who(res).id);
  /** Whether this job is the asker's own. */
  const theirs = (res: Response, job: Job): boolean => job.person === who(res).id;

  /** The address other apps should open: TROONOOZ_PUBLIC_URL, else what the request came in on (proxy-aware). */
  const baseUrl = (req: Request): string => {
    if (config.publicUrl) return config.publicUrl.replace(/\/+$/, "");
    const first = (v: unknown) => String(v ?? "").split(",")[0]!.trim();
    const host = first(req.headers["x-forwarded-host"]) || req.headers.host || `${config.host}:${config.port}`;
    // Tailscale serves *.ts.net over https and proxies to plain http locally.
    const proto = first(req.headers["x-forwarded-proto"]) || (/\.ts\.net(:\d+)?$/i.test(host) ? "https" : req.protocol);
    return `${proto}://${host}`;
  };

  app.get("/api/health", async (req, res) => {
    const a = await asker(req);
    const person = "refuse" in a ? null : a.person;
    const basics = {
      ok: true,
      app: "troonooz",
      ui_version: version,
      demo: config.demo,
      claude_configured: claudeConfigured,
      auth_required: config.apiToken !== null,
      /** This server gives each person's app a personal key (POST /api/key) and takes invites (POST /api/join). */
      keys: true,
      /** Whether troonooz has a public address: no Tailscale needed, but a key is. */
      public: config.public,
    };
    // Someone troonooz can't place learns only that this is troonooz and that it needs a key.
    if (!person) {
      res.json({ ...basics, key_required: true });
      return;
    }
    res.json({
      ...basics,
      /** The address this server puts in links for other apps (see TROONOOZ_PUBLIC_URL). */
      base_url: baseUrl(req),
      model: config.demo ? "demo" : config.model,
      quick_model: config.demo ? "demo" : config.quickModel,
      web_research: config.webSearchMaxUses > 0 || config.webFetchMaxUses > 0,
      server_video: await hasFfmpeg(),
      knowledge: kb ? { enabled: true, ...kb.stats() } : { enabled: false },
      push: deps.push ? { enabled: true, devices: deps.push.countFor(person.id) } : { enabled: false },
      /** Whether this is the owner, or someone they share troonooz with (whose reviews are kept apart), and how troonooz knows: their key, Tailscale, or this computer. */
      you: { owner: person.owner, name: person.name, blocked: person.blocked, via: "refuse" in a ? null : a.via },
      limits: { max_files: config.maxFiles, max_file_mb: Math.round(config.maxFileBytes / 1048576), max_images: config.maxImages },
    });
  });

  /**
   * A personal key for this device, so the app works without Tailscale from now on (the owner asked
   * in December 2026 to take troonooz off the VPN). Given only to someone Tailscale vouches for
   * right now: an app that already has a key keeps it, and anyone new needs an invite.
   */
  app.post("/api/key", requireAuth, async (_req, res) => {
    if (res.locals.via !== "tailscale") {
      res.status(409).json({ error: "not_needed", message: "A key is given to an app that reaches troonooz through Tailscale. This one already has one, or needs an invite." });
      return;
    }
    const key = await people.issueKey(who(res));
    if (!key) {
      res.status(503).json({ error: "try_later", message: "troonooz couldn't place you just now. Try again in a minute." });
      return;
    }
    res.json({ key });
  });

  /** The owner invites someone: a one-time code for their connect link, good for a week. Body: { name }. */
  app.post("/api/people/invite", requireAuth, express.json({ limit: "4kb" }), async (req, res) => {
    if (!who(res).owner) {
      res.status(403).json({ error: "owner_only", message: "Only the owner of this troonooz can invite people." });
      return;
    }
    const name = str(((req.body ?? {}) as { name?: unknown }).name).replace(/\s+/g, " ").trim();
    const made = await people.invite(name);
    if (!made) {
      res.status(429).json({ error: "too_many", message: "Too many invites are waiting to be used. They run out after a week." });
      return;
    }
    res.json(made);
  });

  /** Someone opens their invite: the code is used up, and their app gets its key. Body: { code }. Needs no key, by its nature. */
  app.post("/api/join", express.json({ limit: "4kb" }), async (req, res) => {
    if (tooManyMisses()) {
      res.status(429).json({ error: "slow_down", message: REFUSALS.slow_down[1] });
      return;
    }
    const joined = await people.join(str(((req.body ?? {}) as { code?: unknown }).code).trim());
    if (!joined) {
      missed();
      res.status(404).json({ error: "invite", message: "This invite was already used or has run out. Ask for a new one." });
      return;
    }
    res.json({ key: joined.key, name: joined.person.name });
  });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.maxFileBytes, files: config.maxFiles + 64, fields: 40, fieldSize: 4 * 1024 * 1024 },
  }).fields([
    { name: "files", maxCount: config.maxFiles },
    { name: "frames", maxCount: 64 },
  ]);

  const multipart = (req: Request, res: Response, next: NextFunction, then: () => void) => {
    upload(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
        const message =
          err.code === "LIMIT_FILE_SIZE"
            ? `A file is larger than the ${Math.round(config.maxFileBytes / 1048576)} MB limit.`
            : `Upload rejected: ${err.message}`;
        res.status(status).json({ error: "upload", message });
        return;
      }
      if (err) return next(err);
      then();
    });
  };

  app.post("/api/analyze", requireAuth, (req, res, next) => multipart(req, res, next, () => handleAnalyze(req, res)));

  /**
   * For the iPhone shortcut (and other one-tap clients): the screenshot is the
   * raw request body ("Request Body: File" in Shortcuts), options are query
   * parameters, quick mode is the default, and the reply carries an absolute
   * open_url to show the result. Text bodies (a shared link or text) work too,
   * and so does the same multipart form /api/analyze takes.
   */
  const rawBody = express.raw({ type: () => true, limit: config.maxFileBytes });
  app.post("/api/scan", requireAuth, (req, res, next) => {
    const q = req.query as Record<string, unknown>;
    if (req.is("multipart/form-data")) {
      multipart(req, res, next, () => {
        const body = (req.body ?? {}) as Record<string, unknown>;
        body.source ??= "shortcut";
        res.locals.direct = true;
        body.mode ??= typeof q.mode === "string" ? q.mode : "quick";
        handleAnalyze(req, res);
      });
      return;
    }
    // Back Tap: the iPhone says so the moment the screenshot starts arriving, before it has finished
    // uploading (the owner asked for this in December 2026). The review is set up now, so tapping the
    // banner opens its page straight away, and it fills in once the screenshot is in. (When troonooz
    // is busy or restarting, nothing is set up, and the upload is turned away as before.)
    const early = !jobs.draining && jobs.runningCount() < config.maxConcurrent && !overDailyLimit(res) ? jobs.create(who(res).id) : null;
    if (early) {
      early.progress({ type: "status", message: "Receiving the screenshot" });
      if (deps.push) void deps.push.send(receivingMessage(early), early.person);
    }
    // The upload didn't make it: the review ends, and the banner says why.
    const refuse = (status: number, error: string, message: string) => {
      res.status(status).json({ error, message });
      if (!early) return;
      early.fail(error, message);
      const done = finishedMessage(early, () => null);
      if (deps.push && done) void deps.push.send({ ...done, replaces: early.id }, early.person);
    };
    rawBody(req, res, (err: unknown) => {
      if (err) {
        const tooBig = (err as { type?: string }).type === "entity.too.large";
        refuse(tooBig ? 413 : 400, "upload", tooBig ? `The screenshot is larger than the ${Math.round(config.maxFileBytes / 1048576)} MB limit.` : "Could not read the upload.");
        return;
      }
      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buf.length === 0) {
        refuse(400, "input", "No screenshot received. In the shortcut's Get Contents of URL action, set Method to POST and Request Body to File (the screenshot).");
        return;
      }
      if (!early && refuseIfBusy(res)) return;
      const type = String(req.headers["content-type"] ?? "application/octet-stream").split(";")[0]!.trim().toLowerCase();
      const shared = type.startsWith("text/") ? buf.toString("utf8").trim() : "";
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const input: AnalysisInput = {
        files: type.startsWith("text/") ? [] : [{ name: `iphone-screenshot-${stamp}.png`, mimeType: type, buffer: buf }],
        frames: [],
        imageUrls: [],
        text: shared && !isHttpUrl(shared) ? shared : "",
        urls: shared && isHttpUrl(shared) ? [shared] : [],
        page: null,
        focus: parseFocus(q.focus),
        webResearch: parseBool(q.web, true),
        source: "shortcut",
        direct: true,
        mode: q.mode === "thorough" ? "thorough" : "quick",
      };
      const job = early ?? jobs.create(who(res).id);
      res.status(202).json(jobLinks(job, req));
      void runJob(job, input, { reuse: parseBool(q.reuse, true) });
    });
  });

  const handleAnalyze = (req: Request, res: Response) => {
    if (refuseIfBusy(res)) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const fileMap = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
    const toUpload = (f: Express.Multer.File): UploadedFile => ({
      name: f.originalname.slice(0, 200) || "upload",
      mimeType: f.mimetype,
      buffer: f.buffer,
    });

    let page: PageCapture | null = null;
    if (str(body.page).trim()) {
      try {
        const parsed = PageCaptureSchema.safeParse(JSON.parse(str(body.page)));
        if (parsed.success) page = parsed.data;
      } catch {
        res.status(400).json({ error: "input", message: "The page field must be JSON." });
        return;
      }
    }

    let frameInfo: FrameInfo[] = [];
    if (str(body.frame_info).trim()) {
      try {
        const parsed = JSON.parse(str(body.frame_info)) as unknown;
        if (Array.isArray(parsed)) frameInfo = parsed as FrameInfo[];
      } catch {
        res.status(400).json({ error: "input", message: "frame_info must be a JSON array." });
        return;
      }
    }
    const frames: FrameUpload[] = (fileMap.frames ?? []).map((f, i) => {
      const info = frameInfo[i] ?? {};
      const time = Number(info.time);
      const duration = Number(info.duration);
      return {
        ...toUpload(f),
        video: (typeof info.video === "string" && info.video.trim().slice(0, 200)) || "video",
        time: Number.isFinite(time) && time >= 0 ? time : i,
        duration: Number.isFinite(duration) && duration > 0 ? duration : null,
      };
    });

    const sourceRaw = str(body.source);
    const source: InputSource =
      sourceRaw === "web" || sourceRaw === "extension" || sourceRaw === "shortcut" || sourceRaw === "app" ? sourceRaw : "api";
    const input: AnalysisInput = {
      files: (fileMap.files ?? []).map(toUpload),
      frames,
      imageUrls: parseList(body.image_urls).filter(isHttpUrl),
      text: str(body.text),
      urls: parseList(body.urls).filter(isHttpUrl),
      page,
      focus: parseFocus(body.focus),
      webResearch: parseBool(body.web, true),
      source,
      ...(res.locals.direct === true ? { direct: true } : {}),
      mode: str(body.mode) === "quick" ? "quick" : "thorough",
    };

    const job = jobs.create(who(res).id);
    res.status(202).json(jobLinks(job, req));
    void runJob(job, input, { reuse: parseBool(body.reuse, true) });
  };

  const jobLinks = (job: Job, req: Request) => {
    const base = baseUrl(req);
    return {
      id: job.id,
      events_url: `/api/jobs/${job.id}/events`,
      report_url: `/api/reports/${job.id}`,
      view_url: `/#/report/${job.id}`,
      open_url: `${base}/#/report/${job.id}`,
      /** Opens the check in the troonooz iPhone app, which learns this server's address from the link. */
      app_url: `troonooz://report/${job.id}?server=${encodeURIComponent(base)}`,
    };
  };

  /** RDAP through the knowledge base's cache, when there is one. */
  const domainLookup = async (domain: string): Promise<DomainInfo> => {
    const cached = kb?.cachedDomain(domain);
    if (cached) return cached;
    const info = await lookupDomain(domain);
    kb?.saveDomain(info);
    return info;
  };

  /**
   * Runs a check. If it came from the iPhone, the phone gets a notification: "Analyzing…" at once
   * for Back Tap, then one as the check reaches each stage, then the verdict, all as one
   * notification that keeps being replaced.
   */
  const runJob = async (...args: Parameters<typeof runCheck>) => {
    const [job, input] = args;
    // Proof for the app's setup checklist that the Back Tap shortcut works.
    if (input.source === "shortcut") setup.noteShortcut(new Date(), job.person, input.direct ? "direct" : "app").catch((err) => log(`[troonooz] could not note the shortcut's use: ${String(err)}`));
    const push = input.source === "shortcut" || input.source === "app" ? deps.push : null;
    // Cancelled while its screenshot was still arriving: nothing to review.
    if (job.status !== "running") {
      const message = finishedMessage(job, (id) => store.summary(id));
      if (push && message) await push.send({ ...message, replaces: job.id }, job.person);
      return;
    }
    // Back Tap runs in another app, so say straight away that the screenshot arrived.
    const opening = input.source === "shortcut" ? startedMessage(job) : undefined;
    const gapMs = Math.max(0, config.pushStageSeconds * 1000);
    // Follows the review for the iPhone: its stages, and the verdict as soon as Claude has written it.
    const stages = push ? push.followStages(job, gapMs, { opening }) : null;
    let early: PushMessage | null = null;
    try {
      await runCheck(...args);
    } finally {
      early = (await stages?.stop())?.early ?? null;
    }
    if (push) {
      const message = finishedMessage(job, (id) => store.summary(id));
      // The phone already shows this verdict (sent as soon as it was written): replace it quietly, so
      // it doesn't sound twice. Tapping it now opens the finished report.
      // (The same verdict: its title and headline. The alerts under it may have settled since.)
      const same = Boolean(early && message && early.title === message.title && firstLine(early.body) === firstLine(message.body));
      if (message) await push.send({ ...message, replaces: job.id, ...(same ? { quiet: true } : {}) }, job.person);
    }
  };

  const runCheck = async (
    job: Job,
    input: AnalysisInput,
    opts: { reuse: boolean; evidence?: PreparedEvidence; linkTo?: string; signature?: StorySignature | null },
  ) => {
    const started = Date.now();
    const status = (message: string) => job.progress({ type: "status", message });
    // HQ shows the screenshot's portrait while the review runs (the owner asked for this in December 2026).
    job.shot = input.files.find((f) => f.mimeType.toLowerCase().startsWith("image/"))?.buffer ?? null;
    const mode = input.mode ?? "thorough";
    let prepareMs = 0;
    let reuseMs = 0;
    const time = async <T>(fn: () => Promise<T>, add: (ms: number) => void): Promise<T> => {
      const t = Date.now();
      try {
        return await fn();
      } finally {
        add(Date.now() - t);
      }
    };
    // Kept if the review fails, so the app's Try again can run it again without a new upload.
    let prepared: PreparedEvidence | null = opts.evidence ?? null;
    try {
      if (!deps.streamer) {
        throw new AnalysisError(
          "incomplete",
          "No Claude credentials are configured on the server. Set ANTHROPIC_API_KEY (or run in demo mode with TROONOOZ_DEMO=1).",
        );
      }
      let evidence = opts.evidence;
      if (!evidence) {
        status("Preparing evidence");
        evidence = await time(() => prepareEvidence(input, config, status), (ms) => (prepareMs += ms));
      }
      if (job.cancelled) return;
      prepared = evidence;
      const ev: PreparedEvidence = evidence;
      const reuseStarted = Date.now();

      // Layer 1: the same content was already checked recently.
      if (kb && opts.reuse && evidence.matchable) {
        status("Looking for earlier reviews of the same content");
        // Only your own earlier reviews: people you share troonooz with each have their own.
        const allow = (id: string) => store.owns(id, job.person);
        const m = await kb.findMatch(evidence.fingerprints, { focus: input.focus, webResearch: input.webResearch, demo: config.demo, mode, allow });
        const summary = m ? store.summary(m.id) : null;
        if (m && summary) {
          job.matched(
            {
              id: m.id,
              created_at: m.createdAt,
              matched_on: m.matchedOn,
              headline: summary.headline,
              rating: summary.rating,
              trust_score: summary.trust_score,
              thumbnail: summary.thumbnail,
            },
            { input, evidence, linkTo: m.id, signature: null },
          );
          log(`[troonooz] ${job.id} matched earlier report ${m.id} (${m.matchedOn.join(", ")})`);
          return;
        }
      }

      // Layer 1.5: the same story, recognized from a different screenshot, crop, or caption. This
      // runs alongside the rest of the review, not before it, so it adds no wait. A confident match to
      // a review that can be reused stops the fresh review (unless it is already writing its report);
      // a likely match is added as context, at the start if it is ready by then, else at the next turn.
      let linkTo: string | null = opts.linkTo ?? null;
      let signature: StorySignature | null = opts.signature ?? null;
      const stopper = new AbortController();
      // Cancelling the review (HQ's orange ✕) stops Claude too.
      job.stopWith(stopper);
      const side: { story: StoryOutcome | null; stoppedFor: MatchInfo | null; writing: boolean; ms: number; leadSent: boolean } = {
        story: null,
        stoppedFor: null,
        writing: false,
        ms: 0,
        leadSent: false,
      };
      /**
       * What the claim database and earlier reviews already know about this material, as it comes to
       * be known (the owner asked for this in December 2026): confirmed claims the material makes, and
       * sellers found untrustworthy. Each is shown on HQ's in-progress block at once, and given to
       * Claude so it needn't research it again: at the start when known by then, else at its next turn.
       */
      const facts: { claims: KnownClaim[]; pending: KnownClaim[]; sellers: KnownSeller[] } = { claims: [], pending: [], sellers: [] };
      const learn = (passages: string[], domains: string[], from: string, lateSellers = false) => {
        if (!kb) return;
        const claims = kb.knownClaims(passages, { demo: config.demo, confirmedOnly: true }).filter((c) => !facts.claims.some((x) => x.text === c.text));
        const sellers = kb.knownBadSellers(domains, { demo: config.demo });
        facts.claims.push(...claims);
        facts.pending.push(...claims);
        if (lateSellers) facts.sellers.push(...sellers);
        job.alert([...claimAlerts(claims), ...sellerAlerts(sellers)]);
        if (claims.length || sellers.length) {
          log(
            `[troonooz] ${job.id} claim database: ${claims.length} confirmed claim(s), ${sellers.length} untrustworthy seller(s) known from ${from}, ${((Date.now() - started) / 1000).toFixed(1)}s in`,
          );
        }
      };
      /** The confirmed claims not yet given to Claude, as text with the pages that back them. */
      const takeClaims = (): { text: string; urls: string[] } | null => {
        const claims = facts.pending.splice(0);
        return claims.length ? { text: formatKnownClaims(claims), urls: claims.flatMap((c) => c.sources) } : null;
      };
      const readable = evidence.images.length + evidence.remoteImages.length > 0 || Boolean(evidence.text || evidence.page?.text || evidence.page?.selection);
      const triage = deps.triage;
      const triageTask =
        kb && triage && config.storyTriage && opts.reuse && !linkTo && readable && kb.storyCount(config.demo) > 0
          ? (async () => {
              const t0 = Date.now();
              try {
                const t = await triage(
                  ev,
                  (text) => kb.findStories(text, { demo: config.demo }),
                  // What the material says, as soon as it's described: is any of it already confirmed?
                  (sig) => {
                    try {
                      learn([...sig.claims, sig.description, ...passagesOf(sig.description)], domainsIn(signatureText(sig)), "the story check", true);
                    } catch (err) {
                      log(`[troonooz] ${job.id} claim database lookup skipped: ${(err as Error).message}`);
                    }
                  },
                );
                log(
                  `[troonooz] ${job.id} triage: ${t.candidates.length} candidate(s), ${t.verdict?.storyId ? `${t.verdict.confidence} match ${t.verdict.storyId}` : "no match"} in ${((Date.now() - t0) / 1000).toFixed(1)}s (${t.usage.input_tokens + t.usage.cache_read_input_tokens} in / ${t.usage.output_tokens} out tokens)`,
                );
                const card = (t.verdict?.storyId && t.candidates.find((c) => c.id === t.verdict!.storyId)) || null;
                const high = Boolean(card && t.verdict!.confidence === "high");
                let match: MatchInfo | null = null;
                if (card && high) {
                  const usable =
                    card.reusable && (!input.webResearch || card.webResearch) && focusCovers(card.focus, input.focus) && modeCovers(card.mode, mode);
                  // Shown instead of a fresh review only when it's the same person's.
                  const summary = usable && store.owns(card.latestReport, job.person) ? store.summary(card.latestReport) : null;
                  if (summary) {
                    match = {
                      id: card.latestReport,
                      created_at: summary.created_at,
                      matched_on: ["story"],
                      headline: summary.headline,
                      rating: summary.rating,
                      trust_score: summary.trust_score,
                      thumbnail: summary.thumbnail,
                      // How many of this person's own reviews the story has (other people's stay theirs).
                      story: {
                        id: card.id,
                        title: card.title,
                        checks: kb.storyOf(card.latestReport)?.members.filter((m) => store.owns(m.id, job.person)).length ?? card.checks,
                        reason: t.verdict!.reason,
                      },
                    };
                  }
                }
                side.story = { signature: t.signature, card, high };
                if (match && !side.writing && job.status === "running") {
                  side.stoppedFor = match;
                  stopper.abort();
                }
              } catch (err) {
                // Triage only saves work; never let it stop a check.
                log(`[troonooz] ${job.id} story triage skipped: ${(err as Error).message}`);
              } finally {
                side.ms = Date.now() - t0;
              }
            })()
          : null;
      /** Shows the earlier review a story match pointed to, instead of finishing a fresh one. */
      const showStoryMatch = (match: MatchInfo) => {
        job.matched(match, { input, evidence: ev, linkTo: match.id, signature: side.story?.signature ?? null });
        log(`[troonooz] ${job.id} matched story ${match.story?.id} (latest report ${match.id})`);
      };

      reuseMs = Date.now() - reuseStarted;
      evidence.domains = await time(() => resolveDomains(ev, config, status, domainLookup), (ms) => (prepareMs += ms));
      if (side.stoppedFor) return showStoryMatch(side.stoppedFor);
      // A story recognized by now goes into the review's evidence from the start.
      const storyLeads: StoryCard[] = side.story?.card ? [side.story.card] : [];
      if (side.story?.card) side.leadSent = true;
      if (side.story?.high && side.story.card) linkTo = side.story.card.latestReport;
      const relatedStarted = Date.now();

      // A store's own website registered days ago is worth saying at once.
      job.alert(siteAlerts(evidence.domains));

      // Layer 2: what earlier checks found about the same entities.
      let knowledge: KnowledgeAccess | undefined;
      evidence.knownClaims = null;
      if (kb) {
        const demo = config.demo;
        // The claim database: confirmed claims in the material's own words (pasted text, a page), and sellers at its websites.
        const page = evidence.page;
        try {
          learn(
            [...passagesOf(evidence.text), ...(page ? [page.title, ...passagesOf(page.selection || (page.text ?? "").slice(0, 6000))] : [])].filter(Boolean),
            evidenceDomains(evidence),
            "the material",
          );
        } catch (err) {
          log(`[troonooz] ${job.id} claim database lookup skipped: ${(err as Error).message}`);
        }
        const confirmed = takeClaims();
        if (confirmed) {
          evidence.knownClaims = confirmed.text;
          const n = facts.claims.length;
          status(`Found ${n} claim${n === 1 ? "" : "s"} already confirmed by earlier reviews`);
        }
        const related = await kb.related(evidence.fingerprints, evidenceDomains(evidence), { demo });
        const stories = [...storyLeads];
        for (const c of kb.storiesOfReports([...(await kb.reportsSharing(evidence.fingerprints, demo)), ...(linkTo ? [linkTo] : [])])) {
          if (!stories.some((x) => x.id === c.id)) stories.push(c);
        }
        const parts = [stories.length ? formatStories(stories) : "", related.length ? formatGroups(related) : ""].filter(Boolean);
        if (parts.length) {
          evidence.priorFindings = parts.join("\n");
          const n = stories.length + related.length;
          status(`Found ${n} related item${n === 1 ? "" : "s"} from earlier reviews`);
        }
        knowledge = {
          search: (query, kind) => {
            const storyHits = kind === "any" ? kb.findStories(query, { demo, limit: 3 }) : [];
            const groups = kb.search(query, kind, { demo });
            const text = [storyHits.length ? formatStories(storyHits) : "", groups.length ? formatGroups(groups) : ""].filter(Boolean).join("\n");
            return { text, urls: groupUrls(groups), count: storyHits.length + groups.length };
          },
          priorUrls: [...groupUrls(related), ...(confirmed?.urls ?? [])],
        };
      }

      prepareMs += Date.now() - relatedStarted;
      status(config.demo ? "Running demo analysis (sample data)" : mode === "quick" ? "Running a troonooz analysis" : "Analyzing with Claude");
      // A story recognized after the review started joins it at its next turn, if it takes another.
      const lateContext = () => {
        const parts: string[] = [];
        const card = side.story?.card;
        if (card && !side.leadSent) {
          side.leadSent = true;
          parts.push(
            "Prior troonooz findings that arrived during this review: a story reviewed before that may be the same as this material. " +
              "It is a dated lead, not a verified fact: reuse what is recent and well sourced, and re-verify anything stale, thin, or disputed.\n" +
              formatStories([card]),
          );
        }
        // Confirmed claims and untrustworthy sellers recognized after the review started.
        const confirmed = takeClaims();
        if (confirmed) parts.push(`${KNOWN_CLAIMS_INTRO}\n${confirmed.text}`);
        const sellers = facts.sellers.splice(0);
        if (sellers.length) {
          parts.push(
            "Sellers that earlier troonooz reviews found untrustworthy, if the material is really from them (dated leads: re-verify anything stale or thin):\n" +
              sellers.map((x, i) => `${i + 1}. SELLER: ${x.name} (${x.domain}) \u2192 ${x.verdict}. Last checked ${x.lastChecked.slice(0, 10)}. ${x.summary.slice(0, 400)}`).join("\n"),
          );
        }
        return parts.length ? { text: parts.join("\n\n"), urls: confirmed?.urls ?? [] } : null;
      };
      const run = (model?: string) =>
        analyze(
          evidence!,
          {
            focus: input.focus,
            webResearch: input.webResearch,
            source: input.source,
            knowledge,
            mode,
            model,
            refocus: input.refocus ?? null,
            signal: stopper.signal,
            lateContext,
            note: (line) => log(`[troonooz] ${job.id} ${line}`),
          },
          config,
          deps.streamer!,
          (e) => {
            if (e.type === "writing") side.writing = true;
            // What the report finds as it's written (a false claim, an untrustworthy seller) shows at once;
            // what it finds overrules what earlier reviews had established about the same claim.
            if (e.type === "draft") {
              // Nothing to verify: the review is irrelevant, so it stops here and nothing is kept
              // (the owner asked for this in December 2026).
              if (e.draft.settled && e.draft.rating === "nothing_to_check") {
                if (job.irrelevant()) log(`[troonooz] ${job.id} stopped as irrelevant ${((Date.now() - started) / 1000).toFixed(1)}s in: nothing to verify`);
                return;
              }
              job.overrule(e.draft);
              job.alert(draftAlerts(e.draft));
            }
            job.progress(e);
          },
        );
      let result;
      try {
        try {
          result = await run();
        } catch (err) {
          // A confident story match turned up while this review was researching: show that instead.
          if (side.stoppedFor && err instanceof AnalysisError && err.code === "cancelled") return showStoryMatch(side.stoppedFor);
          throw err;
        }
      } catch (err) {
        // The quick model has no server-side refusal fallback, and it sometimes can't write a report that
        // passes the format check even when asked to fix it: retry either kind of failure on the main model.
        if (!(err instanceof AnalysisError && (err.code === "refusal" || err.code === "invalid_output") && mode === "quick" && config.quickModel !== config.model)) throw err;
        log(`[troonooz] ${job.id} quick review ${err.code === "refusal" ? "declined by" : "failed the format check on"} ${config.quickModel}; retrying on ${config.model}`);
        status(`Retrying with ${config.model}`);
        try {
          result = await run(config.model);
        } catch (retryErr) {
          if (side.stoppedFor && retryErr instanceof AnalysisError && retryErr.code === "cancelled") return showStoryMatch(side.stoppedFor);
          throw retryErr;
        }
      }
      // The story check normally finished long ago; wait a little if not, so this report can join its story.
      if (triageTask) await Promise.race([triageTask, new Promise((resolve) => setTimeout(resolve, 15_000).unref())]);
      if (side.story) {
        signature = side.story.signature ?? signature;
        if (side.story.high && side.story.card && !linkTo) linkTo = side.story.card.latestReport;
      }
      // Cancelled as the report came in: nothing is kept.
      if (job.cancelled) return;
      // Nothing to verify, known only now that the report is whole: irrelevant, and nothing is kept.
      if (result.report.verdict.rating === "nothing_to_check") {
        if (job.irrelevant()) log(`[troonooz] ${job.id} ended as irrelevant in ${((Date.now() - started) / 1000).toFixed(1)}s: nothing to verify`);
        return;
      }
      // What the finished review keeps of what changed everything, listed near its top: what its own report
      // found, and what was known beforehand where the report bears it out.
      const alerts = finalAlerts(job.alerts, result.report);
      job.settleAlerts(alerts);
      const record: AnalysisRecord = {
        id: job.id,
        created_at: new Date(started).toISOString(),
        completed_at: new Date().toISOString(),
        duration_ms: Date.now() - started,
        demo: config.demo,
        model: result.model,
        input: {
          source: input.source,
          focus: input.focus,
          web_research: input.webResearch,
          mode,
          text_excerpt: evidence.text.slice(0, 500),
          urls: evidence.urls,
          page: evidence.page ? { url: evidence.page.url, title: evidence.page.title } : null,
          thumbnails: evidence.thumbnails,
          notes: evidence.notes,
          fingerprints: evidence.fingerprints,
          story_signature: signature,
          ...(input.refocus ? { refocus: { focus: input.refocus.focus, from: input.refocus.from } } : {}),
        },
        signals: evidence.signals,
        domains: evidence.domains,
        report: result.report,
        research: result.research,
        usage: result.usage,
        turns: result.turns,
        zooms: result.zooms,
        linked_to: linkTo,
        ...(alerts.length ? { alerts } : {}),
        ...(job.person ? { person: job.person } : {}),
        timing: {
          prepare_ms: prepareMs,
          reuse_ms: reuseMs,
          // The story check ran alongside the review, so it isn't part of the total.
          ...(triageTask ? { triage_ms: side.ms } : {}),
          research_ms: result.timing.research_ms,
          writing_ms: result.timing.writing_ms,
          total_ms: Date.now() - started,
          turns: result.timing.turns,
        },
      };
      await store.save(record);
      // Keep the screenshot or photo it was made from, so the app can show it full size.
      const shot = input.files.find((f) => f.mimeType.toLowerCase().startsWith("image/"));
      if (shot) {
        await store
          .saveOriginal(job.id, shot, async (buf) => ({ mimeType: "image/jpeg", buffer: await sharp(buf).rotate().jpeg({ quality: 90 }).toBuffer() }))
          .catch((err) => console.error(`[troonooz] ${job.id} could not keep the original image:`, err));
      }
      // Its portrait: the screenshot cropped to its subject now, and its own page's picture, if it has one, in the background.
      const croppingFrom = Date.now();
      if (shot) {
        await portraits.fromScreenshot(record, shot.buffer);
      }
      const croppingMs = Date.now() - croppingFrom;
      void portraits.fromPage(record);
      try {
        kb?.indexReport(record);
        await kb?.linkStory(record);
      } catch (err) {
        // The JSON report is the source of truth; the index is rebuilt from it at startup.
        console.error(`[troonooz] ${job.id} could not be added to the knowledge base:`, err);
      }
      // Start finding the first five Similar Products, or the first Trending Posts, now, so they're
      // ready when the review is opened (the owner asked for both in December 2026).
      const findKind = findKindOf(record);
      if (config.findEarly && findKind && finder.canFind(record)) {
        const what = findKind === "products" ? "Similar Products" : "Trending Posts";
        finder.find(record, findKind).catch((err) => log(`[troonooz] ${job.id} early ${what} look-up failed: ${friendlyError(err, config.findModel, claudeConfigured).message}`));
      }
      job.done();
      const sec = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
      log(
        `[troonooz] ${job.id} done in ${sec(Date.now() - started)} (${mode}: prepare ${sec(prepareMs)}, earlier reviews ${sec(reuseMs)}, research ${sec(result.timing.research_ms)}, writing ${sec(result.timing.writing_ms)}${shot ? `, cropping its picture ${sec(croppingMs)}` : ""}; ${result.turns} turns, ${result.research.queries.length} searches${triageTask ? `; story check ${sec(side.ms)} alongside` : ""})`,
      );
      log(`[troonooz] ${job.id} turns: ${describeTurns(result.timing.turns)}`);
    } catch (err) {
      // Cancelled: it has already ended, as cancelled.
      if (job.cancelled) return;
      const fe = friendlyError(err, config.model, claudeConfigured);
      if (fe.internal) console.error(`[troonooz] ${job.id} failed:`, err);
      else log(`[troonooz] ${job.id} failed: ${fe.code}: ${fe.message}`);
      // What the app's Try again needs to run it again from here (kept with the job, for an hour or until
      // troonooz restarts). Not for material troonooz couldn't read: that has to be sent again.
      const again = prepared && fe.code !== "input" ? { input, evidence: prepared, linkTo: opts.linkTo ?? null, signature: opts.signature ?? null, reuse: opts.reuse } : null;
      job.fail(fe.code, fe.message, again);
    }
  };

  /** Checks running now or finished in the last two minutes, for the app's status banner. */
  app.get("/api/jobs", requireAuth, (_req, res) => {
    const now = Date.now();
    const recent = jobs
      .list()
      .filter((j) => theirs(res, j))
      .filter((j) => j.status === "running" || (j.finishedAt !== null && now - j.finishedAt < 120_000))
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 10);
    res.json({ jobs: recent.map(jobSnapshot) });
  });

  const jobSnapshot = (j: Job) => {
    const base = {
      id: j.id,
      status: j.status,
      started_at: new Date(j.createdAt).toISOString(),
      finished_at: j.finishedAt === null ? null : new Date(j.finishedAt).toISOString(),
      last_event: j.lastLine(),
    };
    if (j.status === "done") {
      const s = store.summary(j.id);
      return { ...base, result: s ? { report_id: j.id, rating: s.rating, trust_score: s.trust_score, headline: s.headline } : { report_id: j.id } };
    }
    if (j.status === "matched") {
      const e = j.events.find((x) => x.type === "match");
      const m = e && e.type === "match" ? e.match : null;
      return { ...base, result: m ? { report_id: m.id, rating: m.rating, trust_score: m.trust_score, headline: m.headline, matched: true } : null };
    }
    if (j.status === "error") {
      const e = j.events.find((x) => x.type === "error");
      // error_code "cancelled": you cancelled it (the app shows no failure for it).
      return { ...base, error: e && e.type === "error" ? e.message : "The review failed.", ...(e && e.type === "error" ? { error_code: e.code } : {}) };
    }
    const draft = j.latestDraft?.type === "progress" && j.latestDraft.event.type === "draft" ? j.latestDraft.event.draft : null;
    // As soon as the report names what it's about, HQ's in-progress line shows its title (the owner asked for this in December 2026).
    const subject = draft?.subject?.trim();
    // And the key findings as they're written, under the title (the owner asked for this in December 2026): each its label and what
    // was found, the last perhaps still being written.
    const findings = (draft?.key_issues ?? [])
      .map((k) => ({ label: k.label.trim(), text: k.text.trim().replace(/\s+/g, " ") }))
      .filter((k) => k.text)
      .slice(0, 5);
    // The screenshot's portrait, cropped to the subject once the report has said where it is.
    const pictured = j.shot ? { portrait_url: `/api/jobs/${j.id}/portrait?v=${draft?.portrait ? "subject" : "screen"}` } : {};
    // What it already knows that changes everything (a false claim, an untrustworthy seller), the moment it's known
    // (the owner asked for this in December 2026).
    const alerts = j.alerts.length ? { alerts: j.alerts } : {};
    const named = { ...(subject ? { subject } : {}), ...(findings.length ? { findings } : {}), ...alerts, ...pictured };
    // As soon as the verdict is written in full, the app's banner says so, while the rest is still being written.
    if (draft?.settled && draft.rating !== null && draft.trust_score !== null) {
      return { ...base, ...named, verdict: { rating: draft.rating, trust_score: draft.trust_score, headline: draft.headline.trim(), ...(draft.tag ? { tag: draft.tag } : {}) } };
    }
    return { ...base, ...named };
  };

  /**
   * A review in progress's portrait (the owner asked for this in December 2026): the screenshot
   * cropped upright, without the phone's bars, and to the review's subject as soon as the report
   * has said where it is. Gone once the review ends: the finished review has its own.
   */
  app.get("/api/jobs/:id/portrait", requireAuth, async (req, res) => {
    const job = jobs.get(String(req.params.id));
    const shot = job && theirs(res, job) ? job.shot : null;
    if (!job || !shot) {
      res.status(404).json({ error: "not_found", message: "This review has no picture to show." });
      return;
    }
    const draft = job.latestDraft?.type === "progress" && job.latestDraft.event.type === "draft" ? job.latestDraft.event.draft : null;
    const box = boxFrom(draft?.portrait);
    const key = JSON.stringify(box);
    try {
      if (job.portraitMade?.key !== key) job.portraitMade = { key, jpeg: await screenshotPortrait(shot, box) };
      res.setHeader("Content-Type", "image/jpeg");
      res.setHeader("Cache-Control", "private, max-age=60");
      res.send(job.portraitMade.jpeg);
    } catch {
      res.status(404).json({ error: "not_found", message: "This review's picture couldn't be read." });
    }
  });

  /**
   * Cancels a review in progress (HQ's orange ✕ in the app; the owner asked for this in December
   * 2026): it ends at once as cancelled, Claude stops, and nothing is kept. 409 when it has already
   * finished.
   */
  app.post("/api/jobs/:id/cancel", requireAuth, (req, res) => {
    const job = jobs.get(String(req.params.id));
    if (!job || !theirs(res, job)) {
      res.status(404).json({ error: "not_found", message: "No such review." });
      return;
    }
    if (!job.cancel()) {
      res.status(409).json({ error: "finished", message: "This review has already finished." });
      return;
    }
    log(`[troonooz] ${job.id} cancelled`);
    res.json({ id: job.id, status: job.status });
  });

  /** The iPhone app registers here to be notified when its checks finish. */
  app.post("/api/devices", requireAuth, express.json({ limit: "4kb" }), async (req, res) => {
    const body = (req.body ?? {}) as { token?: unknown; platform?: unknown };
    if (!deps.push) {
      res.status(503).json({ error: "push_off", message: "Notifications are turned off on this troonooz server (TROONOOZ_PUSH=off)." });
      return;
    }
    if (!isPushToken(body.token)) {
      res.status(400).json({ error: "input", message: "That isn't an Expo push token." });
      return;
    }
    await deps.push.add(body.token, typeof body.platform === "string" ? body.platform : "ios", who(res).id);
    res.status(204).end();
  });

  app.delete("/api/devices", requireAuth, express.json({ limit: "4kb" }), async (req, res) => {
    const body = (req.body ?? {}) as { token?: unknown };
    if (deps.push && isPushToken(body.token)) await deps.push.remove(body.token);
    res.status(204).end();
  });

  /**
   * The app's Set up page: the iCloud link to the Back Tap shortcut made for this server, saved once
   * from one iPhone so adding the shortcut is one tap on any iPhone connected to this server.
   */
  app.get("/api/setup", requireAuth, async (_req, res) => {
    // needs_key: this troonooz has a public address, so a shortcut that sends straight to it, with no key, is refused unless Tailscale is on.
    res.json({ ...(await setupInfo(who(res).id)), ...(config.public ? { needs_key: true } : {}) });
  });

  app.put("/api/setup", requireAuth, express.json({ limit: "4kb" }), async (req, res) => {
    const body = (req.body ?? {}) as { shortcut_url?: unknown };
    const person = who(res);
    // The shortcut's link is shared by everyone, so only the owner can change or forget one that's saved.
    if (!person.owner && (await setup.get()).shortcut_url) {
      res.status(403).json({ error: "owner_only", message: "Only the owner of this troonooz can change the saved shortcut." });
      return;
    }
    if (body.shortcut_url === null || body.shortcut_url === "") {
      await setup.setShortcut(null);
      res.json(await setupInfo(person.id));
      return;
    }
    const url = shortcutLink(body.shortcut_url);
    if (!url) {
      res.status(400).json({
        error: "input",
        message: "That isn't a shortcut's iCloud link (https://www.icloud.com/shortcuts/…). In Shortcuts, touch and hold the shortcut, tap Share, then Copy iCloud Link.",
      });
      return;
    }
    await setup.setShortcut(url);
    res.json(await setupInfo(person.id));
  });

  /**
   * Who uses this troonooz. Everyone learns whether they're the owner and how many reviews they've
   * made; the owner also gets everyone they share it with through Tailscale (each with their own
   * reviews), how many reviews each has made, and whether their access is on.
   */
  app.get("/api/people", requireAuth, (_req, res) => {
    const person = who(res);
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const stats = (id: string | null) => {
      const all = store.list(Number.MAX_SAFE_INTEGER, id).filter((r) => r.demo === config.demo);
      const recent = all.filter((r) => r.created_at >= since);
      return {
        scoops: all.length,
        last_30_days: { quick: recent.filter((r) => r.mode === "quick").length, thorough: recent.filter((r) => r.mode === "thorough").length },
      };
    };
    res.json({
      you: { owner: person.owner, name: person.name, ...(person.owner ? { account: people.ownerLogin } : {}), ...stats(person.id) },
      /** Whether troonooz can tell the owner from the people they share it with (it reads this from Tailscale). */
      separating: people.separating,
      /** Whether troonooz has a public address, so people are invited with a link and need no Tailscale; and how many invites are waiting. */
      public: config.public,
      invites: person.owner ? people.pendingInvites() : 0,
      people: person.owner
        ? people.list().map((p) => ({ id: p.id, name: p.name, login: p.login, first_seen: p.first_seen, last_seen: p.last_seen, blocked: p.blocked, ...stats(p.id) }))
        : [],
    });
  });

  /** The owner turns someone's access off or back on. Body: { blocked: boolean }. */
  app.put("/api/people/:id", requireAuth, express.json({ limit: "4kb" }), async (req, res) => {
    if (!who(res).owner) {
      res.status(403).json({ error: "owner_only", message: "Only the owner of this troonooz can change who uses it." });
      return;
    }
    const body = (req.body ?? {}) as { blocked?: unknown };
    if (typeof body.blocked !== "boolean") {
      res.status(400).json({ error: "input", message: "Say whether their access is off: { blocked: true } or { blocked: false }." });
      return;
    }
    if (!(await people.setBlocked(String(req.params.id), body.blocked))) {
      res.status(404).json({ error: "not_found", message: "No such person." });
      return;
    }
    res.status(204).end();
  });

  app.get("/api/jobs/:id", requireAuth, (req, res) => {
    const id = String(req.params.id);
    const found = jobs.get(id);
    const job = found && theirs(res, found) ? found : undefined;
    if (!job) {
      if (mine(res, id)) {
        res.json({ id, status: "done", events: [] });
        return;
      }
      res.status(404).json({ error: "not_found", message: "No such job." });
      return;
    }
    // The newest draft of the verdict lets clients that poll (the iPhone app) show it early too.
    const draft = job.latestDraft?.type === "progress" && job.latestDraft.event.type === "draft" ? job.latestDraft.event.draft : null;
    res.json({ id, status: job.status, events: job.events, draft: job.status === "running" ? draft : null });
  });

  /**
   * Run a review again without re-uploading it: a full review of content that matched an earlier report
   * ("Review it fresh"), or another try at one that failed (the app's Try again, which used to only
   * look at the failed review again).
   */
  app.post("/api/jobs/:id/rerun", requireAuth, (req, res) => {
    const found = jobs.get(String(req.params.id));
    const previous = found && theirs(res, found) ? found : undefined;
    if (!previous || (previous.status !== "matched" && previous.status !== "error") || !previous.retained) {
      res.status(404).json({ error: "not_found", message: "This review can no longer be re-run. Submit the content again." });
      return;
    }
    const failed = previous.status === "error";
    // Try again tapped twice, or again after coming back: open the try already under way (or done)
    // instead of paying for another, unless that one failed too.
    const already = failed && previous.rerunAs ? jobs.get(previous.rerunAs) : undefined;
    if (already && already.status !== "error") {
      res.status(200).json(jobLinks(already, req));
      return;
    }
    if (refuseIfBusy(res)) return;
    const job = jobs.create(previous.person);
    res.status(202).json(jobLinks(job, req));
    const { input: retainedInput, evidence, linkTo, signature, reuse } = previous.retained;
    if (failed) {
      previous.rerunAs = job.id;
      log(`[troonooz] ${job.id} trying ${previous.id} again`);
    }
    void runJob(job, retainedInput, { reuse: failed ? (reuse ?? false) : false, evidence, linkTo: linkTo ?? undefined, signature });
  });

  app.get("/api/jobs/:id/events", requireAuth, (req, res) => {
    const id = String(req.params.id);
    const found = jobs.get(id);
    const job = found && theirs(res, found) ? found : undefined;
    if (!job && !mine(res, id)) {
      res.status(404).json({ error: "not_found", message: "No such job." });
      return;
    }
    // Every event carries its index as the SSE id. A reconnecting EventSource sends the last id it
    // saw, so it resumes instead of replaying everything; once it has the final event, HTTP 204
    // tells it to stop reconnecting for good.
    const lastSeen = Number.parseInt(String(req.headers["last-event-id"] ?? ""), 10);
    const from = Number.isFinite(lastSeen) && lastSeen >= 0 ? lastSeen + 1 : 0;
    const total = job ? job.events.length : 1;
    if ((!job || job.status !== "running") && from >= total) {
      res.status(204).end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    const send = (e: JobEvent, index: number) => res.write(`id: ${index}\nevent: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
    if (!job) {
      send({ type: "done", at: new Date().toISOString(), id }, 0);
      res.end();
      return;
    }
    // Transient events (report drafts) carry no id, so they don't move the resume point.
    const sendTransient = (e: JobEvent) => res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
    job.events.slice(from).forEach((e, k) => send(e, from + k));
    if (job.status !== "running") {
      res.end();
      return;
    }
    if (job.latestDraft) sendTransient(job.latestDraft);
    const onEvent = (e: JobEvent, transient?: boolean) => {
      if (transient) {
        sendTransient(e);
        return;
      }
      send(e, job.events.length - 1);
      if (e.type !== "progress") cleanup();
    };
    const ping = setInterval(() => res.write(": ping\n\n"), 15_000);
    let closed = false;
    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearInterval(ping);
      job.off("event", onEvent);
      res.end();
    };
    job.on("event", onEvent);
    // The response's close (not the request's) is what signals the client went away.
    res.on("close", cleanup);
  });

  /**
   * The claim database (the owner asked for it in December 2026): the claims your reviews rated,
   * newest first, each with what it was confirmed as, the pages that back it, and how many reviews
   * rated it. ?q= searches it.
   */
  app.get("/api/claims", requireAuth, (req, res) => {
    if (!kb) {
      res.json({ enabled: false, claims: [] });
      return;
    }
    const limit = Math.min(200, Math.max(1, Number.parseInt(String(req.query.limit ?? "50"), 10) || 50));
    const q = typeof req.query.q === "string" ? req.query.q.slice(0, 200) : "";
    const person = who(res).id;
    const claims = kb.listClaims({ demo: config.demo, q, limit, allow: (id) => store.owns(id, person) });
    res.json({
      enabled: true,
      claims: claims.map((c) => ({
        claim: c.text,
        confirmed: c.confirmed ? c.stance : null,
        explanation: c.explanation,
        sources: c.sources,
        reviews: c.checks,
        first_seen: c.firstSeen,
        last_checked: c.lastChecked,
        disputed: c.disputed,
        report_ids: c.reportIds,
      })),
    });
  });

  app.get("/api/reports", requireAuth, (req, res) => {
    // Up to 1000: HQ asks for 20 more each time it's scrolled to the bottom (the owner asked for this in December 2026).
    const limit = Math.min(1000, Math.max(1, Number.parseInt(String(req.query.limit ?? "50"), 10) || 50));
    // ?q= is what was typed in HQ's search box: only the reviews it finds (every word in the title, headline or site).
    const search = typeof req.query.q === "string" ? req.query.q.slice(0, 100) : "";
    const reports = store.list(limit, who(res).id, search);
    // ?thumbs=url keeps the list small: each preview image is fetched (and cached) on its own when shown.
    if (req.query.thumbs === "url") {
      res.json({
        reports: reports.map((r) => ({
          ...r,
          thumbnail: null,
          thumbnail_url: r.thumbnail ? `/api/reports/${r.id}/thumbnail` : null,
          // The review's portrait (made on first asking for reviews from before portraits, when the screenshot was kept).
          portrait_url: r.thumbnail ? portraitUrl(r.id, r.portrait_v) : null,
        })),
      });
      return;
    }
    res.json({ reports });
  });

  /**
   * The two umbrella trees a review belongs to: recent reviews (the last 5–10 from the past 24 hours,
   * or the newest 5) and similar reviews (sharing a story, picture, seller, website, topic, or kind of
   * thing with this one). The iPhone app showed them as parents above a review until December 2026,
   * when the owner asked for them to be taken out; the route stays for older app versions.
   */
  app.get("/api/reports/:id/related", requireAuth, async (req, res) => {
    const id = String(req.params.id);
    const target = ID_RE.test(id) && mine(res, id) ? store.profile(id) : undefined;
    const summary = target ? store.summary(id) : null;
    if (!target || !summary) {
      res.status(404).json({ error: "not_found", message: "No such report." });
      return;
    }
    const person = who(res).id;
    const sameKind = store.list(1000, person).filter((r) => r.demo === summary.demo);
    const recent = pickRecent(sameKind).map((r) => relatedAudit(r, store.profile(r.id)));
    let sameStory: string[] = [];
    let sameMedia: string[] = [];
    if (kb) {
      try {
        sameStory = (kb.storyOf(id)?.members ?? []).map((m) => m.id);
        const rec = await store.get(id);
        if (rec?.input.fingerprints?.length) sameMedia = await kb.reportsSharing(rec.input.fingerprints, rec.demo);
      } catch (err) {
        log(`[troonooz] similar reviews: knowledge base lookup failed: ${String(err)}`);
      }
    }
    const own = store.allProfiles().filter((p) => store.owns(p.id, person));
    const similar = pickSimilar(target, own, { sameStory, sameMedia }).flatMap((m) => {
      const s = store.summary(m.id);
      return s ? [relatedAudit(s, store.profile(m.id), m.reasons)] : [];
    });
    const oldest = recent.at(-1)?.created_at ?? null;
    res.json({ audit: relatedAudit(summary, target), recent, similar, recent_since: oldest, recent_hours: RECENT.hours });
  });

  /** A report's preview image. It never changes, so browsers and the app keep it. */
  app.get("/api/reports/:id/thumbnail", requireAuth, (req, res) => {
    const id = String(req.params.id);
    const data = ID_RE.test(id) && mine(res, id) ? store.summary(id)?.thumbnail : null;
    const m = data ? /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(data) : null;
    if (!m) {
      res.status(404).json({ error: "not_found", message: "This report has no preview image." });
      return;
    }
    res.setHeader("Content-Type", m[1]!);
    res.setHeader("Cache-Control", "private, max-age=31536000, immutable");
    res.send(Buffer.from(m[2]!, "base64"));
  });

  /**
   * A review's portrait: the upright picture of its subject at the top left of its screen (the owner
   * asked for it in December 2026). Its address carries its version, so each version can be kept.
   */
  app.get("/api/reports/:id/portrait", requireAuth, async (req, res) => {
    const id = String(req.params.id);
    const jpeg = ID_RE.test(id) && mine(res, id) ? await portraits.get(id).catch(() => null) : null;
    if (!jpeg) {
      res.status(404).json({ error: "not_found", message: "This review has no portrait." });
      return;
    }
    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("Cache-Control", "private, max-age=31536000, immutable");
    res.send(jpeg);
  });

  /**
   * HQ's Trending feed (the owner asked for it in December 2026): recent stories chosen by what
   * the asker has reviewed. Answers at once with the stories kept and whether new ones are being
   * found (the app asks again while they are); ?refresh=1 asks for a fresh look-up.
   */
  app.get("/api/feed", requireAuth, async (req, res) => {
    // HQ was opened: if someone here plays Troolies, its new stories are found now, so they're ready before the game is opened.
    void troolies.wake();
    res.json(await feed.get(who(res).id, req.query.refresh === "1"));
  });

  /**
   * This week's stories for Troolies, the game at the bottom of the app's Settings (the owner asked
   * for it in December 2026): things going around lately that people get wrong, and real news that
   * sounds made up, each one checked twice. Answers at once with the ones kept and whether more are
   * being found (the app asks again while they are). The same for everyone on this troonooz.
   */
  app.get("/api/troolies", requireAuth, async (_req, res) => {
    res.json(await troolies.get());
  });

  /** The photo on the page that settles one of Troolies' stories, for its answer card: only its address, which the iPhone loads itself; null when the page names none. */
  app.get("/api/troolies/picture", requireAuth, async (req, res) => {
    const page = typeof req.query.url === "string" ? req.query.url : "";
    res.json({ image: page.length <= 2000 ? await trooliesPictures.get(page) : null });
  });

  /** Adds five more stories to the end of the asker's feed (scrolling past its bottom); the app asks GET /api/feed again while `adding`. */
  app.post("/api/feed/more", requireAuth, async (_req, res) => {
    res.json(await feed.more(who(res).id));
  });

  /**
   * A story on the asker's Trending feed, opened (the owner asked for this in December 2026):
   * 2-4 bullets on what it says and the headlines contrasting sources used for it, each with its
   * link. Looked up the first time (the app asks again while `finding`), then kept.
   */
  app.get("/api/feed/story", requireAuth, async (req, res) => {
    const url = typeof req.query.url === "string" ? req.query.url : "";
    const view = url ? await feed.story(who(res).id, url) : null;
    if (!view) {
      res.status(404).json({ error: "not_found", message: "That story isn't on your Trending feed anymore." });
      return;
    }
    res.json(view);
  });

  /** The screenshot or photo a report was made from, full size. It never changes. */
  app.get("/api/reports/:id/original", requireAuth, async (req, res) => {
    const id = String(req.params.id);
    const img = ID_RE.test(id) && mine(res, id) ? await store.original(id) : null;
    if (!img) {
      res.status(404).json({ error: "not_found", message: "The original image of this report wasn't kept." });
      return;
    }
    res.setHeader("Content-Type", img.mimeType);
    res.setHeader("Cache-Control", "private, max-age=31536000, immutable");
    res.send(img.buffer);
  });

  app.get("/api/reports/:id", requireAuth, async (req, res) => {
    const id = String(req.params.id);
    const rec = ID_RE.test(id) && mine(res, id) ? await store.get(id) : null;
    if (!rec) {
      const job = jobs.get(id);
      if (job?.status === "running" && theirs(res, job)) {
        res.status(202).json({ status: "running" });
        return;
      }
      res.status(404).json({ error: "not_found", message: "No such report." });
      return;
    }
    const story = kb?.storyOf(id);
    // Only the asker's own reviews of the story: other people's stay theirs.
    const members = story ? story.members.filter((m) => mine(res, m.id)) : [];
    res.json({
      ...rec,
      portrait_url: rec.input.thumbnails.some((t) => t.dataUrl) ? portraitUrl(rec.id, rec.portrait?.v) : null,
      products: rec.products ? productView(rec.products) : rec.products,
      // Trending Posts found under older rules are left out: they're looked up again when wanted.
      trending: currentTrending(rec.trending) ? trendingView(rec.trending!) : null,
      story: story ? { id: story.card.id, title: story.card.title, checks: members.length, members } : null,
    });
  });

  app.delete("/api/reports/:id", requireAuth, async (req, res) => {
    const id = String(req.params.id);
    const ok = mine(res, id) && (await store.delete(id));
    if (!ok) {
      res.status(404).json({ error: "not_found", message: "No such report." });
      return;
    }
    kb?.removeReport(id);
    res.status(204).end();
  });

  /** A user thinks the result is wrong: never reuse it, and warn when its findings come up. */
  app.post("/api/reports/:id/dispute", requireAuth, express.json({ limit: "16kb" }), async (req, res) => {
    const id = String(req.params.id);
    const body = (req.body ?? {}) as { note?: unknown };
    const note = typeof body.note === "string" ? body.note.trim() : "";
    const rec = ID_RE.test(id) && mine(res, id) ? await store.markDisputed(id, note) : null;
    if (!rec) {
      res.status(404).json({ error: "not_found", message: "No such report." });
      return;
    }
    kb?.dispute(id, note);
    res.status(204).end();
  });

  /**
   * Ask AI: answers a question about a finished review, like a chat (the app keeps the conversation
   * and sends it back each time). Body: { question, history: [{ role: "user" | "assistant", text }] }.
   * Answers { answer, links: [{ title, url }] }.
   */
  app.post("/api/reports/:id/ask", requireAuth, express.json({ limit: "64kb" }), async (req, res) => {
    const id = String(req.params.id);
    const rec = ID_RE.test(id) && mine(res, id) ? await store.get(id) : null;
    if (!rec) {
      res.status(404).json({ error: "not_found", message: "No such report." });
      return;
    }
    const body = (req.body ?? {}) as { question?: unknown; history?: unknown };
    const question = typeof body.question === "string" ? body.question.trim().slice(0, ASK_LIMITS.question) : "";
    if (!question) {
      res.status(400).json({ error: "input", message: "Type a question first." });
      return;
    }
    const history = cleanHistory(body.history);
    if (config.demo || rec.demo) {
      res.json(demoAnswer(rec, question));
      return;
    }
    if (!deps.streamer) {
      res.status(503).json({ error: "not_configured", message: "No Claude credentials are configured on the server. Set ANTHROPIC_API_KEY." });
      return;
    }
    const started = Date.now();
    const abort = new AbortController();
    res.on("close", () => {
      if (!res.writableFinished) abort.abort();
    });
    try {
      const params = await askParams(rec, await store.original(id), question, history, config);
      const answer = await askClaude(params, deps.streamer, abort.signal);
      log(`[troonooz] ${id} Ask AI answered in ${((Date.now() - started) / 1000).toFixed(1)}s (question ${history.length / 2 + 1})`);
      res.json(answer);
    } catch (err) {
      if (abort.signal.aborted) return;
      const f = friendlyError(err, config.askModel, claudeConfigured);
      if (f.internal) console.error("[troonooz] Ask AI failed:", err);
      else log(`[troonooz] ${id} Ask AI failed: ${f.message}`);
      res.status(502).json({ error: f.code, message: f.internal ? "troonooz couldn't answer just now. Try again in a moment." : f.message });
    }
  });

  /**
   * Refocus (the owner asked for it in December 2026): the reader says this review was about the wrong
   * thing and chose or wrote what it should be about. troonooz reviews the same material again about
   * that, from the screenshot it kept, as a new review (never matched to an earlier one, which would
   * be this very review). Body: { focus }. Answers like a new review: { id, events_url, ... }.
   */
  app.post("/api/reports/:id/refocus", requireAuth, express.json({ limit: "16kb" }), async (req, res) => {
    const id = String(req.params.id);
    const rec = ID_RE.test(id) && mine(res, id) ? await store.get(id) : null;
    if (!rec) {
      res.status(404).json({ error: "not_found", message: "No such report." });
      return;
    }
    const focus = cleanFocus((req.body as { focus?: unknown } | undefined)?.focus);
    if (!focus) {
      res.status(400).json({ error: "input", message: "Choose or write what this review should be about." });
      return;
    }
    const input = refocusInput(rec, await store.original(id), focus);
    if (!input) {
      res.status(409).json({ error: "not_kept", message: "troonooz didn't keep what this review was made from, so it can't review it again. Double-tap it again, or share it to troonooz." });
      return;
    }
    if (refuseIfBusy(res)) return;
    const job = jobs.create(who(res).id);
    res.status(202).json(jobLinks(job, req));
    log(`[troonooz] ${job.id} refocusing ${id} on "${focus}"`);
    void runJob(job, input, { reuse: false });
  });

  /**
   * Similar Products and Trending Posts for a finished review, found when the review is done (or the
   * first time they're wanted) and kept with it (see server/finds.ts). `?start=view` is the app
   * opening the review: it starts the look-up (unless TROONOOZ_FIND_EARLY is off) and answers 202
   * { status: "finding" } at once; `?start=preload` is the app loading them in the background, so
   * they show at once when tapped; otherwise (a tap) the request waits for what's found too. Each
   * answers { status: "done", products | trending }. Products are the ones shown so far, each with
   * its AI Value (see value.ts), and asking for them starts finding the next five ahead, for Show
   * More. Trending Posts are the ones shown so far too, and tapping Trending Posts (not opening or
   * preloading the review) starts finding five more ahead.
   */
  const findRoute = (kind: FindKind) => async (req: express.Request, res: express.Response) => {
    const id = String(req.params.id);
    const rec = ID_RE.test(id) && mine(res, id) ? await store.get(id) : null;
    if (!rec) {
      res.status(404).json({ error: "not_found", message: "No such report." });
      return;
    }
    const send = (r: typeof rec) => {
      if (kind === "trending") {
        res.json({ status: "done", trending: trendingView(r.trending!) });
        // The reader opened Trending Posts: have the next five ready for Show More.
        if (req.query.start !== "view" && req.query.start !== "preload") finder.ahead(r, "trending");
        return;
      }
      res.json({ status: "done", products: productView(r.products!) });
      // The reader is looking: have the next five ready for Show More.
      finder.ahead(r);
    };
    if (finder.stored(rec, kind)) {
      send(rec);
      return;
    }
    if (req.query.start === "view" || req.query.start === "preload") {
      // Only the one this review shows, and only when finding early is on.
      if (!config.findEarly || findKindOf(rec) !== kind || !finder.canFind(rec)) {
        res.status(202).json({ status: "waiting" });
        return;
      }
    }
    if (req.query.start === "view") {
      if (kind === "products") finder.ahead(rec);
      else finder.find(rec, kind).catch((err) => log(`[troonooz] ${id} early ${kind} look-up failed: ${friendlyError(err, config.findModel, claudeConfigured).message}`));
      res.status(202).json({ status: "finding" });
      return;
    }
    await answerWith(res, kind, () => finder.find(rec, kind), send);
  };

  /** Waits for a look-up (which goes on, and is kept, even if the app stops waiting) and answers with it. */
  const answerWith = async (res: express.Response, what: string, work: () => Promise<AnalysisRecord>, send: (r: AnalysisRecord) => void) => {
    try {
      send(await work());
    } catch (err) {
      if (res.headersSent || res.destroyed) return;
      if ((err as { code?: unknown }).code === "not_configured") {
        res.status(503).json({ error: "not_configured", message: (err as Error).message });
        return;
      }
      const f = friendlyError(err, config.findModel, claudeConfigured);
      if (f.internal) console.error(`[troonooz] ${what} look-up failed:`, err);
      else log(`[troonooz] ${what} look-up failed: ${f.message}`);
      res.status(502).json({ error: f.code, message: f.internal ? "troonooz couldn't find these just now. Try again in a moment." : f.message });
    }
  };

  app.get("/api/reports/:id/products", requireAuth, findRoute("products"));
  app.get("/api/reports/:id/trending", requireAuth, findRoute("trending"));

  /** Show More: shows the next five similar products (found ahead when they could be) and answers with the list, like GET …/products. */
  app.post("/api/reports/:id/products/more", requireAuth, async (req, res) => {
    const id = String(req.params.id);
    const rec = ID_RE.test(id) && mine(res, id) ? await store.get(id) : null;
    if (!rec) {
      res.status(404).json({ error: "not_found", message: "No such report." });
      return;
    }
    await answerWith(res, "Show More", () => finder.more(rec), (r) => res.json({ status: "done", products: productView(r.products!) }));
  });

  /** Show More on Trending Posts: shows the next five (found ahead when they could be) and answers with the list, like GET …/trending. */
  app.post("/api/reports/:id/trending/more", requireAuth, async (req, res) => {
    const id = String(req.params.id);
    const rec = ID_RE.test(id) && mine(res, id) ? await store.get(id) : null;
    if (!rec) {
      res.status(404).json({ error: "not_found", message: "No such report." });
      return;
    }
    await answerWith(res, "Show More", () => finder.more(rec, "trending"), (r) => res.json({ status: "done", trending: trendingView(r.trending!) }));
  });

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "not_found", message: "Unknown API route." });
  });

  app.use(
    express.static(PUBLIC_DIR, {
      setHeaders: (res) => {
        res.setHeader(
          "Content-Security-Policy",
          "default-src 'self'; img-src 'self' data: blob: https:; media-src 'self' blob:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
        );
      },
    }),
  );

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error("[troonooz] request error:", err);
    if (!res.headersSent) res.status(500).json({ error: "internal", message: "Internal server error." });
  });

  return app;
}
