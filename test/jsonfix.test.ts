import { describe, expect, it } from "vitest";
import { SAMPLE_NEWS_REPORT } from "../src/analysis/demo.js";
import { repairJsonText } from "../src/analysis/jsonfix.js";

const fixed = (text: string): unknown => JSON.parse(repairJsonText(text) ?? "null");

describe("fixing Claude's small JSON slips in a report", () => {
  it("leaves valid JSON as it is", () => {
    expect(fixed(JSON.stringify(SAMPLE_NEWS_REPORT))).toEqual(SAMPLE_NEWS_REPORT);
    expect(fixed(JSON.stringify(SAMPLE_NEWS_REPORT, null, 2))).toEqual(SAMPLE_NEWS_REPORT);
    const tricky = { a: 'He said "hi", \\ "bye"', b: ["x", "line\nbreak", "caf\u00e9 \u{1F600}", 'ends with a quote"'], c: { d: null, e: true, f: -1.5e3, g: [] } };
    expect(fixed(JSON.stringify(tricky))).toEqual(tricky);
  });

  it("escapes quotes inside a text that Claude left unescaped", () => {
    expect(fixed('{"headline": "Post says "free iPhones" for all", "score": 12}')).toEqual({ headline: 'Post says "free iPhones" for all', score: 12 });
    expect(fixed('{"a": "He said "no, never", then left", "b": "ok"}')).toEqual({ a: 'He said "no, never", then left', b: "ok" });
    expect(fixed('{"a": "Labels "new", "used" appear", "b": 2}')).toEqual({ a: 'Labels "new", "used" appear', b: 2 });
    expect(fixed('{"flags": ["Claims "100% legit"", "New page"], "n": 1}')).toEqual({ flags: ['Claims "100% legit"', "New page"], n: 1 });
    expect(fixed('{"a": "Says "yes". Then "no"!"}')).toEqual({ a: 'Says "yes". Then "no"!' });
  });

  it("fixes escapes JSON doesn't have, and raw line breaks and tabs inside a text", () => {
    expect(fixed('{"a": "It\\\'s here", "b": "C:\\Users\\dougl", "c": "\\-5 \\* 2", "d": "bad \\u00zz"}')).toEqual({
      a: "It's here",
      b: "C:\\Users\\dougl",
      c: "-5 * 2",
      d: "bad \\u00zz",
    });
    expect(fixed('{"a": "line one\nline two\ttab\r", "b": ["x\u0001"]}')).toEqual({ a: "line one\nline two\ttab\r", b: ["x\u0001"] });
  });

  it("drops a comma before a closing bracket, and anything after the report", () => {
    expect(fixed('{"a": [1, 2, ], "b": {"c": 1,}, }')).toEqual({ a: [1, 2], b: { c: 1 } });
    expect(fixed('{"a": 1}}\n')).toEqual({ a: 1 });
  });

  it("fixes a whole report with several slips", () => {
    const report = structuredClone(SAMPLE_NEWS_REPORT) as unknown as { verdict: { headline: string; summary: string } };
    report.verdict.headline = 'Post\'s "storm shark" photo is from 2011';
    report.verdict.summary = "First line.\nSecond line.";
    const text = JSON.stringify(report)
      .replace('Post\'s \\"storm shark\\" photo', 'Post\\\'s "storm shark" photo')
      .replace("First line.\\nSecond line.", "First line.\nSecond line.");
    expect(() => JSON.parse(text)).toThrow();
    expect(fixed(text)).toEqual(report);
  });

  it("doesn't guess when what follows a quote could be JSON", () => {
    // A doubled comma, a missing comma before a key, and a cut-off report stay unreadable: Claude is asked again.
    for (const text of ['{"verdict": {"rating": "mixed",, "x"}}', '{"a": "x" "b": 1}', '{"a": "x", "b": "cut off']) {
      const out = repairJsonText(text);
      expect(() => JSON.parse(out ?? "")).toThrow();
    }
  });

  it("only takes an object", () => {
    expect(repairJsonText("[1, 2]")).toBeNull();
    expect(repairJsonText('"text"')).toBeNull();
    expect(repairJsonText("   ")).toBeNull();
  });
});
