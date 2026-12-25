import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { useSettings } from "../settings";
import { FRESH, NO_FRESH, parseFresh, sameFresh, type Fresh } from "./fresh";

/** This week's stories as last fetched, kept on the iPhone so the game opens with them at once. */
const KEY = "troonooz.troolies.fresh";

let kept: { at: number; asked: number; fresh: Fresh } | null = null;

/** Stale ones aren't "this week" anymore. */
const current = (at: number) => Date.now() - at < FRESH.days * 86_400_000;

async function readKept(): Promise<typeof kept> {
  if (kept && current(kept.at)) return kept;
  kept = null;
  try {
    const d = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "null") as { at?: number; asked?: number; fresh?: unknown } | null;
    if (d && typeof d.at === "number" && current(d.at)) kept = { at: d.at, asked: Number(d.asked) || 0, fresh: parseFresh(d.fresh) };
  } catch {
    // Nothing kept, or nothing that can be read: the built-in stories are always there.
  }
  return kept;
}

/**
 * The week's stories from your troonooz server, while the game is open: the ones kept on the iPhone
 * at once, then new ones when the server has them (asked again when the app comes back to a game left
 * open, if it has been a while). Never waited for, and silent when there's no server or it's from
 * before the game.
 */
export function useFresh(open: boolean): Fresh {
  const { client } = useSettings();
  const [fresh, setFresh] = useState<Fresh>(kept?.fresh ?? NO_FRESH);
  useEffect(() => {
    if (!open) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // (Which look is the latest: an answer to an earlier one is let go.)
    let latest = 0;
    const ask = async (tries: number, mine: number) => {
      if (!client) return;
      try {
        const a = await client.troolies();
        if (mine !== latest) return;
        const got = parseFresh(a.stories);
        if (got.claims.length + got.trios.length > 0) {
          // While new ones are still being found this isn't the answer yet: closed now, the game asks again when it's next opened.
          const asked = a.finding ? (kept?.asked ?? 0) : Date.now();
          kept = { at: Date.parse(a.found_at ?? "") || Date.now(), asked, fresh: got };
          setFresh((had) => (sameFresh(had, got) ? had : got));
          void AsyncStorage.setItem(KEY, JSON.stringify(kept)).catch(() => {});
        }
        if (a.finding && tries < FRESH.polls) timer = setTimeout(() => void ask(tries + 1, mine), FRESH.pollMs);
      } catch {
        // Not reachable, or a server from before the game: play on.
      }
    };
    const look = async () => {
      const mine = ++latest;
      if (timer) clearTimeout(timer);
      const k = await readKept();
      if (mine !== latest) return;
      const got = k?.fresh ?? NO_FRESH;
      setFresh((had) => (sameFresh(had, got) ? had : got));
      if (!k || Date.now() - k.asked > FRESH.askMs) void ask(0, mine);
    };
    void look();
    const sub = AppState.addEventListener("change", (state) => (state === "active" ? void look() : undefined));
    return () => {
      latest = -1;
      if (timer) clearTimeout(timer);
      sub.remove();
    };
  }, [open, client]);
  return fresh;
}
