/**
 * Pictures waiting to be cropped on Home (with "Crop photos before troonooz submission" on in
 * Settings). Upload Scoop, the Share sheet and Back Tap each hand their pictures here instead of
 * sending them, and go to Home, where the crop screen shows on top of the list (`CropScreen`). It
 * sends them, with their boxes, when Scoop It is tapped.
 */
import { useSyncExternalStore } from "react";
import type { CheckMode, PickedImage } from "./api";

export interface CropRequest {
  images: PickedImage[];
  /** A link or text that came with them (from the Share sheet), sent along. */
  urls?: string[];
  text?: string;
  mode: CheckMode;
  /** Back Tap's pictures go as the shortcut's, so its setup checklist sees it working. */
  source: "app" | "shortcut";
  /** What they are, for messages: "screenshot", "image", "images". */
  what: string;
  /** Deletes the app's own copies once they're sent or the crop is canceled. */
  cleanup?(): void;
  /** Set when handed over, so the crop screen starts afresh for each new set of pictures. */
  key?: number;
}

let handed = 0;

let pending: CropRequest | null = null;
const listeners = new Set<() => void>();
const tell = () => {
  for (const l of listeners) l();
};

/** Hands pictures to the crop screen (replacing any still waiting, whose copies are deleted). */
export function askToCrop(req: CropRequest): void {
  if (pending && pending !== req) pending.cleanup?.();
  req.key = ++handed;
  pending = req;
  tell();
}

/** Takes the waiting pictures off the crop screen, deleting the app's copies unless `keep`. */
export function finishCrop(req: CropRequest, keep = false): void {
  if (pending !== req) return;
  pending = null;
  if (!keep) req.cleanup?.();
  tell();
}

export function pendingCrop(): CropRequest | null {
  return pending;
}

export function usePendingCrop(): CropRequest | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => pending,
    () => null,
  );
}
