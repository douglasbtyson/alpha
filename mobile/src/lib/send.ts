import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { ApiError, type Client, type PickedImage } from "./api";
import type { SendState } from "../components/Sending";

/**
 * Checks the server answers before sending anything, so a failure can say whether the server
 * was unreachable or the upload itself failed.
 */
export async function serverProblem(client: Client): Promise<SendState | null> {
  try {
    await client.health();
    return null;
  } catch (err) {
    const e = err instanceof ApiError ? err : null;
    return {
      phase: "problem",
      title: "Can't reach your troonooz server",
      message:
        e?.status === 0 || !e
          ? "Check that Tailscale is connected on this iPhone, your computer is on, and troonooz is running on it. Then try again."
          : e.message,
      detail: e?.detail ?? (err as Error)?.message,
    };
  }
}

/** What to show when sending fails after the server answered. */
export function sendProblem(err: unknown, what: string): Extract<SendState, { phase: "problem" }> {
  if (err instanceof ApiError && err.status === 0 && err.code === "network") {
    return {
      phase: "problem",
      title: `Couldn't send the ${what}`,
      message: `troonooz reached your server, but sending the ${what} failed. Try again; if it keeps happening, send Claude a screenshot of this screen.`,
      detail: err.detail,
    };
  }
  return {
    phase: "problem",
    title: "Couldn't start the scoop",
    message: err instanceof ApiError ? err.message : `Something went wrong sending the ${what}. Try again.`,
    detail: err instanceof ApiError ? err.detail : (err as Error)?.message,
  };
}

/**
 * Copies shared files into troonooz's own cache before uploading. Files handed over by the Share
 * sheet live in a shared folder; a private copy uploads more reliably. Falls back to the original.
 */
export async function localCopies(images: PickedImage[]): Promise<{ images: PickedImage[]; cleanup(): void }> {
  if (Platform.OS === "web") return { images, cleanup: () => {} };
  const made: File[] = [];
  const out: PickedImage[] = [];
  for (const [i, image] of images.entries()) {
    try {
      const dest = new File(Paths.cache, `share-${Date.now()}-${i}-${image.name.replace(/[^\w.-]/g, "_")}`);
      await new File(image.uri).copy(dest);
      made.push(dest);
      out.push({ ...image, uri: dest.uri });
    } catch {
      out.push(image);
    }
  }
  return {
    images: out,
    cleanup: () => {
      for (const f of made) {
        try {
          f.delete();
        } catch {
          // The system clears the cache folder too.
        }
      }
    },
  };
}
