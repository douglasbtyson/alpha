import { File } from "expo-file-system";
import { Platform } from "react-native";
import { isRecord } from "./scoopCache";
import type { ActiveJob, AskAnswer, AskTurn, FeedAnswer, FindsAnswer, StoryAnswer, Health, JobLinks, JobState, PeopleInfo, RecordSummary, SetupInfo, TrooliesAnswer } from "./types";
import { filePart } from "./upload";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    /** The low-level reason, for troubleshooting (for example "Network request failed"). */
    readonly detail?: string,
  ) {
    super(message);
  }
}

export interface PickedImage {
  uri: string;
  name: string;
  type: string;
}

export type CheckMode = "quick" | "thorough";

export function makeClient(server: string, token: string | null) {
  const headers = (extra?: Record<string, string>): Record<string, string> => ({
    Accept: "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  });

  async function request<T>(path: string, init: RequestInit = {}, timeoutMs = 20_000): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetch(`${server}${path}`, { ...init, signal: controller.signal, headers: { ...headers(), ...(init.headers as Record<string, string>) } });
    } catch (err) {
      const aborted = (err as Error).name === "AbortError";
      throw new ApiError(
        aborted
          ? "The troonooz server took too long to answer."
          : "Can't reach your troonooz server. Check this iPhone's internet connection (and Tailscale, if you use it to reach troonooz).",
        0,
        aborted ? "timeout" : "network",
        (err as Error)?.message,
      );
    } finally {
      clearTimeout(timer);
    }
    if (res.status === 204) return undefined as T;
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
      const message =
        // A server off the VPN says what it needs: an invite, or a new connect link.
        res.status === 401 && (body?.error === "key_required" || (body?.error === "unauthorized" && token?.startsWith("tk_"))) && typeof body?.message === "string"
          ? body.message
          : res.status === 401
          ? "Your troonooz server needs an API token. Add it in Settings."
          : typeof body?.message === "string"
            ? body.message
            : `The server answered with an error (${res.status}).`;
      throw new ApiError(message, res.status, typeof body?.error === "string" ? body.error : "http");
    }
    return body as T;
  }

  return {
    server,
    health: () => request<Health>("/api/health", {}, 8_000),
    // Preview images come separately (thumbs=url), so the list stays a few kilobytes.
    /** The newest reviews; with `search`, only those it finds (servers before December 2026 ignore it: HQ also matches on the iPhone). */
    reports: (limit = 25, search = "") =>
      request<{ reports: RecordSummary[] }>(`/api/reports?limit=${limit}&thumbs=url${search.trim() ? `&q=${encodeURIComponent(search.trim())}` : ""}`).then((r) => r.reports),
    /** An image source for a server path, with the API token when there is one. */
    image: (path: string) => ({ uri: `${server}${path}`, headers: token ? { Authorization: `Bearer ${token}` } : undefined }),
    /**
     * A finished review. One still being written isn't a report yet: the server answers 202 with
     * `{ "status": "running" }`, which comes back as an ApiError with code "running" (never as the review).
     */
    report: (id: string) =>
      request<unknown>(`/api/reports/${encodeURIComponent(id)}`).then((body) => {
        if (isRecord(body)) return body;
        if ((body as { status?: unknown } | null)?.status === "running") throw new ApiError("This review is still being written.", 202, "running");
        throw new ApiError("Your troonooz server sent something that isn't a review.", 200, "not_a_scoop");
      }),
    job: (id: string) => request<JobState>(`/api/jobs/${encodeURIComponent(id)}`),
    /** Checks running now or just finished, for the status banner. */
    activeJobs: () => request<{ jobs: ActiveJob[] }>("/api/jobs", {}, 8_000).then((r) => r.jobs),
    /** Ask the server to notify this iPhone when its checks finish. */
    registerDevice: (token: string) =>
      request<void>("/api/devices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, platform: "ios" }) }),
    /** The one-tap Back Tap setup this server keeps for the Set up page. */
    setup: () => request<SetupInfo>("/api/setup", {}, 8_000),
    /** Saves the shared shortcut's iCloud link on the server, for every iPhone connected to it (null forgets it). */
    saveSetup: (shortcutUrl: string | null) =>
      request<SetupInfo>("/api/setup", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shortcut_url: shortcutUrl }) }),
    /** This iPhone's own key, given once to an app that reaches the server through Tailscale: with it, the app works without Tailscale. */
    key: () => request<{ key: string }>("/api/key", { method: "POST" }),
    /** The owner invites someone: a one-time code for their connect link. */
    invite: (name: string) => request<{ code: string; expires: string }>("/api/people/invite", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) }),
    /** Trades an invite's code for this iPhone's own key. */
    join: (code: string) => request<{ key: string; name: string }>("/api/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) }),
    /** Who uses this troonooz: you, and (for the owner) everyone they share it with. */
    people: () => request<PeopleInfo>("/api/people", {}, 8_000),
    /** The owner turns someone's access off, or back on. */
    setBlocked: (id: string, blocked: boolean) =>
      request<void>(`/api/people/${encodeURIComponent(id)}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ blocked }) }),
    rerun: (id: string) => request<JobLinks>(`/api/jobs/${encodeURIComponent(id)}/rerun`, { method: "POST" }),
    /** Cancels a review in progress (HQ's orange ✕): 409 when it has already finished; servers from before mid-December 2026 answer 404. */
    cancel: (id: string) => request<{ id: string; status: string }>(`/api/jobs/${encodeURIComponent(id)}/cancel`, { method: "POST" }),
    dispute: (id: string, note: string) =>
      request<void>(`/api/reports/${encodeURIComponent(id)}/dispute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note }),
      }),
    /** Ask AI: a question about a finished review, with the conversation before it. Answers can take a while when troonooz searches. */
    ask: (id: string, question: string, history: AskTurn[]) =>
      request<AskAnswer>(
        `/api/reports/${encodeURIComponent(id)}/ask`,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, history }) },
        90_000,
      ),
    /** Refocus: review the same material again about what the reader chose or wrote, as a new review. */
    refocus: (id: string, focus: string) =>
      request<JobLinks>(
        `/api/reports/${encodeURIComponent(id)}/refocus`,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ focus }) },
        30_000,
      ),
    /**
     * Similar Products or Trending Posts for a finished review. "view" (opening the review) only starts
     * the look-up and answers at once; "preload" (loading them in the background) and "tap" wait for
     * what's found (it can take half a minute), and only "tap" has more Trending Posts found ahead.
     */
    finds: (id: string, kind: "products" | "trending", start: "view" | "preload" | "tap" = "tap") =>
      request<FindsAnswer>(`/api/reports/${encodeURIComponent(id)}/${kind}?start=${start}`, {}, start === "view" ? 10_000 : 120_000),
    /** Show More: five more similar products, answered with the whole list. */
    moreProducts: (id: string) => request<FindsAnswer>(`/api/reports/${encodeURIComponent(id)}/products/more`, { method: "POST" }, 120_000),
    /** Show More on Trending Posts: five more posts, answered with the whole list. */
    moreTrending: (id: string) => request<FindsAnswer>(`/api/reports/${encodeURIComponent(id)}/trending/more`, { method: "POST" }, 120_000),
    /** HQ's Trending feed: recent stories chosen by what you've reviewed. `refresh`: ask for new ones. Servers from before it answer 404. */
    feed: (refresh = false) => request<FeedAnswer>(`/api/feed${refresh ? "?refresh=1" : ""}`),
    /** Adds more stories to the end of the Trending feed (scrolling past its bottom); `adding` while they're found. Servers from before it answer 404. */
    moreFeed: () => request<FeedAnswer>("/api/feed/more", { method: "POST" }),
    /** A story on the Trending feed, opened: a few bullets on what it says, and the headlines other sources used. Asked again while `finding`. */
    story: (url: string) => request<StoryAnswer>(`/api/feed/story?url=${encodeURIComponent(url)}`),
    /** This week's misunderstood stories for Troolies, the game in Settings; `finding` while they're looked up. Servers from before it answer 404. */
    troolies: () => request<TrooliesAnswer>("/api/troolies"),
    /** The photo on the page that settles one of Troolies' stories: only where it is; null when the page names none. Servers from before it answer 404. */
    trooliesPicture: (page: string) => request<{ image: string | null }>(`/api/troolies/picture?url=${encodeURIComponent(page)}`),
    /** Start a check of screenshots or photos (and any link or text that came with them). */
    async check(input: { images: PickedImage[]; urls?: string[]; text?: string }, mode: CheckMode, source: "app" | "shortcut" = "app"): Promise<JobLinks> {
      const form = new FormData();
      for (const image of input.images) {
        if (Platform.OS === "web") {
          const blob = await (await fetch(image.uri)).blob();
          form.append("files", blob, image.name);
        } else {
          // fetch reads the file while it builds the request (see filePart).
          form.append("files", filePart(image, () => new File(image.uri).bytes()));
        }
      }
      if (input.urls?.length) form.append("urls", JSON.stringify(input.urls));
      if (input.text) form.append("text", input.text);
      form.append("source", source);
      form.append("mode", mode);
      return request<JobLinks>("/api/analyze", { method: "POST", body: form }, 120_000);
    },
  };
}

export type Client = ReturnType<typeof makeClient>;
