import { isRunningInExpoGo } from "expo";
import { ShareIntentProvider, useShareIntentContext } from "expo-share-intent";
import type { ReactNode } from "react";
import type { SharedContent } from "./incoming";

/** The Share extension is part of the installed app; Expo Go (used for quick tries) doesn't have it. */
export const shareAvailable = !isRunningInExpoGo();

export function ShareProvider({ children }: { children: ReactNode }) {
  return <ShareIntentProvider options={{ disabled: !shareAvailable }}>{children}</ShareIntentProvider>;
}

export interface IncomingShare {
  /** True once the app has checked whether something was shared. */
  ready: boolean;
  content: SharedContent | null;
  error: string | null;
  reset(): void;
}

export function useIncomingShare(): IncomingShare {
  const { isReady, hasShareIntent, shareIntent, resetShareIntent, error } = useShareIntentContext();
  return {
    ready: isReady || !shareAvailable,
    content: hasShareIntent ? shareIntent : null,
    error,
    reset: () => resetShareIntent(),
  };
}
