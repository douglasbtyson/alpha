import { EventEmitter } from "node:events";
import { randomBytes } from "node:crypto";
import type { ProgressEvent } from "../analysis/analyzer.js";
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

/** What a matched job keeps so the user can still ask for a fresh check. */
export interface Retained {
  input: AnalysisInput;
  evidence: PreparedEvidence;
  /** The earlier report the fresh check should join as the same story. */
  linkTo: string;
  signature: StorySignature | null;
}

export type JobEvent =
  | { type: "progress"; at: string; event: ProgressEvent }
  | { type: "done"; at: string; id: string }
  | { type: "match"; at: string; match: MatchInfo }
  | { type: "error"; at: string; code: string; message: string };

export type JobStatus = "running" | "done" | "matched" | "error";

export class Job extends EventEmitter {
  readonly events: JobEvent[] = [];
  status: JobStatus = "running";
  finishedAt: number | null = null;
  /** Kept for matched jobs so the user can ask for a fresh check without re-uploading. */
  retained: Retained | null = null;
  /** Whose scoop this is: null for the owner, else a person's id (see people.ts). */
  person: string | null = null;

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

  done(): void {
    this.status = "done";
    this.finishedAt = Date.now();
    this.push({ type: "done", at: new Date().toISOString(), id: this.id });
  }

  matched(match: MatchInfo, retained: Retained): void {
    this.status = "matched";
    this.finishedAt = Date.now();
    this.retained = retained;
    this.push({ type: "match", at: new Date().toISOString(), match });
  }

  fail(code: string, message: string): void {
    this.status = "error";
    this.finishedAt = Date.now();
    this.push({ type: "error", at: new Date().toISOString(), code, message });
  }
}

/** In-memory registry of running and recently finished jobs. */
export class JobStore {
  private readonly jobs = new Map<string, Job>();
  private readonly timer: NodeJS.Timeout;
  /** Set while the server shuts down: running scoops finish, new ones are turned away. */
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
   * Stop taking new scoops and wait for the running ones to finish (or for `timeoutMs`), so a
   * restart (a cloud deploy, a server update) doesn't cut a scoop off halfway. Resolves with the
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
