import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { AppState } from "react-native";
import { keepLastLine, seenFinished } from "./banner";
import { useSettings } from "./settings";
import type { ActiveJob } from "./types";

interface ActiveChecks {
  jobs: ActiveJob[];
  /** True once the server's list has arrived (false again after switching servers). */
  loaded: boolean;
  dismissed: ReadonlySet<string>;
  dismiss(jobId: string): void;
  /** Look again now, for example right after starting a check. */
  refresh(): void;
  /** The check on screen now (the status banner doesn't repeat it). */
  viewing: string | null;
  setViewing: Dispatch<SetStateAction<string | null>>;
  /** Other reviews on screen with it, when several run at once (the banner doesn't repeat them either). */
  together: readonly string[];
  setTogether: Dispatch<SetStateAction<readonly string[]>>;
}

const Context = createContext<ActiveChecks>({
  jobs: [],
  loaded: false,
  dismissed: new Set(),
  dismiss: () => {},
  refresh: () => {},
  viewing: null,
  setViewing: () => {},
  together: [],
  setTogether: () => {},
});

/** How often to ask the server while the app is open: often while a check runs, rarely otherwise. */
const BUSY_MS = 2500;
const IDLE_MS = 5_000;

/**
 * Keeps track of checks running on the server (whichever way they were started: Back Tap, Share,
 * or the app), for the status banner. Asks only while the app is on screen.
 */
export function ActiveChecksProvider({ children }: { children: ReactNode }) {
  const { client } = useSettings();
  const [jobs, setJobs] = useState<ActiveJob[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());
  const [active, setActive] = useState(AppState.currentState === "active");
  const [tick, setTick] = useState(0);
  const [viewing, setViewing] = useState<string | null>(null);
  const [together, setTogether] = useState<readonly string[]>([]);
  const unsupported = useRef(false);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => setActive(s === "active"));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    unsupported.current = false;
    setJobs([]);
    setLoaded(false);
  }, [client]);

  useEffect(() => {
    if (!client || !active || unsupported.current) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const poll = async () => {
      let next = IDLE_MS;
      try {
        const list = await client.activeJobs();
        if (!alive) return;
        setJobs((previous) => keepLastLine(previous, list));
        setLoaded(true);
        if (list.some((j) => j.status === "running")) next = BUSY_MS;
      } catch (err) {
        // A server from before the banner existed has no /api/jobs list: stop asking.
        if ((err as { status?: number }).status === 404) {
          unsupported.current = true;
          return;
        }
      }
      if (alive) timer = setTimeout(poll, next);
    };
    void poll();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [client, active, tick]);

  // A review whose end was on screen (its own page, or with others on one page) isn't announced again
  // on other screens: seen there, it's dismissed.
  useEffect(() => {
    const seen = seenFinished(jobs, new Set([...(viewing ? [viewing] : []), ...together]), dismissed);
    if (seen.length) setDismissed((d) => new Set([...d, ...seen]));
  }, [jobs, viewing, together, dismissed]);

  const dismiss = useCallback((jobId: string) => setDismissed((d) => (d.has(jobId) ? d : new Set(d).add(jobId))), []);
  const refresh = useCallback(() => setTick((t) => t + 1), []);
  const value = useMemo(
    () => ({ jobs, loaded, dismissed, dismiss, refresh, viewing, setViewing, together, setTogether }),
    [jobs, loaded, dismissed, dismiss, refresh, viewing, together],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useActiveChecks(): ActiveChecks {
  return useContext(Context);
}
