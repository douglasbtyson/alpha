import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { wantsKey } from "../lib/connect";
import { useSettings } from "../lib/settings";

/**
 * Gets this iPhone its own key, so troonooz works without Tailscale (the owner asked in December
 * 2026 to take troonooz off the VPN). An app that has no key and reaches its server through
 * Tailscale asks for one, once, and keeps it in the Keychain; every request after that carries it,
 * so the server knows who it is with Tailscale on or off. Nothing shows: Settings' People card says
 * whether this iPhone has its key. Looked at when the app opens and each time it comes back on
 * screen; a server from before keys, or one reached some other way, is left alone.
 */
export function KeyKeeper() {
  const { ready, client, token, setToken } = useSettings();
  const asking = useRef(false);
  useEffect(() => {
    if (!ready || !client || token) return;
    let gone = false;
    const look = async () => {
      if (asking.current) return;
      asking.current = true;
      try {
        if (!wantsKey(await client.health(), token)) return;
        const { key } = await client.key();
        if (!gone && key) await setToken(key);
      } catch {
        // Out of reach, or an older server: it looks again the next time troonooz opens.
      } finally {
        asking.current = false;
      }
    };
    void look();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void look();
    });
    return () => {
      gone = true;
      sub.remove();
    };
  }, [ready, client, token, setToken]);
  return null;
}
