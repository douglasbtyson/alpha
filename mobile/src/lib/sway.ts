/**
 * The tree's gentle sway: it tips a little left and right (yaw) and a little up and down (pitch),
 * very slowly, never more than 5° in all. It never turns further than that. Two different periods
 * keep the motion from looking mechanical; both fit a whole number of times into one loop.
 */
export const SWAY = {
  /** Largest turn left or right, in degrees. */
  yaw: 4,
  /** Largest tip forward or back, in degrees. */
  pitch: 3,
  /** Seconds for one sway left, right and back. */
  yawSeconds: 12,
  /** Seconds for one nod down, up and back. */
  pitchSeconds: 18,
  /** One loop holds whole sways and nods (3 and 2). */
  loopSeconds: 36,
};

/** The tilt `t` seconds into the loop, in degrees. Level at the start. */
export function swayAt(t: number): { yaw: number; pitch: number } {
  return {
    yaw: SWAY.yaw * Math.sin((2 * Math.PI * t) / SWAY.yawSeconds),
    pitch: SWAY.pitch * Math.sin((2 * Math.PI * t) / SWAY.pitchSeconds),
  };
}
