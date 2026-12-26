import { useCallback, useEffect, useRef } from "react";
import { Platform, type GestureResponderEvent } from "react-native";
import { useLater } from "./motion";

/**
 * Whether a finger is on the game, and what waits for it to lift.
 *
 * An iPhone tells the app about a finger through the view it came down on. When that view is taken away first, the
 * rest of what the finger does, its lifting too, reaches nobody (React Native 0.88: a view that's gone has no event
 * target, and ReactFabric's dispatchEvent drops what has none), so whatever was holding it is never let go of, and
 * the next tap, anywhere, is lost on that. The stand-in iPhone says so (scripts/troolies/phone); a browser has none of
 * it. So what changes the screen as a finger comes down or moves, or by itself, and not as a finger lifts, waits for
 * the lift.
 */
let down = 0;
/** It has been waited for as long as it will be, and it's still down: a thumb that just rests there. Nothing waits for it again. */
let resting = false;
const waiting = new Set<() => void>();
/** How long it waits at most (ms). */
const MOST_MS = 1500;

const lifted = (e: GestureResponderEvent) => {
  down = e.nativeEvent.touches.length;
  if (down) return;
  resting = false;
  for (const go of [...waiting]) go();
};

/** For the view around the whole game. */
export const HAND =
  Platform.OS === "web"
    ? {}
    : {
        // (Asked before anything in it is told that a finger has come down on it, where `onTouchStart` would come after. It never takes it.)
        onStartShouldSetResponderCapture: (e: GestureResponderEvent) => {
          down = e.nativeEvent.touches.length;
          resting = false;
          return false;
        },
        onTouchEnd: lifted,
        onTouchCancel: lifted,
      };

/** Does something once no finger is down: at once, if none is. What still waits is dropped when what asked for it goes. */
export function useOnceLifted(): (then: () => void) => void {
  const mine = useRef(new Set<() => void>()).current;
  useEffect(
    () => () => {
      for (const drop of [...mine]) drop();
    },
    [mine],
  );
  return useCallback(
    (then) => {
      if (!down || resting) return then();
      const drop = () => {
        waiting.delete(go);
        mine.delete(drop);
        clearTimeout(t);
      };
      const go = () => {
        drop();
        then();
      };
      const t = setTimeout(() => {
        resting = true;
        go();
      }, MOST_MS);
      waiting.add(go);
      mine.add(drop);
    },
    [mine],
  );
}

/** On to what's next after a while (ms), but not from under a finger: for a timer that takes away what's on the screen. */
export function useMoveOn(): (then: () => void, ms: number) => void {
  const later = useLater();
  const onceLifted = useOnceLifted();
  return useCallback((then, ms) => later(() => onceLifted(then), ms), [later, onceLifted]);
}
