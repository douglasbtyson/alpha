import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { useSettings } from "../settings";
import { FRESH, NO_FRESH, parseFresh, sameFresh, type Fresh } from "./fresh";

/** This week's stories as last fetched, kept on the iPhone so the game opens with them at once. */
const KEY = "troonooz.troolies.fresh";

let kept: { at: number; asked: number; fresh: Fresh } | null = null;

async function readKept(): Promise<typeof kept> {
  if (kept) return kept;
  try {
    const d = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "null") as { at?: number; asked?: number; fresh?: unknown } | null;
    // Stale ones aren't "this week" anymore.
    if (d && typeof d.at === "number" && Date.now() - d.at < FRESH.days * 86_400_000) kept = { at: d.at, asked: Number(d.asked) || 0, fresh: parseFresh(d.fresh) };
  } catch {
    // Nothing kept, or nothing that can be read: the built-in stories are always there.
  }
  return kept;
}

/**
 * The week's stories from your troonooz server, while the game is open: the ones kept on the iPhone
 * at once, then new ones when the server has them. Never waited for, and silent when there's no
 * server or it's from before the game.
 */
export function useFresh(open: boolean): Fresh {
  const { client } = useSettings();
  const [fresh, setFresh] = useState<Fresh>(kept?.fresh ?? NO_FRESH);
  useEffect(() => {
    if (!open) return;
    let on = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = async (tries: number) => {
      if (!client) return;
      try {
        const a = await client.troolies();
        if (!on) return;
        const got = parseFresh(a.stories);
        if (got.claims.length + got.trios.length > 0) {
          // While new ones are still being found this isn't the answer yet: closed now, the game asks again when it's next opened.
          const asked = a.finding ? (kept?.asked ?? 0) : Date.now();
          kept = { at: Date.parse(a.found_at ?? "") || Date.now(), asked, fresh: got };
          setFresh((had) => (sameFresh(had, got) ? had : got));
          void AsyncStorage.setItem(KEY, JSON.stringify(kept)).catch(() => {});
        }
        if (a.finding && tries < FRESH.polls) timer = setTimeout(() => void ask(tries + 1), FRESH.pollMs);
      } catch {
        // Not reachable, or a server from before the game: play on.
      }
    };
    void readKept().then((k) => {
      if (!on) return;
      if (k) setFresh((had) => (sameFresh(had, k.fresh) ? had : k.fresh));
      if (!k || Date.now() - k.asked > FRESH.askMs) void ask(0);
    });
    return () => {
      on = false;
      if (timer) clearTimeout(timer);
    };
  }, [open, client]);
  return fresh;
}
