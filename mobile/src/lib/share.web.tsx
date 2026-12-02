import type { ReactNode } from "react";
import type { IncomingShare } from "./share";

/** The web preview has no Share sheet. */
export const shareAvailable = false;

export function ShareProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function useIncomingShare(): IncomingShare {
  return { ready: true, content: null, error: null, reset: () => {} };
}
