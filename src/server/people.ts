/**
 * Who is using troonooz: you (the owner), or someone you shared your computer with through
 * Tailscale. Each person has their own list of reviews (HQ in the app), their own notifications, and their own running
 * reviews; nobody sees anyone else's.
 *
 * Nobody types a name or key. The iPhone reaches troonooz through `tailscale serve`, which tells
 * troonooz who is asking (the Tailscale-User-Login header) and removes any such header a phone
 * tries to send itself. troonooz only listens on this computer, so those headers can't come from
 * anywhere else; they are only trusted on requests from this computer (Tailscale's proxy).
 *
 * You are everyone in this computer's own Tailscale network (normally just your own account),
 * read from `tailscale status --json`. Anyone else who reaches troonooz is someone you shared the
 * computer with: they get their own reviews. Requests with no Tailscale identity (the website or the
 * extension on this computer) are yours. If troonooz can't read Tailscale (and no
 * TROONOOZ_OWNER_LOGIN is set), it can't tell people apart, and everyone shares, as before.
 *
 * **Off the VPN** (the owner asked in December 2026 to take troonooz off the VPN): a person can also
 * be known by a **personal key**, a long random secret their app keeps in the iPhone's Keychain and
 * sends with every request, so they need no Tailscale. An app that reaches troonooz through
 * Tailscale is given its key the first time it asks (`issueKey`), and from then on works without
 * Tailscale; someone new gets theirs from an **invite**, a one-time code in the link the owner sends,
 * which their app trades for a key (`invite`, `join`). Only hashes of keys and codes are kept in
 * data/people.json. With TROONOOZ_PUBLIC on, a request with neither a key nor a Tailscale identity
 * is refused (app.ts), which is what makes it safe to give troonooz a public address.
 */
import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Request } from "express";

/** Who Tailscale says is asking. */
export interface Visitor {
  login: string;
  name: string;
}

export interface Person {
  /** null for the owner; else a short id for this person (kept on their reviews and devices). */
  id: string | null;
  owner: boolean;
  /** Their name in Tailscale ("" when unknown). */
  name: string;
  login: string | null;
  blocked: boolean;
}

export const OWNER: Person = { id: null, owner: true, name: "", login: null, blocked: false };

/** Someone who has used troonooz through a share or an invite, as kept in data/people.json. */
export interface PersonRecord {
  /** Their Tailscale account; "" for someone who joined with an invite. */
  login: string;
  name: string;
  first_seen: string;
  last_seen: string;
  blocked?: boolean;
  /** Hashes of their personal keys, one for each of their devices, newest last. */
  keys?: string[];
}

/** An invite not yet used: who it's for, and until when its code works. Kept under its code's hash. */
export interface InviteRecord {
  name: string;
  created: string;
  expires: string;
}

export const KEYS = {
  /** A person's most devices: an older one's key stops working when one more is given. */
  perPerson: 5,
  /** How long an invite's code works (days), and the most invites waiting at once. */
  inviteDays: 7,
  invites: 50,
  /** What a key and an invite code start with, so one is never taken for the other. */
  keyPrefix: "tk_",
  invitePrefix: "ti_",
} as const;

/** What's kept of a key or an invite code: its SHA-256, never the secret itself. */
export function secretHash(secret: string): string {
  return createHash("sha256").update(secret.trim()).digest("hex");
}

const newSecret = (prefix: string, bytes: number) => `${prefix}${randomBytes(bytes).toString("base64url")}`;

/** Whether a request came through Tailscale Funnel, from the public internet: Tailscale's proxy marks those, and they carry no identity. */
export function throughFunnel(req: Request): boolean {
  return Boolean(req.headers["tailscale-funnel-request"]);
}

/** This computer's own Tailscale network. */
export interface Tailnet {
  /** The account this computer is signed in with. */
  self: string;
  /** Everyone in this computer's own network (self included), not the people it was shared with. */
  members: string[];
}

export type TailnetReader = () => Promise<Tailnet | null>;

const LOOPBACK = /^(?:127\.|::1$|::ffff:127\.)/;

/** Requests Tailscale's proxy passes on come from this computer; anything else can't be trusted to say who it is. */
export function fromThisComputer(req: Request): boolean {
  return LOOPBACK.test(req.socket?.remoteAddress ?? "");
}

/** Tailscale writes names with letters outside ASCII as RFC 2047 "Q" encoded words. */
export function decodeHeaderValue(v: string): string {
  return v
    .replace(/\?=\s+=\?/g, "?==?")
    .replace(/=\?utf-8\?q\?([^?]*)\?=/gi, (_, text: string) => {
      const bytes: number[] = [];
      for (let i = 0; i < text.length; i++) {
        const ch = text[i]!;
        const hex = text.slice(i + 1, i + 3);
        if (ch === "_") bytes.push(0x20);
        else if (ch === "=" && /^[0-9a-f]{2}$/i.test(hex)) {
          bytes.push(Number.parseInt(hex, 16));
          i += 2;
        } else bytes.push(ch.charCodeAt(0) & 0xff);
      }
      return Buffer.from(bytes).toString("utf8");
    });
}

/** Who Tailscale says sent this request, or null when it didn't come through Tailscale (or can't be trusted). */
export function visitorOf(req: Request): Visitor | null {
  // (Nobody on the public internet is someone Tailscale vouches for, whatever headers they send.)
  if (!fromThisComputer(req) || throughFunnel(req)) return null;
  const header = (name: string) => {
    const v = req.headers[name];
    return decodeHeaderValue(String(Array.isArray(v) ? v[0] : (v ?? "")))
      .trim()
      .slice(0, 200);
  };
  const login = header("tailscale-user-login");
  if (!login) return null;
  return { login, name: header("tailscale-user-name") };
}

/** A person's id: short, stable, and not their email address. */
export function personId(login: string): string {
  return `p${createHash("sha256").update(login.trim().toLowerCase()).digest("hex").slice(0, 11)}`;
}

/**
 * This computer's own network from `tailscale status --json`: its own account, and the accounts of
 * devices in the same network. Devices of people it was shared with ("sharee" nodes) and devices
 * others shared into this network are left out.
 */
export function parseTailscaleStatus(json: unknown): Tailnet | null {
  if (!json || typeof json !== "object") return null;
  const st = json as {
    Self?: { UserID?: number };
    Peer?: Record<string, { UserID?: number; ShareeNode?: boolean; AltSharerUserID?: number; DNSName?: string }>;
    User?: Record<string, { LoginName?: string }>;
    CurrentTailnet?: { MagicDNSSuffix?: string } | null;
    MagicDNSSuffix?: string;
  };
  const login = (id: number | undefined) => (id === undefined ? "" : (st.User?.[String(id)]?.LoginName ?? "").trim().toLowerCase());
  const self = login(st.Self?.UserID);
  if (!self) return null;
  const members = new Set([self]);
  const suffix = (st.CurrentTailnet?.MagicDNSSuffix || st.MagicDNSSuffix || "").toLowerCase();
  if (suffix) {
    for (const p of Object.values(st.Peer ?? {})) {
      if (p.ShareeNode || p.AltSharerUserID) continue;
      // Devices shared into this network keep their own network's name.
      if (!(p.DNSName ?? "").toLowerCase().endsWith(`.${suffix}.`)) continue;
      const l = login(p.UserID);
      if (l) members.add(l);
    }
  }
  return { self, members: [...members] };
}

/** Where the Tailscale command line usually is, after the plain name (on the PATH). */
const TAILSCALE = process.platform === "win32" ? ["tailscale", "C:\\Program Files\\Tailscale\\tailscale.exe"] : ["tailscale", "/Applications/Tailscale.app/Contents/MacOS/Tailscale"];

/** Reads this computer's own network with the Tailscale command line; null when it can't. */
export function tailscaleStatus(commands = TAILSCALE): TailnetReader {
  return async () => {
    for (const cmd of commands) {
      try {
        const out = await new Promise<string>((resolve, reject) =>
          execFile(cmd, ["status", "--json"], { timeout: 8000, windowsHide: true, maxBuffer: 32 * 1024 * 1024 }, (err, stdout) =>
            stdout && String(stdout).trim().startsWith("{") ? resolve(String(stdout)) : reject(err ?? new Error("no output")),
          ),
        );
        const net = parseTailscaleStatus(JSON.parse(out));
        if (net) return net;
      } catch {
        // Not there, or Tailscale isn't running: try the next place.
      }
    }
    return null;
  };
}

/** How often troonooz may ask Tailscale again when someone new turns up. */
const REREAD_MS = 15_000;
/** How often a person's "last seen" time is written to disk. */
const SAVE_SEEN_MS = 60_000;

export class People {
  private readonly file: string;
  /** Owner accounts learned from Tailscale (kept, so a later hiccup reading Tailscale changes nothing). */
  private readonly owners = new Set<string>();
  /** Owner accounts set in TROONOOZ_OWNER_LOGIN. */
  private readonly pinned: Set<string>;
  private readonly people = new Map<string, PersonRecord>();
  /** Hashes of the owner's personal keys, one for each device, newest last. */
  private ownerKeys: string[] = [];
  /** Invites not yet used, by the hash of their code. */
  private readonly invites = new Map<string, InviteRecord>();
  private reading: Promise<Tailnet | null> | null = null;
  private lastRead = 0;
  private last: Tailnet | null = null;
  private seenTimer: NodeJS.Timeout | null = null;
  private writing: Promise<void> = Promise.resolve();
  private readonly readTailnet: TailnetReader;
  private readonly log: (m: string) => void;
  readonly enabled: boolean;

  constructor(
    dataDir: string,
    opts: { enabled?: boolean; ownerLogins?: string[]; readTailnet?: TailnetReader; log?: (m: string) => void } = {},
  ) {
    this.file = join(dataDir, "people.json");
    this.enabled = opts.enabled ?? true;
    this.pinned = new Set((opts.ownerLogins ?? []).map((l) => l.trim().toLowerCase()).filter(Boolean));
    this.readTailnet = opts.readTailnet ?? (async () => null);
    this.log = opts.log ?? ((m) => console.log(m));
  }

  /** Loads who troonooz has seen, then asks Tailscale who you are. */
  async init(): Promise<void> {
    try {
      const saved = JSON.parse(await readFile(this.file, "utf8")) as { owners?: unknown; people?: Record<string, PersonRecord>; owner_keys?: unknown; invites?: Record<string, InviteRecord> };
      const hashes = (v: unknown) => (Array.isArray(v) ? v.filter((h): h is string => typeof h === "string" && /^[0-9a-f]{64}$/.test(h)) : []);
      this.ownerKeys = hashes(saved.owner_keys);
      for (const [hash, inv] of Object.entries(saved.invites ?? {})) {
        if (/^[0-9a-f]{64}$/.test(hash) && inv && typeof inv.expires === "string") this.invites.set(hash, inv);
      }
      if (Array.isArray(saved.owners)) for (const o of saved.owners) if (typeof o === "string" && o.trim()) this.owners.add(o.trim().toLowerCase());
      for (const [id, p] of Object.entries(saved.people ?? {})) {
        if (/^p[0-9a-f]{11}$/.test(id) && p && typeof p.login === "string") this.people.set(id, { ...p, keys: hashes(p.keys) });
      }
    } catch {
      // Nobody yet.
    }
    if (this.enabled) await this.refresh(true);
  }

  /** Whether troonooz can tell you from the people you share it with. */
  get separating(): boolean {
    return this.enabled && (this.pinned.size > 0 || this.owners.size > 0);
  }

  /** Your Tailscale account, when known. */
  get ownerLogin(): string | null {
    return this.last?.self ?? [...this.pinned][0] ?? [...this.owners][0] ?? null;
  }

  /** Asks Tailscale who is in this computer's own network (at most every 15 seconds, unless `force`). */
  private refresh(force = false): Promise<Tailnet | null> {
    if (this.reading) return this.reading;
    if (!force && Date.now() - this.lastRead < REREAD_MS) return Promise.resolve(this.last);
    this.reading = (async () => {
      let net: Tailnet | null = null;
      try {
        net = await this.readTailnet();
      } catch {
        net = null;
      }
      this.lastRead = Date.now();
      if (net) {
        this.last = net;
        const before = this.owners.size;
        for (const m of net.members) this.owners.add(m);
        if (this.owners.size !== before) await this.save();
      }
      return net;
    })().finally(() => {
      this.reading = null;
    });
    return this.reading;
  }

  /** Who this is. Someone troonooz hasn't seen before is looked up in Tailscale first. */
  async identify(v: Visitor | null): Promise<Person> {
    if (!v || !this.enabled) return OWNER;
    const login = v.login.trim().toLowerCase();
    if (this.pinned.has(login) || this.owners.has(login)) return { ...OWNER, name: v.name, login };
    const id = personId(login);
    const known = this.people.get(id);
    if (known) {
      this.seen(known, v.name);
      return { id, owner: false, name: known.name || v.name, login: known.login, blocked: Boolean(known.blocked) };
    }
    const net = await this.refresh();
    if (net?.members.includes(login)) {
      this.owners.add(login);
      await this.save();
      return { ...OWNER, name: v.name, login };
    }
    // Without knowing who you are, troonooz can't tell people apart: everyone shares, as before.
    if (!this.separating) return { ...OWNER, name: v.name, login };
    const now = new Date().toISOString();
    const record: PersonRecord = { login: v.login.trim(), name: v.name, first_seen: now, last_seen: now };
    if (net || this.pinned.size > 0) {
      // Not in your own network: someone you shared this computer with.
      this.people.set(id, record);
      await this.save();
      this.log(`[troonooz] ${v.name || v.login} started using troonooz through a Tailscale share; their reviews are kept separate from yours.`);
    }
    // (If Tailscale couldn't be read just now, they're kept apart this time and looked up again next time.)
    return { id, owner: false, name: v.name, login: record.login, blocked: false };
  }

  private seen(p: PersonRecord, name: string): void {
    p.last_seen = new Date().toISOString();
    if (name && name !== p.name) p.name = name;
    this.seenTimer ??= setTimeout(() => {
      this.seenTimer = null;
      void this.save();
    }, SAVE_SEEN_MS);
    this.seenTimer.unref?.();
  }

  /** Everyone who has used troonooz through a share or an invite, newest first (never their keys). */
  list(): Array<Omit<PersonRecord, "keys"> & { id: string; blocked: boolean }> {
    return [...this.people.entries()]
      .map(([id, { keys: _keys, ...p }]) => ({ ...p, id, blocked: Boolean(p.blocked) }))
      .sort((a, b) => b.last_seen.localeCompare(a.last_seen));
  }

  // ---- Personal keys and invites: troonooz without Tailscale ----

  /** Who a personal key belongs to; null when it's nobody's (a wrong, replaced or made-up key). */
  byKey(key: string): Person | null {
    if (!key.startsWith(KEYS.keyPrefix)) return null;
    const hash = secretHash(key);
    if (this.ownerKeys.includes(hash)) return { ...OWNER, login: this.ownerLogin };
    for (const [id, p] of this.people) {
      if (!p.keys?.includes(hash)) continue;
      this.seen(p, "");
      return { id, owner: false, name: p.name, login: p.login || null, blocked: Boolean(p.blocked) };
    }
    return null;
  }

  /**
   * A new personal key for this person's device, given once and kept only as its hash. For someone
   * Tailscale vouched for who isn't in data/people.json (kept apart this once while Tailscale
   * couldn't be read), there is nobody to keep it for: null.
   */
  async issueKey(person: Person): Promise<string | null> {
    const key = newSecret(KEYS.keyPrefix, 32);
    const hash = secretHash(key);
    if (person.owner) this.ownerKeys = [...this.ownerKeys, hash].slice(-KEYS.perPerson);
    else {
      const record = person.id ? this.people.get(person.id) : undefined;
      if (!record) return null;
      record.keys = [...(record.keys ?? []), hash].slice(-KEYS.perPerson);
    }
    await this.save();
    return key;
  }

  /** The owner invites someone: a one-time code for the link they're sent, good for a week. */
  async invite(name: string, now = new Date()): Promise<{ code: string; expires: string } | null> {
    this.dropExpired(now);
    if (this.invites.size >= KEYS.invites) return null;
    const code = newSecret(KEYS.invitePrefix, 18);
    const expires = new Date(now.getTime() + KEYS.inviteDays * 86_400_000).toISOString();
    this.invites.set(secretHash(code), { name: name.trim().slice(0, 60), created: now.toISOString(), expires });
    await this.save();
    return { code, expires };
  }

  /** How many invites are waiting to be used. */
  pendingInvites(now = new Date()): number {
    this.dropExpired(now);
    return this.invites.size;
  }

  /**
   * Someone opens their invite: its code is used up, they become a person with their own reviews,
   * and their app gets its key. Null for a code that's wrong, used or more than a week old.
   */
  async join(code: string, now = new Date()): Promise<{ key: string; person: Person } | null> {
    this.dropExpired(now);
    const hash = code.startsWith(KEYS.invitePrefix) ? secretHash(code) : "";
    const inv = hash ? this.invites.get(hash) : undefined;
    if (!inv) return null;
    this.invites.delete(hash);
    const id = `p${randomBytes(6).toString("hex").slice(0, 11)}`;
    const at = now.toISOString();
    const key = newSecret(KEYS.keyPrefix, 32);
    this.people.set(id, { login: "", name: inv.name, first_seen: at, last_seen: at, keys: [secretHash(key)] });
    await this.save();
    this.log(`[troonooz] ${inv.name || "Someone you invited"} joined with an invite; their reviews are kept separate from yours.`);
    return { key, person: { id, owner: false, name: inv.name, login: null, blocked: false } };
  }

  private dropExpired(now: Date): void {
    const at = now.toISOString();
    for (const [hash, inv] of this.invites) if (inv.expires < at) this.invites.delete(hash);
  }

  /** Turns someone's access off (or back on). False if there's no such person. */
  async setBlocked(id: string, blocked: boolean): Promise<boolean> {
    const p = this.people.get(id);
    if (!p) return false;
    p.blocked = blocked || undefined;
    await this.save();
    return true;
  }

  private save(): Promise<void> {
    this.writing = this.writing.then(async () => {
      try {
        await mkdir(join(this.file, ".."), { recursive: true });
        const tmp = `${this.file}.tmp`;
        await writeFile(tmp, JSON.stringify({ owners: [...this.owners], owner_keys: this.ownerKeys, invites: Object.fromEntries(this.invites), people: Object.fromEntries(this.people) }, null, 2), { mode: 0o600 });
        await rename(tmp, this.file);
      } catch (err) {
        this.log(`[troonooz] could not save data/people.json: ${String(err)}`);
      }
    });
    return this.writing;
  }

  close(): void {
    if (this.seenTimer) clearTimeout(this.seenTimer);
    this.seenTimer = null;
  }
}
