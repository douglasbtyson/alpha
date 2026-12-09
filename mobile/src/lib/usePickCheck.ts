import { router, usePathname } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useCallback, useState } from "react";
import { Alert } from "react-native";
import { useActiveChecks } from "./activeChecks";
import { ApiError } from "./api";
import { askToCrop } from "./cropQueue";
import { useSettings } from "./settings";

/**
 * "Upload Scoop": pick a screenshot or photo from Photos and start a scoop of it. Resolves to the new
 * scoop's id; with "Crop photos before troonooz submission" on, it goes to the crop screen on Home
 * instead (which sends it), and resolves to null.
 */
export function usePickCheck() {
  const { client, mode, cropFirst } = useSettings();
  const { refresh } = useActiveChecks();
  const path = usePathname();
  const [busy, setBusy] = useState(false);

  const pick = useCallback(async (): Promise<string | null> => {
    if (!client) return null;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, allowsMultipleSelection: false });
    const asset = res.canceled ? null : res.assets[0];
    if (!asset) return null;
    const type0 = asset.mimeType ?? "image/jpeg";
    const picked = { uri: asset.uri, name: asset.fileName ?? `photo.${type0.split("/")[1]?.replace("jpeg", "jpg") ?? "jpg"}`, type: type0 };
    if (cropFirst) {
      askToCrop({ images: [picked], mode, source: "app", what: "image" });
      // The crop screen sits on top of Home: from the main screen, open Home under it.
      if (path !== "/history") router.push("/history");
      return null;
    }
    setBusy(true);
    try {
      const job = await client.check({ images: [picked] }, mode);
      refresh();
      return job.id;
    } catch (err) {
      Alert.alert("Couldn't send the image", err instanceof ApiError ? err.message : "Try again.");
      return null;
    } finally {
      setBusy(false);
    }
  }, [client, mode, cropFirst, refresh, path]);

  return { pick, busy, ready: Boolean(client) };
}
