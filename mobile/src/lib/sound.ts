import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import boopFile from "../../assets/sounds/boop.wav";
import humFile from "../../assets/sounds/hum.m4a";
import pulseFile from "../../assets/sounds/pulse.m4a";
import zapFile from "../../assets/sounds/zap.wav";
import { SOUND, fadeSteps, loopsFor, type Loop } from "./soundPlan";

/**
 * Plays troonooz's sounds (the owner asked for them in December 2026; what plays when is in
 * lib/soundPlan.ts): the background hum, the pulse while a review is in progress, the boop when one
 * is done, and the zap when a screen is tapped. All four were made for troonooz
 * (scripts/make-sounds.py), so nothing is borrowed from anywhere.
 *
 * They play as ambient sound: they follow the iPhone's silent switch and volume buttons, and mix
 * with music or a podcast instead of stopping it. The player is a native part of the app
 * (expo-audio, in builds from version 1.3.0 on); without it, or if anything about it fails, there's
 * simply no sound. Sounds can be turned off in Settings, and that's kept on the iPhone.
 */

type AudioLib = typeof import("expo-audio");
type Player = import("expo-audio").AudioPlayer;
type Name = Loop | "boop" | "zap";

const FILES: Record<Name, number> = { hum: humFile, pulse: pulseFile, boop: boopFile, zap: zapFile };
const KEY = "troonooz.sounds";

let lib: AudioLib | null | undefined;
// True once the iPhone has been told these are ambient sounds: nothing plays before that.
let ready = false;
const players: Partial<Record<Name, Player>> = {};
// Sounds are on unless turned off in Settings; `active`: troonooz is open and on screen; `running`: a review is in progress.
const state = { on: true, active: false, running: false };
// True once the setting kept on the iPhone has been read: nothing plays before that, so sounds turned off stay off.
let settled = false;
// How far each looping sound has faded in (0–1), and its fade in progress.
const level: Record<Loop, number> = { hum: 0, pulse: 0 };
const fades: Partial<Record<Loop, ReturnType<typeof setInterval>>> = {};
const listeners = new Set<(on: boolean) => void>();

/** The native player, or null where the app has none (a build from before sounds). */
function audio(): AudioLib | null {
  if (lib !== undefined) return lib;
  try {
    // Loaded only when first needed, so an app without the player still starts.
    const loaded = require("expo-audio") as AudioLib;
    lib = loaded;
    // Ambient: quiet with the silent switch on, and alongside whatever else is playing. Nothing
    // plays until the iPhone has been told so; then whatever should be playing starts.
    void loaded
      .setAudioModeAsync({ playsInSilentMode: false, interruptionMode: "mixWithOthers", shouldPlayInBackground: false })
      .catch(() => {})
      .then(() => {
        ready = true;
        if (state.on) {
          // The two short ones, loaded ahead so the first tap's zap isn't late.
          player("zap");
          player("boop");
        }
        sync();
      });
  } catch {
    lib = null;
  }
  return lib;
}

function player(name: Name): Player | null {
  const existing = players[name];
  if (existing) return existing;
  const a = audio();
  if (!a || !ready) return null;
  try {
    const made = a.createAudioPlayer(FILES[name]);
    const loops = name === "hum" || name === "pulse";
    made.loop = loops;
    made.volume = loops ? 0 : SOUND[name];
    players[name] = made;
    return made;
  } catch {
    return null;
  }
}

/** Fades a looping sound in (and starts it) or out (and pauses it). */
function fade(name: Loop, on: boolean): void {
  const target = on ? 1 : 0;
  // Never started, and not wanted: nothing to do (and no player is made for it).
  if (!on && !players[name]) return;
  const p = player(name);
  if (!p) return;
  try {
    // Each time it's wanted, even if it was at full level: the iPhone pauses sounds itself when
    // troonooz leaves the screen, and this starts it again on the way back.
    if (on) p.play();
  } catch {
    return;
  }
  const running = fades[name];
  if (running) clearInterval(running);
  fades[name] = undefined;
  if (level[name] === target) {
    if (!on) {
      try {
        p.pause();
      } catch {
        // The player has gone.
      }
    }
    return;
  }
  const steps = fadeSteps(level[name], target, name === "hum" ? SOUND.humFadeMs : SOUND.pulseFadeMs);
  let i = 0;
  const timer = setInterval(() => {
    level[name] = steps[i++]!;
    try {
      p.volume = SOUND[name] * level[name];
      if (i >= steps.length && !on) p.pause();
    } catch {
      // The player has gone: nothing to fade.
    }
    if (i >= steps.length) {
      clearInterval(timer);
      if (fades[name] === timer) fades[name] = undefined;
    }
  }, SOUND.stepMs);
  fades[name] = timer;
}

function sync(): void {
  const want = loopsFor({ ...state, on: state.on && settled });
  fade("hum", want.hum);
  fade("pulse", want.pulse);
}

// The short sounds that have played before: they go back to their start before playing again.
const used: Partial<Record<"boop" | "zap", boolean>> = {};

function once(name: "boop" | "zap"): void {
  if (!state.on || !settled || !state.active) return;
  const p = player(name);
  if (!p) return;
  try {
    p.volume = SOUND[name];
    if (!used[name]) {
      used[name] = true;
      p.play();
      return;
    }
    // From its start each time, even if the last one is still sounding: back to the start first, then play.
    void p
      .seekTo(0)
      .then(() => p.play())
      .catch(() => {});
  } catch {
    // No sound this time.
  }
}

/** troonooz has come on screen, or left it: the hum (and the pulse) fade in or out with it. */
export function setSoundActive(active: boolean): void {
  state.active = active;
  sync();
}

/** A review is in progress, or none is any more: the pulse fades in or out. */
export function setSoundRunning(running: boolean): void {
  state.running = running;
  sync();
}

/** The boop: a review in progress has just finished. */
export function boop(): void {
  once("boop");
}

/** The zap: a screen was tapped. */
export function zap(): void {
  once("zap");
}

/** Reads whether Sounds was turned off in Settings (kept on the iPhone). */
export async function loadSoundSetting(): Promise<void> {
  try {
    const saved = await AsyncStorage.getItem(KEY);
    if (saved === "off" && state.on) {
      state.on = false;
      listeners.forEach((tell) => tell(false));
    }
  } catch {
    // Not kept: sounds stay on.
  }
  settled = true;
  sync();
}

/** Turns troonooz's sounds on or off (Settings), and keeps that. */
export function setSoundOn(on: boolean): void {
  state.on = on;
  settled = true;
  listeners.forEach((tell) => tell(on));
  sync();
  AsyncStorage.setItem(KEY, on ? "on" : "off").catch(() => {});
}

/** Whether sounds are on, for Settings' switch. */
export function useSoundOn(): boolean {
  const [on, setOn] = useState(state.on);
  useEffect(() => {
    setOn(state.on);
    listeners.add(setOn);
    return () => {
      listeners.delete(setOn);
    };
  }, []);
  return on;
}
