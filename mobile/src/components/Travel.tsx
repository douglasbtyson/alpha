import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, View, useWindowDimensions, type HostInstance } from "react-native";
import { Arm } from "./Pipes";
import { StarField } from "./StarField";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";
import { TRAVEL, armReach, armRoute, litOpacity, scoopShift, type Trip } from "../lib/travel";

/** How long a scoop opened from My HQ may take to load before a spinner shows (ms). */
const SPINNER_AFTER_MS = 400;

/** Where a view is in the window, in points. */
export interface WindowBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Calls `then` once the view is really on screen (it has a size), or after `limitMs` with the last
 * place found: a screen just opened can be laid out a moment before it's shown, and its half of a
 * move would play unseen. Returns a function that cancels it.
 */
export function whenOnScreen(view: () => HostInstance | null, then: (box: WindowBox | null) => void, limitMs = 700): () => void {
  const start = Date.now();
  let last: WindowBox | null = null;
  let frame: number | null = null;
  let done = false;
  const finish = (box: WindowBox | null) => {
    if (done) return;
    done = true;
    then(box);
  };
  const look = () => {
    frame = null;
    if (done) return;
    const v = view();
    if (!v) return Date.now() - start > limitMs ? finish(last) : void (frame = requestAnimationFrame(look));
    v.measureInWindow((x, y, w, h) => {
      if (done) return;
      last = { x, y, w, h };
      if (w > 0 && h > 0) finish(last);
      else if (Date.now() - start > limitMs) finish(last);
      else frame = requestAnimationFrame(look);
    });
  };
  look();
  return () => {
    done = true;
    if (frame !== null) cancelAnimationFrame(frame);
  };
}

/**
 * A scoop's page opened from My HQ, while its scoop loads: the move held where My HQ left it, the
 * starry sky and the arm on its way from My HQ's row to the scoop's screen, still off to the right.
 * Once the scoop is there, its screen carries on the move (Tree3D). A spinner shows if it's slow.
 */
export function TravelHold({ trip }: { trip: Trip }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const { reduceMotion } = useSettings();
  const page = useRef<HostInstance>(null);
  const [top, setTop] = useState<number | null>(null);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SPINNER_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  const p = TRAVEL.swap;
  // Until this page is measured, it starts where the page the trip left did (the same title bar).
  const at = top ?? trip.top;
  const route = armRoute({ x: trip.row.x, y: trip.row.y - at }, { x: TRAVEL.edge, y: trip.attachY - at }, width);
  return (
    <View ref={page} style={styles.flex} onLayout={() => page.current?.measureInWindow((_x, y) => setTop(y))}>
      <StarField reduceMotion={reduceMotion} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateX: scoopShift(p, width) }] }]}>
        <Arm route={route} reach={armReach(p, "scoop")} lit={litOpacity(p, "scoop")} spark={!reduceMotion} />
      </View>
      {slow ? (
        <View style={styles.spinner} pointerEvents="none">
          <ActivityIndicator color={c.accent} size="large" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  spinner: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
});
