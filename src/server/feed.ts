/**
 * Keeps each person's Trending feed for HQ (see analysis/feed.ts; the owner asked for it in
 * December 2026) and finds it again when it has gone stale: when it's older than
 * TROONOOZ_FEED_HOURS (8 by default; the owner asked for 8 in December 2026), when an older app asks
 * for a fresh one (at most once a minute), or when it was found before the reader had reviewed anything and
 * now they have. The feed is asked for when HQ is opened, so a troonooz nobody opens finds
 * nothing. A look-up costs a few cents, mostly its web searches (up to 5, about a cent each). While
 * a new one is being found, the last one keeps showing. Each person has their own, from their own
 * reviews. The feed starts with 10 stories, and scrolling past its bottom adds five more at a time,
 * up to 40 (`more`; the owner asked for both in December 2026).
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Streamer } from "../analysis/analyzer.js";
import { demoFeed, demoMoreFeed, FEED_LIMITS, findFeed, findMoreFeed, type Feed, type FeedStory, type Interest } from "../analysis/feed.js";
import { demoStory, findStory, type StoryBrief } from "../analysis/story.js";
import type { Config } from "../config.js";
import type { ReportStore } from "./store.js";

/** A held swipe on HQ finds a new feed only when the last is at least this old (ms). */
export const FEED_REFRESH_MIN_MS = 60_000;

/** A feed found before the reader had reviewed anything is found again, now there's something to go by, once it's this old (ms). */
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
/** How many opened stories are kept (the newest). */
const STORIES_KEPT = 300;

/**
 * A story on the feed, opened (analysis/story.ts): what it says in a few bullets and how other
 * sources headlined it, once looked up; `finding` while it is (the app asks again in a moment).
 */
export interface StoryView {
  brief: StoryBrief | null;
  finding: boolean;
  problem: string | null;
}

export interface FeedView {
  stories: FeedStory[];
  found_at: string | null;
  finding: boolean;
  /** More stories are being added to the end of the feed now (the reader scrolled past its bottom). */
  adding: boolean;
  /** Whether scrolling past the bottom can add more (the feed isn't full yet). */
  more: boolean;
  /** The last look-up failed, in words (the stories kept before still show). */
  problem: string | null;
}

/** What a person has shown an interest in: their newest reviews, by title (demo reviews only in demo mode). */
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
  /** People whose feed is having stories added to its end now. */
  private adding = new Map<string, Promise<void>>();
  private problems = new Map<string, string>();
  /** When each person's last look-up failed: it isn't tried again for a couple of minutes unless asked for. */
  private failedAt = new Map<string, number>();
  /** Opened stories, by their page: looked up once, the first time one is opened, and kept (data/feed-stories.json). */
  private readonly storiesFile: string;
  private briefs: Record<string, StoryBrief> = {};
  private readingStory = new Map<string, Promise<void>>();
  private storyProblems = new Map<string, { at: number; text: string }>();

  constructor(private deps: FeedDeps) {
    this.file = join(deps.config.dataDir, "feeds.json");
    this.storiesFile = join(deps.config.dataDir, "feed-stories.json");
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
      try {
        const saved = JSON.parse(await readFile(this.storiesFile, "utf8")) as Record<string, StoryBrief> | null;
        if (saved && typeof saved === "object") {
          for (const [url, brief] of Object.entries(saved)) if (brief && Array.isArray(brief.bullets) && Array.isArray(brief.headlines)) this.briefs[url] = brief;
        }
      } catch {
        // No story opened yet.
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
    // Found before they'd reviewed anything: now there's something to go by.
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
    // (As kept when asked: a look-up just started shows on the next ask.)
    return this.view(key, feed);
  }

  private view(key: string, feed: Feed | undefined): FeedView {
    const finding = this.finding.has(key);
    const count = feed?.stories.length ?? 0;
    return {
      stories: feed?.stories ?? [],
      found_at: feed?.found_at ?? null,
      finding,
      adding: this.adding.has(key),
      more: this.canFind() && count > 0 && count < FEED_LIMITS.most,
      problem: finding ? null : (this.problems.get(key) ?? null),
    };
  }

  /**
   * Adds more stories to the end of a person's feed (the owner asked for this in December 2026:
   * scrolling past the bottom of the feed adds posts to it): five more, different stories on
   * different subjects, up to 40 in all. Answers at once; the app asks again while `adding`.
   * A look-up costs a few cents, mostly its web searches (up to 3).
   */
  async more(person: string | null): Promise<FeedView> {
    await this.load();
    const key = person ?? "";
    const feed = this.feeds[key];
    if (feed && this.canFind() && !this.finding.has(key) && !this.adding.has(key) && feed.stories.length < FEED_LIMITS.most) {
      const interests = interestsOf(this.deps.store, person, this.deps.config.demo);
      const count = Math.min(FEED_LIMITS.more, FEED_LIMITS.most - feed.stories.length);
      const work = this.add(key, interests, count, "more").then(() => undefined).finally(() => this.adding.delete(key));
      this.adding.set(key, work);
    }
    return this.view(key, feed);
  }

  /** Finds `count` more stories and puts them at the end of the feed kept for `key`. Returns how many it added. */
  private async add(key: string, interests: Interest[], count: number, why: "more" | "top up"): Promise<number> {
    const started = this.now();
    try {
      const have = this.feeds[key]?.stories ?? [];
      let found: FeedStory[];
      if (this.deps.config.demo || !this.deps.streamer) found = demoMoreFeed(have, count);
      else {
        const more = await findMoreFeed(interests, have, count, this.deps.config, this.deps.streamer);
        const picture = this.deps.pageImage;
        found = picture ? await Promise.all(more.stories.map(async (s) => ({ ...s, image: await picture(s.url).catch(() => null) }))) : more.stories;
        this.deps.log(`[troonooz] Trending feed${key ? ` for ${key}` : ""}: ${found.length} more stories (${why}) in ${((this.now() - started) / 1000).toFixed(1)}s (${more.searches.length} searches)`);
      }
      // The feed may have been found afresh meanwhile: the new stories join whatever is kept now.
      const now = this.feeds[key];
      if (!now || !found.length) return 0;
      const fresh = found.filter((s) => !now.stories.some((o) => o.url === s.url)).slice(0, Math.max(0, FEED_LIMITS.most - now.stories.length));
      this.feeds[key] = { ...now, stories: [...now.stories, ...fresh] };
      await this.write();
      return fresh.length;
    } catch (err) {
      this.deps.log(`[troonooz] Adding to the Trending feed${key ? ` for ${key}` : ""} failed: ${(err as Error).message}`);
      return 0;
    }
  }

  /**
   * A story on this person's feed, opened (the owner asked for this in December 2026): what it says
   * in 2-4 bullets and the headlines contrasting sources used for it. Looked up the first time it's
   * opened (a few cents, mostly its web searches) and kept, so opening it again costs nothing.
   * Only stories on the asker's own feed are looked up; null for any other page.
   */
  async story(person: string | null, url: string): Promise<StoryView | null> {
    await this.load();
    const story = this.feeds[person ?? ""]?.stories.find((s) => s.url === url);
    if (!story) return null;
    const brief = this.briefs[url] ?? null;
    if (brief) return { brief, finding: false, problem: null };
    const failed = this.storyProblems.get(url);
    // Just failed: say so, and try again the next time it's opened after a moment.
    if (failed && this.now() - failed.at < 20_000 && !this.readingStory.has(url)) return { brief: null, finding: false, problem: failed.text };
    if (!this.readingStory.has(url)) {
      if (!this.deps.streamer && !this.deps.config.demo) return { brief: null, finding: false, problem: "troonooz has no Claude API key yet, so it can't read stories." };
      this.readStory(story);
    }
    return { brief: null, finding: true, problem: null };
  }

  /** Waits for a story's look-up, if one is running (for tests). */
  async storySettled(url: string): Promise<void> {
    await this.readingStory.get(url);
    await this.writing;
  }

  private readStory(story: FeedStory): void {
    const started = this.now();
    const work = (async () => {
      try {
        const brief = this.deps.config.demo || !this.deps.streamer ? demoStory(story) : await findStory(story, this.deps.config, this.deps.streamer);
        if (!this.deps.config.demo) this.deps.log(`[troonooz] Opened story "${story.title}": ${brief.bullets.length} bullets, ${brief.headlines.length} other headlines in ${((this.now() - started) / 1000).toFixed(1)}s`);
        this.briefs[story.url] = brief;
        this.storyProblems.delete(story.url);
        // Only the newest are kept.
        const urls = Object.keys(this.briefs);
        for (const old of urls.slice(0, Math.max(0, urls.length - STORIES_KEPT))) delete this.briefs[old];
        this.writing = this.writing
          .then(async () => {
            await mkdir(dirname(this.storiesFile), { recursive: true });
            await writeFile(`${this.storiesFile}.tmp`, JSON.stringify(this.briefs));
            await rename(`${this.storiesFile}.tmp`, this.storiesFile);
          })
          .catch((err) => this.deps.log(`[troonooz] an opened story could not be kept: ${(err as Error).message}`));
        await this.writing;
      } catch (err) {
        this.storyProblems.set(story.url, { at: this.now(), text: "troonooz couldn't read this story just now. Close it and open it again in a moment." });
        this.deps.log(`[troonooz] Opening story "${story.title}" failed: ${(err as Error).message}`);
      }
    })().finally(() => this.readingStory.delete(story.url));
    this.readingStory.set(story.url, work);
  }

  /** Waits for the look-up running for this person, if one is (for tests). */
  async settled(person: string | null): Promise<void> {
    await this.finding.get(person ?? "");
    await this.adding.get(person ?? "");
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
          this.deps.log(`[troonooz] Trending feed${key ? ` for ${key}` : ""}: ${feed.stories.length} stories in ${((this.now() - started) / 1000).toFixed(1)}s (${feed.searches.length} searches, from ${interests.length} reviews)`);
        }
        feed.found_at = new Date(this.now()).toISOString();
        // A look-up that found too little leaves the last feed showing, but isn't tried again at once.
        const kept = this.feeds[key];
        this.feeds[key] = feed.stories.length >= FEED_LIMITS.min || !kept ? feed : { ...kept, found_at: feed.found_at, scoops: feed.scoops };
        this.problems.delete(key);
        this.failedAt.delete(key);
        await this.write();
        // Short of the 10 the feed starts with (pages the searches didn't surface were dropped): one more look-up fills it.
        const short = FEED_LIMITS.stories - this.feeds[key].stories.length;
        if (short > 0 && this.feeds[key] === feed && !this.deps.config.demo && this.deps.streamer) await this.add(key, interests, short, "top up");
      } catch (err) {
        this.failedAt.set(key, this.now());
        this.problems.set(key, "troonooz couldn't find stories just now. It tries again in a couple of minutes.");
        this.deps.log(`[troonooz] Trending feed${key ? ` for ${key}` : ""} failed: ${(err as Error).message}`);
      }
    })().finally(() => this.finding.delete(key));
    this.finding.set(key, work);
  }
}
