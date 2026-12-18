import { mkdtemp, readFile, rm } from "node:fs/promises";
import { request as httpRequest, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { demoStreamer } from "../src/analysis/demo.js";
import { createApp } from "../src/server/app.js";
import { JobStore } from "../src/server/jobs.js";
import { PushNotifier, RECEIVING_TITLE, finishedMessage, isPushToken, stageText, startedMessage, type FetchLike } from "../src/server/push.js";
import { ReportStore } from "../src/server/store.js";
import { solidPng, testConfig } from "./helpers.js";

const TOKEN = "ExponentPushToken[abcDEF123456]";
const TOKEN2 = "ExpoPushToken[zzzz_yyyy-0001]";

let dir: string;
let jobs: JobStore;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "troonooz-push-"));
  jobs = new JobStore();
});
afterEach(async () => {
  jobs.close();
  await rm(dir, { recursive: true, force: true });
});

/** A stand-in for Expo's push service that records what was sent. */
function fakeExpo(reply: (tokens: string[]) => unknown = (t) => ({ data: t.map(() => ({ status: "ok", id: "x" })) })) {
  const sent: Array<{ to: string; title: string; body: string; data: unknown; sound?: string; collapseId?: string }> = [];
  const fetchImpl: FetchLike = async (url, init) => {
    expect(url).toBe("https://exp.host/--/api/v2/push/send");
    const messages = JSON.parse(init.body) as typeof sent;
    sent.push(...messages);
    return { ok: true, status: 200, json: async () => reply(messages.map((m) => m.to)) };
  };
  return { sent, fetchImpl };
}

async function waitFor(job: { status: string; once(e: string, f: (...a: unknown[]) => void): unknown }) {
  while (job.status === "running") await new Promise((r) => job.once("event", r));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("push tokens", () => {
  it("accepts only Expo push tokens", () => {
    expect(isPushToken(TOKEN)).toBe(true);
    expect(isPushToken(TOKEN2)).toBe(true);
    for (const bad of ["", "abc", "ExponentPushToken[]", "ExponentPushToken[a b]", 42, null]) expect(isPushToken(bad)).toBe(false);
  });
});

describe("the notification for a finished check", () => {
  it("gives the verdict for a done check, the earlier verdict for a match, and the reason for a failure", () => {
    const running = jobs.create();
    expect(finishedMessage(running, () => null)).toBeNull();

    const done = jobs.create();
    done.done();
    const summary = { id: done.id, created_at: "", demo: false, subject: "Ad: designer bags", headline: "Likely AI-made ad", rating: "questionable" as const, trust_score: 38, content_type: "advertisement" as const, platform: "", thumbnail: null, disputed: false, person: null, mode: "quick" as const, kind: "products" as const };
    expect(finishedMessage(done, () => summary)).toEqual({ title: "Questionable · 57", body: "Likely AI-made ad", data: { reportId: done.id } });
    expect(finishedMessage(done, () => ({ ...summary, rating: "nothing_to_check" as const }))?.title).toBe("Nothing to verify");

    const matched = jobs.create();
    matched.matched({ id: "earlier1", created_at: "", matched_on: ["image"], headline: "Recycled hoax", rating: "untrustworthy", trust_score: 8, thumbnail: null }, null as never);
    expect(finishedMessage(matched, () => null)).toEqual({ title: "Reviewed before: Untrustworthy · 12", body: "Recycled hoax", data: { reportId: "earlier1" } });

    const failed = jobs.create();
    failed.fail("input", "No screenshot received.");
    expect(finishedMessage(failed, () => null)).toEqual({ title: "troonooz couldn't finish the review", body: "No screenshot received.", data: { jobId: failed.id } });
  });

  it("says quietly that a review was cancelled, in place of its progress", () => {
    const cancelled = jobs.create();
    expect(cancelled.cancel()).toBe(true);
    expect(finishedMessage(cancelled, () => null)).toEqual({ title: "Review cancelled", body: "You cancelled this review in troonooz.", data: { jobId: cancelled.id }, quiet: true });
  });
});

describe("notifications while a check runs", () => {
  it("describes each stage the way the app's progress list does", () => {
    expect(stageText({ type: "status", message: "Preparing 1 image" })).toBe("Preparing 1 image");
    expect(stageText({ type: "search", query: "shark highway" })).toBe("Searched: “shark highway”");
    expect(stageText({ type: "fetch", url: "https://www.example.com/story" })).toBe("Reading example.com");
    expect(stageText({ type: "writing" })).toBe("Writing the report");
    expect(stageText({ type: "results", count: 4 })).toBeNull();
  });

  it("puts what changes everything on the banner the moment it's known: before the verdict with the stage, after it under the headline", async () => {
    const expo = fakeExpo();
    const push = new PushNotifier(dir, expo.fetchImpl, () => {});
    await push.add(TOKEN, "ios");
    const job = jobs.create();
    // A long gap between stage updates: an alert doesn't wait for it.
    const stages = push.followStages(job, 60_000, { firstAfterMs: 60_000 });
    job.progress({ type: "search", query: "shark highway" });
    job.alert([{ kind: "claim", tone: "bad", label: "False claim", text: "A shark swam on the flooded I-95", known_since: "2026-12-09T10:00:00.000Z" }]);
    await sleep(20);
    expect(expo.sent).toHaveLength(1);
    expect(expo.sent[0]!.title).toMatch(/^Analyzing · /);
    expect(expo.sent[0]!.body).toBe("\u26A0\uFE0F False claim: A shark swam on the flooded I-95\nSearched: “shark highway”");
    expect(expo.sent[0]!.sound).toBeUndefined();
    // The same alert again changes nothing, so nothing is sent.
    job.alert([{ kind: "claim", tone: "bad", label: "False claim", text: "A shark swam on the flooded I-95" }]);
    await sleep(20);
    expect(expo.sent).toHaveLength(1);

    // The verdict carries it under its headline, with the sound.
    const draft = { rating: "untrustworthy", trust_score: 8, confidence: "high", headline: "Recycled hoax: doctored shark photo", summary: "", explanation: "", settled: true };
    job.progress({ type: "draft", draft });
    await sleep(20);
    expect(expo.sent[1]).toMatchObject({ title: "Untrustworthy · 12", body: `${draft.headline}\n\u26A0\uFE0F False claim: A shark swam on the flooded I-95`, sound: "default" });
    // One found after the verdict joins it there, quietly; a third doesn't fit on a banner.
    job.alert([{ kind: "media", tone: "bad", label: "Manipulated picture", text: "Flood photo" }]);
    await sleep(20);
    expect(expo.sent[2]!.body.split("\n")).toEqual([draft.headline, "\u26A0\uFE0F False claim: A shark swam on the flooded I-95", "\u26A0\uFE0F Manipulated picture: Flood photo"]);
    expect(expo.sent[2]!.sound).toBeUndefined();
    job.alert([{ kind: "site", tone: "bad", label: "New website", text: "shark-news.site was registered 3 days ago" }]);
    await sleep(20);
    expect(expo.sent).toHaveLength(3);
    job.done();
    await stages.stop();
  });

  it("keeps one quiet notification per check, replaced at each new stage, no more often than the gap", async () => {
    const expo = fakeExpo();
    const push = new PushNotifier(dir, expo.fetchImpl, () => {});
    await push.add(TOKEN, "ios");
    const job = jobs.create();
    const stages = push.followStages(job, 200, { firstAfterMs: 0 });

    job.progress({ type: "status", message: "Preparing 1 image" });
    job.progress({ type: "results", count: 3 });
    job.progress({ type: "search", query: "shark highway" });
    await sleep(30);
    // Events that arrive together become one update with the newest stage.
    expect(expo.sent.map((m) => m.body)).toEqual(["Searched: “shark highway”"]);
    expect(expo.sent[0]).toMatchObject({ to: TOKEN, data: { jobId: job.id }, collapseId: job.id });
    expect(expo.sent[0]!.title).toMatch(/^Analyzing · \d+s$/);
    expect(expo.sent[0]!.sound).toBeUndefined();

    job.progress({ type: "search", query: "shark highway" });
    job.progress({ type: "writing" });
    await sleep(60);
    expect(expo.sent).toHaveLength(1);
    await sleep(200);
    expect(expo.sent.map((m) => m.body)).toEqual(["Searched: “shark highway”", "Writing the report"]);

    // A stage still waiting when the check ends is dropped: the verdict replaces the notification.
    job.progress({ type: "thinking" });
    job.done();
    await stages.stop();
    await sleep(250);
    expect(expo.sent).toHaveLength(2);
  });

  it("says at once that a Back Tap check started, then replaces that with the stages", async () => {
    const expo = fakeExpo();
    const push = new PushNotifier(dir, expo.fetchImpl, () => {});
    await push.add(TOKEN, "ios");
    const job = jobs.create();
    const stages = push.followStages(job, 150, { opening: startedMessage(job) });
    await sleep(10);
    expect(expo.sent).toHaveLength(1);
    // It comes from troonooz (not the Shortcuts app), so a tap opens the check in troonooz.
    expect(expo.sent[0]).toMatchObject({ title: "Analyzing…", body: "troonooz is evaluating your screenshot. Tap to get the full review", data: { jobId: job.id }, collapseId: job.id });
    expect(expo.sent[0]!.sound).toBeUndefined();

    // The first stage waits a full gap after the opening, so the banner doesn't flicker.
    job.progress({ type: "search", query: "shark highway" });
    await sleep(60);
    expect(expo.sent).toHaveLength(1);
    await sleep(150);
    expect(expo.sent.map((m) => m.body)).toEqual([startedMessage(job).body, "Searched: “shark highway”"]);
    job.done();
    await stages.stop();
  });

  it("holds the verdict back a moment after the opening, so the opening can't land on top of it", async () => {
    const expo = fakeExpo();
    const push = new PushNotifier(dir, expo.fetchImpl, () => {});
    await push.add(TOKEN, "ios");
    const job = jobs.create();
    const started = Date.now();
    // No stage updates (gap 0): only the opening.
    const stages = push.followStages(job, 0, { opening: startedMessage(job) });
    job.progress({ type: "search", query: "ignored" });
    job.done();
    await stages.stop();
    expect(Date.now() - started).toBeGreaterThanOrEqual(1400);
    expect(expo.sent.map((m) => m.title)).toEqual(["Analyzing…"]);
  });

  it("sends no stage notification for a check that finishes right away", async () => {
    const expo = fakeExpo();
    const push = new PushNotifier(dir, expo.fetchImpl, () => {});
    await push.add(TOKEN, "ios");
    const job = jobs.create();
    const stages = push.followStages(job, 5000);
    job.progress({ type: "status", message: "Looking for earlier audits of the same content" });
    job.done();
    await stages.stop();
    await sleep(20);
    expect(expo.sent).toHaveLength(0);
  });
});

describe("PushNotifier", () => {
  it("remembers devices across restarts and forgets ones that no longer have the app", async () => {
    const expo = fakeExpo((tokens) => ({ data: tokens.map((t) => (t === TOKEN2 ? { status: "error", details: { error: "DeviceNotRegistered" } } : { status: "ok" })) }));
    const push = new PushNotifier(dir, expo.fetchImpl, () => {});
    await push.add(TOKEN, "ios");
    await push.add(TOKEN2, "ios");
    expect(Object.keys(JSON.parse(await readFile(join(dir, "devices.json"), "utf8")))).toEqual([TOKEN, TOKEN2]);

    const again = new PushNotifier(dir, expo.fetchImpl, () => {});
    await again.init();
    expect(again.count).toBe(2);
    await again.send({ title: "Questionable · 57", body: "Likely AI-made ad", data: { reportId: "r1" } });
    expect(expo.sent.map((m) => m.to)).toEqual([TOKEN, TOKEN2]);
    expect(expo.sent[0]).toMatchObject({ title: "Questionable · 57", body: "Likely AI-made ad", data: { reportId: "r1" } });
    expect(again.has(TOKEN2)).toBe(false);
    expect(again.count).toBe(1);
  });

  it("never throws when the push service is unreachable", async () => {
    const logs: string[] = [];
    const push = new PushNotifier(dir, async () => { throw new Error("offline"); }, (m) => logs.push(m));
    await push.add(TOKEN, "ios");
    await expect(push.send({ title: "t", body: "b", data: {} })).resolves.toBeUndefined();
    expect(logs[0]).toContain("offline");
  });
});

describe("server: status banner and notifications", () => {
  async function makeApp(push: PushNotifier | null, overrides: Parameters<typeof testConfig>[0] = {}) {
    // Nothing found in the background: a look-up still writing when a test ends makes removing its folder fail (ENOTEMPTY).
    const config = testConfig({ dataDir: dir, demo: true, findEarly: false, ...overrides });
    const store = new ReportStore(dir);
    await store.init();
    return createApp({ config, streamer: demoStreamer({ delayMs: 0 }), store, jobs, push, log: () => {} });
  }

  it("keeps the shared Back Tap shortcut's link for the app's one-tap setup", async () => {
    const link = "https://www.icloud.com/shortcuts/0123456789abcdef0123456789abcdef";
    const app = await makeApp(null);
    expect((await request(app).get("/api/setup").expect(200)).body).toEqual({ shortcut_url: null, last_shortcut_at: null });
    await request(app).put("/api/setup").send({ shortcut_url: "https://example.com/shortcuts/0123456789abcdef" }).expect(400);
    // Pasted links are tidied up.
    const saved = await request(app).put("/api/setup").send({ shortcut_url: " https://icloud.com/shortcuts/0123456789abcdef0123456789abcdef/ " }).expect(200);
    expect(saved.body).toEqual({ shortcut_url: link, last_shortcut_at: null });
    // Kept on disk, so it survives a restart.
    const restarted = await makeApp(null);
    expect((await request(restarted).get("/api/setup").expect(200)).body).toEqual({ shortcut_url: link, last_shortcut_at: null });
    await request(app).put("/api/setup").send({ shortcut_url: null }).expect(200);
    expect((await request(app).get("/api/setup").expect(200)).body).toEqual({ shortcut_url: null, last_shortcut_at: null });
  });

  it("tells the app when the Back Tap shortcut last sent an audit, which proves it works", async () => {
    const app = await makeApp(null);
    const before = Date.now();
    const sent = await request(app).post("/api/scan").set("Content-Type", "image/png").send(await solidPng(200, 300)).expect(202);
    await waitFor(jobs.get(sent.body.id)!);
    const at = (await request(app).get("/api/setup").expect(200)).body.last_shortcut_at as string;
    expect(Date.parse(at)).toBeGreaterThanOrEqual(before - 1000);
    // Kept on disk, with the shortcut link (none saved here).
    const restarted = await makeApp(null);
    expect((await request(restarted).get("/api/setup").expect(200)).body).toMatchObject({ shortcut_url: null, last_shortcut_at: at });
    // Reviews from the website don't count.
    const web = await request(app).post("/api/analyze").field("text", "Shark on the highway").field("source", "web").expect(202);
    await waitFor(jobs.get(web.body.id)!);
    expect((await request(app).get("/api/setup").expect(200)).body.last_shortcut_at).toBe(at);
    // It says how the shortcut sent it: straight to the server (which needs Tailscale once troonooz is public), or through the app.
    expect((await request(app).get("/api/setup").expect(200)).body.shortcut_way).toBe("direct");
    const viaApp = await request(app).post("/api/analyze").field("text", "Shark on the highway again").field("source", "shortcut").expect(202);
    await waitFor(jobs.get(viaApp.body.id)!);
    expect((await request(app).get("/api/setup").expect(200)).body).toMatchObject({ shortcut_way: "app" });
    expect((await request(restarted).get("/api/setup").expect(200)).body.needs_key).toBeUndefined();
    const open = await makeApp(null, { public: true });
    expect((await request(open).get("/api/setup").set("Authorization", "Bearer nope")).status).toBe(401);
  });

  it("registers iPhones and checks the token", async () => {
    const push = new PushNotifier(dir, fakeExpo().fetchImpl, () => {});
    const app = await makeApp(push);
    await request(app).post("/api/devices").send({ token: "nope" }).expect(400);
    await request(app).post("/api/devices").send({ token: TOKEN, platform: "ios" }).expect(204);
    expect(push.has(TOKEN)).toBe(true);
    expect((await request(app).get("/api/health").expect(200)).body.push).toEqual({ enabled: true, devices: 1 });
    await request(app).delete("/api/devices").send({ token: TOKEN }).expect(204);
    expect(push.count).toBe(0);
    const off = await makeApp(null);
    await request(off).post("/api/devices").send({ token: TOKEN }).expect(503);
  });

  it("notifies the iPhone with the verdict when a check from the iPhone finishes, but not for checks from the website", async () => {
    const expo = fakeExpo();
    const push = new PushNotifier(dir, expo.fetchImpl, () => {});
    await push.add(TOKEN, "ios");
    const app = await makeApp(push);

    const web = await request(app).post("/api/analyze").field("text", "Shark on the highway").field("source", "web").expect(202);
    await waitFor(jobs.get(web.body.id)!);
    const phone = await request(app).post("/api/scan").set("Content-Type", "image/png").send(await solidPng(200, 300)).expect(202);
    await waitFor(jobs.get(phone.body.id)!);
    // The verdict waits a moment after the "Analyzing…" notification, so it can't be overtaken.
    while (expo.sent.length < 4) await new Promise((r) => setTimeout(r, 50));
    expect(expo.sent).toHaveLength(4);
    // Back Tap gets "Tap for troonooz review" as soon as the screenshot starts arriving, just its title,
    // quiet; tapping it opens the review in the app.
    expect(expo.sent[0]).toMatchObject({ title: RECEIVING_TITLE, data: { jobId: phone.body.id }, collapseId: phone.body.id });
    expect(expo.sent[0]!.body).toBeUndefined();
    expect(expo.sent[0]!.sound).toBeUndefined();
    // Then "Analyzing…" replaces it once the screenshot is in.
    expect(expo.sent[1]).toMatchObject({ title: "Analyzing…", data: { jobId: phone.body.id }, collapseId: phone.body.id });
    // The verdict replaces it as soon as Claude has written it, before the rest of the report, and plays the sound.
    expect(expo.sent[2]).toMatchObject({ to: TOKEN, data: { jobId: phone.body.id }, collapseId: phone.body.id, sound: "default" });
    expect(expo.sent[2]!.title).toMatch(/· \d+$/);
    // The finished report says the same, so it replaces that quietly; tapping it opens the report.
    expect(expo.sent[3]).toMatchObject({ to: TOKEN, data: { reportId: phone.body.id }, collapseId: phone.body.id, title: expo.sent[2]!.title });
    expect(expo.sent[3]!.sound).toBeUndefined();
    // Under the verdict's headline, what the review found that changes everything, each on its own line.
    const lines = expo.sent[3]!.body.split("\n");
    expect(lines[0]).toBe(expo.sent[2]!.body.split("\n")[0]);
    expect(lines.slice(1)).toEqual(["\u26A0\uFE0F False claim: A shark was swimming on the flooded I-95 during this week's hurricane.", "\u26A0\uFE0F Manipulated picture: Flood photo inside the post"]);
  });

  it("says \"Tap for troonooz review\" before the screenshot has finished uploading, and opens the review it becomes", async () => {
    const expo = fakeExpo();
    const push = new PushNotifier(dir, expo.fetchImpl, () => {});
    await push.add(TOKEN, "ios");
    const server: Server = (await makeApp(push)).listen(0);
    try {
      const { port } = server.address() as AddressInfo;
      const png = await solidPng(200, 300);
      let reply = "";
      const answered = new Promise<number>((resolve, reject) => {
        const req = httpRequest({ port, method: "POST", path: "/api/scan", headers: { "Content-Type": "image/png", "Content-Length": png.length } }, (res) => {
          res.on("data", (d: Buffer) => (reply += d.toString()));
          res.on("end", () => resolve(res.statusCode ?? 0));
        });
        req.on("error", reject);
        // Only the first part of the screenshot: the banner goes out already.
        req.write(png.subarray(0, 10));
        void (async () => {
          while (!expo.sent.length) await sleep(10);
          req.end(png.subarray(10));
        })();
      });
      while (!expo.sent.length) await sleep(10);
      expect(expo.sent[0]).toMatchObject({ title: RECEIVING_TITLE, collapseId: expect.any(String) });
      const reserved = (expo.sent[0]!.data as { jobId: string }).jobId;
      // The review is already there, so the app can open it.
      expect(jobs.get(reserved)?.status).toBe("running");
      expect(await answered).toBe(202);
      // Once the screenshot is in, it's that same review.
      expect(JSON.parse(reply).id).toBe(reserved);
      await waitFor(jobs.get(reserved)!);
      expect(jobs.get(reserved)!.status).toBe("done");
    } finally {
      await new Promise((r) => server.close(r));
    }
  });

  it("ends the reserved review, and says why, when no screenshot arrives", async () => {
    const expo = fakeExpo();
    const push = new PushNotifier(dir, expo.fetchImpl, () => {});
    await push.add(TOKEN, "ios");
    const app = await makeApp(push);
    await request(app).post("/api/scan").set("Content-Type", "image/png").send(Buffer.alloc(0)).expect(400);
    while (expo.sent.length < 2) await sleep(10);
    const id = (expo.sent[0]!.data as { jobId: string }).jobId;
    expect(expo.sent[0]!.title).toBe(RECEIVING_TITLE);
    expect(jobs.get(id)!.status).toBe("error");
    expect(expo.sent[1]).toMatchObject({ title: "troonooz couldn't finish the review", collapseId: id, data: { jobId: id } });
    expect(expo.sent[1]!.body).toContain("No screenshot received");
  });

  it("sends the verdict as soon as it's written, and no more stages after it", async () => {
    const expo = fakeExpo();
    const push = new PushNotifier(dir, expo.fetchImpl, () => {});
    await push.add(TOKEN, "ios");
    const job = jobs.create();
    const stages = push.followStages(job, 100, { firstAfterMs: 0 });
    const draft = { rating: "untrustworthy", trust_score: 8, confidence: "high", headline: "Recycled hoax: doctored shark photo", summary: "", explanation: "" };
    job.progress({ type: "search", query: "shark highway" });
    await sleep(30);
    // Half-written: not yet.
    job.progress({ type: "draft", draft: { ...draft, settled: false } });
    await sleep(20);
    expect(expo.sent.map((m) => m.body)).toEqual(["Searched: “shark highway”"]);
    job.progress({ type: "draft", draft: { ...draft, settled: true } });
    await sleep(20);
    expect(expo.sent[1]).toMatchObject({ title: "Untrustworthy · 12", body: draft.headline, data: { jobId: job.id }, collapseId: job.id, sound: "default" });
    // Later drafts and stages don't replace it.
    job.progress({ type: "draft", draft: { ...draft, settled: true, summary: "More" } });
    job.progress({ type: "writing" });
    await sleep(150);
    expect(expo.sent).toHaveLength(2);
    job.done();
    const { early } = await stages.stop();
    expect(early?.title).toBe("Untrustworthy · 12");
  });

  it("lists running and just-finished checks for the status banner, with each check's latest line", async () => {
    const app = await makeApp(null);
    const running = jobs.create();
    running.progress({ type: "search", query: "shark highway" });
    // A search's result count isn't a line of its own: the search stays the latest line.
    running.progress({ type: "results", count: 8 });
    const res = await request(app).post("/api/analyze").field("text", "Shark on the highway").expect(202);
    await waitFor(jobs.get(res.body.id)!);
    const list = (await request(app).get("/api/jobs").expect(200)).body.jobs as Array<Record<string, unknown>>;
    const byId = Object.fromEntries(list.map((j) => [j.id, j]));
    expect(byId[running.id]).toMatchObject({ status: "running", last_event: { type: "search", query: "shark highway" }, finished_at: null });
    expect(byId[res.body.id]).toMatchObject({ status: "done", result: { report_id: res.body.id, rating: expect.any(String), trust_score: expect.any(Number) } });
  });
});
