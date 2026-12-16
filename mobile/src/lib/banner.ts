/** What the review-status banner and HQ's in-progress line show (pure, so it is unit-tested). */
import { OVERALL, auditDay, label, scoreText, scoreTone, type Tone } from "./labels";
import { stepFor } from "./progress";
import { titleOf } from "./title";
import type { ActiveJob } from "./types";

export type BannerState =
  | { kind: "none" }
  | { kind: "running"; jobId: string; others: number; elapsed: string; step: string | null; verdict: RunningVerdict | null }
  | { kind: "done"; jobId: string; reportId: string; title: string; headline: string; tone: Tone; score: number; rating: string }
  | { kind: "failed"; jobId: string; message: string };

/** The verdict of a review that's still being written: it shows as soon as its headline is settled. */
export interface RunningVerdict {
  /** "Likely scam store · 18": the verdict in a few words (or its rating) and the score as shown. */
  title: string;
  headline: string;
  tone: Tone;
  /** Claude's score and rating, for the score's color (`scorePaint`). */
  score: number;
  rating: string;
}

/** "Likely scam store · 18", or the rating's word ("Untrustworthy · 18") when there's no tag; the score as shown. */
function verdictTitle(rating: string, score: number, tag?: string): string {
  const words = tag?.trim() || (rating ? label(OVERALL, rating)[0] : "Review finished");
  return rating && rating !== "nothing_to_check" ? `${words} · ${scoreText(score, rating)}` : words;
}

/** Finished checks are announced for this long. */
export const SHOW_FINISHED_MS = 60_000;

function elapsed(since: string, now: number): string {
  const s = Math.max(0, Math.round((now - Date.parse(since)) / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Keeps each check's latest line between polls. Older troonooz servers send a search's result count
 * as the newest event; it isn't a line of its own, so the line before it stays instead of the
 * banner going back to "Starting…" after every search.
 */
export function keepLastLine(previous: ActiveJob[], latest: ActiveJob[]): ActiveJob[] {
  return latest.map((job) => {
    if (!job.last_event || stepFor(job.last_event)) return job;
    const before = previous.find((p) => p.id === job.id)?.last_event;
    return before && stepFor(before) ? { ...job, last_event: before } : job;
  });
}

/**
 * A review in progress's title, as soon as its report names what it's about: from the server's list of
 * running reviews (servers from mid-December 2026 on), or as the review's own screen last drew it
 * (`keptTitle`). Null until then.
 */
export function runningTitle(job: ActiveJob, keptTitle: (id: string) => string | null = () => null): string | null {
  const named = job.subject?.trim() ? titleOf(job.subject) : "";
  return named || keptTitle(job.id) || null;
}

/** A key finding of a review in progress: its label ("Domain & owner"; "" for the verdict's headline) and what was found. */
export interface RunningFinding {
  label: string;
  text: string;
}

/**
 * The newest key finding a review in progress has written so far (servers from mid-December 2026 on
 * send them), so HQ's in-progress line changes as each is found; before any, the verdict's
 * headline once it's written (the report writes it first; older servers send only that). Null
 * until then.
 */
export function runningFinding(job: ActiveJob): RunningFinding | null {
  return runningFindings(job)[0] ?? null;
}

/** The most key findings HQ's in-progress line has room for: it gives them three of its five lines. */
export const SHOWN_FINDINGS = 3;

/**
 * The key findings a review in progress has written so far, the newest first (at most
 * `SHOWN_FINDINGS`), for the three lines HQ's in-progress line gives them (the owner asked for
 * five lines in place of three in December 2026): the newest in full, then the ones before it as
 * far as there's room. Before any, just the verdict's headline once it's written.
 */
export function runningFindings(job: ActiveJob): RunningFinding[] {
  const found = (job.findings ?? []).filter((f) => f.text?.trim());
  if (found.length) {
    return found
      .slice(-SHOWN_FINDINGS)
      .reverse()
      .map((f) => ({ label: f.label?.trim() ?? "", text: f.text.trim() }));
  }
  const headline = job.verdict?.headline?.trim();
  return headline ? [{ label: "", text: headline }] : [];
}

/**
 * Something a review in progress already knows that changes everything, as HQ's in-progress block
 * says it (the owner asked for these in December 2026): "False claim: Shark swam on I-95", and,
 * when an earlier review established it, since when ("known since Dec 9").
 */
export interface RunningAlert {
  tone: "bad" | "good";
  label: string;
  text: string;
  /** "known since Dec 9", when the claim database or an earlier review had it; "" when this review found it. */
  since: string;
}

/** The most alerts HQ's in-progress block shows. */
export const SHOWN_ALERTS = 3;

/**
 * What a review in progress already knows that changes everything, in the order it came to be known
 * (at most `SHOWN_ALERTS`): shown over its key findings the moment the server says so. Servers from
 * before alerts send none.
 */
export function runningAlerts(job: ActiveJob, now = Date.now()): RunningAlert[] {
  return (job.alerts ?? [])
    .filter((a) => a && typeof a.text === "string" && a.text.trim() && typeof a.label === "string" && a.label.trim())
    .slice(0, SHOWN_ALERTS)
    .map((a) => {
      const day = a.known_since ? auditDay(a.known_since, now) : "";
      return { tone: a.tone === "good" ? "good" : "bad", label: a.label.trim(), text: a.text.trim(), since: day ? `known since ${day}` : "" };
    });
}

/**
 * What HQ's in-progress line says while reviews are in progress, on five lines (the owner asked
 * for three in December 2026, and for five soon after): what they're about, the newest one's key
 * findings on three lines, and how far it has got.
 */
export interface ProgressLine {
  /** The review the ✕ cancels: the newest in progress. */
  id: string;
  /** Every review in progress, newest first. */
  ids: string[];
  /** "Review in progress", or how many. */
  label: string;
  /** Their titles, newest first, once their reports name them ("Shark on Flooded I-95"). */
  titles: string[];
  /** The newest one's latest key finding, once it has one (`runningFinding`). */
  finding: RunningFinding | null;
  /** Its key findings so far, the newest first (`runningFindings`). */
  findings: RunningFinding[];
  /** What it already knows that changes everything (`runningAlerts`); absent on lines kept from before alerts. */
  alerts?: RunningAlert[];
  /** The newest one's latest step ("Searched: “shark flooded highway”"), once it has one. */
  step: string | null;
  /** When the newest one started (ISO time), for how long it has run. */
  since: string;
  /** Where to load the newest one's portrait from (the screenshot, cropped upright to its subject), when your troonooz server sends it. */
  portrait?: string | null;
}

/**
 * HQ's in-progress line (the owner asked for it in December 2026): "Review in progress" (or how
 * many), then the titles of the reviews in progress as soon as their reports name them (the owner
 * asked for these in December 2026), newest first; under that, the newest one's key findings as
 * they're written, and how far it has got (the owner asked for these in December 2026). Null when no
 * review is in progress.
 */
export function progressLine(jobs: ActiveJob[], keptTitle?: (id: string) => string | null): ProgressLine | null {
  const running = jobs.filter((j) => j.status === "running").sort((a, b) => b.started_at.localeCompare(a.started_at));
  const top = running[0];
  if (!top) return null;
  return {
    id: top.id,
    ids: running.map((j) => j.id),
    label: running.length === 1 ? "Review in progress" : `${running.length} reviews in progress`,
    titles: running.map((j) => runningTitle(j, keptTitle)).filter((t): t is string => Boolean(t)),
    finding: runningFinding(top),
    findings: runningFindings(top),
    alerts: runningAlerts(top),
    step: top.last_event ? (stepFor(top.last_event)?.text ?? null) : null,
    since: top.started_at,
    portrait: top.portrait_url ?? null,
  };
}

/** The in-progress line's last line: how long the newest review has run, then its latest step ("24s · Writing the report"). */
export function progressStatus(line: Pick<ProgressLine, "step" | "since">, now: number): string {
  return `${elapsed(line.since, now)} · ${line.step ?? "Getting the review"}`;
}

/**
 * The review on HQ's in-progress line (`before`) that has just finished with a report of its own,
 * to move down into the list as its new row (the owner asked for this in December 2026): not one
 * reviewed before (it has no new row) or one that failed. The newest, if several finished at once.
 */
export function justFinished(before: ProgressLine | null, jobs: ActiveJob[]): string | null {
  if (!before) return null;
  for (const id of before.ids) if (jobs.some((j) => j.id === id && j.status === "done")) return id;
  return null;
}

/**
 * Finished reviews whose end has been on screen (`onScreen`: the review's own page, or the reviews shown
 * together with it) and aren't dismissed yet. Seen there, they aren't announced again on other
 * screens: the owner saw banners for reviews they had just watched finish, out of place on other
 * reviews' pages (December 2026).
 */
export function seenFinished(jobs: ActiveJob[], onScreen: ReadonlySet<string>, dismissed: ReadonlySet<string>): string[] {
  return jobs
    .filter((j) => j.status !== "running" && !dismissed.has(j.id) && (onScreen.has(j.id) || Boolean(j.result?.report_id && onScreen.has(j.result.report_id))))
    .map((j) => j.id);
}

/**
 * The newest running check wins; otherwise the newest check that finished in the last minute.
 * Checks you're already looking at (`viewing`, a job or report id, and `together`, the reviews on
 * screen with it when several run at once) or dismissed don't show.
 */
export function bannerFor(
  jobs: ActiveJob[],
  opts: { now: number; dismissed: ReadonlySet<string>; viewing: string | null; together?: readonly string[] },
): BannerState {
  const shown = new Set([...(opts.viewing ? [opts.viewing] : []), ...(opts.together ?? [])]);
  const visible = jobs.filter((j) => !opts.dismissed.has(j.id) && !shown.has(j.id) && !(j.result?.report_id && shown.has(j.result.report_id)));
  const running = visible.filter((j) => j.status === "running").sort((a, b) => b.started_at.localeCompare(a.started_at));
  const top = running[0];
  if (top) {
    return {
      kind: "running",
      jobId: top.id,
      others: running.length - 1,
      elapsed: elapsed(top.started_at, opts.now),
      step: top.last_event ? (stepFor(top.last_event)?.text ?? null) : null,
      // As soon as the verdict's headline is written, the banner says so (the owner asked for this in December 2026).
      verdict:
        top.verdict && top.verdict.headline
          ? { title: verdictTitle(top.verdict.rating, top.verdict.trust_score, top.verdict.tag), headline: top.verdict.headline, tone: scoreTone(top.verdict.trust_score, top.verdict.rating), score: top.verdict.trust_score, rating: top.verdict.rating }
          : null,
    };
  }
  const finished = visible
    .filter((j) => j.status !== "running" && j.finished_at && opts.now - Date.parse(j.finished_at) < SHOW_FINISHED_MS)
    .sort((a, b) => (b.finished_at ?? "").localeCompare(a.finished_at ?? ""));
  const last = finished[0];
  if (!last) return { kind: "none" };
  if (last.status === "error") return { kind: "failed", jobId: last.id, message: last.error ?? "The review didn't finish." };
  const r = last.result;
  const rating = r?.rating ?? "";
  const score = r?.trust_score ?? 0;
  const title = verdictTitle(rating, score);
  return {
    kind: "done",
    jobId: last.id,
    reportId: r?.report_id ?? last.id,
    title: last.status === "matched" ? `Reviewed before: ${title}` : title,
    headline: r?.headline ?? "Tap to see the result.",
    tone: rating ? scoreTone(score, rating) : "neutral",
    score,
    rating,
  };
}
