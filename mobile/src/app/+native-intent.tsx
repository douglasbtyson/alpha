import { systemPathFor } from "../lib/incoming";

/** Sends links the system opens (for example from the Share sheet) to the right screen. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    return systemPathFor(path);
  } catch {
    return path;
  }
}
