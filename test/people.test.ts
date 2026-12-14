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
    expect(health.you).toEqual({ owner: false, name: "Sam", blocked: false });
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
