/** Ask AI's conversation, kept on the iPhone for each review (pure parts, so they are unit-tested). */
import type { AskTurn } from "./types";

/** One message on the Ask AI screen: the reader's question, or troonooz's answer with the pages it used. */
export interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  links?: { title: string; url: string }[];
}

/** How many messages are kept for each review, and sent back with each question. */
export const KEPT_MESSAGES = 24;

/** Where a review's conversation is kept. */
export const chatKey = (reportId: string) => `troonooz.ask.${reportId}`;

/** The conversation as the server takes it: the newest messages, text only. */
export function historyFor(messages: ChatMessage[]): AskTurn[] {
  return messages.slice(-KEPT_MESSAGES).map((m) => ({ role: m.role, text: m.text }));
}

/** A kept conversation, read back; anything unreadable is dropped. */
export function readChat(raw: string | null): ChatMessage[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    return list
      .filter((m): m is ChatMessage => Boolean(m) && (m.role === "user" || m.role === "assistant") && typeof m.text === "string")
      .slice(-KEPT_MESSAGES);
  } catch {
    return [];
  }
}

/** What to say when a question couldn't be answered. */
export function askErrorText(err: unknown): string {
  // The client's errors (ApiError) carry the HTTP status and a message fit to show.
  if (err instanceof Error && typeof (err as { status?: unknown }).status === "number") {
    // A troonooz server from before Ask AI doesn't know the route.
    if ((err as unknown as { status: number }).status === 404 && /unknown api route/i.test(err.message)) {
      return "Ask AI needs the latest troonooz on your computer. Update it there (scripts\\windows\\update.cmd), then ask again.";
    }
    return err.message;
  }
  return "troonooz couldn't answer just now. Try again in a moment.";
}
