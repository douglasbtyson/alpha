import Anthropic from "@anthropic-ai/sdk";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { anthropicStreamer, supportsFast, type Streamer } from "./analysis/analyzer.js";
import { loggingFetch } from "./analysis/apilog.js";
import { demoStreamer } from "./analysis/demo.js";
import { hasFfmpeg } from "./analysis/video.js";
import { loadConfig } from "./config.js";
import { KnowledgeBase } from "./knowledge/base.js";
import { claudeTriage, demoTriage, type TriageRunner } from "./knowledge/triage.js";
import { createApp } from "./server/app.js";
import { livePictures } from "./server/portraits.js";
import { People, tailscaleStatus } from "./server/people.js";
import { PushNotifier } from "./server/push.js";
import { claudeContentCheck, demoContentCheck, runCleanup, watchCleanup, type ContentCheck } from "./server/cleanup.js";
import { JobStore } from "./server/jobs.js";
import { ReportStore } from "./server/store.js";

const config = loadConfig();

let streamer: Streamer | null = null;
let triage: TriageRunner | null = null;
let contentCheck: ContentCheck | null = null;
let claudeConfigured = false;
if (config.demo) {
  streamer = demoStreamer();
  triage = demoTriage();
  contentCheck = demoContentCheck();
  claudeConfigured = true;
} else {
  try {
    // Resolves ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN, an `ant auth login` profile, or workload identity.
    const client = new Anthropic({ fetch: loggingFetch((line) => console.log(line)) });
    streamer = anthropicStreamer(client, (line) => console.log(line));
    triage = claudeTriage((params) => client.beta.messages.create(params), config);
    contentCheck = claudeContentCheck((params) => client.beta.messages.create(params), config);
    // The SDK resolves profiles and federation lazily, so this is a best-effort check for the UI.
    claudeConfigured =
      Boolean(client.apiKey || client.authToken) ||
      Boolean(process.env.ANTHROPIC_PROFILE || process.env.ANTHROPIC_FEDERATION_RULE_ID) ||
      existsSync(join(homedir(), ".config", "anthropic"));
  } catch (err) {
    console.warn(`[troonooz] Claude client not configured: ${(err as Error).message}`);
  }
  if (!claudeConfigured) console.warn("No Claude credentials found: set ANTHROPIC_API_KEY (or run `ant auth login`).");
}

const store = new ReportStore(config.dataDir);
await store.init();
const jobs = new JobStore();
let knowledge: KnowledgeBase | null = null;
if (config.knowledge) {
  knowledge = new KnowledgeBase(config.dataDir);
  const added = await knowledge.syncFrom(store);
  if (added) console.log(`Knowledge base: indexed ${added} existing report${added === 1 ? "" : "s"}.`);
  const known = knowledge.stats();
  console.log(`Claim database: ${known.claims} claim${known.claims === 1 ? "" : "s"} from ${known.reports} review${known.reports === 1 ? "" : "s"}, ${known.settled_claims} settled true or false with sources.`);
}
let push: PushNotifier | null = null;
if (config.push) {
  push = new PushNotifier(config.dataDir);
  await push.init();
}
const people = new People(config.dataDir, { enabled: config.people, ownerLogins: config.ownerLogins, readTailnet: tailscaleStatus() });
await people.init();
const app = createApp({ config, streamer, claudeConfigured, store, jobs, knowledge, triage: config.storyTriage ? triage : null, push, people, pictures: livePictures });

// The owner's cleanup of kept reviews, asked for with a file in the data folder (server/cleanup.ts).
if (contentCheck) {
  const check = contentCheck;
  watchCleanup(config.dataDir, (dryRun) => runCleanup({ store, kb: knowledge, check, dryRun, log: (m) => console.log(m) }), (m) => console.log(m));
}

const server = app.listen(config.port, config.host, async (err?: Error) => {
  if (err) return; // Express 5 calls back on errors too; the "error" handler below explains them.
  const url = `http://${config.host === "0.0.0.0" ? "localhost" : config.host}:${config.port}`;
  console.log(`troonooz listening on ${url}`);
  if (config.demo) {
    console.log("DEMO MODE: every analysis returns a fixed sample report. Unset TROONOOZ_DEMO to use Claude.");
  } else {
    console.log(
      `Thorough reviews: ${config.model} (effort ${config.effort}${config.fastMode && supportsFast(config.model) ? ", fast mode" : ""}). ` +
        `Quick reviews: ${config.quickModel} (effort ${config.quickEffort}, up to ${Math.min(config.quickSearches, config.webSearchMaxUses)} searches, pictures up to ${(config.quickImagePixels / 1_000_000).toFixed(1)} MP). ` +
        `Story check: ${config.knowledge && config.storyTriage ? `${config.triageModel}, alongside each review` : "off"}. ` +
        `Ask AI: ${config.askModel} (effort ${config.askEffort}${config.fastMode && supportsFast(config.askModel) ? ", fast mode" : ""}). ` +
        `Similar Products and Trending Posts: ${config.findModel}${config.fastMode && supportsFast(config.findModel) ? " in fast mode" : ""} (Similar Products at effort ${config.productsEffort}, ${config.findEarly ? "the first five found when a review is done and five more ahead of each Show More" : "found when tapped"}; Trending Posts at effort ${config.findEffort}, ${config.findEarly ? "found when a review is opened" : "found when tapped"}). Web search ${config.webSearchMaxUses > 0 ? "on" : "off"}.`,
      );
      console.log(
        `HQ's Trending feed: ${config.feedHours > 0 ? `${config.findModel} at effort ${config.findEffort}, found again when HQ is opened and it is more than ${config.feedHours} hours old (TROONOOZ_FEED_HOURS)` : "off (TROONOOZ_FEED_HOURS=0)"}. ` +
          `Troolies' stories of the week: ${config.trooliesHours > 0 ? `${config.trooliesModel}, found for people who play, at most every ${config.trooliesHours} hours (TROONOOZ_TROOLIES_HOURS)` : "off (TROONOOZ_TROOLIES_HOURS=0)"}.`,
    );
  }
  if (!config.people) console.log("People: off (TROONOOZ_PEOPLE=off), so everyone who reaches troonooz shares one list of reviews (HQ in the app).");
  else if (people.separating) {
    const others = people.list().length;
    console.log(
      `People: you are ${people.ownerLogin ?? "the owner"} in Tailscale. People you share this computer with get their own reviews${others ? ` (${others} so far)` : ""}.`,
    );
  } else {
    console.log("People: Tailscale couldn't be read, so troonooz can't tell people apart yet: everyone who reaches it shares one list of reviews (HQ in the app). Set TROONOOZ_OWNER_LOGIN to your Tailscale account to fix it.");
  }
  if (config.public) {
    console.log(
      `Public address: on (TROONOOZ_PUBLIC). A request with no personal key and no Tailscale identity is refused; people you invite can start up to ${config.dailyReviews || "any number of"} reviews in 24 hours.`,
    );
  }
  if (!(await hasFfmpeg())) console.log("ffmpeg not found: raw video uploads need browser-side frame extraction.");
  if (config.apiToken) console.log("API token required for /api requests.");
  else if (config.host !== "127.0.0.1" && config.host !== "localhost") {
    console.warn("WARNING: listening on a non-local address without TROONOOZ_API_TOKEN; anyone who can reach it can spend your API credits.");
  }
});

server.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EADDRINUSE") {
    console.error(
      `\ntroonooz is already running on port ${config.port} (perhaps in a minimized window started automatically when you signed in).\n` +
        `Open http://localhost:${config.port} in your browser, or close the other troonooz window first.\n`,
    );
  } else {
    console.error(`troonooz could not start: ${err.message}`);
  }
  process.exit(1);
});

/**
 * A clean stop (Docker sends SIGTERM on every deploy and restart; Ctrl+C sends SIGINT): stop taking
 * new reviews, let the running ones finish for up to TROONOOZ_SHUTDOWN_SECONDS, then close the
 * knowledge base and exit. A second signal stops at once.
 */
let stopping = false;
const shutdown = async (signal: string) => {
  if (stopping) process.exit(1);
  stopping = true;
  const running = jobs.runningCount();
  console.log(`${signal}: stopping troonooz${running ? ` after ${running} running review${running === 1 ? "" : "s"} finish (up to ${config.shutdownSeconds}s)` : ""}.`);
  const left = await jobs.drain(config.shutdownSeconds * 1000);
  if (left) console.warn(`Stopping with ${left} review${left === 1 ? "" : "s"} still running.`);
  server.close();
  server.closeAllConnections();
  knowledge?.close();
  jobs.close();
  process.exit(0);
};
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
