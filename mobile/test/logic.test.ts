import { describe, expect, it } from "vitest";
// The server's own sample reports, so the app is tested against the real report shape.
import { SAMPLE_NEWS_REPORT, SAMPLE_NOTHING_REPORT, SAMPLE_VENDOR_REPORT } from "../../src/analysis/demo";
import { scoreText, scoreTone, timeAgo } from "../src/lib/labels";
import { stepsFrom } from "../src/lib/progress";
import { incomingServer, normalizeServer, tokenKey } from "../src/lib/server";
import type { Colors } from "../src/lib/theme";
import { branchColor, buildTree } from "../src/lib/tree";
import type { JobEvent, Report } from "../src/lib/types";

const record = (report: unknown, extra: Record<string, unknown> = {}) => ({ id: "abc", report: report as Report, story: null, ...extra });

describe("server address", () => {
  it("cleans up what people type", () => {
    expect(normalizeServer("desktop-pk1.tail1.ts.net")).toBe("https://desktop-pk1.tail1.ts.net");
    expect(normalizeServer("  https://desktop-pk1.tail1.ts.net/#/phone ")).toBe("https://desktop-pk1.tail1.ts.net");
    expect(normalizeServer("192.168.1.20:8787")).toBe("http://192.168.1.20:8787");
    expect(normalizeServer("localhost:8787")).toBe("http://localhost:8787");
    expect(normalizeServer("my-pc:8787")).toBe("http://my-pc:8787");
    expect(normalizeServer("http://my-pc.local:8787/")).toBe("http://my-pc.local:8787");
  });

  it("rejects things that aren't web addresses", () => {
    for (const bad of ["", "   ", "javascript:alert(1)", "ftp://x.example", "https://user:pw@x.example", "https://"]) expect(normalizeServer(bad)).toBeNull();
  });

  it("keys tokens by server so one server's token never goes to another", () => {
    expect(tokenKey("https://a.ts.net")).toBe("token.a.ts.net");
    expect(tokenKey("http://192.168.1.2:8787")).toBe("token.192.168.1.2_8787");
    expect(tokenKey("https://a.ts.net")).not.toBe(tokenKey("https://b.ts.net"));
  });

  it("adopts a linked server when none is set, and asks before switching", () => {
    const link = encodeURIComponent("https://pc.tail1.ts.net");
    expect(incomingServer(decodeURIComponent(link), null)).toEqual({ action: "adopt", server: "https://pc.tail1.ts.net" });
    expect(incomingServer("https://pc.tail1.ts.net", "https://pc.tail1.ts.net").action).toBe("none");
    expect(incomingServer("https://evil.example", "https://pc.tail1.ts.net")).toEqual({ action: "confirm", server: "https://evil.example" });
    expect(incomingServer(undefined, "https://pc.tail1.ts.net").action).toBe("none");
    expect(incomingServer(["javascript:alert(1)"], null).action).toBe("none");
  });
});

describe("evidence tree", () => {
  for (const [name, report] of [
    ["news", SAMPLE_NEWS_REPORT],
    ["vendor", SAMPLE_VENDOR_REPORT],
    ["nothing to check", SAMPLE_NOTHING_REPORT],
  ] as const) {
    it(`builds a well-formed tree for the ${name} sample`, () => {
      const t = buildTree(record(report));
      expect(t.root.verdict.length).toBeGreaterThan(0);
      expect(t.root.headline).toBe(report.verdict.headline);
      expect(t.root.bullets.length).toBeLessThanOrEqual(3);
      const ids = t.topics.flatMap((topic) => [topic.id, ...topic.leaves.map((l) => l.id)]);
      expect(new Set(ids).size).toBe(ids.length);
      for (const topic of t.topics) {
        expect(topic.icon.length).toBeGreaterThan(0);
        expect(topic.leaves.length).toBeLessThanOrEqual(10);
      }
    });
  }

  it("shows each part of a seller check as its own branch, with the score at the top", () => {
    const t = buildTree(record(SAMPLE_VENDOR_REPORT));
    expect(t.topics.map((x) => x.id)).toEqual(expect.arrayContaining(["seller", "product", "red", "sources"]));
    expect(t.root.value).toBe(String(SAMPLE_VENDOR_REPORT.verdict.trust_score));
  });

  it("leads with why the score is what it is, then the worst concern", () => {
    const t = buildTree(record(SAMPLE_NEWS_REPORT));
    const r = SAMPLE_NEWS_REPORT;
    expect(t.root.bullets[0]).toBe(r.verdict.score_reason ?? expect.any(String));
    if (r.red_flags.length) expect(t.root.bullets.some((b) => b.startsWith("Concern: "))).toBe(true);
    // Red flags are listed most serious first.
    const red = t.topics.find((x) => x.id === "red");
    if (red && red.leaves.length > 1) {
      const order = ["Critical", "High", "Medium", "Low"];
      const ranks = red.leaves.map((l) => order.indexOf(l.badge!));
      expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
    }
  });

  it("keeps source links and lists the sources each claim cites", () => {
    const t = buildTree(record(SAMPLE_NEWS_REPORT));
    const sources = t.topics.find((x) => x.id === "sources")!;
    expect(sources.leaves[0]!.url).toBe(SAMPLE_NEWS_REPORT.sources[0]!.url);
    const claims = t.topics.find((x) => x.id === "news")!;
    const cited = SAMPLE_NEWS_REPORT.news!.claims.some((c) => c.source_urls.some((u) => SAMPLE_NEWS_REPORT.sources.some((s) => s.url === u)));
    expect(claims.leaves.some((l) => l.links?.length)).toBe(cited);
  });

  it("shows no number for nothing-to-check verdicts", () => {
    expect(buildTree(record(SAMPLE_NOTHING_REPORT)).root.value).toBe("–");
  });

  it("adds related checks of the same story, but not the check itself", () => {
    const story = {
      id: "s1",
      title: "Shark on the highway",
      checks: 3,
      members: [
        { id: "abc", created_at: "2026-11-01T00:00:00Z", headline: "This one", rating: "untrustworthy", trust_score: 10 },
        { id: "def", created_at: "2026-11-02T00:00:00Z", headline: "Earlier check", rating: "untrustworthy", trust_score: 12 },
      ],
    };
    const t = buildTree(record(SAMPLE_NEWS_REPORT, { story }));
    expect(t.topics.find((x) => x.id === "related")!.leaves.map((l) => l.reportId)).toEqual(["def"]);
  });

  it("gives information branches their own colours and judged branches their verdict colour", () => {
    const c = { tone: { good: "G", ok: "O", caution: "C", warn: "W", bad: "B", neutral: "N" }, hue: { sky: "S", violet: "V" } } as unknown as Colors;
    expect(branchColor({ id: "sources", tone: "neutral" }, c)).toBe("S");
    expect(branchColor({ id: "related", tone: "neutral" }, c)).toBe("V");
    expect(branchColor({ id: "red", tone: "bad" }, c)).toBe("B");
    expect(branchColor({ id: "green", tone: "good" }, c)).toBe("G");
  });
});

describe("labels and progress", () => {
  it("uses the trust score rubric's bands", () => {
    expect([90, 75, 55, 35, 10].map((s) => scoreTone(s))).toEqual(["good", "ok", "caution", "warn", "bad"]);
    expect(scoreTone(90, "unverifiable")).toBe("neutral");
    expect(scoreText(50, "nothing_to_check")).toBe("–");
  });

  it("says how long ago in plain words", () => {
    const now = Date.parse("2026-11-26T12:00:00Z");
    expect(timeAgo("2026-11-26T11:59:30Z", now)).toBe("just now");
    expect(timeAgo("2026-11-26T11:15:00Z", now)).toBe("45 min ago");
    expect(timeAgo("2026-11-25T12:00:00Z", now)).toBe("1 day ago");
  });

  it("turns job events into readable steps without repeats", () => {
    const at = "2026-11-26T12:00:00Z";
    const events: JobEvent[] = [
      { type: "progress", at, event: { type: "status", message: "Preparing evidence" } },
      { type: "progress", at, event: { type: "thinking" } },
      { type: "progress", at, event: { type: "thinking" } },
      { type: "progress", at, event: { type: "search", query: "shark highway" } },
      { type: "progress", at, event: { type: "results", count: 4 } },
      { type: "progress", at, event: { type: "fetch", url: "https://www.snopes.com/x" } },
    ];
    expect(stepsFrom(events).map((s) => s.text)).toEqual(["Preparing evidence", "Reading the material", "Searched: “shark highway”", "Reading snopes.com"]);
  });
});
