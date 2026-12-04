/**
 * Notes in the server log every time the Claude API answers with an error, such as a rate limit
 * (429) or "overloaded" (529). The SDK waits and retries those by itself, which shows up only as a
 * long pause before Claude starts; this line says why.
 */

const LIMIT_HEADERS: Array<[string, string]> = [
  ["anthropic-ratelimit-requests-remaining", "requests left"],
  ["anthropic-ratelimit-input-tokens-remaining", "input tokens left"],
  ["anthropic-ratelimit-output-tokens-remaining", "output tokens left"],
];

/** A fetch for the Anthropic client that logs each non-OK answer (status, wait, limits, the API's message). */
export function loggingFetch(log: (line: string) => void, base: typeof fetch = fetch): typeof fetch {
  return async (input, init) => {
    const res = await base(input, init);
    if (!res.ok) {
      const h = res.headers;
      let message = "";
      try {
        const body = JSON.parse(await res.clone().text()) as { error?: { type?: string; message?: string } };
        message = [body.error?.type, body.error?.message].filter(Boolean).join(": ");
      } catch {
        // Not JSON; the status says enough.
      }
      const limits = LIMIT_HEADERS.map(([name, label]) => (h.get(name) !== null ? `${label} ${h.get(name)}` : null)).filter(Boolean);
      const retryAfter = h.get("retry-after");
      log(
        `[troonooz] Claude API answered HTTP ${res.status}` +
          (retryAfter ? `, asks to wait ${retryAfter}s` : "") +
          (limits.length ? ` (${limits.join(", ")})` : "") +
          (message ? `: ${message.slice(0, 240)}` : "") +
          (h.get("request-id") ? ` [request ${h.get("request-id")}]` : ""),
      );
    }
    return res;
  };
}
