import { describe, expect, it } from "vitest";
import { loggingFetch } from "../src/analysis/apilog.js";

describe("Claude API error log", () => {
  it("says why the API made us wait, and leaves the answer readable", async () => {
    const lines: string[] = [];
    const body = JSON.stringify({ type: "error", error: { type: "rate_limit_error", message: "Input tokens per minute exceeded." } });
    const base = (async () =>
      new Response(body, {
        status: 429,
        headers: { "retry-after": "18", "anthropic-ratelimit-input-tokens-remaining": "0", "request-id": "req_1" },
      })) as typeof fetch;
    const res = await loggingFetch((l) => lines.push(l), base)("https://api.example/v1/messages");
    expect(lines[0]).toBe(
      "[troonooz] Claude API answered HTTP 429, asks to wait 18s (input tokens left 0): rate_limit_error: Input tokens per minute exceeded. [request req_1]",
    );
    expect(await res.json()).toMatchObject({ error: { type: "rate_limit_error" } });
  });

  it("stays quiet when all is well", async () => {
    const lines: string[] = [];
    await loggingFetch((l) => lines.push(l), (async () => new Response("{}")) as typeof fetch)("https://api.example/v1/messages");
    expect(lines).toEqual([]);
  });
});
