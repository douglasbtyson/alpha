import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { demoStreamer } from "../src/analysis/demo.js";
import { KnowledgeBase } from "../src/knowledge/base.js";
import { createApp } from "../src/server/app.js";
import { JobStore } from "../src/server/jobs.js";
import { decodeHeaderValue, parseTailscaleStatus, People, personId, type Tailnet } from "../src/server/people.js";
import { PushNotifier, type FetchLike } from "../src/server/push.js";
import { ReportStore } from "../src/server/store.js";
import { photo, testConfig } from "./helpers.js";

let dir: string;
let jobs: JobStore;
let kb: KnowledgeBase | null = null;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "troonooz-people-"));
  jobs = new JobStore();
});
afterEach(async () => {
  jobs.close();
  kb?.close();
  kb = null;
  await rm(dir, { recursive: true, force: true });
});

const ME = "me@example.com";
const FRIEND = "friend@example.org";
const MY_NET: Tailnet = { self: ME, members: [ME] };

/** What `tailscale status --json` says on the owner's computer, trimmed to what troonooz reads. */
const STATUS = {
  Self: { UserID: 1, DNSName: "pc.tail1234.ts.net." },
  CurrentTailnet: { MagicDNSSuffix: "tail1234.ts.net" },
  Peer: {
    a: { UserID: 1, DNSName: "iphone.tail1234.ts.net." },
    b: { UserID: 2, DNSName: "laptop.tail1234.ts.net." },
    // The friend's iPhone, there because the owner shared this computer with them.
    c: { UserID: 3, DNSName: "friends-iphone.tail9999.ts.net.", ShareeNode: true },
    // A computer someone else shared into the owner's network.
    d: { UserID: 4, DNSName: "nas.tail5555.ts.net." },
    e: { UserID: 5, DNSName: "box.tail1234.ts.net.", AltSharerUserID: 6 },
  },
  User: {
    "1": { LoginName: "Me@Example.com" },
    "2": { LoginName: "partner@example.com" },
    "3": { LoginName: FRIEND },
    "4": { LoginName: "neighbor@example.net" },
    "5": { LoginName: "other@example.net" },
  },
};

describe("who is asking", () => {
  it("reads your own Tailscale network, leaving out the people you shared with", () => {
    expect(parseTailscaleStatus(STATUS)).toEqual({ self: ME, members: [ME, "partner@example.com"] });
    expect(parseTailscaleStatus({ ...STATUS, CurrentTailnet: null })).toEqual({ self: ME, members: [ME] });
    expect(parseTailscaleStatus({ Peer: {} })).toBeNull();
    expect(parseTailscaleStatus("nope")).toBeNull();
  });

  it("decodes names Tailscale encodes", () => {
    expect(decodeHeaderValue("Ana Pérez")).toBe("Ana Pérez");
    expect(decodeHeaderValue("=?utf-8?q?Ana_P=C3=A9rez?=")).toBe("Ana Pérez");
    expect(decodeHeaderValue("=?utf-8?q?Jos=C3=A9?= =?utf-8?q?_Mar=C3=ADa?=")).toBe("José María");
  });

  it("tells you from people you share troonooz with, and remembers them", async () => {
    let reads = 0;
    const people = new People(dir, { readTailnet: async () => (reads++, MY_NET), log: () => {} });
    await people.init();
    expect(people.separating).toBe(true);
    expect(await people.identify(null)).toMatchObject({ id: null, owner: true });
    expect(await people.identify({ login: "ME@example.com", name: "Me" })).toMatchObject({ id: null, owner: true });
    const friend = await people.identify({ login: FRIEND, name: "Sam" });
    expect(friend).toEqual({ id: personId(FRIEND), owner: false, name: "Sam", login: FRIEND, blocked: false });
    expect(people.list()).toMatchObject([{ id: friend.id, login: FRIEND, name: "Sam", blocked: false }]);

    expect(await people.setBlocked(friend.id!, true)).toBe(true);
    expect(await people.setBlocked("p00000000000", true)).toBe(false);
    const saved = JSON.parse(await readFile(join(dir, "people.json"), "utf8"));
    expect(saved.owners).toEqual([ME]);
    expect(saved.people[friend.id!]).toMatchObject({ login: FRIEND, blocked: true });

    // A later start remembers everyone, even if Tailscale can't be read then.
    const later = new People(dir, { readTailnet: async () => null, log: () => {} });
    await later.init();
    expect(later.separating).toBe(true);
    expect(await later.identify({ login: ME, name: "" })).toMatchObject({ owner: true });
    expect(await later.identify({ login: FRIEND, name: "Sam" })).toMatchObject({ owner: false, blocked: true });
  });

  it("shares everything, as before, when it can't tell who you are", async () => {
    const people = new People(dir, { readTailnet: async () => null, log: () => {} });
    await people.init();
    expect(people.separating).toBe(false);
    expect(await people.identify({ login: FRIEND, name: "Sam" })).toMatchObject({ id: null, owner: true });
    const off = new People(dir, { enabled: false, readTailnet: async () => MY_NET });
    await off.init();
    expect(await off.identify({ login: FRIEND, name: "Sam" })).toMatchObject({ owner: true });
  });

  it("takes your account from TROONOOZ_OWNER_LOGIN when Tailscale can't be read", async () => {
    const people = new People(dir, { ownerLogins: [ME], readTailnet: async () => null, log: () => {} });
    await people.init();
    expect(people.separating).toBe(true);
    expect(await people.identify({ login: ME, name: "" })).toMatchObject({ owner: true });
    expect(await people.identify({ login: FRIEND, name: "Sam" })).toMatchObject({ owner: false });
    expect(people.list()).toHaveLength(1);
  });
});

/** A stand-in for Expo's push service that records who was notified. */
function fakeExpo() {
  const sent: Array<{ to: string; title: string }> = [];
  const fetchImpl: FetchLike = async (_url, init) => {
    const messages = JSON.parse(init.body) as typeof sent;
    sent.push(...messages);
    return { ok: true, status: 200, json: async () => ({ data: messages.map(() => ({ status: "ok" })) }) };
  };
  return { sent, fetchImpl };
}

async function waitForJob(id: string) {
  const job = jobs.get(id)!;
  while (job.status === "running") await new Promise((r) => job.once("event", r));
  return job;
}

describe("separate reviews for each person", () => {
  async function makeApp() {
    const config = testConfig({ dataDir: dir, demo: true, push: true, findEarly: false });
    const store = new ReportStore(dir);
    await store.init();
    kb = new KnowledgeBase(dir);
    const expo = fakeExpo();
    const push = new PushNotifier(dir, expo.fetchImpl, () => {});
    await push.init();
    const people = new People(dir, { readTailnet: async () => MY_NET, log: () => {} });
    await people.init();
    const app = createApp({ config, streamer: demoStreamer({ delayMs: 0 }), store, jobs, knowledge: kb, push, people, log: () => {} });
    // Tailscale's proxy says who is asking; with no header, it's this computer (the owner).
    const as = (login: string | null) => {
      const set = <T extends { set(k: string, v: string): T }>(r: T) => (login ? r.set("Tailscale-User-Login", login).set("Tailscale-User-Name", login === FRIEND ? "Sam" : "Me") : r);
      return {
        get: (url: string) => set(request(app).get(url)),
        post: (url: string) => set(request(app).post(url)),
        put: (url: string) => set(request(app).put(url)),
        delete: (url: string) => set(request(app).delete(url)),
      };
    };
    return { app, store, expo, as };
  }

  async function scoop(client: { post(url: string): request.Test }, img: Buffer) {
    const res = await client.post("/api/scan").set("Content-Type", "image/jpeg").send(img).expect(202);
    return waitForJob(res.body.id);
  }

  it("keeps My Scoops, running reviews, notifications and Ask AI apart", async () => {
    const { as, expo } = await makeApp();
    const me = as(ME);
    const friend = as(FRIEND);
    const myPhone = "ExponentPushToken[mine-aaaaaaaa]";
    const theirPhone = "ExponentPushToken[theirs-bbbbbbbb]";
    await me.post("/api/devices").send({ token: myPhone }).expect(204);
    await friend.post("/api/devices").send({ token: theirPhone }).expect(204);

    const mine = await scoop(me, await photo(21));
    expect(mine.status).toBe("done");
    expect(expo.sent.length).toBeGreaterThan(0);
    expect(expo.sent.every((m) => m.to === myPhone)).toBe(true);
    expo.sent.length = 0;

    // The same picture from the friend: a review of their own, not an instant match to yours.
    const theirs = await scoop(friend, await photo(21));
    expect(theirs.status).toBe("done");
    expect(expo.sent.length).toBeGreaterThan(0);
    expect(expo.sent.every((m) => m.to === theirPhone)).toBe(true);
    // Yours still matches your own earlier review.
    expect((await scoop(me, await photo(21))).status).toBe("matched");

    const myList = (await me.get("/api/reports").expect(200)).body.reports.map((r: { id: string }) => r.id);
    const theirList = (await friend.get("/api/reports").expect(200)).body.reports.map((r: { id: string }) => r.id);
    expect(myList).toEqual([mine.id]);
    expect(theirList).toEqual([theirs.id]);
    // This computer itself (the website, the extension) is the owner.
    expect((await as(null).get("/api/reports").expect(200)).body.reports.map((r: { id: string }) => r.id)).toEqual([mine.id]);

    for (const url of [`/api/reports/${mine.id}`, `/api/reports/${mine.id}/thumbnail`, `/api/reports/${mine.id}/original`, `/api/jobs/${mine.id}`, `/api/jobs/${mine.id}/events`]) {
      await friend.get(url).expect(404);
    }
    await friend.post(`/api/reports/${mine.id}/ask`).send({ question: "Is it real?" }).expect(404);
    await friend.post(`/api/reports/${mine.id}/dispute`).send({}).expect(404);
    await friend.delete(`/api/reports/${mine.id}`).expect(404);
    await me.get(`/api/reports/${theirs.id}`).expect(404);
    await friend.post(`/api/reports/${theirs.id}/ask`).send({ question: "Is it real?" }).expect(200);

    // Your story's other reviews are yours only.
    const report = (await friend.get(`/api/reports/${theirs.id}`).expect(200)).body;
    expect((report.story?.members ?? []).every((m: { id: string }) => m.id !== mine.id)).toBe(true);

    const jobsList = (await friend.get("/api/jobs").expect(200)).body.jobs.map((j: { id: string }) => j.id);
    expect(jobsList).toContain(theirs.id);
    expect(jobsList).not.toContain(mine.id);

    const health = (await friend.get("/api/health").expect(200)).body;
    expect(health.you).toEqual({ owner: false, name: "Sam", blocked: false, via: "tailscale" });
    expect(health.push.devices).toBe(1);
  });

  it("keeps the shortcut's last use for each person and lets only the owner change its link", async () => {
    const { as } = await makeApp();
    await as(FRIEND).put("/api/setup").send({ shortcut_url: "https://www.icloud.com/shortcuts/abcdef0123456789abcdef" }).expect(200);
    await as(FRIEND).put("/api/setup").send({ shortcut_url: null }).expect(403);
    await as(ME).put("/api/setup").send({ shortcut_url: "https://www.icloud.com/shortcuts/0123456789abcdef0123" }).expect(200);
    await scoop(as(FRIEND), await photo(22));
    expect((await as(FRIEND).get("/api/setup").expect(200)).body).toMatchObject({
      shortcut_url: "https://www.icloud.com/shortcuts/0123456789abcdef0123",
      last_shortcut_at: expect.any(String),
    });
    expect((await as(ME).get("/api/setup").expect(200)).body.last_shortcut_at).toBeNull();
  });

  it("shows the owner who uses troonooz, and lets them turn someone's access off", async () => {
    const { as } = await makeApp();
    await scoop(as(FRIEND), await photo(23));
    await scoop(as(ME), await photo(24));
    await scoop(as(ME), await photo(25));

    const mine = (await as(ME).get("/api/people").expect(200)).body;
    expect(mine.you).toMatchObject({ owner: true, account: ME, scoops: 2, last_30_days: { quick: 2, thorough: 0 } });
    expect(mine.separating).toBe(true);
    expect(mine.people).toMatchObject([{ id: personId(FRIEND), name: "Sam", login: FRIEND, blocked: false, scoops: 1, last_30_days: { quick: 1, thorough: 0 } }]);

    const theirs = (await as(FRIEND).get("/api/people").expect(200)).body;
    expect(theirs).toMatchObject({ you: { owner: false, name: "Sam", scoops: 1 }, people: [] });
    expect(theirs.you.account).toBeUndefined();
    await as(FRIEND).put(`/api/people/${personId(FRIEND)}`).send({ blocked: true }).expect(403);

    await as(ME).put(`/api/people/${personId(FRIEND)}`).send({ blocked: "yes" }).expect(400);
    await as(ME).put("/api/people/p00000000000").send({ blocked: true }).expect(404);
    await as(ME).put(`/api/people/${personId(FRIEND)}`).send({ blocked: true }).expect(204);
    const blocked = await as(FRIEND).get("/api/reports").expect(403);
    expect(blocked.body.error).toBe("blocked");
    expect((await as(FRIEND).get("/api/health").expect(200)).body.you.blocked).toBe(true);
    await as(ME).put(`/api/people/${personId(FRIEND)}`).send({ blocked: false }).expect(204);
    await as(FRIEND).get("/api/reports").expect(200);
  });
});

describe("troonooz off the VPN: personal keys and invites", () => {
  async function makeApp(overrides: Parameters<typeof testConfig>[0] = {}) {
    const config = testConfig({ dataDir: dir, demo: true, findEarly: false, public: true, ...overrides });
    const store = new ReportStore(dir);
    await store.init();
    const people = new People(dir, { ownerLogins: [ME], readTailnet: async () => null, log: () => {} });
    await people.init();
    const app = createApp({ config, streamer: demoStreamer({ delayMs: 0 }), store, jobs, people, log: () => {} });
    const tailscale = (login: string) => ({
      get: (url: string) => request(app).get(url).set("Tailscale-User-Login", login),
      post: (url: string) => request(app).post(url).set("Tailscale-User-Login", login),
    });
    const keyed = (key: string) => ({
      get: (url: string) => request(app).get(url).set("Authorization", `Bearer ${key}`),
      post: (url: string) => request(app).post(url).set("Authorization", `Bearer ${key}`),
      put: (url: string) => request(app).put(url).set("Authorization", `Bearer ${key}`),
    });
    return { app, people, tailscale, keyed };
  }

  it("refuses anyone it can't place once it has a public address, and tells them almost nothing", async () => {
    const { app } = await makeApp();
    const res = await request(app).get("/api/reports").expect(401);
    expect(res.body.error).toBe("key_required");
    await request(app).post("/api/scan").set("Content-Type", "image/jpeg").send(await photo(3)).expect(401);
    await request(app).get("/api/people").expect(401);
    await request(app).post("/api/people/invite").send({ name: "Me" }).expect(401);
    await request(app).post("/api/key").expect(401);
    // A made-up key, and one that only looks like a key.
    expect((await request(app).get("/api/reports").set("Authorization", "Bearer tk_madeup").expect(401)).body.error).toBe("unauthorized");
    await request(app).get("/api/reports?token=nonsense").expect(401);
    const health = (await request(app).get("/api/health").expect(200)).body;
    expect(health).toMatchObject({ app: "troonooz", key_required: true, public: true, keys: true });
    expect(health.you).toBeUndefined();
    expect(health.knowledge).toBeUndefined();
    expect(health.model).toBeUndefined();
    // Through Tailscale Funnel, nobody is someone Tailscale vouches for, whatever headers they send.
    await request(app).get("/api/reports").set("Tailscale-User-Login", ME).set("Tailscale-Funnel-Request", "?1").expect(401);
  });

  it("still takes this computer as the owner when it has no public address", async () => {
    const { app } = await makeApp({ public: false });
    await request(app).get("/api/reports").expect(200);
    expect((await request(app).get("/api/health").expect(200)).body.you).toMatchObject({ owner: true, via: "local" });
  });

  it("gives an app that comes through Tailscale its key, which then works without Tailscale", async () => {
    const { app, tailscale, keyed } = await makeApp();
    const me = tailscale(ME);
    expect((await me.get("/api/health").expect(200)).body.you).toMatchObject({ owner: true, via: "tailscale" });
    const key = (await me.post("/api/key").expect(200)).body.key as string;
    expect(key).toMatch(/^tk_[\w-]{40,}$/);
    const mine = keyed(key);
    expect((await mine.get("/api/health").expect(200)).body.you).toMatchObject({ owner: true, via: "key" });
    await mine.get("/api/reports").expect(200);
    // The key in an image's address works too (images can't send headers).
    await request(app).get(`/api/reports?token=${encodeURIComponent(key)}`).expect(200);
    // An app that has its key isn't given another.
    await mine.post("/api/key").expect(409);

    // A friend who came through a Tailscale share gets a key of their own, for their own reviews.
    const friend = tailscale(FRIEND);
    await friend.get("/api/reports").expect(200);
    const theirKey = (await friend.post("/api/key").expect(200)).body.key as string;
    expect((await keyed(theirKey).get("/api/health").expect(200)).body.you).toMatchObject({ owner: false, via: "key" });
    await keyed(theirKey).post("/api/people/invite").send({ name: "X" }).expect(403);

    // Only hashes are kept, and the People list never carries them.
    const saved = await readFile(join(dir, "people.json"), "utf8");
    expect(saved).not.toContain(key);
    expect(saved).not.toContain(theirKey);
    expect(JSON.stringify((await mine.get("/api/people").expect(200)).body)).not.toMatch(/keys|[0-9a-f]{64}/);
  });

  it("lets the owner invite someone with a one-time code, and turn their access off", async () => {
    const { app, people, tailscale, keyed } = await makeApp();
    const owner = keyed((await tailscale(ME).post("/api/key").expect(200)).body.key);
    const invite = (await owner.post("/api/people/invite").send({ name: "  Sam   Lee " }).expect(200)).body;
    expect(invite.code).toMatch(/^ti_[\w-]{20,}$/);
    expect((await owner.get("/api/people").expect(200)).body).toMatchObject({ public: true, invites: 1, people: [] });

    await request(app).post("/api/join").send({ code: "ti_wrong" }).expect(404);
    const joined = (await request(app).post("/api/join").send({ code: invite.code }).expect(200)).body;
    expect(joined.name).toBe("Sam Lee");
    // Used once: the same link doesn't let a second person in.
    await request(app).post("/api/join").send({ code: invite.code }).expect(404);

    const sam = keyed(joined.key);
    expect((await sam.get("/api/health").expect(200)).body.you).toMatchObject({ owner: false, name: "Sam Lee", via: "key" });
    const job = await waitForJob((await sam.post("/api/scan").set("Content-Type", "image/jpeg").send(await photo(31)).expect(202)).body.id);
    expect(job.status).toBe("done");
    expect((await sam.get("/api/reports").expect(200)).body.reports).toHaveLength(1);
    expect((await owner.get("/api/reports").expect(200)).body.reports).toHaveLength(0);

    const listed = (await owner.get("/api/people").expect(200)).body;
    expect(listed.invites).toBe(0);
    expect(listed.people).toMatchObject([{ name: "Sam Lee", login: "", blocked: false }]);
    await owner.put(`/api/people/${listed.people[0].id}`).send({ blocked: true }).expect(204);
    expect((await sam.get("/api/reports").expect(403)).body.error).toBe("blocked");

    // An invite runs out after a week.
    const old = await people.invite("Late", new Date(Date.now() - 8 * 86_400_000));
    await request(app).post("/api/join").send({ code: old!.code }).expect(404);
  });

  it("stops someone other than the owner at the daily limit", async () => {
    const { app, tailscale, keyed } = await makeApp({ dailyReviews: 2 });
    const owner = keyed((await tailscale(ME).post("/api/key").expect(200)).body.key);
    const { code } = (await owner.post("/api/people/invite").send({ name: "Sam" }).expect(200)).body;
    const sam = keyed((await request(app).post("/api/join").send({ code }).expect(200)).body.key);
    for (const n of [41, 42]) {
      await waitForJob((await sam.post("/api/scan").set("Content-Type", "image/jpeg").send(await photo(n)).expect(202)).body.id);
    }
    const res = await sam.post("/api/scan").set("Content-Type", "image/jpeg").send(await photo(43)).expect(429);
    expect(res.body.error).toBe("daily_limit");
    // The owner has no limit.
    for (const n of [51, 52, 53]) {
      await waitForJob((await owner.post("/api/scan").set("Content-Type", "image/jpeg").send(await photo(n)).expect(202)).body.id);
    }
  });

  it("turns guessing away after too many wrong keys", async () => {
    const { app, tailscale, keyed } = await makeApp();
    const owner = keyed((await tailscale(ME).post("/api/key").expect(200)).body.key);
    for (let i = 0; i < 30; i++) await request(app).get("/api/reports").set("Authorization", `Bearer tk_guess${i}`).expect(401);
    await request(app).get("/api/reports").set("Authorization", "Bearer tk_one_more").expect(429);
    await request(app).post("/api/join").send({ code: "ti_guess" }).expect(429);
    // Someone coming through Tailscale isn't caught up in it.
    await tailscale(ME).get("/api/reports").expect(200);
    void owner;
  });
});
