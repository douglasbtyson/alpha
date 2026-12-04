/**
 * The tree's gentle sway: it tips a little left and right (yaw) and a little up and down (pitch),
 * very slowly, never more than 5° in all. Two different periods keep the motion from looking
 * mechanical; both fit a whole number of times into one loop, so the loop restarts seamlessly.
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
  /** Perspective distance: how strongly nearer parts look larger. */
  perspective: 800,
};

/** The tilt `t` seconds into the loop, in degrees. Level at the start. */
export function swayAt(t: number): { yaw: number; pitch: number } {
  return {
    yaw: SWAY.yaw * Math.sin((2 * Math.PI * t) / SWAY.yawSeconds),
    pitch: SWAY.pitch * Math.sin((2 * Math.PI * t) / SWAY.pitchSeconds),
  };
}

/** Points along one loop (0 to 1) and the tilt at each, for an animation to follow. */
export function swayFrames(steps = 144): { input: number[]; yaw: string[]; pitch: string[] } {
  const input: number[] = [];
  const yaw: string[] = [];
  const pitch: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const a = swayAt(f * SWAY.loopSeconds);
    input.push(f);
    yaw.push(`${a.yaw.toFixed(3)}deg`);
    pitch.push(`${a.pitch.toFixed(3)}deg`);
  }
  return { input, yaw, pitch };
}
