import { usePathname } from "expo-router";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { useActiveChecks } from "../lib/activeChecks";
import { boop, loadSoundSetting, setSoundActive, setSoundRunning, warp } from "../lib/sound";
import { finishedSince } from "../lib/soundPlan";

/**
 * troonooz's sounds, for the whole app (the owner asked for them in December 2026): the low hum in
 * the background while troonooz is on screen, the pulse while a review is in progress, and the boop
 * when one finishes (lib/sound.ts; the zap is played where a screen is tapped), and the warp, a
 * futuristic zap, on arriving at a new screen (not when a screen expanded or minimized to get there:
 * that has its whoosh). Everything stops the moment troonooz leaves the screen: minimized, or the
 * iPhone's screen turned off (the owner reported in December 2026 that it kept playing). Draws nothing.
 */
export function Sounds() {
  const { jobs } = useActiveChecks();

  useEffect(() => {
    void loadSoundSetting();
    setSoundActive(AppState.currentState === "active");
    const sub = AppState.addEventListener("change", (s) => setSoundActive(s === "active"));
    return () => {
      sub.remove();
      setSoundActive(false);
    };
  }, []);

  // A new screen: the warp (the owner asked for it in December 2026). Not for the screen the app opens on.
  const path = usePathname();
  const lastPath = useRef(path);
  useEffect(() => {
    if (lastPath.current === path) return;
    lastPath.current = path;
    warp();
  }, [path]);

  const running = jobs.some((j) => j.status === "running");
  useEffect(() => {
    setSoundRunning(running);
  }, [running]);

  const before = useRef(jobs);
  useEffect(() => {
    if (finishedSince(before.current, jobs)) boop();
    before.current = jobs;
  }, [jobs]);

  return null;
}
