import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { useActiveChecks } from "../lib/activeChecks";
import { boop, loadSoundSetting, setSoundActive, setSoundRunning } from "../lib/sound";
import { finishedSince } from "../lib/soundPlan";

/**
 * troonooz's sounds, for the whole app (the owner asked for them in December 2026): the low hum in
 * the background while troonooz is on screen, the pulse while a review is in progress, and the boop
 * when one finishes (lib/sound.ts; the zap is played where a screen is tapped). Draws nothing.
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
