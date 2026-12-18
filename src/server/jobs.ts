import { EventEmitter } from "node:events";
import { randomBytes } from "node:crypto";
import { withAlerts, withoutOverturned, type Alert } from "../analysis/alerts.js";
import type { ProgressEvent } from "../analysis/analyzer.js";
import type { ReportDraft } from "../analysis/draft.js";
import type { PreparedEvidence } from "../analysis/evidence.js";
import type { AnalysisInput } from "../analysis/input.js";
import type { StorySignature } from "../knowledge/triage.js";

/** An earlier report that already covers this submission. */
export interface MatchInfo {
  id: string;
  created_at: string;
  matched_on: string[];
  headline: string;
  rating: string;
  trust_score: number;
  thumbnail: string | null;
  /** Present when the match is a story (same claim or media, different copy) rather than identical content. */
  story?: { id: string; title: string; checks: number; reason: string };
}

/**
 * What a matched or failed job keeps, so the user can ask for a fresh review of it, or try a failed
 * one again (the app's Try again), without uploading it again.
 */
export interface Retained {
  input: AnalysisInput;
  evidence: PreparedEvidence;
  /** The earlier report the fresh check should join as the same story. */
  linkTo: string | null;
  signature: StorySignature | null;
  /** For a failed review: whether it looked for earlier reviews of the same content, so its next try does too. */
  reuse?: boolean;
}

export type JobEvent =
  | { type: "progress"; at: string; event: ProgressEvent }
  | { type: "done"; at: string; id: string }
  | { type: "match"; at: string; match: MatchInfo }
  | { type: "error"; at: string; code: string; message: string };

/** How a review with nothing to verify ends: stopped, nothing kept, and these words shown. */
export const IRRELEVANT = { code: "irrelevant", message: "Review irrelevant" };

export type JobStatus = "running" | "done" | "matched" | "error";

export class Job extends EventEmitter {
  readonly events: JobEvent[] = [];
  status: JobStatus = "running";
  finishedAt: number | null = null;
  /** Kept for matched and failed jobs so the user can ask for a fresh check, or try again, without re-uploading. */
  retained: Retained | null = null;
  /** For a failed job: its latest try again, so tapping Try again twice opens that try instead of starting another. */
  rerunAs: string | null = null;
  /** Whose review this is: null for the owner, else a person's id (see people.ts). */
  person: string | null = null;
  /** It was stopped with nothing kept: the person cancelled it (HQ's orange ✕ in the app), or it turned out irrelevant (`irrelevant`). */
  cancelled = false;
  /**
   * The screenshot or photo being reviewed, kept only while the review runs, for the portrait HQ
   * shows of it meanwhile (the owner asked for this in December 2026), and that portrait as last made.
   */
  shot: Buffer | null = null;
  portraitMade: { key: string; jpeg: Buffer } | null = null;
  /**
   * What this review already knows that changes everything, in the order it came to be known (the
   * owner asked for these in December 2026): shown on HQ's in-progress block while it runs.
   */
  alerts: Alert[] = [];
  /** Stops the review's work while it runs (set by the code running it). */
  private stopper: AbortController | null = null;

  constructor(
    readonly id: string,
    readonly createdAt = Date.now(),
  ) {
    super();
    this.setMaxListeners(100);
  }

  private push(e: JobEvent): void {
    this.events.push(e);
    this.emit("event", e);
  }

  /** The newest draft of the verdict, for viewers who connect while the report is being written. */
  latestDraft: JobEvent | null = null;

  /**
   * The latest line of progress, for the app's status banner. A search's result count isn't a line
   * of its own (the app and the website skip it), so the search before it stays the latest line.
   */
  lastLine(): ProgressEvent | null {
    for (let i = this.events.length - 1; i >= 0; i--) {
      const e = this.events[i]!;
      if (e.type === "progress" && e.event.type !== "results") return e.event;
    }
    return null;
  }

  /** Adds what has just become known (nothing is repeated). */
  alert(more: Alert[]): void {
    if (this.status === "running" && more.length) this.setAlerts(withAlerts(this.alerts, more));
  }

  /** The alerts the finished review keeps (see `finalAlerts`), set just before it ends. */
  settleAlerts(alerts: Alert[]): void {
    // Not announced: the finished review's own notification follows at once, and carries them.
    if (this.status === "running") this.alerts = alerts;
  }

  /** Says so when they change ("alerts"), for the iPhone's notification. */
  private setAlerts(next: Alert[]): void {
    const changed = JSON.stringify(next) !== JSON.stringify(this.alerts);
    this.alerts = next;
    if (changed) this.emit("alerts");
  }

  /** The report as written so far overrules what earlier reviews had established about the same claims. */
  overrule(draft: ReportDraft): void {
    if (this.alerts.length) this.setAlerts(withoutOverturned(this.alerts, draft));
  }

  progress(event: ProgressEvent): void {
    if (this.status !== "running") return;
    const e: JobEvent = { type: "progress", at: new Date().toISOString(), event };
    if (event.type === "draft") {
      // Drafts are superseded within a second; send them live but keep them out of the replay history.
      this.latestDraft = e;
      this.emit("event", e, true);
      return;
    }
    this.push(e);
  }

  /**
   * What stops the review's work while it runs, so cancelling it stops Claude too. A review cancelled
   * before its work started is stopped as soon as it's given.
   */
  stopWith(stopper: AbortController): void {
    this.stopper = stopper;
    if (this.cancelled) stopper.abort();
  }

  /**
   * Cancels the review while it runs: it ends at once as cancelled, and its work stops (nothing is
   * kept). False when it has already finished.
   */
  cancel(): boolean {
    if (this.status !== "running") return false;
    this.cancelled = true;
    this.stopper?.abort();
    this.fail("cancelled", "You cancelled this review.");
    return true;
  }

  /**
   * Stops a review as soon as its report says there is nothing to verify (the owner asked for this
   * in December 2026: such a review is irrelevant, so it is stopped and nothing is kept, and the
   * app and the notification only say "Review irrelevant"). False when it has already finished.
   */
  irrelevant(): boolean {
    if (this.status !== "running") return false;
    // Like a cancelled one, its work stops and whatever it was writing is dropped.
    this.cancelled = true;
    this.stopper?.abort();
    this.fail(IRRELEVANT.code, IRRELEVANT.message);
    return true;
  }

  private forgetShot(): void {
    this.shot = null;
    this.portraitMade = null;
  }

  // A review ends once: one cancelled stays cancelled whatever its work does as it stops.
  done(): void {
    if (this.status !== "running") return;
    this.status = "done";
    this.finishedAt = Date.now();
    this.forgetShot();
    this.push({ type: "done", at: new Date().toISOString(), id: this.id });
  }

  matched(match: MatchInfo, retained: Retained): void {
    if (this.status !== "running") return;
    this.status = "matched";
    this.finishedAt = Date.now();
    this.forgetShot();
    this.retained = retained;
    this.push({ type: "match", at: new Date().toISOString(), match });
  }

  /** `retained`: what it needs to run again (the app's Try again), when it got far enough to have it. */
  fail(code: string, message: string, retained: Retained | null = null): void {
    if (this.status !== "running") return;
    this.status = "error";
    this.finishedAt = Date.now();
    this.forgetShot();
    this.retained = retained;
    this.push({ type: "error", at: new Date().toISOString(), code, message });
  }
}

/** In-memory registry of running and recently finished jobs. */
export class JobStore {
  private readonly jobs = new Map<string, Job>();
  private readonly timer: NodeJS.Timeout;
  /** Set while the server shuts down: running reviews finish, new ones are turned away. */
  draining = false;

  constructor(private readonly ttlMs = 60 * 60 * 1000) {
    this.timer = setInterval(() => this.sweep(), 5 * 60 * 1000);
    this.timer.unref();
  }

  create(person: string | null = null): Job {
    const id = randomBytes(9).toString("base64url");
    const job = new Job(id);
    job.person = person;
    this.jobs.set(id, job);
    return job;
  }

  get(id: string): Job | undefined {
    return this.jobs.get(id);
  }

  /** Every job still in memory (running, or finished within the last hour). */
  list(): Job[] {
    return [...this.jobs.values()];
  }

  runningCount(): number {
    let n = 0;
    for (const j of this.jobs.values()) if (j.status === "running") n++;
    return n;
  }

  sweep(now = Date.now()): void {
    for (const [id, job] of this.jobs) {
      if (job.finishedAt !== null && now - job.finishedAt > this.ttlMs) this.jobs.delete(id);
    }
  }

  /**
   * Stop taking new reviews and wait for the running ones to finish (or for `timeoutMs`), so a
   * restart (a cloud deploy, a server update) doesn't cut a review off halfway. Resolves with the
   * number still running when it gave up.
   */
  async drain(timeoutMs: number, pollMs = 500): Promise<number> {
    this.draining = true;
    const until = Date.now() + timeoutMs;
    while (this.runningCount() > 0 && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, pollMs));
    return this.runningCount();
  }

  close(): void {
    clearInterval(this.timer);
  }
}
