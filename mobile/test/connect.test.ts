import { describe, expect, it } from "vitest";
import { TAILSCALE_APP, TAILSCALE_MACHINES, connectLink, connectTrouble, connectVerdict, inviteText, shortAddress, tailscaleInvite, testflightLink } from "../src/lib/connect";
import { normalizeServer } from "../src/lib/server";

const SERVER = "https://desktop-pk1.tail1.ts.net";

describe("the connect link", () => {
  it("names the server the way people type it, and the app reads it back as the same server", () => {
    expect(shortAddress(SERVER)).toBe("desktop-pk1.tail1.ts.net");
    expect(connectLink(SERVER)).toBe("troonooz://connect?server=desktop-pk1.tail1.ts.net");
    // A local server keeps what the app needs to find it again.
    expect(shortAddress("http://192.168.1.20:8787")).toBe("192.168.1.20:8787");
    expect(shortAddress("http://plain.example")).toBe("http://plain.example");
    for (const server of [SERVER, "http://192.168.1.20:8787", "http://plain.example", "http://my-pc:8787"]) {
      const link = new URL(connectLink(server));
      expect(link.protocol).toBe("troonooz:");
      expect(link.host).toBe("connect");
      expect(normalizeServer(link.searchParams.get("server"))).toBe(server);
    }
  });

  it("goes in an invite that lists each step and ends with the address to type if the link doesn't open", () => {
    const lines = inviteText(SERVER).split("\n");
    expect(lines[0]).toBe("Join my troonooz:");
    expect(lines[1]).toContain(TAILSCALE_APP);
    // A fresh install runs the last build's screens the first time it opens: they reopen it before the link, so the connect screen is there.
    expect(lines[3]).toContain("swipe it closed and open it again");
    expect(lines.findIndex((l) => l.includes("open it again"))).toBeLessThan(lines.findIndex((l) => l.includes("troonooz://")));
    expect(lines[4]!.endsWith(connectLink(SERVER))).toBe(true);
    expect(lines[5]!.endsWith("desktop-pk1.tail1.ts.net")).toBe(true);
    // The link ends its line, so a message app doesn't take what follows as part of it.
    expect(lines.filter((l) => l.includes("troonooz://")).length).toBe(1);
  });

  it("carries the Tailscale invite and the TestFlight public link, so every step is one tap", () => {
    const tailscale = "https://login.tailscale.com/admin/invite/AbC123";
    const testflight = "https://testflight.apple.com/join/Xy12Ab34";
    const lines = inviteText(SERVER, { tailscale, testflight }).split("\n");
    expect(lines).toHaveLength(6);
    expect(lines[2]!.endsWith(tailscale)).toBe(true);
    expect(lines[3]!.endsWith(testflight)).toBe(true);
    expect(lines[3]).toContain("swipe it closed and open it again");
    expect(lines[4]!.endsWith(connectLink(SERVER))).toBe(true);
    // With only one of them, the other step says where its invite comes from, as before.
    expect(inviteText(SERVER, { testflight }).split("\n")[2]).toContain("the Tailscale invite I sent you");
    expect(inviteText(SERVER, { tailscale, testflight: null }).split("\n")[3]).toContain("from the TestFlight invite");
  });

  it("finds the links in what was pasted, and nothing else", () => {
    expect(testflightLink("https://testflight.apple.com/join/Xy12Ab34")).toBe("https://testflight.apple.com/join/Xy12Ab34");
    expect(testflightLink("Join the beta: https://testflight.apple.com/join/Xy12Ab34.\n")).toBe("https://testflight.apple.com/join/Xy12Ab34");
    expect(testflightLink("https://example.com/join/Xy12Ab34")).toBeNull();
    expect(testflightLink("https://appstoreconnect.apple.com/apps")).toBeNull();
    expect(testflightLink(null)).toBeNull();
    expect(tailscaleInvite(" https://login.tailscale.com/admin/invite/AbC123 ")).toBe("https://login.tailscale.com/admin/invite/AbC123");
    // The Machines page itself isn't an invite, nor is a link somewhere else.
    expect(tailscaleInvite(TAILSCALE_MACHINES)).toBeNull();
    expect(tailscaleInvite("https://tailscale.example/admin/invite/AbC123")).toBeNull();
    expect(tailscaleInvite("")).toBeNull();
  });
});

describe("what the server's answer means when connecting", () => {
  const ready = { app: "troonooz", demo: false, claude_configured: true, auth_required: false, you: { owner: false, name: "Sam", blocked: false } };

  it("keeps a troonooz server that's ready", () => {
    expect(connectVerdict(ready)).toEqual({ keep: true, ok: true, text: "Connected." });
    // A server from before people were kept apart doesn't say who you are.
    expect(connectVerdict({ ...ready, you: undefined }).ok).toBe(true);
    expect(connectVerdict({ ...ready, demo: true, claude_configured: false }).ok).toBe(true);
  });

  it("doesn't keep something that isn't troonooz", () => {
    expect(connectVerdict({ ...ready, app: "something else" })).toMatchObject({ keep: false, ok: false });
  });

  it("keeps the server but says what's left to fix", () => {
    expect(connectVerdict({ ...ready, you: { owner: false, name: "Sam", blocked: true } })).toMatchObject({ keep: true, ok: false });
    expect(connectVerdict({ ...ready, auth_required: true }).text).toContain("API token");
    expect(connectVerdict({ ...ready, claude_configured: false }).text).toContain("Claude API key");
  });

  it("points at Tailscale when the server can't be reached", () => {
    expect(connectTrouble({ code: "network", message: "Can't reach your troonooz server." })).toContain("Open Tailscale");
    expect(connectTrouble({ code: "timeout", message: "x" })).toContain("Open Tailscale");
    expect(connectTrouble(new Error("The server answered with an error (500)."))).toBe("The server answered with an error (500).");
    expect(connectTrouble(null)).toBe("Something went wrong while connecting. Try again.");
  });
});
