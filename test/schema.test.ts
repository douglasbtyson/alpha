import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { describe, expect, it } from "vitest";
import { SAMPLE_NEWS_REPORT, SAMPLE_NOTHING_REPORT, SAMPLE_VENDOR_REPORT } from "../src/analysis/demo.js";
import { SYSTEM_PROMPT } from "../src/analysis/prompts.js";
import { NO_REVIEWS, normalizeReport, ReportSchema, shownScore } from "../src/analysis/schema.js";
import { cleanPlatform, lessViral, onlyAboutBeingAnAd, titleWithoutViral, withoutDevice, withoutDeviceLead } from "../src/analysis/wording.js";

const UNSUPPORTED = ["minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf", "minLength", "maxLength", "minItems", "maxItems", "pattern"];

function walk(node: unknown, visit: (n: Record<string, unknown>, path: string) => void, path = "$"): void {
  if (Array.isArray(node)) node.forEach((n, i) => walk(n, visit, `${path}[${i}]`));
  else if (node && typeof node === "object") {
    visit(node as Record<string, unknown>, path);
    for (const [k, v] of Object.entries(node)) walk(v, visit, `${path}.${k}`);
  }
}

describe("report schema", () => {
  const schema = betaZodOutputFormat(ReportSchema).schema;

  it("is strict-mode compatible: closed objects with every property required", () => {
    walk(schema, (n, path) => {
      if (n.type === "object" && n.properties) {
        expect(n.additionalProperties, path).toBe(false);
        expect(new Set(n.required as string[]), path).toEqual(new Set(Object.keys(n.properties as object)));
      }
    });
  });

  it("uses no unsupported constraint keywords", () => {
    walk(schema, (n, path) => {
      for (const k of UNSUPPORTED) expect(k in n, `${path}.${k}`).toBe(false);
    });
  });

  it("keeps union-typed fields to the four optional sections", () => {
    let unions = 0;
    walk(schema, (n) => {
      if (Array.isArray(n.anyOf)) unions++;
    });
    expect(unions).toBe(4);
  });

  it("puts the verdict and the one-screen briefing first, in the order it shows, so they are written (and shown) first", () => {
    expect(Object.keys(schema.properties as object).slice(0, 7)).toEqual(["verdict", "portrait", "synopsis", "key_issues", "reviews", "summary", "background"]);
  });

  it("asks for a briefing that fits on one phone screen: synopsis, key issues with their sources, reviews, bottom line", () => {
    type Node = { description?: string; items?: Node; properties?: Record<string, Node>; $ref?: string };
    const defs = (schema as { $defs?: Record<string, Node> }).$defs ?? {};
    const deref = (n: Node): Node => (n.$ref ? deref(defs[n.$ref.replace("#/$defs/", "")]!) : n);
    const props = schema.properties as Record<string, Node>;
    expect(schema.required as string[]).toEqual(expect.arrayContaining(["synopsis", "key_issues", "reviews", "summary"]));
    expect(Object.keys(deref(props.key_issues!.items!).properties!)).toEqual(["label", "text", "signal", "source_url"]);
    expect(Object.keys(deref(props.reviews!).properties!)).toEqual(["kind", "source", "rating", "count", "tone", "text", "source_url"]);
    expect(props.key_issues!.description).toMatch(/at most 3/);
    expect(props.summary!.description).toMatch(/^The bottom line/);
    expect(SYSTEM_PROMPT).toMatch(/fits on one phone screen, under a single score/);
    expect(SYSTEM_PROMPT).toMatch(/1\. verdict\.headline[\s\S]*2\. synopsis[\s\S]*3\. key_issues[\s\S]*4\. reviews[\s\S]*5\. summary/);
  });

  it("tidies the briefing: at most three key issues with text, labels without colons, empty reviews as none", () => {
    const issue = (text: string, label = "Domain:") => ({ label, text: `  ${text} `, signal: "concern" as const, source_url: " https://example.org/a " });
    const r = normalizeReport({
      ...SAMPLE_VENDOR_REPORT,
      synopsis: "An iPhone screenshot of an ad for handbags at 90% off.",
      key_issues: [issue("One"), issue(" "), issue("Two", " Photos "), issue("Three"), issue("Four")],
      reviews: { ...SAMPLE_VENDOR_REPORT.reviews, text: "  " },
      summary: "  Don't buy.  ",
    });
    expect(r.synopsis).toBe("Ad for handbags at 90% off.");
    expect(r.key_issues.map((k) => [k.label, k.text, k.source_url])).toEqual([
      ["Domain", "One", "https://example.org/a"],
      ["Photos", "Two", "https://example.org/a"],
      ["Domain", "Three", "https://example.org/a"],
    ]);
    expect(r.reviews).toEqual(NO_REVIEWS);
    expect(r.summary).toBe("Don't buy.");
    expect(normalizeReport(SAMPLE_NEWS_REPORT).reviews).toEqual(SAMPLE_NEWS_REPORT.reviews);
  });

  it("asks for top alternatives (up to three trusted vendors) or trending posts (up to five), written after the sources, and tidies them", () => {
    const props = Object.keys((schema as { properties: Record<string, unknown> }).properties);
    expect(props.indexOf("alternatives")).toBeGreaterThan(props.indexOf("sources"));
    expect(JSON.stringify(schema)).toMatch(/Top Alternatives/);
    expect(JSON.stringify(schema)).toMatch(/Trending Posts/);
    expect(SYSTEM_PROMPT).toContain("Top Alternatives");
    expect(SYSTEM_PROMPT).toMatch(/long, trustworthy history/);
    expect(SYSTEM_PROMPT).toContain("Trending Posts");
    expect(SYSTEM_PROMPT).not.toContain("Similar Posts");
    expect(SYSTEM_PROMPT).toMatch(/Never make up a post or its link/);
    const alt = (name: string) => ({ name: ` ${name} `, why: " Better ", url: " https://example.org/x " });
    const list = [alt("A"), alt(" "), alt("B"), alt("C"), alt("D"), alt("E"), alt("F")];
    const r = normalizeReport({ ...SAMPLE_VENDOR_REPORT, alternatives: list });
    expect(r.alternatives).toEqual([
      { name: "A", why: "Better", url: "https://example.org/x" },
      { name: "B", why: "Better", url: "https://example.org/x" },
      { name: "C", why: "Better", url: "https://example.org/x" },
    ]);
    expect(normalizeReport({ ...SAMPLE_NEWS_REPORT, alternatives: list }).alternatives.map((a) => a.name)).toEqual(["A", "B", "C", "D", "E"]);
    // Reports stored before alternatives existed have none.
    expect(normalizeReport({ ...SAMPLE_NEWS_REPORT, alternatives: undefined } as never).alternatives).toEqual([]);
  });

  it("asks for a post review's top sources (up to three of its own sources) and tidies them", () => {
    expect(JSON.stringify(schema)).toMatch(/Top Sources/);
    expect(SYSTEM_PROMPT).toContain("Top Sources");
    const [a, b] = SAMPLE_NEWS_REPORT.sources.map((s) => s.url);
    const extra = { title: "More", url: "https://example.org/more", supports: "More." };
    const more = { ...SAMPLE_NEWS_REPORT, sources: [...SAMPLE_NEWS_REPORT.sources, extra, { ...extra, url: "https://example.org/fourth" }] };
    // Only its own sources, as written there, none twice, three at most.
    const r = normalizeReport({ ...more, top_sources: [` ${b}/ `, "https://elsewhere.example/x", b!, a!.replace("https://", "http://www."), "https://example.org/more", "https://example.org/fourth"] });
    expect(r.top_sources).toEqual([b, a, "https://example.org/more"]);
    // Something sold has Top Alternatives instead; reports from before top sources have none.
    expect(normalizeReport({ ...SAMPLE_VENDOR_REPORT, top_sources: SAMPLE_VENDOR_REPORT.sources.map((s) => s.url) }).top_sources).toEqual([]);
    expect(normalizeReport({ ...SAMPLE_NEWS_REPORT, top_sources: undefined } as never).top_sources).toEqual([]);
  });

  it("avoids the word viral in what people read", () => {
    expect(lessViral("The post went viral last week")).toBe("The post spread widely last week");
    expect(lessViral("Viral claim spreads virally")).toBe("Widely shared claim spreads widely");
    expect(lessViral("It is going viral again")).toBe("It is spreading widely again");
    expect(titleWithoutViral("Viral Shark Photo on I-95")).toBe("Shark Photo on I-95");
    expect(titleWithoutViral("Shark Photo Goes Viral")).toBe("Shark Photo Spreads Widely");
    const r = normalizeReport({ ...SAMPLE_NEWS_REPORT, synopsis: "A viral post.", content: { ...SAMPLE_NEWS_REPORT.content, subject: "Viral Shark on I-95" } });
    expect(r.synopsis).toBe("A widely shared post.");
    expect(r.content.subject).toBe("Shark on I-95");
  });

  it("asks for three questions to suggest under Ask AI, and tidies them", () => {
    const props = Object.keys((schema as { properties: Record<string, unknown> }).properties);
    expect(props).toContain("questions");
    expect(SYSTEM_PROMPT).toContain("Ask AI");
    const r = normalizeReport({ ...SAMPLE_NEWS_REPORT, questions: [" Is it real? ", "", "Did it go viral?", "Who took it?", "One more?"] });
    expect(r.questions).toEqual(["Is it real?", "Did it spread widely?", "Who took it?"]);
    expect(normalizeReport({ ...SAMPLE_NEWS_REPORT, questions: undefined } as never).questions).toEqual([]);
  });

  it("asks for other focuses for Refocus, and tidies them: none twice, none the review's own subject", () => {
    const props = Object.keys((schema as { properties: Record<string, unknown> }).properties);
    expect(props).toContain("other_foci");
    expect(SYSTEM_PROMPT).toContain("other_foci");
    const r = normalizeReport({
      ...SAMPLE_NEWS_REPORT,
      other_foci: [" The Flooded Highway Photo. ", "the flooded highway photo", "", "Shark on Flooded I-95", "Viral Account Posting It", "One More", "Too Many"],
    });
    expect(r.other_foci).toEqual(["The Flooded Highway Photo", "Account Posting It", "One More"]);
    expect(normalizeReport({ ...SAMPLE_NEWS_REPORT, other_foci: undefined } as never).other_foci).toEqual([]);
  });

  it("keeps a product page only for something sold, and only a web address", () => {
    expect(normalizeReport(SAMPLE_VENDOR_REPORT).product_page).toBe("https://luxebags-outlet.example/sale/designer-tote");
    expect(normalizeReport({ ...SAMPLE_VENDOR_REPORT, product_page: "luxebags-outlet.example" }).product_page).toBe("");
    expect(normalizeReport({ ...SAMPLE_NEWS_REPORT, product_page: "https://shop.example/item" }).product_page).toBe("");
    expect(normalizeReport({ ...SAMPLE_VENDOR_REPORT, product_page: undefined } as never).product_page).toBe("");
  });

  it("asks for green flags alongside red flags and drops empty ones", () => {
    expect((schema.required as string[])).toEqual(expect.arrayContaining(["red_flags", "green_flags"]));
    const r = normalizeReport({ ...SAMPLE_VENDOR_REPORT, green_flags: ["  Long track record ", " "] });
    expect(r.green_flags).toEqual(["Long track record"]);
  });

  it("drops empty background sections", () => {
    const r = normalizeReport({
      ...SAMPLE_NEWS_REPORT,
      background: { simple: "  Context.  ", sections: [{ title: "Who", body: "" }, ...SAMPLE_NEWS_REPORT.background.sections] },
    });
    expect(r.background.simple).toBe("Context.");
    expect(r.background.sections).toHaveLength(SAMPLE_NEWS_REPORT.background.sections.length);
  });

  it("accepts the sample reports", () => {
    expect(ReportSchema.safeParse(SAMPLE_NEWS_REPORT).success).toBe(true);
    expect(ReportSchema.safeParse(SAMPLE_VENDOR_REPORT).success).toBe(true);
    expect(ReportSchema.safeParse(SAMPLE_NOTHING_REPORT).success).toBe(true);
  });

  it("asks for the reasons behind every score", () => {
    const verdict = (schema.properties as Record<string, { properties: object; required: string[] }>).verdict!;
    expect(verdict.required).toEqual(expect.arrayContaining(["score_reason", "would_raise"]));
  });

  it("asks for findings that fit on one line of a phone, and a few words on why for the card", () => {
    const verdict = (schema.properties as Record<string, { properties: Record<string, { description?: string }>; required: string[] }>).verdict!;
    expect(verdict.required).toContain("points");
    expect(verdict.properties.points!.description).toMatch(/2-5 words/);
    expect(JSON.stringify(schema).match(/one line of a phone/g)!.length).toBeGreaterThanOrEqual(6);
    expect(SYSTEM_PROMPT).toMatch(/as a bullet on one line of a phone/);
    const r = normalizeReport({ ...SAMPLE_VENDOR_REPORT, verdict: { ...SAMPLE_VENDOR_REPORT.verdict, points: [" A ", "", "B", "C"] } });
    expect(r.verdict.points).toEqual(["A", "B"]);
  });

  it("pins 'nothing to verify' verdicts to a neutral score with nothing to raise", () => {
    const r = normalizeReport({
      ...SAMPLE_NOTHING_REPORT,
      verdict: { ...SAMPLE_NOTHING_REPORT.verdict, trust_score: 91, would_raise: "More sources" },
    });
    expect(r.verdict).toMatchObject({ rating: "nothing_to_check", trust_score: 50, would_raise: "" });
  });

  it("gives a true story with the wrong date at least 50, and says so in a few words", () => {
    const misdated = (over: Partial<typeof SAMPLE_NEWS_REPORT.verdict>) =>
      normalizeReport({ ...SAMPLE_NEWS_REPORT, verdict: { ...SAMPLE_NEWS_REPORT.verdict, true_story_wrong_date: true, tag: "", ...over } }).verdict;
    expect(misdated({ rating: "untrustworthy", trust_score: 20 })).toMatchObject({ rating: "mixed", trust_score: 50, tag: "True story • wrong date" });
    expect(misdated({ rating: "questionable", trust_score: 45, tag: "True story - wrong date." })).toMatchObject({ rating: "mixed", trust_score: 50, tag: "True story • wrong date" });
    // Already at or above the floor: left as it is.
    expect(misdated({ rating: "mostly_trustworthy", trust_score: 72, tag: "Real event · old date" })).toMatchObject({ rating: "mostly_trustworthy", trust_score: 72, tag: "Real event • old date" });
    // Anything else keeps Claude's score.
    expect(normalizeReport(SAMPLE_NEWS_REPORT).verdict).toMatchObject({ rating: "untrustworthy", trust_score: 8, true_story_wrong_date: false });
  });

  it("asks for a short headline-style title and the verdict in a few words, first in the verdict", () => {
    const verdict = (schema.properties as Record<string, { properties: Record<string, { description?: string }> }>).verdict!;
    expect(Object.keys(verdict.properties)[0]).toBe("true_story_wrong_date");
    expect(verdict.properties.tag!.description).toContain("True story • wrong date");
    expect(SYSTEM_PROMPT).toContain("scores at least 50");
    const content = (schema.properties as Record<string, { properties: Record<string, { description?: string }> }>).content!;
    expect(content.properties.subject!.description).toContain("Dallas Airport iPad Theft");
    expect(content.properties.subject!.description).toContain("No kind of thing before it");
  });

  it("normalizeReport clamps and rounds scores and drops empty source URLs", () => {
    const r = normalizeReport({
      ...SAMPLE_NEWS_REPORT,
      verdict: { ...SAMPLE_NEWS_REPORT.verdict, trust_score: 140.6 },
      news: { ...SAMPLE_NEWS_REPORT.news!, score: -5 },
      media: { items: [{ ...SAMPLE_NEWS_REPORT.media!.items[0]!, authenticity_score: 42.4 }] },
      sources: [...SAMPLE_NEWS_REPORT.sources, { title: "x", url: " ", supports: "" }],
    });
    expect(r.verdict.trust_score).toBe(100);
    expect(r.news!.score).toBe(0);
    expect(r.media!.items[0]!.authenticity_score).toBe(42);
    expect(r.sources).toHaveLength(SAMPLE_NEWS_REPORT.sources.length);
  });
});

describe("shown score", () => {
  it("weights scores upward so 50 reads as 75, keeping 0 and 100", () => {
    expect([0, 8, 30, 50, 60, 70, 90, 100].map(shownScore)).toEqual([0, 12, 45, 75, 80, 85, 95, 100]);
    expect([-1, 101, Number.NaN].map(shownScore)).toEqual([0, 100, 0]);
  });
});

describe("report wording", () => {
  it("never calls the material an iPhone screenshot", () => {
    for (const [input, out] of [
      ["iPhone screenshot of an Instagram reel about tariffs", "Instagram reel about tariffs"],
      ["An iPhone screenshot showing a TikTok video", "TikTok video"],
      ["iPhone screenshot: Facebook ad for cheap sneakers", "Facebook ad for cheap sneakers"],
      ["Instagram post (iPhone screenshot)", "Instagram post"],
      ["Reddit thread, screenshot from an iPhone", "Reddit thread"],
      ["Facebook ad for iPhone 17 cases", "Facebook ad for iPhone 17 cases"],
    ] as const) {
      expect(withoutDevice(input)).toBe(out);
    }
    expect(cleanPlatform("iPhone screenshot")).toBe("");
    expect(cleanPlatform("Instagram")).toBe("Instagram");
    expect(withoutDeviceLead("An iPhone screenshot of a news article about a storm.")).toBe("News article about a storm.");
    // Later mentions can be part of what the material shows.
    expect(withoutDeviceLead("A Facebook post sharing a screenshot of a tweet.")).toBe("A Facebook post sharing a screenshot of a tweet.");

    const r = normalizeReport({
      ...SAMPLE_NEWS_REPORT,
      content: {
        ...SAMPLE_NEWS_REPORT.content,
        platform: "iPhone screenshot",
        subject: "iPhone screenshot of a Facebook post",
        description: "An iPhone screenshot of a Facebook post claiming a shark swam on I-95.",
      },
    });
    expect(r.content.platform).toBe("");
    expect(r.content.subject).toBe("Facebook post");
    expect(r.content.description).toBe("Facebook post claiming a shark swam on I-95.");
  });

  it("asks for American English and no mention of the screenshot or the phone", () => {
    expect(SYSTEM_PROMPT).toMatch(/American English/);
    expect(SYSTEM_PROMPT).toMatch(/Don't call the material a screenshot/);
    // A paid or sponsored post isn't held against the material by itself.
    expect(SYSTEM_PROMPT).toMatch(/Being an ad is not a red flag and never lowers the score/);
    expect(SYSTEM_PROMPT).toMatch(/don't explain how you can tell it is an ad/);
  });

  it("asks for heavy weight on long-established brands and many good reviews", () => {
    expect(SYSTEM_PROMPT).toMatch(/Established brands and solid reviews count for a lot/);
    expect(SYSTEM_PROMPT).toMatch(/Established brands and reviews: when the material really comes from a long-established brand/);
    // Scammers borrow famous names: the brand has to be the real one.
    expect(SYSTEM_PROMPT).toMatch(/an impersonation is judged as the scam it is/);
  });
});

describe("lines that only say it's an ad", () => {
  it("knows a line that only says it's an ad, or how one can tell", () => {
    for (const line of [
      "Sponsored post",
      "It's an ad",
      "Paid promotion",
      "Marked Sponsored with a Shop Now button",
      "\u2018Sponsored\u2019 label under the account name",
      "Instagram's Sponsored tag",
      "Boosted Facebook post",
      "Paid partnership label",
    ]) {
      expect(onlyAboutBeingAnAd(line), line).toBe(true);
    }
    expect(onlyAboutBeingAnAd("Paid ad", "Marked Sponsored with a Shop Now button")).toBe(true);
  });

  it("keeps anything that says more, and lines with no ad words", () => {
    for (const line of [
      "Undisclosed paid promotion",
      "Ads from a week-old page",
      "Ad dressed up as news",
      "Paid post, not disclosed",
      "Fake celebrity endorsement ad",
      "Promotional pricing too good to be true",
      "Shop Now button",
      "Store domain is 3 weeks old",
      "",
    ]) {
      expect(onlyAboutBeingAnAd(line), line).toBe(false);
    }
    expect(onlyAboutBeingAnAd("Advertiser", "Nike, in business since 1964")).toBe(false);
  });

  it("leaves them out of flags, key issues, findings and verdict points", () => {
    const base = SAMPLE_VENDOR_REPORT;
    const r = normalizeReport({
      ...base,
      verdict: { ...base.verdict, points: ["Sponsored post", ...base.verdict.points] },
      key_issues: [{ label: "Paid ad", text: "Marked Sponsored with a Shop Now button", signal: "concern", source_url: "" }, ...base.key_issues],
      red_flags: [
        { severity: "low", category: "vendor", description: "Paid sponsored advertisement", short: "Sponsored ad" },
        { severity: "high", category: "vendor", description: "Ads from a week-old page", short: "Sponsored post" },
        ...base.red_flags,
      ],
      green_flags: ["Clearly labeled as sponsored", "Ships from a real warehouse"],
      vendor: base.vendor && { ...base.vendor, red_flags: ["Sponsored ad", ...base.vendor.red_flags] },
      media: {
        items: [
          {
            ref: "img1",
            label: "Ad photo",
            rating: "likely_authentic",
            authenticity_score: 80,
            ai_generated_likelihood: "low",
            manipulation_likelihood: "low",
            findings: [
              { observation: "'Sponsored' label below the account name", signal: "neutral" },
              { observation: "Logo matches the brand's own site", signal: "authentic" },
            ],
            provenance: "",
          },
        ],
      },
    });
    expect(r.verdict.points).toEqual(base.verdict.points.slice(0, 2));
    expect(r.key_issues.map((k) => k.label)).not.toContain("Paid ad");
    expect(r.red_flags.map((f) => f.description)).toEqual(["Ads from a week-old page", ...base.red_flags.map((f) => f.description)]);
    // A kept flag whose short label only says "ad" shows the whole flag instead.
    expect(r.red_flags[0]!.short).toBe("");
    expect(r.green_flags).toEqual(["Ships from a real warehouse"]);
    expect(r.vendor!.red_flags).toEqual(base.vendor!.red_flags);
    expect(r.media!.items[0]!.findings.map((f) => f.observation)).toEqual(["Logo matches the brand's own site"]);
  });
});
