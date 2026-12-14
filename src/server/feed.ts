/**
 * Keeps each person's Trending feed for HQ (see analysis/feed.ts; the owner asked for it in
 * December 2026) and finds it again when it has gone stale: when it's older than
 * TROONOOZ_FEED_HOURS (8 by default; the owner asked for 8 in December 2026), when the reader asks
 * for a fresh one (a swipe up or down on HQ, held; at most once a minute), or when it was found before the reader had scooped anything and
 * now they have. The feed is asked for when HQ is opened, so a troonooz nobody opens finds
 * nothing. A look-up costs a few cents, mostly its web searches (up to 5, about a cent each). While
 * a new one is being found, the last one keeps showing. Each person has their own, from their own
 * scoops.
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Streamer } from "../analysis/analyzer.js";
import { demoFeed, FEED_LIMITS, findFeed, type Feed, type FeedStory, type Interest } from "../analysis/feed.js";
import type { Config } from "../config.js";
import type { ReportStore } from "./store.js";

/** A held swipe on HQ finds a new feed only when the last is at least this old (ms). */
export const FEED_REFRESH_MIN_MS = 60_000;

/** A feed found before the reader had scooped anything is found again, now there's something to go by, once it's this old (ms). */
const FEED_FIRST_SCOOP_MS = 10 * 60_000;

/** After a look-up fails, the next isn't started for this long unless the reader asks (ms). */
const FEED_RETRY_MS = 2 * 60_000;

export interface FeedDeps {
  config: Config;
  store: ReportStore;
  streamer: Streamer | null;
  log: (message: string) => void;
  /** The picture a story's page names for itself (index.ts passes the real reader; without it, stories have none). */
  pageImage?: ((page: string) => Promise<string | null>) | null;
  now?: () => number;
}

/** What the app gets: the stories kept, when they were found, and whether new ones are being found now. */
export interface FeedView {
  stories: FeedStory[];
  found_at: string | null;
  finding: boolean;
  /** The last look-up failed, in words (the stories kept before still show). */
  problem: string | null;
}

/** What a person has shown an interest in: their newest scoops, by title (demo scoops only in demo mode). */
export function interestsOf(store: ReportStore, person: string | null, demo: boolean): Interest[] {
  return store
    .list(200, person)
    .filter((r) => r.demo === demo && r.subject.trim() !== "" && r.kind !== "nothing")
    .slice(0, FEED_LIMITS.interests)
    .map((r) => ({ title: r.subject, kind: r.kind, seen_on: r.platform, scooped_at: r.created_at }));
}

export class FeedKeeper {
  private readonly file: string;
  private feeds: Record<string, Feed> = {};
  private loaded: Promise<void> | null = null;
  private writing: Promise<void> = Promise.resolve();
  private finding = new Map<string, Promise<void>>();
  private problems = new Map<string, string>();
  /** When each person's last look-up failed: it isn't tried again for a couple of minutes unless asked for. */
  private failedAt = new Map<string, number>();

  constructor(private deps: FeedDeps) {
    this.file = join(deps.config.dataDir, "feeds.json");
  }

  private now(): number {
    return this.deps.now?.() ?? Date.now();
  }

  private load(): Promise<void> {
    this.loaded ??= (async () => {
      try {
        const saved = JSON.parse(await readFile(this.file, "utf8")) as Record<string, Feed> | null;
        if (saved && typeof saved === "object") {
          for (const [key, feed] of Object.entries(saved)) if (feed && Array.isArray(feed.stories) && typeof feed.found_at === "string") this.feeds[key] = feed;
        }
      } catch {
        // Nothing kept yet.
      }
    })();
    return this.loaded;
  }

  private write(): Promise<void> {
    this.writing = this.writing
      .then(async () => {
        await mkdir(dirname(this.file), { recursive: true });
        await writeFile(`${this.file}.tmp`, JSON.stringify(this.feeds));
        await rename(`${this.file}.tmp`, this.file);
      })
      .catch((err) => this.deps.log(`[troonooz] the Trending feed could not be kept: ${(err as Error).message}`));
    return this.writing;
  }

  /** Whether this server can find a feed (the feed is on, and Claude is set up or it's demo mode). */
  canFind(): boolean {
    return this.deps.config.feedHours > 0 && Boolean(this.deps.streamer || this.deps.config.demo);
  }

  /** Whether the feed kept for this person should be found again. */
  private stale(feed: Feed | undefined, scoops: number, refresh: boolean): boolean {
    if (!feed) return true;
    const age = this.now() - Date.parse(feed.found_at);
    if (refresh && age >= FEED_REFRESH_MIN_MS) return true;
    // Found before they'd scooped anything: now there's something to go by.
    if (feed.scoops === 0 && scoops > 0 && age >= FEED_FIRST_SCOOP_MS) return true;
    return age >= this.deps.config.feedHours * 3_600_000;
  }

  /**
   * A person's feed as kept (null: the owner), starting a look-up in the background when it's
   * missing or stale; `refresh`: the reader asked for a fresh one.
   */
  async get(person: string | null, refresh = false): Promise<FeedView> {
    await this.load();
    const key = person ?? "";
    const feed = this.feeds[key];
    if (this.canFind() && !this.finding.has(key)) {
      const interests = interestsOf(this.deps.store, person, this.deps.config.demo);
      const failed = this.failedAt.get(key);
      const resting = failed !== undefined && this.now() - failed < FEED_RETRY_MS && !refresh;
      if (!resting && this.stale(feed, interests.length, refresh)) this.find(key, interests);
    }
    return { stories: feed?.stories ?? [], found_at: feed?.found_at ?? null, finding: this.finding.has(key), problem: this.finding.has(key) ? null : (this.problems.get(key) ?? null) };
  }

  /** Waits for the look-up running for this person, if one is (for tests). */
  async settled(person: string | null): Promise<void> {
    await this.finding.get(person ?? "");
    await this.writing;
  }

  private find(key: string, interests: Interest[]): void {
    const started = this.now();
    const work = (async () => {
      try {
        let feed: Feed;
        if (this.deps.config.demo || !this.deps.streamer) feed = demoFeed(interests);
        else {
          feed = await findFeed(interests, this.deps.config, this.deps.streamer);
          const picture = this.deps.pageImage;
          if (picture) feed.stories = await Promise.all(feed.stories.map(async (s) => ({ ...s, image: await picture(s.url).catch(() => null) })));
          this.deps.log(`[troonooz] Trending feed${key ? ` for ${key}` : ""}: ${feed.stories.length} stories in ${((this.now() - started) / 1000).toFixed(1)}s (${feed.searches.length} searches, from ${interests.length} scoops)`);
        }
        feed.found_at = new Date(this.now()).toISOString();
        // A look-up that found too little leaves the last feed showing, but isn't tried again at once.
        const kept = this.feeds[key];
        this.feeds[key] = feed.stories.length >= FEED_LIMITS.min || !kept ? feed : { ...kept, found_at: feed.found_at, scoops: feed.scoops };
        this.problems.delete(key);
        this.failedAt.delete(key);
        await this.write();
      } catch (err) {
        this.failedAt.set(key, this.now());
        this.problems.set(key, "troonooz couldn't find new stories just now. Swipe up or down and hold to try again.");
        this.deps.log(`[troonooz] Trending feed${key ? ` for ${key}` : ""} failed: ${(err as Error).message}`);
      }
    })().finally(() => this.finding.delete(key));
    this.finding.set(key, work);
  }
}
