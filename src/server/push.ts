/**
 * Push notifications to the troonooz iPhone app through Expo's push service: when a review starts
 * from Back Tap the phone says so at once, then while it runs shows what it's doing at each stage,
 * then the verdict, even if you stayed in another app. A review keeps a single notification: each
 * update replaces the last, and tapping it opens the review in troonooz.
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { alertLines } from "../analysis/alerts.js";
import type { ProgressEvent } from "../analysis/analyzer.js";
import type { ReportDraft } from "../analysis/draft.js";
import { shownScore } from "../analysis/schema.js";
import type { Job, JobEvent, MatchInfo } from "./jobs.js";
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
  /** Notifications with the same key replace each other on the iPhone (one per check). */
  replaces?: string;
  /** No sound: for "still checking" updates. The verdict plays the sound. */
  quiet?: boolean;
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
  return rating === "nothing_to_check" ? label : `${label} · ${shownScore(score)}`;
}

/**
 * The verdict, sent as soon as Claude has written it (it writes the verdict first), before the rest
 * of the report: it is the answer, so it plays the sound. Null until the verdict is written in full.
 * Tapping it opens the review, which finishes in the app.
 */
export function earlyVerdictMessage(job: Job, draft: ReportDraft): PushMessage | null {
  if (!draft.settled || draft.rating === null || draft.trust_score === null || !draft.headline.trim()) return null;
  return { title: verdictTitle(draft.rating, draft.trust_score), body: withAlertLines(job, draft.headline.trim()), data: { jobId: job.id }, replaces: job.id };
}

/**
 * A notification's text with what the review knows that changes everything under it, each on a line
 * of its own ("⚠️ False claim: Shark swam on I-95"; the owner asked for these on the banner in
 * December 2026). For a stage update they come first, since the banner shows only a few lines.
 */
export function withAlertLines(job: Job, text: string, first = false): string {
  const lines = alertLines(job.alerts);
  return (first ? [...lines, text] : [text, ...lines]).filter(Boolean).join("\n");
}

/** A notification's first line: the verdict's headline, without the alerts under it. */
export const firstLine = (body: string) => body.split("\n")[0] ?? "";

/** The notification for a finished review, or null while it is still running. */
export function finishedMessage(job: Job, summary: (id: string) => RecordSummary | null): PushMessage | null {
  if (job.status === "done") {
    const s = summary(job.id);
    if (!s) return { title: "troonooz: review finished", body: "Tap to see the result.", data: { reportId: job.id } };
    return { title: verdictTitle(s.rating, s.trust_score), body: withAlertLines(job, s.headline), data: { reportId: job.id } };
  }
  if (job.status === "matched") {
    const e = job.events.find((x) => x.type === "match");
    const m: MatchInfo | undefined = e && e.type === "match" ? e.match : undefined;
    if (!m) return null;
    return { title: `Reviewed before: ${verdictTitle(m.rating, m.trust_score)}`, body: m.headline, data: { reportId: m.id } };
  }
  if (job.status === "error") {
    const e = job.events.find((x) => x.type === "error");
    // Cancelled in the app: the notification just says so, quietly, in place of "Analyzing…".
    // Nothing to verify: it was stopped and nothing kept, and the notice says only this (the owner asked for these words in December 2026).
    if (e && e.type === "error" && e.code === "irrelevant") return { title: "Review irrelevant", body: "", data: {}, quiet: true };
    if (e && e.type === "error" && e.code === "cancelled") return { title: "Review cancelled", body: "You cancelled this review in troonooz.", data: { jobId: job.id }, quiet: true };
    return { title: "troonooz couldn't finish the review", body: e && e.type === "error" ? e.message : "Something went wrong.", data: { jobId: job.id } };
  }
  return null;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** What a stage of a running check looks like in its notification (the app's progress list says the same). */
export function stageText(event: ProgressEvent): string | null {
  switch (event.type) {
    case "status":
      return event.message;
    case "thinking":
      return "Reading the material";
    case "search":
      return `Searched: “${event.query}”`;
    case "fetch":
      return `Reading ${hostOf(event.url)}`;
    case "zoom":
      return `Zoomed into ${event.image}: ${event.reason}`;
    case "lookup":
      return `Looked up earlier findings: “${event.query}”`;
    case "writing":
      return "Writing the report";
    case "fallback":
      return `Continued on ${event.to}`;
    default:
      return null;
  }
}

function elapsedText(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** The "still analyzing" notification: how long the review has run and what it's doing now. (The owner chose "Analyzing" for these.) */
export function stageMessage(job: Job, stage: string, now = Date.now()): PushMessage {
  return { title: `Analyzing · ${elapsedText(now - job.createdAt)}`, body: withAlertLines(job, stage, true), data: { jobId: job.id }, replaces: job.id, quiet: true };
}

/**
 * The banner sent the moment a Back Tap screenshot starts uploading, before it has arrived (the owner
 * asked for this, in these words, in December 2026). The review is already set up, so tapping it opens
 * the review's page, which fills in as the review starts. "Analyzing…" replaces it once the screenshot
 * is in.
 */
export const RECEIVING_TITLE = "Tap for troonooz review";

export function receivingMessage(job: Job): PushMessage {
  return { title: RECEIVING_TITLE, body: "", data: { jobId: job.id }, replaces: job.id, quiet: true };
}

/** What the first notification says (the owner chose these words, and the ice cream, in December 2026). */
export const STARTED_BODY = "troonooz is evaluating your screenshot. Tap to get the full review";

/**
 * The notification that pops up as soon as a check from Back Tap starts. It comes from troonooz, so
 * tapping it opens the check in the app (a Shortcut's own Show Notification opens the Shortcuts app).
 */
export function startedMessage(job: Job): PushMessage {
  return { title: "Analyzing…", body: STARTED_BODY, data: { jobId: job.id }, replaces: job.id, quiet: true };
}

/** How long the last update gets to arrive before the verdict, so it can't land after it and replace it. */
const SETTLE_MS = 1500;

export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** An iPhone to notify, and whose it is (null or absent: the owner's). */
interface Device {
  added_at: string;
  platform: string;
  person?: string | null;
}

/**
 * The iPhones to notify (Expo push tokens), kept in data/devices.json. Each person's iPhones only
 * hear about their own reviews.
 */
export class PushNotifier {
  private readonly file: string;
  private tokens = new Map<string, Device>();

  constructor(
    dataDir: string,
    private readonly fetchImpl: FetchLike = fetch as unknown as FetchLike,
    private readonly log: (m: string) => void = (m) => console.log(m),
  ) {
    this.file = join(dataDir, "devices.json");
  }

  async init(): Promise<void> {
    try {
      const saved = JSON.parse(await readFile(this.file, "utf8")) as Record<string, Device>;
      for (const [token, info] of Object.entries(saved)) if (isPushToken(token)) this.tokens.set(token, info);
    } catch {
      // No devices yet.
    }
  }

  get count(): number {
    return this.tokens.size;
  }

  /** How many of this person's iPhones are registered (null: the owner's). */
  countFor(person: string | null): number {
    let n = 0;
    for (const d of this.tokens.values()) if ((d.person ?? null) === person) n++;
    return n;
  }

  has(token: string): boolean {
    return this.tokens.has(token);
  }

  /** Registers an iPhone for a person (null: the owner); an iPhone that changed hands follows its new person. */
  async add(token: string, platform: string, person: string | null = null): Promise<void> {
    const known = this.tokens.get(token);
    if (known && (known.person ?? null) === person) return;
    this.tokens.set(token, { added_at: known?.added_at ?? new Date().toISOString(), platform: platform.slice(0, 20), ...(person ? { person } : {}) });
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

  /**
   * Sends to the iPhones of the person whose review it is (null: the owner's; undefined: every iPhone);
   * forgets ones Apple says no longer have the app. Never throws.
   */
  async send(message: PushMessage, person?: string | null): Promise<void> {
    const tokens = [...this.tokens.entries()].filter(([, d]) => person === undefined || (d.person ?? null) === person).map(([t]) => t);
    if (!tokens.length) return;
    try {
      const res = await this.fetchImpl(EXPO_PUSH_URL, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify(
          tokens.map((to) => ({
            to,
            title: message.title,
            // A banner can be just its title ("Tap for troonooz review").
            ...(message.body ? { body: message.body } : {}),
            data: message.data,
            priority: "high",
            ...(message.quiet ? {} : { sound: "default" }),
            // apns-collapse-id on iOS: replaces the notification already on screen with the same key.
            ...(message.replaces ? { collapseId: message.replaces } : {}),
          })),
        ),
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

  /**
   * While a check runs, keeps one notification on the iPhone for it. `opening` (if given) is sent
   * straight away. Then, if `gapMs` is above 0, an "Analyzing · 24s / Searched: …" update replaces it
   * whenever the check reaches a new stage, at most every `gapMs`, so the banner pops back up as the
   * check moves on. The moment the review knows something that changes everything (a false claim, an
   * untrustworthy seller: `alerts` on the job), the notification is sent again with it, without
   * waiting for the next stage, and quietly once the verdict is out. Without an opening, the first update waits `firstAfterMs`, so instant answers only
   * get the verdict. As soon as Claude has written the verdict (before the rest of the report), it is
   * sent, with the sound, and the stage updates stop, so it stays on screen. Call stop() when the
   * check ends, before sending the finished verdict (which replaces it); stop() says which early
   * verdict was sent, if any, so the finished one can replace it quietly when it says the same.
   */
  followStages(job: Job, gapMs: number, opts: { opening?: PushMessage; firstAfterMs?: number } = {}): { stop(): Promise<{ early: PushMessage | null }> } {
    let pending: string | null = null;
    let early: PushMessage | null = null;
    let lastText: string | null = null;
    let lastSentAt = 0;
    let nextAt = Date.now() + (opts.firstAfterMs ?? Math.min(gapMs, 2000));
    let timer: NodeJS.Timeout | null = null;
    let sending: Promise<void> = Promise.resolve();
    let stopped = false;
    const settleMs = gapMs > 0 ? Math.min(SETTLE_MS, gapMs) : SETTLE_MS;

    if (opts.opening) {
      const opening = opts.opening;
      lastSentAt = Date.now();
      nextAt = lastSentAt + gapMs;
      sending = this.send(opening, job.person);
    }

    const flush = () => {
      timer = null;
      // Not once it has ended (cancelled, say): its own last notification stands.
      if (stopped || pending === null || job.status !== "running") return;
      const text = pending;
      pending = null;
      lastText = text;
      lastSentAt = Date.now();
      nextAt = lastSentAt + gapMs;
      const message = stageMessage(job, text, lastSentAt);
      sending = sending.then(() => this.send(message, job.person));
    };
    const onEvent = (e: JobEvent, transient?: boolean) => {
      if (stopped || e.type !== "progress") return;
      // Drafts of the report stream in a few times a second: the first one with the whole verdict
      // written goes to the iPhone straight away.
      if (e.event.type === "draft") {
        const message = early ? null : earlyVerdictMessage(job, e.event.draft);
        if (!message) return;
        early = message;
        pending = null;
        if (timer) clearTimeout(timer);
        timer = null;
        lastSentAt = Date.now();
        sending = sending.then(() => this.send(message, job.person));
        return;
      }
      // Once the verdict is out, it stays on screen until the finished report replaces it.
      if (early || transient || gapMs <= 0) return;
      const text = stageText(e.event);
      if (!text || text === (pending ?? lastText)) return;
      pending = text;
      timer ??= setTimeout(flush, Math.max(0, nextAt - Date.now()));
    };
    job.on("event", onEvent);
    // Something that changes everything has just become known: the banner says so at once.
    let lastDraft: ReportDraft | null = null;
    const onDraft = (e: JobEvent) => {
      if (e.type === "progress" && e.event.type === "draft") lastDraft = e.event.draft;
    };
    job.on("event", onDraft);
    const onAlerts = () => {
      if (stopped || job.status !== "running" || !job.alerts.length) return;
      let message: PushMessage | null;
      if (early) {
        // The verdict again, with what's known under it; it has already sounded.
        message = lastDraft ? earlyVerdictMessage(job, lastDraft) : null;
        if (!message || message.body === early.body) return;
        early = message;
        message = { ...message, quiet: true };
      } else {
        if (timer) clearTimeout(timer);
        timer = null;
        const text = pending ?? lastText ?? "Reading the material";
        pending = null;
        lastText = text;
        nextAt = Date.now() + gapMs;
        message = stageMessage(job, text);
      }
      lastSentAt = Date.now();
      const out = message;
      sending = sending.then(() => this.send(out, job.person));
    };
    job.on("alerts", onAlerts);

    return {
      stop: async () => {
        stopped = true;
        job.off("event", onEvent);
        job.off("event", onDraft);
        job.off("alerts", onAlerts);
        if (timer) clearTimeout(timer);
        timer = null;
        await sending;
        const wait = lastSentAt ? lastSentAt + settleMs - Date.now() : 0;
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        return { early };
      },
    };
  }
}
