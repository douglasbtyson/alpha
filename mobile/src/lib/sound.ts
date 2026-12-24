import AsyncStorage from "@react-native-async-storage/async-storage";
import { requireOptionalNativeModule } from "expo";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import boopFile from "../../assets/sounds/boop.wav";
import humFile from "../../assets/sounds/hum.m4a";
import pulseFile from "../../assets/sounds/pulse.m4a";
import beamFile from "../../assets/sounds/troolies/beam.wav";
import burstFile from "../../assets/sounds/troolies/burst.wav";
import goldFile from "../../assets/sounds/troolies/gold.wav";
import right1File from "../../assets/sounds/troolies/right1.wav";
import right2File from "../../assets/sounds/troolies/right2.wav";
import right3File from "../../assets/sounds/troolies/right3.wav";
import right4File from "../../assets/sounds/troolies/right4.wav";
import right5File from "../../assets/sounds/troolies/right5.wav";
import winFile from "../../assets/sounds/troolies/win.wav";
import wrongFile from "../../assets/sounds/troolies/wrong.wav";
import warpFile from "../../assets/sounds/warp.wav";
import whooshFile from "../../assets/sounds/whoosh.wav";
import zapFile from "../../assets/sounds/zap.wav";
import { SOUND, fadeSteps, gameClip, levelOf, loopsFor, warpsOnArrival, type GameClip, type GameSound, type Loop, type Short } from "./soundPlan";

/**
 * Plays troonooz's sounds (the owner asked for them in December 2026; what plays when is in
 * lib/soundPlan.ts): the background hum, the pulse while a review is in progress, the boop when one
 * is done, the zap when a screen is tapped, the warp when you go to a new screen and the whoosh when
 * a screen expands or minimizes. All six were made for troonooz
 * (scripts/make-sounds.py), so nothing is borrowed from anywhere.
 *
 * They play as ambient sound: they follow the iPhone's silent switch and volume buttons, and mix
 * with music or a podcast instead of stopping it. The player is a native part of the app
 * (expo-audio, in builds from version 1.3.0 on); without it, or if anything about it fails, there's
 * simply no sound. Sounds can be turned off in Settings, and that's kept on the iPhone.
 *
 * Nothing plays once troonooz leaves the screen (minimized, or the iPhone's screen turned off): the
 * owner reported in December 2026 that the sounds kept playing then. They used to fade out over a
 * second and a half, on a timer that the iPhone stops when the app leaves the screen, which could
 * leave them playing. Now everything is paused at once, the app's audio is switched off as a whole
 * (`setIsAudioActiveAsync(false)`: the player then refuses to play at all), and it's switched back
 * on, with the hum fading in, only when troonooz is on screen again.
 */

type AudioLib = typeof import("expo-audio");
type Player = import("expo-audio").AudioPlayer;
type Name = Loop | Short;

/** Troolies' sounds, loaded only while the game is open (docs/troolies.md). */
const GAME_FILES: Record<GameClip, number> = { right1: right1File, right2: right2File, right3: right3File, right4: right4File, right5: right5File, wrong: wrongFile, beam: beamFile, burst: burstFile, win: winFile, gold: goldFile };
const FILES: Record<Name, number> = { hum: humFile, pulse: pulseFile, boop: boopFile, zap: zapFile, warp: warpFile, whoosh: whooshFile, ...GAME_FILES };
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
    // Without the player's native part, the package must not be loaded at all: a `require` that
    // throws while the app runs is reported as a fatal error before this try/catch sees it.
    if (Platform.OS !== "web" && !requireOptionalNativeModule("ExpoAudio")) {
      lib = null;
      return lib;
    }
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
          player("warp");
          player("whoosh");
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
    made.volume = loops ? 0 : levelOf(name);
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

/**
 * Everything stops at once, with no fade: troonooz has left the screen (or Sounds was turned off).
 * A fade runs on a timer, and the iPhone stops timers when the app leaves the screen.
 */
function silence(): void {
  for (const name of ["hum", "pulse"] as const) {
    const running = fades[name];
    if (running) clearInterval(running);
    fades[name] = undefined;
    level[name] = 0;
  }
  for (const p of Object.values(players)) {
    try {
      p.volume = 0;
      p.pause();
    } catch {
      // The player has gone.
    }
  }
}

// The app's audio as a whole, switched off while troonooz is off screen (one change at a time, in order).
let audioOn = true;
let switching: Promise<void> = Promise.resolve();

function switchAudio(on: boolean): void {
  if (on === audioOn) return;
  audioOn = on;
  const a = lib;
  if (!a) {
    if (on) sync();
    return;
  }
  switching = switching
    .then(() => a.setIsAudioActiveAsync(on))
    .catch(() => {})
    .then(() => {
      // Back on screen: whatever should be playing starts once the audio is back on.
      if (on) sync();
    });
}

function sync(): void {
  const want = loopsFor({ ...state, on: state.on && settled });
  if (!want.hum && !want.pulse) silence();
  if (!state.active) return;
  fade("hum", want.hum);
  fade("pulse", want.pulse);
}

// The short sounds that have played before: they go back to their start before playing again.
const used: Partial<Record<Short, boolean>> = {};

function once(name: Short): void {
  if (!state.on || !settled || !state.active) return;
  const p = player(name);
  if (!p) return;
  try {
    p.volume = levelOf(name);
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
  if (state.active === active) return;
  state.active = active;
  if (!active) {
    // Off screen: everything is paused now, and the app's audio switched off until it's back.
    silence();
    switchAudio(false);
    return;
  }
  if (audioOn) sync();
  else switchAudio(true);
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

// When the last whoosh played (ms since 1970): the change of screen it leads to plays no warp.
let whooshedAt = 0;

/** The whoosh: a screen expands or minimizes (the owner asked for it in December 2026). */
export function whoosh(): void {
  whooshedAt = Date.now();
  once("whoosh");
}

/** The warp, a futuristic zap: you've gone to a new screen (the owner asked for it in December 2026). Not right after a whoosh, which covers it. */
export function warp(): void {
  if (warpsOnArrival(whooshedAt, Date.now())) once("warp");
}

/** One of Troolies' sounds, or the zap or the warp in the game; `times`: what the streak multiplies by, for a right answer's step up. */
export function gameSound(name: GameSound | "zap" | "warp", times = 1): void {
  once(name === "zap" || name === "warp" ? name : gameClip(name, times));
}

/** Troolies has opened, or closed: its sounds are loaded ahead, so the first isn't late, and let go again. */
export function setGameSounds(open: boolean): void {
  for (const name of Object.keys(GAME_FILES) as GameClip[]) {
    if (open) {
      if (state.on) player(name);
      continue;
    }
    const p = players[name];
    delete players[name];
    delete used[name];
    try {
      p?.remove();
    } catch {
      // It had gone already.
    }
  }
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
