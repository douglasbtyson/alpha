import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import sharp from "sharp";
import { demoStreamer } from "../src/analysis/demo.js";
import { TRENDING_VERSION } from "../src/analysis/finds.js";
import { KnowledgeBase } from "../src/knowledge/base.js";
import type { TriageRunner } from "../src/knowledge/triage.js";
import { AnalysisError, ToolInputError, type Streamer } from "../src/analysis/analyzer.js";
import { createApp, uiVersion } from "../src/server/app.js";
import { mkdir, writeFile } from "node:fs/promises";
import { JobStore } from "../src/server/jobs.js";
import { ReportStore, foldForSearch, matchesSearch } from "../src/server/store.js";
import { photo, solidPng, testConfig } from "./helpers.js";

let dir: string;
let jobs: JobStore;
let kb: KnowledgeBase | null = null;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "troonooz-test-"));
  jobs = new JobStore();
});
afterEach(async () => {
  jobs.close();
  kb?.close();
  kb = null;
  // (Again, if something was still being written into it: Troolies keeps a page's picture after it has answered.)
  await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 40 });
});

async function makeApp(overrides: Parameters<typeof testConfig>[0] = {}, withStreamer = true, withKnowledge = false) {
  // Nothing found in the background unless a test asks for it: a look-up still writing when a test ends would spill into the next.
  const config = testConfig({ dataDir: dir, demo: true, findEarly: false, ...overrides });
  const store = new ReportStore(dir);
  await store.init();
  if (withKnowledge) kb = new KnowledgeBase(dir);
  return {
    app: createApp({ config, streamer: withStreamer ? demoStreamer({ delayMs: 0 }) : null, store, jobs, knowledge: kb, log: () => {} }),
    store,
  };
}

async function waitForJob(id: string) {
  const job = jobs.get(id)!;
  if (job.status !== "running") return job;
  await new Promise<void>((resolve) => job.once("event", function check(e) {
    if (e.type === "progress") job.once("event", check);
    else resolve();
  }));
  return job;
}

describe("HTTP API", () => {
  it("runs an analysis from upload to stored report", async () => {
    const { app } = await makeApp();
    const res = await request(app)
      .post("/api/analyze")
      .attach("files", await solidPng(300, 200), "post.png")
      .field("text", "Shark on the highway")
      .field("focus", '["news","media"]')
      .field("source", "web")
      .expect(202);
    expect(res.body.view_url).toBe(`/#/report/${res.body.id}`);
    const job = await waitForJob(res.body.id);
    expect(job.status).toBe("done");

    const report = await request(app).get(`/api/reports/${res.body.id}`).expect(200);
    expect(report.body.demo).toBe(true);
    expect(report.body.input).toMatchObject({ source: "web", focus: ["news", "media"], web_research: true });
    expect(report.body.input.thumbnails[0].dataUrl).toMatch(/^data:image\/jpeg;base64,/);
    expect(report.body.report.sources.every((s: { seen: boolean }) => s.seen)).toBe(true);

    const list = await request(app).get("/api/reports").expect(200);
    expect(list.body.reports[0]).toMatchObject({ id: res.body.id, trust_score: 8, subject: report.body.report.content.subject, kind: "posts" });
    expect(list.body.reports[0].subject).toBeTruthy();

    // Events replay for late subscribers, ending with "done".
    const sse = await request(app).get(`/api/jobs/${res.body.id}/events`).expect(200);
    expect(sse.headers["content-type"]).toContain("text/event-stream");
    expect(sse.text).toContain("event: progress");
    expect(sse.text.trim().split("\n\n").at(-1)).toContain("event: done");

    await request(app).delete(`/api/reports/${res.body.id}`).expect(204);
    await request(app).get(`/api/reports/${res.body.id}`).expect(404);
  });

  it("searches the list of reviews for HQ's search box (?q=)", async () => {
    const { app } = await makeApp();
    const res = await request(app).post("/api/analyze").field("text", "Shark on the highway").expect(202);
    await waitForJob(res.body.id);
    const { subject, headline, platform } = (await request(app).get("/api/reports").expect(200)).body.reports[0];
    const word = (text: string) => text.split(/\s+/).find((w) => w.length > 3)!;
    // Every word typed must be somewhere in the title, headline or site, in any case.
    for (const q of [word(subject), word(headline).toUpperCase(), `${word(subject)} ${word(headline)}`, platform]) {
      const found = await request(app).get(`/api/reports?q=${encodeURIComponent(q)}&thumbs=url`).expect(200);
      expect(found.body.reports.map((r: { id: string }) => r.id)).toEqual([res.body.id]);
    }
    for (const q of ["zzqx", `${word(subject)} zzqx`]) {
      expect((await request(app).get(`/api/reports?q=${encodeURIComponent(q)}`).expect(200)).body.reports).toEqual([]);
    }
    // Nothing typed (or only spaces): the newest, as before.
    expect((await request(app).get("/api/reports?q=%20%20").expect(200)).body.reports).toHaveLength(1);
  });

  it("matches searches without minding case or accents", () => {
    const scoop = { subject: "Café Owner's Shark Photo", headline: "Recycled hoax: the photo is from 2011", platform: "Facebook" };
    expect(matchesSearch(scoop, "cafe shark")).toBe(true);
    expect(matchesSearch(scoop, "FACEBOOK 2011")).toBe(true);
    expect(matchesSearch(scoop, "  ")).toBe(true);
    expect(matchesSearch(scoop, "shark tiktok")).toBe(false);
    expect(foldForSearch("Crème BRÛLÉE")).toBe("creme brulee");
  });

  it("resumes event streams from Last-Event-ID and stops finished ones with 204", async () => {
    const { app } = await makeApp();
    const res = await request(app).post("/api/analyze").field("text", "Shark on the highway").expect(202);
    const job = await waitForJob(res.body.id);
    const last = job.events.length - 1;
    const full = await request(app).get(`/api/jobs/${job.id}/events`).expect(200);
    expect(full.text).toContain("id: 0\n");
    expect(full.text).toContain(`id: ${last}\n`);
    const resumed = await request(app).get(`/api/jobs/${job.id}/events`).set("Last-Event-ID", String(last - 1)).expect(200);
    expect(resumed.text).not.toContain("id: 0\n");
    expect(resumed.text.match(/^id: /gm)).toHaveLength(1);
    // A client that already has the final event must not be fed it again (that caused a reconnect loop).
    await request(app).get(`/api/jobs/${job.id}/events`).set("Last-Event-ID", String(last)).expect(204);
  });

  it("labels API responses with the web app's version", async () => {
    const { app } = await makeApp();
    const res = await request(app).get("/api/health").expect(200);
    expect(res.headers["x-troonooz-ui"]).toMatch(/^[0-9a-f]{12}$/);
    expect(res.body.ui_version).toBe(res.headers["x-troonooz-ui"]);
    const ui = join(dir, "ui");
    await mkdir(join(ui, "js"), { recursive: true });
    await writeFile(join(ui, "app.js"), "a");
    const before = uiVersion(ui);
    await writeFile(join(ui, "js", "x.js"), "b");
    expect(uiVersion(ui)).not.toBe(before);
  });

  it("records the check mode and where the time went", async () => {
    const { app, store } = await makeApp();
    const res = await request(app).post("/api/analyze").field("text", "Shark on the highway").field("mode", "quick").expect(202);
    await waitForJob(res.body.id);
    const rec = (await store.get(res.body.id))!;
    expect(rec.input.mode).toBe("quick");
    expect(rec.timing).toMatchObject({ prepare_ms: expect.any(Number), research_ms: expect.any(Number), writing_ms: expect.any(Number) });
    expect(rec.timing!.total_ms).toBeGreaterThanOrEqual(rec.timing!.research_ms + rec.timing!.writing_ms);
  });

  it("retries a quick check on the main model when the quick model declines it", async () => {
    const config = testConfig({ dataDir: dir, demo: true, findEarly: false });
    const store = new ReportStore(dir);
    await store.init();
    const demo = demoStreamer({ delayMs: 0 });
    const models: string[] = [];
    const streamer: Streamer = async (params, hooks) => {
      models.push(params.model);
      if (params.model === config.quickModel) {
        return { ...(await demo(params, {})), content: [], stop_reason: "refusal", stop_details: { type: "refusal", category: null, explanation: null } } as never;
      }
      return demo(params, hooks);
    };
    const app = createApp({ config, streamer, store, jobs, log: () => {} });
    const res = await request(app).post("/api/analyze").field("text", "Shark on the highway").field("mode", "quick").expect(202);
    const job = await waitForJob(res.body.id);
    expect(job.status).toBe("done");
    expect(models).toEqual(["claude-haiku-5-5", "claude-opus-5-5"]);
    expect((await store.get(res.body.id))!.input.mode).toBe("quick");
  });

  it("retries a quick check on the main model when the quick model's report can't be read", async () => {
    const config = testConfig({ dataDir: dir, demo: true, findEarly: false });
    const store = new ReportStore(dir);
    await store.init();
    const demo = demoStreamer({ delayMs: 0 });
    const models: string[] = [];
    const streamer: Streamer = async (params, hooks) => {
      models.push(params.model);
      if (params.model === config.quickModel) throw new ToolInputError("garbled", "Bad escaped character in JSON at position 9");
      return demo(params, hooks);
    };
    const app = createApp({ config, streamer, store, jobs, log: () => {} });
    const res = await request(app).post("/api/analyze").field("text", "Shark on the highway").field("mode", "quick").expect(202);
    const job = await waitForJob(res.body.id);
    expect(job.status).toBe("done");
    // Twice on the quick model (the second time with the API checking the report's JSON), then on the main model.
    expect(models).toEqual(["claude-haiku-5-5", "claude-haiku-5-5", "claude-opus-5-5"]);
  });

  it("runs a failed review again on Try again, from the screenshot it kept, and opens that try if tapped twice", async () => {
    const config = testConfig({ dataDir: dir, demo: true, findEarly: false });
    const store = new ReportStore(dir);
    await store.init();
    const demo = demoStreamer({ delayMs: 0 });
    let calls = 0;
    const streamer: Streamer = async (params, hooks) => {
      calls++;
      // The first try fails; the next one works.
      if (calls === 1) throw new AnalysisError("incomplete", "The model finished without submitting a report.");
      return demo(params, hooks);
    };
    const app = createApp({ config, streamer, store, jobs, log: () => {} });
    const res = await request(app).post("/api/analyze").attach("files", await solidPng(300, 200), "post.png").expect(202);
    const failed = await waitForJob(res.body.id);
    expect(failed.status).toBe("error");

    const again = await request(app).post(`/api/jobs/${failed.id}/rerun`).expect(202);
    expect(again.body.id).not.toBe(failed.id);
    const retried = await waitForJob(again.body.id);
    expect(retried.status).toBe("done");
    await request(app).get(`/api/reports/${retried.id}`).expect(200);
    await request(app).get(`/api/reports/${retried.id}/original`).expect(200);
    expect(calls).toBe(2);

    // Tapped again (or again after coming back): the same try, not another review.
    const twice = await request(app).post(`/api/jobs/${failed.id}/rerun`).expect(200);
    expect(twice.body.id).toBe(retried.id);
    expect(calls).toBe(2);
  });

  it("can't run a review again when its material never arrived", async () => {
    const { app } = await makeApp();
    const res = await request(app).post("/api/analyze").field("source", "web").expect(202);
    const job = await waitForJob(res.body.id);
    expect(job.status).toBe("error");
    await request(app).post(`/api/jobs/${job.id}/rerun`).expect(404);
  });

  it("sends report drafts live without adding them to the replay history", () => {
    const job = jobs.create();
    const seen: Array<[string, boolean | undefined]> = [];
    job.on("event", (e, transient) => seen.push([e.event?.type ?? e.type, transient]));
    job.progress({ type: "writing" });
    job.progress({ type: "draft", draft: { rating: "mixed", trust_score: 55, confidence: null, headline: "", summary: "", explanation: "", settled: false } });
    expect(job.events.map((e) => (e.type === "progress" ? e.event.type : e.type))).toEqual(["writing"]);
    expect(job.latestDraft).not.toBeNull();
    expect(seen).toEqual([["writing", undefined], ["draft", true]]);
  });

  describe("iPhone app support", () => {
    it("lists reports without inline images when asked, and serves each preview image separately", async () => {
      const { app } = await makeApp();
      const res = await request(app).post("/api/analyze").attach("files", await solidPng(300, 500), "post.png").expect(202);
      await waitForJob(res.body.id);
      const full = await request(app).get("/api/reports").expect(200);
      expect(full.body.reports[0].thumbnail).toMatch(/^data:image\/jpeg;base64,/);
      const small = await request(app).get("/api/reports?thumbs=url").expect(200);
      expect(small.body.reports[0]).toMatchObject({ id: res.body.id, thumbnail: null, thumbnail_url: `/api/reports/${res.body.id}/thumbnail` });
      expect(JSON.stringify(small.body).length).toBeLessThan(JSON.stringify(full.body).length);
      const img = await request(app).get(small.body.reports[0].thumbnail_url).expect(200);
      expect(img.headers["content-type"]).toBe("image/jpeg");
      expect(img.headers["cache-control"]).toContain("immutable");
      expect((await sharp(img.body).metadata()).format).toBe("jpeg");
      await request(app).get("/api/reports/nope/thumbnail").expect(404);
    });

    it("gives each review an upright portrait, and HQ a Trending feed", async () => {
      const { app, store } = await makeApp();
      const res = await request(app).post("/api/analyze").attach("files", await solidPng(390, 844), "post.png").expect(202);
      await waitForJob(res.body.id);
      const listed = (await request(app).get("/api/reports?thumbs=url").expect(200)).body.reports[0];
      expect(listed.portrait_url).toBe(`/api/reports/${res.body.id}/portrait?v=1`);
      const rec = (await request(app).get(`/api/reports/${res.body.id}`).expect(200)).body;
      expect(rec.portrait_url).toBe(listed.portrait_url);
      expect(rec.portrait).toMatchObject({ source: "screenshot", v: 1 });
      const img = await request(app).get(listed.portrait_url).expect(200);
      const meta = await sharp(img.body).metadata();
      expect([meta.format, meta.width, meta.height]).toEqual(["jpeg", 480, 640]);
      // Finished: the review in progress's own portrait is gone, and so is the kept one once the review is deleted.
      await request(app).get(`/api/jobs/${res.body.id}/portrait`).expect(404);
      await request(app).delete(`/api/reports/${res.body.id}`).expect(204);
      expect(await store.portrait(res.body.id)).toBeNull();
      // The feed answers at once, and has its stories a moment later.
      const first = (await request(app).get("/api/feed").expect(200)).body;
      expect(first).toMatchObject({ stories: [], finding: true });
      await new Promise((resolve) => setTimeout(resolve, 50));
      const feed = (await request(app).get("/api/feed").expect(200)).body;
      expect(feed.finding).toBe(false);
      expect(feed.stories.length).toBeGreaterThan(3);
      expect(feed.stories.length).toBe(10);
      // Scrolling past the bottom adds more to the end.
      expect((await request(app).post("/api/feed/more").expect(200)).body).toMatchObject({ adding: true });
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect((await request(app).get("/api/feed").expect(200)).body.stories.length).toBe(15);
      // Opening a story: looked up the first time, then kept; a page that isn't on the feed is refused.
      const page = encodeURIComponent(feed.stories[1].url);
      expect((await request(app).get(`/api/feed/story?url=${page}`).expect(200)).body).toMatchObject({ brief: null, finding: true });
      await new Promise((resolve) => setTimeout(resolve, 50));
      const opened = (await request(app).get(`/api/feed/story?url=${page}`).expect(200)).body;
      expect(opened.finding).toBe(false);
      expect(opened.brief.bullets.length).toBeGreaterThanOrEqual(2);
      expect(opened.brief.headlines[0]).toMatchObject({ source: expect.any(String), url: expect.stringMatching(/^https:/) });
      await request(app).get(`/api/feed/story?url=${encodeURIComponent("https://elsewhere.example/x")}`).expect(404);
    });

    it("gives Troolies, the game, this week's stories", async () => {
      const { app } = await makeApp();
      // Asked once to find them, and again a moment later, when the samples are there.
      await request(app).get("/api/troolies").expect(200);
      await new Promise((resolve) => setTimeout(resolve, 50));
      const found = (await request(app).get("/api/troolies").expect(200)).body;
      expect(found).toMatchObject({ finding: false, found_at: expect.any(String) });
      expect(found.stories.claims.length).toBeGreaterThan(0);
      expect(found.stories.trios[0].says).toHaveLength(3);
    });

    it("gives Troolies the photo on a story's page, and none in demo mode", async () => {
      const { app, store } = await makeApp();
      const page = `/api/troolies/picture?url=${encodeURIComponent("https://www.example.com/raccoon")}`;
      expect((await request(app).get(page).expect(200)).body).toEqual({ image: null });
      const real = createApp({ config: testConfig({ dataDir: dir, demo: false, findEarly: false }), streamer: null, store, jobs, knowledge: null, log: () => {}, pictures: { pageImage: async () => "https://cdn.example.com/raccoon.jpg", fetchPicture: async () => null } });
      expect((await request(real).get(page).expect(200)).body).toEqual({ image: "https://cdn.example.com/raccoon.jpg" });
      expect((await request(real).get("/api/troolies/picture").expect(200)).body).toEqual({ image: null });
    });

    it("keeps the original screenshot of each audit and serves it full size", async () => {
      const { app, store } = await makeApp();
      const png = await solidPng(390, 844);
      const res = await request(app).post("/api/analyze").attach("files", png, "post.png").expect(202);
      await waitForJob(res.body.id);
      const img = await request(app).get(`/api/reports/${res.body.id}/original`).expect(200);
      expect(img.headers["content-type"]).toBe("image/png");
      expect(img.headers["cache-control"]).toContain("immutable");
      expect(Buffer.compare(img.body as Buffer, png)).toBe(0);
      // Reviews from links or text have no original; deleting a review deletes its original.
      await request(app).get("/api/reports/nope-nope-nope/original").expect(404);
      await request(app).delete(`/api/reports/${res.body.id}`).expect(204);
      expect(await store.original(res.body.id)).toBeNull();
    });

    it("protects preview images with the API token, which images can pass as ?token=", async () => {
      const { app } = await makeApp({ apiToken: "s3cret" });
      await request(app).get("/api/reports/abc/thumbnail").expect(401);
      await request(app).get("/api/reports/abc/thumbnail?token=s3cret").expect(404);
    });

    it("records checks the app uploads as coming from the app", async () => {
      const { app, store } = await makeApp();
      const res = await request(app).post("/api/analyze").attach("files", await solidPng(200, 300), "photo.png").field("source", "app").field("mode", "quick").expect(202);
      expect(res.body.app_url).toMatch(/^troonooz:\/\/report\/[\w-]+\?server=http%3A%2F%2F127\.0\.0\.1%3A\d+$/);
      await waitForJob(res.body.id);
      expect((await store.get(res.body.id))!.input).toMatchObject({ source: "app", mode: "quick" });
    });

    it("tells the banner the verdict as soon as its headline is written, while the rest is still being written", async () => {
      const { app } = await makeApp();
      const job = jobs.create();
      job.progress({ type: "writing" });
      const base = { rating: "untrustworthy", trust_score: 12, confidence: "high", headline: "Copycat store selling fake bags", summary: "", explanation: "", tag: "Likely scam store" };
      job.progress({ type: "draft", draft: { ...base, settled: false } });
      const early = await request(app).get("/api/jobs").expect(200);
      expect(early.body.jobs[0].verdict).toBeUndefined();
      job.progress({ type: "draft", draft: { ...base, settled: true } });
      const settled = await request(app).get("/api/jobs").expect(200);
      expect(settled.body.jobs[0]).toMatchObject({ status: "running", verdict: { rating: "untrustworthy", trust_score: 12, headline: "Copycat store selling fake bags", tag: "Likely scam store" } });
      job.fail("internal", "boom");
    });

    it("cancels a review in progress: it ends at once as cancelled, its work stops, and it stays cancelled", async () => {
      const { app } = await makeApp();
      const job = jobs.create();
      job.progress({ type: "writing" });
      const stopper = new AbortController();
      job.stopWith(stopper);
      expect((await request(app).post(`/api/jobs/${job.id}/cancel`).expect(200)).body).toMatchObject({ id: job.id, status: "error" });
      expect(stopper.signal.aborted).toBe(true);
      const list = await request(app).get("/api/jobs").expect(200);
      expect(list.body.jobs[0]).toMatchObject({ id: job.id, status: "error", error_code: "cancelled" });
      // Its work finishing as it stops changes nothing.
      job.done();
      job.fail("internal", "boom");
      expect(job.status).toBe("error");
      expect(job.events.filter((e) => e.type === "error")).toHaveLength(1);
      await request(app).post(`/api/jobs/${job.id}/cancel`).expect(409);
      await request(app).post("/api/jobs/nope-nope-nope/cancel").expect(404);
      // A review cancelled before its work starts is stopped as soon as the work is given its stopper.
      const early = jobs.create();
      early.cancel();
      const later = new AbortController();
      early.stopWith(later);
      expect(later.signal.aborted).toBe(true);
    });

    it("tells HQ what a review in progress is about as soon as its report names it", async () => {
      const { app } = await makeApp();
      const job = jobs.create();
      job.progress({ type: "writing" });
      const base = { rating: null, trust_score: null, confidence: null, headline: "", summary: "", explanation: "", settled: false };
      job.progress({ type: "draft", draft: base });
      const unnamed = await request(app).get("/api/jobs").expect(200);
      expect(unnamed.body.jobs[0].subject).toBeUndefined();
      job.progress({ type: "draft", draft: { ...base, subject: "90%-off designer handbags" } });
      const named = await request(app).get("/api/jobs").expect(200);
      expect(named.body.jobs[0]).toMatchObject({ status: "running", subject: "90%-off designer handbags" });
      expect(named.body.jobs[0].verdict).toBeUndefined();
      expect(named.body.jobs[0].findings).toBeUndefined();
      job.fail("internal", "boom");
    });

    it("tells HQ a review in progress's key findings as they're written", async () => {
      const { app } = await makeApp();
      const job = jobs.create();
      job.progress({ type: "writing" });
      const base = { rating: "untrustworthy", trust_score: 12, confidence: "high", headline: "Copycat store", summary: "", explanation: "", settled: true };
      const issue = (label: string, text: string) => ({ label, text, signal: "", source_url: "" });
      job.progress({
        type: "draft",
        draft: { ...base, key_issues: [issue("Domain & owner", "Registered  three weeks ago;\nowner hidden"), issue(" Reviews ", "None anywhere"), issue("Prices", "  ")] },
      });
      const list = await request(app).get("/api/jobs").expect(200);
      // Each its label and what was found, on one line; one whose text hasn't started yet is left out.
      expect(list.body.jobs[0].findings).toEqual([
        { label: "Domain & owner", text: "Registered three weeks ago; owner hidden" },
        { label: "Reviews", text: "None anywhere" },
      ]);
      expect(list.body.jobs[0].verdict).toMatchObject({ headline: "Copycat store" });
      job.fail("internal", "boom");
    });

    it("answers Ask AI questions about a finished review (a sample answer in demo mode)", async () => {
      const { app } = await makeApp();
      const res = await request(app).post("/api/analyze").field("text", "Shark on the highway").expect(202);
      await waitForJob(res.body.id);
      const answer = await request(app)
        .post(`/api/reports/${res.body.id}/ask`)
        .send({ question: "Where are the original photos from?", history: [{ role: "user", text: "Is it real?" }, { role: "assistant", text: "No." }] })
        .expect(200);
      expect(answer.body.answer).toMatch(/demo mode/);
      expect(answer.body.answer).toContain("Where are the original photos from?");
      expect(Array.isArray(answer.body.links)).toBe(true);
      await request(app).post(`/api/reports/${res.body.id}/ask`).send({ question: "  " }).expect(400);
      await request(app).post("/api/reports/nope-nope-nope/ask").send({ question: "Hi?" }).expect(404);
    });

    it("refocuses a finished review: reviews the kept screenshot again about what the reader chose, as a new review", async () => {
      const { app, store } = await makeApp();
      const first = await request(app).post("/api/analyze").attach("files", await solidPng(200, 300), "photo.png").field("source", "app").field("mode", "quick").expect(202);
      await waitForJob(first.body.id);
      const res = await request(app).post(`/api/reports/${first.body.id}/refocus`).send({ focus: '  The "handbag" itself ' }).expect(202);
      expect(res.body.id).not.toBe(first.body.id);
      await waitForJob(res.body.id);
      const again = (await store.get(res.body.id))!;
      expect(again.input).toMatchObject({ source: "app", mode: "quick", refocus: { focus: "The 'handbag' itself", from: first.body.id } });
      await request(app).post(`/api/reports/${first.body.id}/refocus`).send({ focus: " " }).expect(400);
      await request(app).post("/api/reports/nope-nope-nope/refocus").send({ focus: "The ad" }).expect(404);
    });

    it("can't refocus a review when nothing it was made from was kept", async () => {
      const { app, store } = await makeApp();
      const first = await request(app).post("/api/analyze").field("text", "Shark on the highway").expect(202);
      await waitForJob(first.body.id);
      const rec = (await store.get(first.body.id))!;
      await store.save({ ...rec, input: { ...rec.input, text_excerpt: "", urls: [] } });
      const res = await request(app).post(`/api/reports/${first.body.id}/refocus`).send({ focus: "The account" }).expect(409);
      expect(res.body.message).toMatch(/Double-tap it again, or share it to troonooz/);
    });

    it("finds Similar Products and Trending Posts five at a time, five ahead for Show More, and keeps them with the review", async () => {
      const { app } = await makeApp({ findEarly: true });
      const shop = await request(app).post("/api/analyze").field("text", "Designer bag store, 90% off, buy now").expect(202);
      await waitForJob(shop.body.id);
      const id = shop.body.id as string;
      const until = async (check: () => Promise<boolean>) => {
        for (let i = 0; i < 100 && !(await check()); i++) await new Promise((r) => setTimeout(r, 10));
        expect(await check()).toBe(true);
      };
      const ready = async () => (await request(app).get(`/api/reports/${id}`)).body.products?.ready;
      // The review starts finding its first five itself; opening it (or the list) has the next five found ahead.
      const view = await request(app).get(`/api/reports/${id}/products?start=view`);
      expect([200, 202]).toContain(view.status);
      // The other kind isn't started.
      const early = await request(app).get(`/api/reports/${id}/trending?start=view`).expect(202);
      expect(early.body.status).toBe("waiting");
      const products = await request(app).get(`/api/reports/${id}/products`).expect(200);
      expect(products.body.status).toBe("done");
      expect(products.body.products.original.ai_value).toBeGreaterThanOrEqual(1);
      expect(products.body.products.products).toHaveLength(5);
      expect(products.body.products.products[0].type).toBeTruthy();
      await until(async () => (await ready()) === 5);
      // Show More shows the five found ahead, and the five after them start being found.
      const more = await request(app).post(`/api/reports/${id}/products/more`).expect(200);
      expect(more.body.products.products).toHaveLength(10);
      expect(more.body.products).toMatchObject({ shown: 10, more: true });
      await until(async () => (await ready()) === 5);
      // Kept with the review.
      const rec = await request(app).get(`/api/reports/${id}`).expect(200);
      expect(rec.body.products.products).toHaveLength(10);
      expect(rec.body.products.products[9].ai_value).toBeGreaterThanOrEqual(1);

      const story = await request(app).post("/api/analyze").field("text", "Shark on the highway").expect(202);
      await waitForJob(story.body.id);
      const sid = story.body.id as string;
      // The review finds its first posts itself when it's done, but nothing ahead until Trending Posts is tapped.
      const posted = async () => (await request(app).get(`/api/reports/${sid}`)).body.trending;
      await until(async () => (await posted())?.shown === 4);
      expect((await posted()).ready).toBe(0);
      // Opening the review, and the app loading them in the background, don't find more ahead either.
      expect((await request(app).get(`/api/reports/${sid}/trending?start=view`).expect(200)).body.status).toBe("done");
      const preloaded = await request(app).get(`/api/reports/${sid}/trending?start=preload`).expect(200);
      expect(preloaded.body.trending).toMatchObject({ shown: 4, ready: 0 });
      await new Promise((r) => setTimeout(r, 30));
      expect((await posted()).ready).toBe(0);
      // Tapping it has the next five found ahead, and Show More shows them.
      const trending = await request(app).get(`/api/reports/${sid}/trending`).expect(200);
      expect(trending.body.trending.posts).toHaveLength(4);
      expect(trending.body.trending).toMatchObject({ shown: 4, more: true });
      await until(async () => (await posted())?.ready === 5);
      const morePosts = await request(app).post(`/api/reports/${sid}/trending/more`).expect(200);
      expect(morePosts.body.trending.posts).toHaveLength(9);
      expect(morePosts.body.trending).toMatchObject({ shown: 9, more: true });
      await until(async () => (await posted())?.ready === 5);
      await request(app).get("/api/reports/nope-nope-nope/products").expect(404);
      await request(app).post("/api/reports/nope-nope-nope/trending/more").expect(404);
    });

    it("looks up Trending Posts found under older rules again, and says what kind each review is", async () => {
      const { app, store } = await makeApp();
      const res = await request(app).post("/api/analyze").field("text", "Shark on the highway").expect(202);
      await waitForJob(res.body.id);
      const id = res.body.id as string;
      // Six from one outlet, found before December 2026's rules.
      const old = Array.from({ length: 6 }, (_, i) => ({ title: `Old ${i}`, source: "AP News", what: "", url: `https://apnews.com/${i}`, site: "apnews.com", kind: "news" as const, posted: null, engagement: null }));
      await store.save({ ...(await store.get(id))!, trending: { posts: old, shown: 6, found_at: "", searches: [], model: "older" } });
      expect((await request(app).get(`/api/reports/${id}`).expect(200)).body.trending).toBeNull();
      const fresh = await request(app).get(`/api/reports/${id}/trending`).expect(200);
      expect(fresh.body.trending.posts.map((p: { title: string }) => p.title)).not.toContain("Old 0");
      expect(fresh.body.trending).toMatchObject({ shown: 4, version: TRENDING_VERSION });
      // None of them is about this same story.
      expect(fresh.body.trending.posts.every((p: { about?: string }) => p.about === "related")).toBe(true);
      expect((await request(app).get(`/api/reports/${id}`).expect(200)).body.trending.shown).toBe(4);
      const list = await request(app).get("/api/reports").expect(200);
      expect(list.body.reports.find((r: { id: string }) => r.id === id).kind).toBe("posts");
    });

    it("asks Claude with the review's report, the conversation so far, and the new question", async () => {
      const { app, store } = await makeApp();
      const res = await request(app).post("/api/analyze").attach("files", await solidPng(300, 500), "post.png").field("text", "Shark on the highway").expect(202);
      await waitForJob(res.body.id);
      // The same review as if Claude had made it, on a server with Claude.
      await store.save({ ...(await store.get(res.body.id))!, demo: false });
      const calls: unknown[] = [];
      const claude: Streamer = async (params) => {
        calls.push(params);
        return {
          content: [{ type: "text", text: "The two **originals** are from 2011.", citations: [{ type: "web_search_result_location", url: "https://example.org/a", title: "Example", cited_text: "", encrypted_index: "" }] }],
          stop_reason: "end_turn",
        } as never;
      };
      const live = createApp({ config: testConfig({ dataDir: dir, findEarly: false }), streamer: claude, store, jobs, log: () => {} });
      const answer = await request(live)
        .post(`/api/reports/${res.body.id}/ask`)
        .send({ question: "Where are they from?", history: [{ role: "user", text: "Is it real?" }, { role: "assistant", text: "No." }] })
        .expect(200);
      expect(answer.body).toEqual({ answer: "The two originals are from 2011.", links: [{ title: "Example", url: "https://example.org/a" }] });
      const p = calls[0] as { model: string; messages: { role: string; content: unknown }[]; output_config: { effort: string } };
      expect(p.model).toBe("claude-opus-5-5");
      expect(p.output_config.effort).toBe("low");
      expect(p.messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
      const first = p.messages[0]!.content as { type: string; text?: string; cache_control?: unknown }[];
      expect(first.map((b) => b.type)).toEqual(["image", "text", "text"]);
      expect(first[1]!.text).toContain("<review>");
      expect(first[1]!.cache_control).toEqual({ type: "ephemeral" });
      expect(first[2]!.text).toBe("Is it real?");
      expect(p.messages[2]!.content).toBe("Where are they from?");
    });

    it("includes the newest verdict draft in the job state while it runs, for clients that poll", async () => {
      const { app } = await makeApp();
      const job = jobs.create();
      job.progress({ type: "writing" });
      const draft = { rating: "mixed", trust_score: 55, confidence: "medium", headline: "Partly true", summary: "", explanation: "", settled: false };
      job.progress({ type: "draft", draft });
      const running = await request(app).get(`/api/jobs/${job.id}`).expect(200);
      expect(running.body).toMatchObject({ status: "running", draft });
      expect(running.body.events).toHaveLength(1);
      job.fail("internal", "boom");
      const failed = await request(app).get(`/api/jobs/${job.id}`).expect(200);
      expect(failed.body).toMatchObject({ status: "error", draft: null });
    });
  });

  describe("iPhone scan endpoint", () => {
    it("takes a raw screenshot body, defaults to a quick check, and returns a link to open", async () => {
      const { app, store } = await makeApp();
      const res = await request(app)
        .post("/api/scan")
        .set("Host", "my-pc.tail1234.ts.net")
        .set("Content-Type", "image/png")
        .send(await solidPng(390, 844))
        .expect(202);
      expect(res.body.open_url).toBe(`https://my-pc.tail1234.ts.net/#/report/${res.body.id}`);
      expect(res.body.app_url).toBe(`troonooz://report/${res.body.id}?server=https%3A%2F%2Fmy-pc.tail1234.ts.net`);
      const job = await waitForJob(res.body.id);
      expect(job.status).toBe("done");
      const rec = (await store.get(res.body.id))!;
      expect(rec.input).toMatchObject({ source: "shortcut", mode: "quick" });
      expect(rec.input.thumbnails).toHaveLength(1);
      expect(rec.report.background.simple).toContain("shark");
    });

    it("honors forwarded headers, an explicit public URL, and query options", async () => {
      const { app } = await makeApp();
      const fwd = await request(app)
        .post("/api/scan?mode=thorough&focus=news")
        .set("X-Forwarded-Proto", "https")
        .set("X-Forwarded-Host", "troonooz.example.net")
        .set("Content-Type", "image/png")
        .send(await solidPng(100, 100))
        .expect(202);
      expect(fwd.body.open_url).toMatch(/^https:\/\/troonooz\.example\.net\/#\/report\//);
      const job = await waitForJob(fwd.body.id);
      expect(job.status).toBe("done");

      jobs.close();
      jobs = new JobStore();
      const { app: pinned } = await makeApp({ publicUrl: "https://pinned.example/" });
      const res = await request(pinned).post("/api/scan").set("Content-Type", "image/png").send(await solidPng(100, 100)).expect(202);
      expect(res.body.open_url).toBe(`https://pinned.example/#/report/${res.body.id}`);
      await waitForJob(res.body.id);
      const health = await request(pinned).get("/api/health").expect(200);
      expect(health.body.base_url).toBe("https://pinned.example");
    });

    it("accepts a shared link or text, and explains an empty body", async () => {
      const { app, store } = await makeApp();
      const link = await request(app).post("/api/scan").set("Content-Type", "text/plain").send("https://news.example/story?utm_source=x").expect(202);
      await waitForJob(link.body.id);
      expect((await store.get(link.body.id))!.input.urls).toEqual(["https://news.example/story?utm_source=x"]);
      const empty = await request(app).post("/api/scan").set("Content-Type", "image/png").send(Buffer.alloc(0)).expect(400);
      expect(empty.body.message).toContain("Request Body to File");
    });

    it("also accepts the multipart form, as a quick shortcut check by default", async () => {
      const { app, store } = await makeApp();
      const res = await request(app).post("/api/scan").attach("files", await solidPng(200, 200), "s.png").expect(202);
      await waitForJob(res.body.id);
      expect((await store.get(res.body.id))!.input).toMatchObject({ source: "shortcut", mode: "quick" });
    });

    it("requires the API token when one is set", async () => {
      const { app } = await makeApp({ apiToken: "s3cret" });
      await request(app).post("/api/scan").set("Content-Type", "image/png").send(await solidPng(50, 50)).expect(401);
    });
  });

  it("stops a review with nothing to verify as irrelevant, and keeps nothing", async () => {
    const { app, store } = await makeApp();
    const res = await request(app).post("/api/analyze").field("text", "Just a chat with nothing to verify in it, really nothing").expect(202);
    const job = await waitForJob(res.body.id);
    expect(job.status).toBe("error");
    expect(job.events.at(-1)).toMatchObject({ type: "error", code: "irrelevant", message: "Review irrelevant" });
    expect(await store.get(res.body.id)).toBeNull();
    const list = await request(app).get("/api/jobs").expect(200);
    expect(list.body.jobs.find((j: { id: string }) => j.id === res.body.id)).toMatchObject({ status: "error", error_code: "irrelevant" });
  });

  it("reports input problems through the job", async () => {
    const { app } = await makeApp();
    const res = await request(app).post("/api/analyze").field("source", "web").expect(202);
    const job = await waitForJob(res.body.id);
    expect(job.status).toBe("error");
    expect(job.events.at(-1)).toMatchObject({ type: "error", code: "input" });
  });

  it("explains a missing Claude configuration", async () => {
    const { app } = await makeApp({ demo: false }, false);
    const health = await request(app).get("/api/health").expect(200);
    expect(health.body.claude_configured).toBe(false);
    const res = await request(app).post("/api/analyze").field("text", "hello").expect(202);
    const job = await waitForJob(res.body.id);
    expect(job.events.at(-1)).toMatchObject({ type: "error", message: expect.stringContaining("ANTHROPIC_API_KEY") });
  });

  it("rejects malformed page JSON", async () => {
    const { app } = await makeApp();
    await request(app).post("/api/analyze").field("page", "{not json").expect(400);
  });

  it("requires the API token when configured, including via ?token for SSE", async () => {
    const { app } = await makeApp({ apiToken: "s3cret" });
    await request(app).get("/api/health").expect(200);
    await request(app).get("/api/reports").expect(401);
    await request(app).get("/api/reports").set("Authorization", "Bearer wrong").expect(401);
    await request(app).get("/api/reports").set("Authorization", "Bearer s3cret").expect(200);
    const res = await request(app).post("/api/analyze").set("Authorization", "Bearer s3cret").field("text", "x").expect(202);
    await waitForJob(res.body.id);
    await request(app).get(`/api/jobs/${res.body.id}/events?token=s3cret`).expect(200);
  });

  it("limits concurrent analyses", async () => {
    const { app } = await makeApp({ maxConcurrent: 0 });
    const res = await request(app).post("/api/analyze").field("text", "x").expect(429);
    expect(res.body.error).toBe("busy");
  });

  it("turns new reviews away while restarting, and drains running ones", async () => {
    const { app } = await makeApp();
    const running = jobs.create();
    const drained = jobs.drain(2000, 10);
    const res = await request(app).post("/api/analyze").field("text", "x").expect(503);
    expect(res.body.error).toBe("restarting");
    expect(res.headers["retry-after"]).toBe("30");
    await request(app).post("/api/scan").set("Content-Type", "image/png").send(await solidPng(10, 10)).expect(503);
    running.done();
    expect(await drained).toBe(0);
  });

  it("stops waiting for running reviews after the shutdown timeout", async () => {
    jobs.create();
    expect(await jobs.drain(30, 5)).toBe(1);
  });

  it("allows browser-extension origins only", async () => {
    const { app } = await makeApp();
    const ext = await request(app).options("/api/analyze").set("Origin", "chrome-extension://abcdef").expect(204);
    expect(ext.headers["access-control-allow-origin"]).toBe("chrome-extension://abcdef");
    const web = await request(app).get("/api/health").set("Origin", "https://evil.example").expect(200);
    expect(web.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("rejects path-traversal style report IDs and serves the web app", async () => {
    const { app } = await makeApp();
    await request(app).get("/api/reports/..%2F..%2Fetc%2Fpasswd").expect(404);
    const home = await request(app).get("/").expect(200);
    expect(home.text).toContain("troonooz");
    expect(home.headers["content-security-policy"]).toContain("script-src 'self'");
  });

  describe("knowledge base", () => {
    async function check(app: Parameters<typeof request>[0], image: Buffer, extra: Record<string, string> = {}) {
      let r = request(app).post("/api/analyze").attach("files", image, "photo.jpg").field("source", "web");
      for (const [k, v] of Object.entries(extra)) r = r.field(k, v);
      const res = await r.expect(202);
      return waitForJob(res.body.id);
    }

    it("reuses an earlier report for the same image, and can run a fresh check on request", async () => {
      const { app } = await makeApp({}, true, true);
      const img = await photo(7);
      const first = await check(app, img);
      expect(first.status).toBe("done");

      const reshared = await sharp(img).resize(500).jpeg({ quality: 65 }).toBuffer();
      const second = await check(app, reshared);
      expect(second.status).toBe("matched");
      expect(second.events.at(-1)).toMatchObject({ type: "match", match: { id: first.id, matched_on: ["image"], trust_score: 8 } });
      const sse = await request(app).get(`/api/jobs/${second.id}/events`).expect(200);
      expect(sse.text).toContain("event: match");

      const rerun = await request(app).post(`/api/jobs/${second.id}/rerun`).expect(202);
      const fresh = await waitForJob(rerun.body.id);
      expect(fresh.status).toBe("done");
      await request(app).get(`/api/reports/${fresh.id}`).expect(200);
      await request(app).post(`/api/jobs/${first.id}/rerun`).expect(404); // only matched and failed jobs can be re-run

      const forced = await check(app, img, { reuse: "false" });
      expect(forced.status).toBe("done");

      const health = await request(app).get("/api/health").expect(200);
      expect(health.body.knowledge).toMatchObject({ enabled: true, reports: 3 });
    });

    it("stops reusing a report once someone disputes it", async () => {
      const { app, store } = await makeApp({}, true, true);
      const img = await photo(8);
      const first = await check(app, img);
      await request(app).post(`/api/reports/${first.id}/dispute`).send({ note: "The photo is real" }).expect(204);
      expect((await store.get(first.id))!.disputed).toMatchObject({ note: "The photo is real" });
      expect((await check(app, img)).status).toBe("done");
      await request(app).post("/api/reports/nope12345/dispute").send({}).expect(404);
    });

    it("forgets deleted reports", async () => {
      const { app } = await makeApp({}, true, true);
      const img = await photo(9);
      const first = await check(app, img);
      await request(app).delete(`/api/reports/${first.id}`).expect(204);
      expect((await check(app, img)).status).toBe("done");
    });

    it("never matches featureless images", async () => {
      const { app } = await makeApp({}, true, true);
      const blank = await solidPng(400, 300);
      await check(app, blank);
      expect((await check(app, blank)).status).toBe("done");
    });
  });

  describe("stories", () => {
    type Verdict = "high" | "medium" | "fail";
    async function storyApp(verdict: Verdict) {
      const config = testConfig({ dataDir: dir, demo: true, findEarly: false });
      const store = new ReportStore(dir);
      await store.init();
      kb = new KnowledgeBase(dir);
      const prompts: string[] = [];
      const demo = demoStreamer({ delayMs: 0 });
      const streamer: Streamer = async (params, hooks) => {
        prompts.push(JSON.stringify(params.messages[0]!.content));
        return demo(params, hooks);
      };
      let triageCalls = 0;
      const triage: TriageRunner = async (_ev, find) => {
        triageCalls++;
        if (verdict === "fail") throw new Error("overloaded");
        const signature = { description: "shark photo on a flooded highway", claims: [], entities: [], search_terms: "shark flooded highway" };
        const candidates = find("shark flooded highway hoax storm");
        const top = candidates[0];
        return {
          signature,
          candidates,
          verdict: top ? { storyId: top.id, confidence: verdict, reason: "Same doctored shark photo." } : null,
          model: "test",
          usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0 },
        };
      };
      const app = createApp({ config, streamer, store, jobs, knowledge: kb, triage, log: () => {} });
      return { app, store, prompts, triageCalls: () => triageCalls };
    }

    async function submit(app: Parameters<typeof request>[0], image: Buffer, focus: string[] = []) {
      const res = await request(app).post("/api/analyze").attach("files", image, "post.jpg").field("focus", JSON.stringify(focus)).expect(202);
      return waitForJob(res.body.id);
    }

    it("recognizes the same story in a different screenshot and links a fresh check to it", async () => {
      const { app, store, triageCalls } = await storyApp("high");
      const first = await submit(app, await photo(11));
      expect(first.status).toBe("done");
      expect(triageCalls()).toBe(0); // nothing to compare against yet

      const second = await submit(app, await photo(12));
      expect(triageCalls()).toBe(1);
      expect(second.status).toBe("matched");
      const match = (second.events.at(-1) as { match: { id: string; matched_on: string[]; story: { id: string; checks: number; reason: string } } }).match;
      expect(match).toMatchObject({ id: first.id, matched_on: ["story"], story: { id: kb!.storyIdOf(first.id), checks: 1, reason: "Same doctored shark photo." } });

      const rerun = await request(app).post(`/api/jobs/${second.id}/rerun`).expect(202);
      const fresh = await waitForJob(rerun.body.id);
      expect(fresh.status).toBe("done");
      expect((await store.get(fresh.id))!.linked_to).toBe(first.id);
      const report = await request(app).get(`/api/reports/${fresh.id}`).expect(200);
      expect(report.body.story).toMatchObject({ id: kb!.storyIdOf(first.id), checks: 2 });
      expect(report.body.story.members.map((m: { id: string }) => m.id).sort()).toEqual([first.id, fresh.id].sort());
    });

    it("tells a later review what the claim database has confirmed: an alert at once, and the claim in Claude's evidence", async () => {
      const config = testConfig({ dataDir: dir, demo: true, findEarly: false });
      const store = new ReportStore(dir);
      await store.init();
      kb = new KnowledgeBase(dir);
      const prompts: string[] = [];
      const demo = demoStreamer({ delayMs: 0 });
      const streamer: Streamer = async (params, hooks) => {
        prompts.push(JSON.stringify(params.messages[0]!.content));
        return demo(params, hooks);
      };
      // The story check describes the new screenshot: the same claim in other words, and no story it's sure of.
      const triage: TriageRunner = async (_ev, _find, onSignature) => {
        const signature = { description: "A post says a shark is on a highway.", claims: ["Shark swimming on flooded I-95 during the hurricane this week"], entities: [], search_terms: "shark I-95" };
        onSignature?.(signature);
        return { signature, candidates: [], verdict: null, model: "test", usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0 } };
      };
      const app = createApp({ config, streamer, store, jobs, knowledge: kb, triage, log: () => {} });
      const first = await submit(app, await photo(21));
      expect(first.alerts.some((a) => a.known_since)).toBe(false);

      const listed = await request(app).get("/api/claims?q=shark").expect(200);
      expect(listed.body.claims).toHaveLength(1);
      expect(listed.body.claims[0]).toMatchObject({ confirmed: "false", reviews: 1, report_ids: [first.id] });

      const second = await submit(app, await photo(22));
      expect(second.status).toBe("done");
      expect(second.alerts[0]).toMatchObject({ kind: "claim", tone: "bad", label: "False claim", source_url: "https://example.org/fact-check/shark-highway-photo" });
      expect(second.alerts[0]!.known_since).toBe((await store.get(first.id))!.created_at);
      // The app is told while the review runs (GET /api/jobs); the same claim, found again as the report is written, isn't repeated.
      const running = jobs.create();
      running.alert(second.alerts);
      running.progress({ type: "draft", draft: { rating: null, trust_score: null, confidence: null, headline: "Recycled hoax", summary: "", explanation: "", settled: false } });
      running.alert([{ kind: "claim", tone: "bad", label: "False claim", text: "A shark was swimming on the flooded I-95 during this week's hurricane." }]);
      const list = await request(app).get("/api/jobs").expect(200);
      expect(list.body.jobs.find((j: { id: string }) => j.id === running.id).alerts).toEqual(second.alerts);
      // The finished review keeps them, to list near its top: what was known first (with since when), then what its report found.
      const kept = (await request(app).get(`/api/reports/${second.id}`).expect(200)).body.alerts;
      expect(kept.map((a: { label: string; known_since?: string }) => [a.label, Boolean(a.known_since)])).toEqual([
        ["False claim", true],
        ["Manipulated picture", false],
      ]);
      expect((await store.get(first.id))!.alerts!.map((a) => a.label)).toEqual(["False claim", "Manipulated picture"]);
      running.fail("internal", "boom");
      expect(prompts.at(-1)).toContain("Claim database");
      expect(prompts.at(-1)).toContain("CONFIRMED FALSE");
      expect((await request(app).get("/api/health").expect(200)).body.knowledge).toMatchObject({ claims: 2, settled_claims: 2 });
    });

    it("passes likely-but-uncertain stories to the full check as context", async () => {
      const { app, prompts } = await storyApp("medium");
      await submit(app, await photo(13));
      const second = await submit(app, await photo(14));
      expect(second.status).toBe("done");
      expect(prompts.at(-1)).toContain("STORY: Recycled hoax");
    });

    it("keeps going with a full check when triage fails", async () => {
      const { app, triageCalls } = await storyApp("fail");
      await submit(app, await photo(15));
      const second = await submit(app, await photo(16));
      expect(triageCalls()).toBe(1);
      expect(second.status).toBe("done");
    });

    /**
     * The story check runs alongside the review. `during` is the second review's model: it decides when
     * the story check may answer (`release`) and waits for it with `settled`.
     */
    async function raceApp(during: (ctx: { release(): void; settled(): Promise<void> }) => Streamer) {
      const config = testConfig({ dataDir: dir, demo: true, findEarly: false });
      const store = new ReportStore(dir);
      await store.init();
      kb = new KnowledgeBase(dir);
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      let answered!: () => void;
      const done = new Promise<void>((r) => (answered = r));
      const triage: TriageRunner = async (_ev, find) => {
        await gate;
        const candidates = find("shark flooded highway hoax storm");
        setTimeout(answered, 0); // after the server has read the answer
        return {
          signature: { description: "shark photo on a flooded highway", claims: [], entities: [], search_terms: "shark flooded highway" },
          candidates,
          verdict: candidates[0] ? { storyId: candidates[0].id, confidence: "high", reason: "Same doctored shark photo." } : null,
          model: "test",
          usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0 },
        };
      };
      const demo = demoStreamer({ delayMs: 0 });
      let calls = 0;
      const second = during({ release, settled: () => done });
      const streamer: Streamer = (params, hooks, signal) => (calls++ === 0 ? demo(params, hooks, signal) : second(params, hooks, signal));
      return { app: createApp({ config, streamer, store, jobs, knowledge: kb, triage, log: () => {} }), store };
    }

    it("stops a fresh audit when a confident story match arrives while it researches", async () => {
      let stopped = false;
      const { app, store } = await raceApp(({ release }) => async (_params, _hooks, signal) => {
        release();
        await new Promise<void>((_, reject) =>
          signal!.addEventListener("abort", () => {
            stopped = true;
            reject(new Error("aborted"));
          }),
        );
        throw new Error("unreachable");
      });
      const first = await submit(app, await photo(21));
      const second = await submit(app, await photo(22));
      expect(stopped).toBe(true);
      expect(second.status).toBe("matched");
      expect((second.events.at(-1) as { match: { id: string; matched_on: string[] } }).match).toMatchObject({ id: first.id, matched_on: ["story"] });
      expect(await store.get(second.id)).toBeNull();
    });

    it("lets an audit that is already writing its report finish, and joins it to the story", async () => {
      const demo = demoStreamer({ delayMs: 0 });
      const { app, store } = await raceApp(({ release, settled }) => async (params, hooks, signal) => {
        hooks.onBlockStart?.({ type: "tool_use", id: "toolu_w", name: "submit_report", input: {} } as Parameters<NonNullable<typeof hooks.onBlockStart>>[0]);
        release();
        await settled();
        return demo(params, hooks, signal);
      });
      const first = await submit(app, await photo(23));
      const second = await submit(app, await photo(24));
      expect(second.status).toBe("done");
      const record = await store.get(second.id);
      expect(record!.linked_to).toBe(first.id);
      expect(record!.timing!.triage_ms).toBeGreaterThanOrEqual(0);
      expect(kb!.storyIdOf(second.id)).toBe(kb!.storyIdOf(first.id));
    });

    it("doesn't reuse a story check that covered a different focus, but still links the new report", async () => {
      const { app } = await storyApp("high");
      const first = await submit(app, await photo(17), ["media"]);
      const second = await submit(app, await photo(18), ["news"]);
      expect(second.status).toBe("done");
      expect(kb!.storyIdOf(second.id)).toBe(kb!.storyIdOf(first.id));
    });
  });
});
