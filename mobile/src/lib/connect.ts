/**
 * Pure helpers for connecting the app to a troonooz server with one tap, with nothing to type: the
 * connect link the owner sends (troonooz://connect?server=…), the words of the invite it goes in,
 * and what the server's answer means for the person connecting (the owner asked for a link for each
 * setup step in December 2026). No React Native imports, so they are unit-tested.
 */
import { normalizeServer } from "./server";
import type { Health } from "./types";

/** Tailscale in the App Store (its page says Open when Tailscale is already installed). */
export const TAILSCALE_APP = "https://apps.apple.com/app/tailscale/id1470499037";

/** Where the owner shares their troonooz server with someone: Tailscale's Machines page (… → Share…). */
export const TAILSCALE_MACHINES = "https://login.tailscale.com/admin/machines";

/** Where the owner adds someone to TestFlight, so they can install the app. */
export const APP_STORE_CONNECT = "https://appstoreconnect.apple.com/apps";

/** A server's address as people type it: without "https://" when the app puts that back by itself. */
export function shortAddress(server: string): string {
  const bare = server.replace(/^https?:\/\//i, "");
  return normalizeServer(bare) === server ? bare : server;
}

/**
 * The link that connects the troonooz app to `server` when it's tapped on an iPhone that has the app.
 * With an invite's code (a server off the VPN), the link is one person's: their app trades the code
 * for its own key, once.
 */
export function connectLink(server: string, invite?: string | null): string {
  return `troonooz://connect?server=${encodeURIComponent(shortAddress(server))}${invite ? `&invite=${encodeURIComponent(invite)}` : ""}`;
}

/** An invite's code as a connect link carries it; null for anything else. */
export function inviteCode(value: unknown): string | null {
  const v = Array.isArray(value) ? value[0] : value;
  return typeof v === "string" && /^ti_[A-Za-z0-9_-]{8,80}$/.test(v.trim()) ? v.trim() : null;
}

/** Whether what the app keeps for a server is this iPhone's own key (not an API token someone typed). */
export function isPersonalKey(token: string | null | undefined): boolean {
  return Boolean(token?.startsWith("tk_"));
}

/**
 * Whether the app should ask the server for its own key now: it has none, the server gives them,
 * and the server knows who this is through Tailscale (the only time a key is given without an invite).
 */
export function wantsKey(h: Pick<Health, "keys" | "you">, token: string | null): boolean {
  return !token && h.keys === true && h.you?.via === "tailscale" && !h.you.blocked;
}

/** A link found in text someone pasted (a message around it, or a line break after it, doesn't matter). */
function linkIn(value: unknown, pattern: RegExp): string | null {
  if (typeof value !== "string") return null;
  const m = pattern.exec(value);
  return m ? m[0].replace(/[.,;)]+$/, "") : null;
}

/**
 * troonooz's TestFlight public link (https://testflight.apple.com/join/…), from what was pasted;
 * null when there isn't one. Anyone with the link can install the app, so the owner adds nobody's
 * email in App Store Connect (the owner asked in December 2026 to add testers from the iPhone alone).
 */
export function testflightLink(value: unknown): string | null {
  return linkIn(value, /https:\/\/testflight\.apple\.com\/join\/[A-Za-z0-9]{4,20}/);
}

/** A Tailscale invite to the owner's troonooz server (a link on login.tailscale.com that isn't the Machines page itself), from what was pasted; null when there isn't one. */
export function tailscaleInvite(value: unknown): string | null {
  const link = linkIn(value, /https:\/\/login\.tailscale\.com\/[^\s"'<>]+/);
  return link && link.replace(/\/+$/, "") !== TAILSCALE_MACHINES ? link : null;
}

/** The links an invite can carry, so the person has nothing to look for: their Tailscale invite, and troonooz's TestFlight public link. */
export interface InviteLinks {
  tailscale?: string | null;
  testflight?: string | null;
  /** A server off the VPN: this person's one-time invite code, for their connect link. They need no Tailscale. */
  invite?: string | null;
}

/**
 * What the owner sends someone they share troonooz with: each step in order, ending with the link
 * that connects the app. With the Tailscale invite and the TestFlight public link in it (the owner
 * asked in December 2026 to make this as simple as possible, for them and for testers), every step
 * is one tap on a link in this one message; without them it says where each invite comes from, as
 * before. Step 3 has them open troonooz, close it and open it again before the connect link: a
 * fresh install runs the last build's own screens the first time it opens and picks up quick
 * updates on the next open (the owner asked for this line in December 2026). The 10 seconds give
 * the update time to download. Every link ends its line, so a message app takes nothing after it as part of it.
 */
export function inviteText(server: string, links: InviteLinks = {}): string {
  const reopen = "open troonooz, wait about 10 seconds, then swipe it closed and open it again, so it updates itself";
  // Off the VPN (the owner asked for this in December 2026): two steps, no Tailscale, and no address
  // to fall back on, since the link carries this person's invite.
  if (links.invite) {
    return [
      "Join my troonooz:",
      links.testflight
        ? `1. Install troonooz with this link (it has you get Apple's TestFlight app first). After it installs, ${reopen}: ${links.testflight}`
        : `1. Install troonooz from the TestFlight invite. Then ${reopen}.`,
      `2. Tap this link on your iPhone to connect troonooz. It's yours alone, works once, and is good for a week: ${connectLink(server, links.invite)}`,
    ].join("\n");
  }
  return [
    "Join my troonooz:",
    `1. Get Tailscale on your iPhone and sign in: ${TAILSCALE_APP}`,
    links.tailscale
      ? `2. Tap this link and accept my invite, signed in to Tailscale the same way. Leave Tailscale on: ${links.tailscale}`
      : "2. Open the Tailscale invite I sent you and accept it, signed in the same way. Leave Tailscale on.",
    links.testflight
      ? `3. Install troonooz with this link (it has you get Apple's TestFlight app first). After it installs, ${reopen}: ${links.testflight}`
      : `3. Install troonooz from the TestFlight invite. Then ${reopen}.`,
    `4. Tap this link on your iPhone to connect troonooz: ${connectLink(server)}`,
    `If the link doesn't connect it, open troonooz, tap Enter server address, and type ${shortAddress(server)}`,
  ].join("\n");
}

export interface ConnectVerdict {
  /** Whether to keep this as the app's server. */
  keep: boolean;
  /** Whether it's ready to review. */
  ok: boolean;
  text: string;
}

/** What a server's answer means for someone connecting to it. */
export function connectVerdict(h: Pick<Health, "app" | "demo" | "claude_configured" | "auth_required" | "you" | "key_required">): ConnectVerdict {
  if (h.app !== "troonooz") return { keep: false, ok: false, text: "That address answered, but it isn't a troonooz server." };
  if (h.key_required) return { keep: false, ok: false, text: "This troonooz needs an invite. Ask its owner to send you a connect link, and tap that." };
  if (h.you?.blocked) return { keep: true, ok: false, text: "Connected, but the owner of this troonooz has turned off your access." };
  if (h.auth_required) return { keep: true, ok: false, text: "Connected, but this server needs its API token. Add it in Settings." };
  if (!h.claude_configured && !h.demo) return { keep: true, ok: false, text: "Connected, but this server has no Claude API key yet, so it can't review. Whoever runs it needs to add one." };
  return { keep: true, ok: true, text: "Connected." };
}

/** Why the server couldn't be asked, in words for someone connecting for the first time. */
export function connectTrouble(err: unknown): string {
  const e = (err ?? {}) as { code?: unknown; message?: unknown };
  if (e.code === "network" || e.code === "timeout") {
    return "Can't reach this troonooz server yet. Check this iPhone's internet connection and try again. If you reach it through Tailscale: Open Tailscale, check that it's connected and that you accepted the invite to this server.";
  }
  return typeof e.message === "string" && e.message ? e.message : "Something went wrong while connecting. Try again.";
}
