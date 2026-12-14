import { describe, expect, it } from "vitest";
import { askErrorText, chatKey, historyFor, KEPT_MESSAGES, readChat, type ChatMessage } from "../src/lib/ask";

class FakeApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

describe("Ask AI conversation", () => {
  it("sends the newest messages back as text only", () => {
    const messages: ChatMessage[] = [
      { role: "user", text: "Is it real?" },
      { role: "assistant", text: "No.", links: [{ title: "Fact check", url: "https://example.org" }] },
    ];
    expect(historyFor(messages)).toEqual([
      { role: "user", text: "Is it real?" },
      { role: "assistant", text: "No." },
    ]);
    const many = Array.from({ length: KEPT_MESSAGES + 6 }, (_, i): ChatMessage => ({ role: i % 2 ? "assistant" : "user", text: `m${i}` }));
    expect(historyFor(many)).toHaveLength(KEPT_MESSAGES);
    expect(historyFor(many).at(-1)!.text).toBe(`m${KEPT_MESSAGES + 5}`);
  });

  it("keeps each review's conversation under its own key and reads it back safely", () => {
    expect(chatKey("abc")).toBe("troonooz.ask.abc");
    expect(readChat(null)).toEqual([]);
    expect(readChat("not json")).toEqual([]);
    expect(readChat(JSON.stringify([{ role: "user", text: "Hi" }, { role: "robot", text: "?" }, null]))).toEqual([{ role: "user", text: "Hi" }]);
  });

  it("explains when the computer's troonooz is too old for Ask AI", () => {
    expect(askErrorText(new FakeApiError("Unknown API route.", 404))).toMatch(/latest troonooz on your computer/);
    expect(askErrorText(new FakeApiError("The Anthropic API rate limit was reached.", 502))).toBe("The Anthropic API rate limit was reached.");
    expect(askErrorText("boom")).toMatch(/couldn't answer/);
  });
});
