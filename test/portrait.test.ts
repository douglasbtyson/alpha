import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { extractDraft } from "../src/analysis/draft.js";
import { cleanFeed, feedInstruction, FEED_LIMITS, subjectKey, iconOf } from "../src/analysis/feed.js";
import { boxFrom, boxFromDraft, PORTRAIT, picturePortrait, screenshotPortrait, uprightRegion } from "../src/analysis/portrait.js";
import { normalizeReport } from "../src/analysis/schema.js";
import { SAMPLE_NEWS_REPORT } from "../src/analysis/demo.js";
import { FeedKeeper, interestsOf } from "../src/server/feed.js";
import { cleanStory, storyInstruction, STORY_LIMITS } from "../src/analysis/story.js";
import { portraitPage } from "../src/server/portraits.js";
import { ReportStore } from "../src/server/store.js";
import { testConfig } from "./helpers.js";

/** A phone-shaped screenshot: white, with a red photo in its middle. */
async function screenshot(): Promise<Buffer> {
  const photo = await sharp({ create: { width: 300, height: 400, channels: 3, background: "#d02020" } }).png().toBuffer();
  return sharp({ create: { width: 400, height: 860, channels: 3, background: "#ffffff" } })
    .composite([{ input: photo, left: 50, top: 230 }])
    .png()
    .toBuffer();
}

describe("a review's portrait", () => {
  it("tidies the box the report gives, and leaves out one that can't be used", () => {
    expect(boxFrom({ x: 10, y: 20, w: 50, h: 40 })).toEqual({ x: 10, y: 20, w: 50, h: 40 });
    expect(boxFrom({ x: 80, y: -5, w: 50, h: 300 })).toEqual({ x: 80, y: 0, w: 20, h: 100 });
    expect(boxFrom({ x: 0, y: 0, w: 0, h: 0 })).toBeNull();
    expect(boxFrom({ x: "1", y: 2, w: 30, h: 30 })).toBeNull();
    expect(boxFrom(null)).toBeNull();
  });

  it("reads the box from a report still being written, once it's whole", () => {
    expect(boxFromDraft('{"verdict":{"rating":"mixed"},"portrait":{"x":12.5,"y":26,"w":75,"h":46},"synopsis":"A')).toEqual({ x: 12.5, y: 26, w: 75, h: 46 });
    expect(boxFromDraft('{"verdict":{},"portrait":{"x":12.5,"y":2')).toBeNull();
    const draft = extractDraft('{"verdict":{"true_story_wrong_date":false,"rating":"mixed","trust_score":50,"confidence":"low","tag":"Mixed","headline":"Mixed bag","points":[]},"portrait":{"x":10,"y":20,"w":60,"h":50},"synopsis":"So');
    expect(draft?.portrait).toEqual({ x: 10, y: 20, w: 60, h: 50 });
  });

  it("keeps a report whose box is missing or malformed, as no box", () => {
    expect(normalizeReport({ ...SAMPLE_NEWS_REPORT, portrait: { x: 5, y: 5, w: 2, h: 2 } }).portrait).toEqual({ x: 0, y: 0, w: 0, h: 0 });
    expect(normalizeReport({ ...SAMPLE_NEWS_REPORT, portrait: { x: 10, y: 20, w: 60, h: 50 } }).portrait).toEqual({ x: 10, y: 20, w: 60, h: 50 });
  });

  it("makes the box upright around its middle, inside the picture", () => {
    const r = uprightRegion(400, 860, { x: 12.5, y: 26.7, w: 75, h: 46.5 });
    expect(r.width / r.height).toBeCloseTo(PORTRAIT.width / PORTRAIT.height, 1);
    expect(r.left).toBeGreaterThanOrEqual(0);
    expect(r.left + r.width).toBeLessThanOrEqual(400);
    // A wide box near the top slides down instead of leaving the picture.
    const top = uprightRegion(400, 860, { x: 0, y: 0, w: 100, h: 10 });
    expect(top.top).toBe(0);
    expect(top.width).toBe(400);
  });

  it("crops the screenshot to its subject, upright", async () => {
    const shot = await screenshot();
    const jpeg = await screenshotPortrait(shot, { x: 12.5, y: 26.7, w: 75, h: 46.5 });
    const meta = await sharp(jpeg).metadata();
    expect([meta.width, meta.height]).toEqual([PORTRAIT.width, PORTRAIT.height]);
    // All photo: its middle and its corners are red, with none of the white screen around it.
    const { data } = await sharp(jpeg).resize(3, 4, { fit: "fill" }).raw().toBuffer({ resolveWithObject: true });
    expect(data[0]).toBeGreaterThan(150);
    expect(data[1]).toBeLessThan(90);
  });

  it("without a box, still gives an upright picture without the phone's bars", async () => {
    const meta = await sharp(await screenshotPortrait(await screenshot(), null)).metadata();
    expect([meta.width, meta.height]).toEqual([PORTRAIT.width, PORTRAIT.height]);
  });

  it("crops a page's own picture upright, and turns away one too small to show", async () => {
    const wide = await sharp({ create: { width: 1200, height: 630, channels: 3, background: "#2040d0" } }).jpeg().toBuffer();
    const meta = await sharp((await picturePortrait(wide))!).metadata();
    expect([meta.width, meta.height]).toEqual([PORTRAIT.width, PORTRAIT.height]);
    const tiny = await sharp({ create: { width: 60, height: 60, channels: 3, background: "#2040d0" } }).png().toBuffer();
    expect(await picturePortrait(tiny)).toBeNull();
    expect(await picturePortrait(Buffer.from("not a picture"))).toBeNull();
  });

  it("asks the product's page for its picture, or the page the review was made from", () => {
    const sold = { report: { ...SAMPLE_NEWS_REPORT, vendor: { name: "Shop" }, product_page: "https://shop.example/item" }, input: { page: null } } as never;
    expect(portraitPage(sold)).toBe("https://shop.example/item");
    expect(portraitPage({ report: SAMPLE_NEWS_REPORT, input: { page: { url: "https://news.example/story", title: "" } } } as never)).toBe("https://news.example/story");
    expect(portraitPage({ report: SAMPLE_NEWS_REPORT, input: { page: null } } as never)).toBeNull();
  });
});

describe("HQ's Trending feed", () => {
  const story = (n: number, source = `Outlet ${n}`) => ({ title: `Story ${n}`, source, what: "What it is", topic: `Subject ${n}`, url: `https://site${source === "Same" ? "" : n}.example/${n}`, kind: "news", posted: "" });
  const seen = { has: (url: string) => !url.includes("made-up") };

  it("keeps only stories the searches surfaced, each once, at most two from any one source", () => {
    const listed = [story(1), story(1), { ...story(2), url: "https://made-up.example/2" }, story(3, "Same"), story(4, "Same"), story(5, "Same"), { ...story(6), title: "A viral story" }];
    const kept = cleanFeed({ stories: listed }, seen);
    expect(kept.map((s) => s.url)).toEqual(["https://site1.example/1", "https://site.example/3", "https://site.example/4", "https://site6.example/6"]);
    expect(kept.at(-1)!.title).not.toMatch(/viral/i);
    expect(kept[0]).toMatchObject({ site: "site1.example", posted: null, image: null, topic: "Subject 1" });
    expect(cleanFeed({ nope: true }, seen)).toEqual([]);
  });

  it("opens a story: a few bullets, and other sources' headlines only when the searches surfaced them, one for each source", () => {
    const opened = { url: "https://ap.example/shark", source: "AP News", site: "ap.example" };
    const head = (source: string, url: string, title = `${source} headline`) => ({ title, source, url, angle: "Frames it its own way" });
    const brief = cleanStory(
      {
        contested: true,
        bullets: ["• First point", "First point", "Second point", "Third", "Fourth", "Fifth"],
        headlines: [
          head("AP News", "https://ap.example/other"),
          head("Fox", "https://fox.example/a"),
          head("Fox", "https://fox.example/b"),
          head("Made Up", "https://made-up.example/c"),
          head("Self", "https://ap.example/shark"),
          head("BBC", "https://bbc.example/d", "Shark photo goes viral"),
        ],
      },
      opened,
      seen,
    );
    expect(brief.bullets).toEqual(["First point", "Second point", "Third", "Fourth"]);
    expect(brief.headlines.map((h) => h.url)).toEqual(["https://fox.example/a", "https://bbc.example/d"]);
    expect(brief.headlines[0]).toMatchObject({ source: "Fox", site: "fox.example", angle: "Frames it its own way" });
    expect(brief.headlines[1]!.title).not.toMatch(/viral/i);
    expect(brief.contested).toBe(true);
    expect(cleanStory({ nope: 1 }, opened, seen)).toEqual({ bullets: [], contested: false, headlines: [] });
    // Headlines only for a story with polarized viewpoints, and only when two or more are left.
    const calm = cleanStory({ contested: false, bullets: ["A recall"], headlines: [head("Fox", "https://fox.example/a"), head("BBC", "https://bbc.example/d")] }, opened, seen);
    expect(calm).toEqual({ bullets: ["A recall"], contested: false, headlines: [] });
    expect(cleanStory({ contested: true, bullets: ["One"], headlines: [head("Fox", "https://fox.example/a")] }, opened, seen)).toMatchObject({ contested: false, headlines: [] });
    expect(iconOf("🌀")).toBe("🌀");
    expect(iconOf("🛍️ ")).toBe("🛍️");
    expect(iconOf("news")).toBeNull();
    expect(iconOf(undefined)).toBeNull();
    const asked = storyInstruction({ title: "Shark on I-95", source: "AP News", url: opened.url, what: "", posted: null }, "2026-12-14");
    expect(asked).toContain("Shark on I-95");
    expect(asked).toContain(`up to ${STORY_LIMITS.searches} searches`);
  });

  it("keeps one story for each subject", () => {
    const listed = [{ ...story(1), topic: "Storm Hoaxes" }, { ...story(2), topic: "storm hoax" }, { ...story(3), topic: "Shopping Scams" }, { ...story(4), topic: "" }, { ...story(5), topic: "" }];
    expect(cleanFeed({ stories: listed }, seen).map((s) => s.title)).toEqual(["Story 1", "Story 3", "Story 4", "Story 5"]);
    expect(subjectKey("Storm Hoaxes")).toBe(subjectKey("storm hoax"));
    expect(feedInstruction([], "2026-12-14")).toContain("each about a different subject");
  });

  it("adds to a feed only different stories on different subjects, counting the sources already on it", () => {
    const have = cleanFeed({ stories: [{ ...story(1), topic: "Storm Hoaxes" }, { ...story(2), topic: "Recalls" }] }, seen);
    const more = cleanFeed({ stories: [{ ...story(1), topic: "Other" }, { ...story(3), topic: "storm hoax" }, { ...story(4), topic: "AI Photos" }, { ...story(5), topic: "Fake Reviews" }, { ...story(6), topic: "Old News" }] }, seen, have, 2);
    expect(more.map((s) => s.title)).toEqual(["Story 4", "Story 5"]);
    const asked = feedInstruction([], "2026-12-14", have, 5);
    expect(asked).toContain("Find 5 more");
    expect(asked).toContain("Storm Hoaxes");
    expect(asked).toContain(`up to ${FEED_LIMITS.moreSearches} searches`);
  });

  it("asks for stories about what the reader has reviewed, or what people are checking when they've reviewed nothing", () => {
    const asked = feedInstruction([{ title: "Shark on Flooded I-95", kind: "posts", seen_on: "Facebook", scooped_at: "2026-12-10T10:00:00.000Z" }], "2026-12-14");
    expect(asked).toContain("Shark on Flooded I-95");
    expect(asked).toContain(`up to ${FEED_LIMITS.searches} searches`);
    expect(feedInstruction([], "2026-12-14")).toContain("hasn't reviewed anything yet");
  });

  it("finds a feed when HQ first asks, keeps it, and finds it again only once it's stale", async () => {
    const dir = await mkdtemp(join(tmpdir(), "troonooz-feed-"));
    try {
      const store = new ReportStore(dir);
      await store.init();
      let now = Date.parse("2026-12-14T12:00:00Z");
      const keeper = new FeedKeeper({ config: testConfig({ dataDir: dir, demo: true }), store, streamer: null, log: () => {}, now: () => now });
      expect(interestsOf(store, null, true)).toEqual([]);
      const first = await keeper.get(null);
      expect(first).toMatchObject({ stories: [], finding: true, found_at: null });
      await keeper.settled(null);
      const kept = await keeper.get(null);
      expect(kept.finding).toBe(false);
      expect(kept.stories.length).toBeGreaterThanOrEqual(FEED_LIMITS.min);
      // A held swipe too soon finds nothing new; after a minute it does; and so does eight hours.
      now += 30_000;
      expect((await keeper.get(null, true)).finding).toBe(false);
      now += 60_000;
      expect((await keeper.get(null, true)).finding).toBe(true);
      await keeper.settled(null);
      now += 7 * 3_600_000;
      expect((await keeper.get(null)).finding).toBe(false);
      now += 3_600_000;
      expect((await keeper.get(null)).finding).toBe(true);
      await keeper.settled(null);
      // The feed starts with 10 stories; scrolling past its bottom adds five more, different ones, up to 40.
      const start = await keeper.get(null);
      expect(start.stories.length).toBe(FEED_LIMITS.stories);
      expect(start).toMatchObject({ adding: false, more: true });
      expect((await keeper.more(null)).adding).toBe(true);
      await keeper.settled(null);
      const longer = await keeper.get(null);
      expect(longer.adding).toBe(false);
      expect(longer.stories.length).toBe(FEED_LIMITS.stories + FEED_LIMITS.more);
      expect(new Set(longer.stories.map((s) => s.url)).size).toBe(longer.stories.length);
      expect(longer.stories.slice(0, FEED_LIMITS.stories)).toEqual(start.stories);
      for (let i = 0; i < 10; i++) {
        await keeper.more(null);
        await keeper.settled(null);
      }
      expect(await keeper.get(null)).toMatchObject({ more: false, adding: false });
      expect((await keeper.get(null)).stories.length).toBe(FEED_LIMITS.most);
      // Kept on disk: a troonooz that restarts still has it.
      const again = new FeedKeeper({ config: testConfig({ dataDir: dir, demo: true }), store, streamer: null, log: () => {}, now: () => now });
      expect((await again.get(null)).stories.length).toBe(FEED_LIMITS.most);
      // Turned off: nothing is found.
      const off = new FeedKeeper({ config: testConfig({ dataDir: join(dir, "off"), demo: true, feedHours: 0 }), store, streamer: null, log: () => {} });
      expect(await off.get(null)).toMatchObject({ stories: [], finding: false });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
