import { useEffect, useSyncExternalStore } from "react";
import { Image } from "react-native";
import { useSettings } from "../../lib/settings";
import { onPhoto, photoOf, wantPhoto, type Photo } from "../../lib/troolies/photos";
import type { Story } from "../../lib/troolies/types";

/** Loads a picture (it's kept, so it shows at once later) and says how big it is. */
const measure = (uri: string) => new Promise<{ width: number; height: number }>((done, fail) => Image.getSize(uri, (width, height) => done({ width, height }), fail));

/** Has these stories' real pictures found ahead, if there's a server to find them. */
export function useWantPhotos(stories: readonly (Story | undefined)[]): void {
  const { client } = useSettings();
  const pages = stories.map((s) => s?.source.url ?? "").join("\n");
  useEffect(() => {
    if (!client) return;
    for (const page of pages.split("\n")) void wantPhoto(page, async (p) => (await client.trooliesPicture(p)).image, measure);
  }, [client, pages]);
}

/** A story's real picture, once it's here. */
export const usePhoto = (story: Story): Photo | null => useSyncExternalStore(onPhoto, () => photoOf(story.source.url), () => null);
