/**
 * Push notifications to the troonooz iPhone app through Expo's push service: when a check started
 * from the iPhone finishes, the phone shows its verdict even if you stayed in another app.
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Job, MatchInfo } from "./jobs.js";
import type { RecordSummary } from "./store.js";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const TOKEN_RE = /^Expo(?:nent)?PushToken\[[A-Za-z0-9_-]{8,}\]$/;

export function isPushToken(token: unknown): token is string {
  return typeof token === "string" && TOKEN_RE.test(token);
}

export interface PushMessage {
  title: string;
  body: string;
  /** What the app opens when the notification is tapped. */
  data: { reportId?: string; jobId?: string };
}

const VERDICT: Record<string, string> = {
  trustworthy: "Trustworthy",
  mostly_trustworthy: "Mostly trustworthy",
  mixed: "Mixed",
  questionable: "Questionable",
  untrustworthy: "Untrustworthy",
  unverifiable: "Unverifiable",
  nothing_to_check: "Nothing to verify",
};

function verdictTitle(rating: string, score: number): string {
  const label = VERDICT[rating] ?? rating;
  return rating === "nothing_to_check" ? label : `${label} · ${score}`;
}

/** The notification for a finished check, or null while it is still running. */
export function finishedMessage(job: Job, summary: (id: string) => RecordSummary | null): PushMessage | null {
  if (job.status === "done") {
    const s = summary(job.id);
    if (!s) return { title: "troonooz: check finished", body: "Tap to see the result.", data: { reportId: job.id } };
    return { title: verdictTitle(s.rating, s.trust_score), body: s.headline, data: { reportId: job.id } };
  }
  if (job.status === "matched") {
    const e = job.events.find((x) => x.type === "match");
    const m: MatchInfo | undefined = e && e.type === "match" ? e.match : undefined;
    if (!m) return null;
    return { title: `Checked before: ${verdictTitle(m.rating, m.trust_score)}`, body: m.headline, data: { reportId: m.id } };
  }
  if (job.status === "error") {
    const e = job.events.find((x) => x.type === "error");
    return { title: "troonooz couldn't finish the check", body: e && e.type === "error" ? e.message : "Something went wrong.", data: { jobId: job.id } };
  }
  return null;
}

export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** The iPhones to notify (Expo push tokens), kept in data/devices.json. */
export class PushNotifier {
  private readonly file: string;
  private tokens = new Map<string, { added_at: string; platform: string }>();

  constructor(
    dataDir: string,
    private readonly fetchImpl: FetchLike = fetch as unknown as FetchLike,
    private readonly log: (m: string) => void = (m) => console.log(m),
  ) {
    this.file = join(dataDir, "devices.json");
  }

  async init(): Promise<void> {
    try {
      const saved = JSON.parse(await readFile(this.file, "utf8")) as Record<string, { added_at: string; platform: string }>;
      for (const [token, info] of Object.entries(saved)) if (isPushToken(token)) this.tokens.set(token, info);
    } catch {
      // No devices yet.
    }
  }

  get count(): number {
    return this.tokens.size;
  }

  has(token: string): boolean {
    return this.tokens.has(token);
  }

  async add(token: string, platform: string): Promise<void> {
    if (this.tokens.has(token)) return;
    this.tokens.set(token, { added_at: new Date().toISOString(), platform: platform.slice(0, 20) });
    await this.save();
  }

  async remove(token: string): Promise<void> {
    if (this.tokens.delete(token)) await this.save();
  }

  private async save(): Promise<void> {
    await mkdir(join(this.file, ".."), { recursive: true });
    const tmp = `${this.file}.tmp`;
    await writeFile(tmp, JSON.stringify(Object.fromEntries(this.tokens), null, 2));
    await rename(tmp, this.file);
  }

  /** Sends to every registered iPhone; forgets ones Apple says no longer have the app. Never throws. */
  async send(message: PushMessage): Promise<void> {
    const tokens = [...this.tokens.keys()];
    if (!tokens.length) return;
    try {
      const res = await this.fetchImpl(EXPO_PUSH_URL, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify(tokens.map((to) => ({ to, title: message.title, body: message.body, data: message.data, sound: "default", priority: "high" }))),
      });
      if (!res.ok) {
        this.log(`[troonooz] push notification failed: HTTP ${res.status}`);
        return;
      }
      const body = (await res.json()) as { data?: Array<{ status: string; details?: { error?: string } }> };
      for (const [i, ticket] of (body.data ?? []).entries()) {
        if (ticket.status === "error" && ticket.details?.error === "DeviceNotRegistered" && tokens[i]) await this.remove(tokens[i]);
      }
    } catch (err) {
      this.log(`[troonooz] push notification failed: ${(err as Error).message}`);
    }
  }
}
