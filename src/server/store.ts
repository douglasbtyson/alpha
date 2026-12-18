import type { Alert } from "../analysis/alerts.js";
import type { TurnTiming } from "../analysis/analyzer.js";
import { mkdir, readdir, readFile, rm, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";
import type { DomainInfo } from "../analysis/domain.js";
import type { SignalEntry, Thumbnail } from "../analysis/evidence.js";
import type { AnalysisResult } from "../analysis/analyzer.js";
import { sellsSomething, type FocusArea, type FinalReport } from "../analysis/schema.js";
import type { ProductFinds, TrendingFinds } from "../analysis/finds.js";
import type { InputSource } from "../analysis/input.js";
import type { Fingerprint } from "../knowledge/fingerprint.js";
import type { StorySignature } from "../knowledge/triage.js";
import { profileOf, type AuditProfile } from "./related.js";

/** Everything persisted about one finished analysis. */
export interface AnalysisRecord {
  id: string;
  created_at: string;
  completed_at: string;
  duration_ms: number;
  demo: boolean;
  model: string;
  input: {
    source: InputSource;
    focus: FocusArea[];
    web_research: boolean;
    /** Absent on reports made before quick checks existed (those were thorough). */
    mode?: "quick" | "thorough";
    text_excerpt: string;
    urls: string[];
    page: { url: string; title: string } | null;
    thumbnails: Thumbnail[];
    notes: string[];
    /** Content fingerprints for instant matching (absent on reports made before the feature). */
    fingerprints?: Fingerprint[];
    /** Triage's description of the content, used to recognize the same story later. */
    story_signature?: StorySignature | null;
    /** A refocused review: what the reader said it should be about, and the review it corrects (see Refocus). */
    refocus?: { focus: string; from: string };
  };
  signals: SignalEntry[];
  domains: DomainInfo[];
  report: FinalReport;
  research: AnalysisResult["research"];
  usage: AnalysisResult["usage"];
  turns: number;
  zooms: number;
  /** Where the time went, in milliseconds. */
  timing?: {
    prepare_ms: number;
    reuse_ms: number;
    /** The story check, which runs alongside the review (absent when it didn't run, or on reports before December 2026). */
    triage_ms?: number;
    research_ms: number;
    writing_ms: number;
    total_ms: number;
    /** Each model turn (absent on reports before December 2026). */
    turns?: TurnTiming[];
  };
  /** Set when a user flags the result as possibly wrong; disputed reports are never reused. */
  disputed?: { at: string; note: string } | null;
  /** An earlier report this one was judged to be the same story as (kept so stories survive a rebuild). */
  linked_to?: string | null;
  /**
   * What this review found, or already knew, that changes everything (a false claim, an untrustworthy
   * seller), listed near its top (reviews from mid-December 2026 on; see analysis/alerts.ts).
   */
  alerts?: Alert[];
  /** Whose review this is: absent for the owner's, else the id of someone they share troonooz with (see people.ts). */
  person?: string;
  /** Similar Products, found after the review the first time they were wanted (see finds.ts). */
  products?: ProductFinds | null;
  /** Trending Posts, found the same way. */
  trending?: TrendingFinds | null;
  /**
   * The review's portrait (the upright picture at the top left of its screen; the owner asked for
   * it in December 2026): where it came from (the product's or post's own page, or the screenshot
   * cropped to its subject), and its version, which goes up when a better one replaces it so the
   * app loads it again. Absent on reviews from before then: theirs is made when first asked for.
   */
  portrait?: { source: "page" | "screenshot"; v: number; page?: string } | null;
  /** Its pictures were deleted by the owner's cleanup (nudity or graphic content): none is made again. */
  pictures_removed?: boolean;
}

export interface RecordSummary {
  id: string;
  created_at: string;
  demo: boolean;
  /** What was reviewed, as its title ("Dallas Airport iPad Theft"), when the report has one. */
  subject: string;
  headline: string;
  rating: FinalReport["verdict"]["rating"];
  trust_score: number;
  content_type: FinalReport["content"]["type"];
  platform: string;
  thumbnail: string | null;
  /** The portrait's version, when the review has one (see `portrait` on the record). */
  portrait_v?: number | null;
  disputed: boolean;
  /** Whose review it is: null for the owner's, else a person's id. */
  person: string | null;
  mode: "quick" | "thorough";
  /**
   * What kind of review it is, as the app colors it on HQ (the owner asked for this in
   * December 2026): something sold or promoted ("products", light purple), a post, article, or
   * claim ("posts", light blue), or nothing to verify ("nothing").
   */
  kind: "products" | "posts" | "nothing";
}

export const ID_RE = /^[A-Za-z0-9_-]{8,40}$/;

/** Lowercase and without accents ("Café" → "cafe"), so a search matches however it's typed. */
export function foldForSearch(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/**
 * Whether a review matches what was typed in HQ's search box: every word of it is somewhere in
 * the review's title, its verdict's headline, or the site or app it was seen on ("shark", "Facebook
 * handbags"). The app also matches the date and time it shows ("12/09").
 */
export function matchesSearch(s: Pick<RecordSummary, "subject" | "headline" | "platform">, search: string): boolean {
  const words = foldForSearch(search).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = foldForSearch([s.subject, s.headline, s.platform].join(" "));
  return words.every((w) => text.includes(w));
}

function summarize(r: AnalysisRecord): RecordSummary {
  return {
    id: r.id,
    created_at: r.created_at,
    demo: r.demo,
    subject: r.report.content.subject ?? "",
    headline: r.report.verdict.headline,
    rating: r.report.verdict.rating,
    trust_score: r.report.verdict.trust_score,
    content_type: r.report.content.type,
    platform: r.report.content.platform,
    thumbnail: r.input.thumbnails.find((t) => t.dataUrl)?.dataUrl ?? null,
    portrait_v: r.portrait?.v ?? null,
    disputed: Boolean(r.disputed),
    person: r.person ?? null,
    mode: r.input.mode ?? "thorough",
    kind: r.report.verdict.rating === "nothing_to_check" ? "nothing" : sellsSomething(r.report) ? "products" : "posts",
  };
}

/** Image types kept as they were sent, and the file extension each is saved with. */
const ORIGINAL_EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };

/** Reports as JSON files on disk, with an in-memory index for the history list. */
export class ReportStore {
  private readonly dir: string;
  /** The screenshot or photo each review was made from, full size, so the app can show it. */
  private readonly originals: string;
  /** Each review's portrait: the upright picture of its subject. */
  private readonly portraits: string;
  private readonly index = new Map<string, RecordSummary>();
  /** When each person's newest review from the Back Tap shortcut was made (for the app's setup checklist; "" is the owner). */
  private readonly shortcutAt = new Map<string, string>();
  /** What's compared between reviews for the app's Similar Reviews tree, for every report. */
  private readonly profiles = new Map<string, AuditProfile>();

  constructor(dataDir: string) {
    this.dir = join(dataDir, "reports");
    this.originals = join(dataDir, "originals");
    this.portraits = join(dataDir, "portraits");
  }

  async init(): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    await mkdir(this.originals, { recursive: true });
    for (const name of await readdir(this.dir)) {
      if (!name.endsWith(".json")) continue;
      try {
        const rec = JSON.parse(await readFile(join(this.dir, name), "utf8")) as AnalysisRecord;
        if (ID_RE.test(rec.id)) {
          this.index.set(rec.id, summarize(rec));
          this.noteProfile(rec);
          this.noteSource(rec);
        }
      } catch {
        // Skip unreadable files rather than refusing to start.
      }
    }
  }

  async save(rec: AnalysisRecord): Promise<void> {
    if (!ID_RE.test(rec.id)) throw new Error("invalid id");
    const file = join(this.dir, `${rec.id}.json`);
    const tmp = `${file}.tmp`;
    await writeFile(tmp, JSON.stringify(rec));
    await rename(tmp, file);
    this.index.set(rec.id, summarize(rec));
    this.noteProfile(rec);
    this.noteSource(rec);
  }

  private noteProfile(rec: AnalysisRecord): void {
    try {
      this.profiles.set(rec.id, profileOf(rec));
    } catch {
      // A report too old or odd to compare: it just won't show as similar.
    }
  }

  /** What's compared between reviews (see related.ts). */
  profile(id: string): AuditProfile | undefined {
    return this.profiles.get(id);
  }

  allProfiles(): AuditProfile[] {
    return [...this.profiles.values()];
  }

  private noteSource(rec: AnalysisRecord): void {
    if (rec.input?.source !== "shortcut" || rec.demo) return;
    const key = rec.person ?? "";
    const at = this.shortcutAt.get(key);
    if (!at || rec.created_at > at) this.shortcutAt.set(key, rec.created_at);
  }

  /** When this person's newest saved review sent by the Back Tap shortcut was made (null: the owner), or null if there is none. */
  lastShortcutAudit(person: string | null = null): string | null {
    return this.shortcutAt.get(person ?? "") ?? null;
  }

  async get(id: string): Promise<AnalysisRecord | null> {
    if (!ID_RE.test(id) || !this.index.has(id)) return null;
    try {
      return JSON.parse(await readFile(join(this.dir, `${id}.json`), "utf8")) as AnalysisRecord;
    } catch {
      return null;
    }
  }

  has(id: string): boolean {
    return this.index.has(id);
  }

  /**
   * Keeps the image a review was made from. PNG, JPEG, WebP and GIF are kept exactly as sent; other
   * types (HEIC photos) are only kept when `convert` can turn them into one of those.
   */
  async saveOriginal(id: string, file: { mimeType: string; buffer: Buffer }, convert?: (buf: Buffer) => Promise<{ mimeType: string; buffer: Buffer }>): Promise<boolean> {
    if (!ID_RE.test(id)) return false;
    let img = file;
    if (!ORIGINAL_EXT[img.mimeType.toLowerCase()]) {
      if (!convert) return false;
      try {
        img = await convert(file.buffer);
      } catch {
        return false;
      }
    }
    const ext = ORIGINAL_EXT[img.mimeType.toLowerCase()];
    if (!ext) return false;
    await mkdir(this.originals, { recursive: true });
    const path = join(this.originals, `${id}.${ext}`);
    await writeFile(`${path}.tmp`, img.buffer);
    await rename(`${path}.tmp`, path);
    return true;
  }

  /** Keeps a review's portrait (a JPEG; see analysis/portrait.ts). */
  async savePortrait(id: string, jpeg: Buffer): Promise<boolean> {
    if (!ID_RE.test(id)) return false;
    await mkdir(this.portraits, { recursive: true });
    const path = join(this.portraits, `${id}.jpg`);
    await writeFile(`${path}.tmp`, jpeg);
    await rename(`${path}.tmp`, path);
    return true;
  }

  /** A review's portrait, or null when none has been made. */
  async portrait(id: string): Promise<Buffer | null> {
    if (!ID_RE.test(id)) return null;
    try {
      return await readFile(join(this.portraits, `${id}.jpg`));
    } catch {
      return null;
    }
  }

  /** The image a review was made from, or null when it wasn't kept (reviews before December 2026, links, videos). */
  async original(id: string): Promise<{ mimeType: string; buffer: Buffer } | null> {
    if (!ID_RE.test(id)) return null;
    for (const [mimeType, ext] of Object.entries(ORIGINAL_EXT)) {
      try {
        return { mimeType, buffer: await readFile(join(this.originals, `${id}.${ext}`)) };
      } catch {
        // Not saved with this type.
      }
    }
    return null;
  }

  /**
   * Deletes a review's pictures and keeps the review: the screenshot it was made from, its portrait,
   * and the small pictures inside its record. Marked so no new portrait is made for it (cleanup.ts).
   */
  async removePictures(id: string): Promise<boolean> {
    if (!ID_RE.test(id) || !this.index.has(id)) return false;
    for (const ext of Object.values(ORIGINAL_EXT)) await rm(join(this.originals, `${id}.${ext}`), { force: true });
    await rm(join(this.portraits, `${id}.jpg`), { force: true });
    await this.update(id, (rec) => {
      for (const t of rec.input.thumbnails) {
        t.dataUrl = null;
        t.url = null;
      }
      delete rec.portrait;
      rec.pictures_removed = true;
    });
    return true;
  }

  async delete(id: string): Promise<boolean> {
    if (!ID_RE.test(id) || !this.index.has(id)) return false;
    for (const ext of Object.values(ORIGINAL_EXT)) await rm(join(this.originals, `${id}.${ext}`), { force: true });
    await rm(join(this.portraits, `${id}.jpg`), { force: true });
    await rm(join(this.dir, `${id}.json`), { force: true });
    this.index.delete(id);
    this.profiles.delete(id);
    return true;
  }

  summary(id: string): RecordSummary | null {
    return this.index.get(id) ?? null;
  }

  ids(): string[] {
    return [...this.index.keys()];
  }

  /** Record a user's report that the result looks wrong. */
  async markDisputed(id: string, note: string): Promise<AnalysisRecord | null> {
    return this.update(id, (rec) => {
      rec.disputed = { at: new Date().toISOString(), note: note.slice(0, 1000) };
    });
  }

  private updating = new Map<string, Promise<unknown>>();

  /**
   * Changes a saved record, one change at a time per record, so two that land together (Similar
   * Products and Trending Posts found at once) don't overwrite each other.
   */
  async update(id: string, change: (rec: AnalysisRecord) => void): Promise<AnalysisRecord | null> {
    const prev = this.updating.get(id) ?? Promise.resolve();
    const next = prev.then(async () => {
      const rec = await this.get(id);
      if (!rec) return null;
      change(rec);
      await this.save(rec);
      return rec;
    });
    const settled = next.catch(() => undefined);
    this.updating.set(id, settled);
    void settled.then(() => {
      if (this.updating.get(id) === settled) this.updating.delete(id);
    });
    return next;
  }

  /**
   * The newest reviews: everyone's, or only this person's (null: the owner's). With `search`, only
   * those it finds (`matchesSearch`), so HQ's search box reaches every review, not just the newest.
   */
  list(limit = 50, person?: string | null, search = ""): RecordSummary[] {
    const all = [...this.index.values()];
    const theirs = person === undefined ? all : all.filter((r) => r.person === person);
    const found = search.trim() ? theirs.filter((r) => matchesSearch(r, search)) : theirs;
    return found.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, limit);
  }

  /** Whether this review is this person's (null: the owner's). */
  owns(id: string, person: string | null): boolean {
    const s = this.index.get(id);
    return s !== undefined && s.person === person;
  }
}

/** What the iPhone app's Double-tap review page gets from this server, for one-tap setup and its checklist. */
export interface SetupInfo {
  /** iCloud link to the Back Tap shortcut made for this server's address, or null until one is saved. */
  shortcut_url: string | null;
  /** When the shortcut last sent something to review (ISO time), or null if it never has: proof the shortcut works. */
  last_shortcut_at: string | null;
  /**
   * How that review was sent: "app" when the shortcut opened troonooz, which sent it (works without
   * Tailscale), "direct" when the shortcut sent it straight to /api/scan (it carries no key, so it
   * needs Tailscale). Missing when it isn't known (reviews from before December 18, 2026).
   */
  shortcut_way?: ShortcutWay;
}

export type ShortcutWay = "app" | "direct";
const way = (v: unknown): ShortcutWay | undefined => (v === "app" || v === "direct" ? v : undefined);

const SHORTCUT_LINK_RE = /^https:\/\/(?:www\.)?icloud\.com\/shortcuts\/([A-Za-z0-9]{16,64})\/?$/;

/** A shared shortcut's iCloud link (https://www.icloud.com/shortcuts/<id>), tidied up; null for anything else. */
export function shortcutLink(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const m = SHORTCUT_LINK_RE.exec(value.trim());
  return m ? `https://www.icloud.com/shortcuts/${m[1]}` : null;
}

/**
 * The Set up page's details, kept in data/setup.json so every iPhone connected to this server gets
 * them. The shortcut's link is shared (it works for everyone: Tailscale says whose review it sent);
 * when the shortcut last sent a review is kept for each person.
 */
export class SetupStore {
  private readonly file: string;
  private info: SetupInfo = { shortcut_url: null, last_shortcut_at: null };
  /** When the shortcut last sent a review for each person you share troonooz with. */
  private others: Record<string, string> = {};
  private otherWays: Record<string, ShortcutWay> = {};
  private writing: Promise<void> = Promise.resolve();
  private loaded: Promise<void> | null = null;

  constructor(dataDir: string) {
    this.file = join(dataDir, "setup.json");
  }

  private load(): Promise<void> {
    this.loaded ??= (async () => {
      try {
        const saved = JSON.parse(await readFile(this.file, "utf8")) as { shortcut_url?: unknown; last_shortcut_at?: unknown; shortcut_way?: unknown; people_shortcut_at?: unknown; people_shortcut_way?: unknown } | null;
        const time = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);
        this.info = { shortcut_url: shortcutLink(saved?.shortcut_url), last_shortcut_at: time(saved?.last_shortcut_at) };
        if (way(saved?.shortcut_way)) this.info.shortcut_way = way(saved?.shortcut_way);
        const ways = saved?.people_shortcut_way;
        if (ways && typeof ways === "object") {
          for (const [id, w] of Object.entries(ways)) if (/^p[0-9a-f]{11}$/.test(id) && way(w)) this.otherWays[id] = w as ShortcutWay;
        }
        const others = saved?.people_shortcut_at;
        if (others && typeof others === "object") {
          for (const [id, at] of Object.entries(others)) if (/^p[0-9a-f]{11}$/.test(id) && time(at)) this.others[id] = at as string;
        }
      } catch {
        // Nothing saved yet (or the file can't be read): start empty.
      }
    })();
    return this.loaded;
  }

  /** The details for this person (null: the owner). */
  async get(person: string | null = null): Promise<SetupInfo> {
    await this.load();
    if (!person) return { ...this.info };
    const mine: SetupInfo = { shortcut_url: this.info.shortcut_url, last_shortcut_at: this.others[person] ?? null };
    if (this.otherWays[person]) mine.shortcut_way = this.otherWays[person];
    return mine;
  }

  /** Saves the shortcut's link (null forgets it). */
  async setShortcut(url: string | null): Promise<SetupInfo> {
    await this.load();
    this.info = { ...this.info, shortcut_url: url };
    await this.write();
    return { ...this.info };
  }

  /** Notes that the shortcut just sent something to review for this person (null: the owner). */
  async noteShortcut(at = new Date(), person: string | null = null, how: ShortcutWay = "app"): Promise<void> {
    await this.load();
    if (person) {
      this.others = { ...this.others, [person]: at.toISOString() };
      this.otherWays = { ...this.otherWays, [person]: how };
    } else this.info = { ...this.info, last_shortcut_at: at.toISOString(), shortcut_way: how };
    await this.write();
  }

  /** Writes one at a time: two reviews from the shortcut at once would otherwise trip over the same temporary file. */
  private write(): Promise<void> {
    const next = this.writing.then(async () => {
      await mkdir(join(this.file, ".."), { recursive: true });
      const tmp = `${this.file}.tmp`;
      const saved = Object.keys(this.others).length ? { ...this.info, people_shortcut_at: this.others, people_shortcut_way: this.otherWays } : this.info;
      await writeFile(tmp, JSON.stringify(saved, null, 2));
      await rename(tmp, this.file);
    });
    this.writing = next.catch(() => {});
    return next;
  }
}
