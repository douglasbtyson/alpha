import * as ImagePicker from "expo-image-picker";
import { useCallback, useState } from "react";
import { Alert } from "react-native";
import { useActiveChecks } from "./activeChecks";
import { ApiError } from "./api";
import { useSettings } from "./settings";

/** "Check a screenshot or photo": pick one from Photos and start a check of it. Resolves to the new check's id. */
export function usePickCheck() {
  const { client, mode } = useSettings();
  const { refresh } = useActiveChecks();
  const [busy, setBusy] = useState(false);

  const pick = useCallback(async (): Promise<string | null> => {
    if (!client) return null;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, allowsMultipleSelection: false });
    const asset = res.canceled ? null : res.assets[0];
    if (!asset) return null;
    setBusy(true);
    try {
      const type = asset.mimeType ?? "image/jpeg";
      const ext = type.split("/")[1]?.replace("jpeg", "jpg") ?? "jpg";
      const job = await client.check({ images: [{ uri: asset.uri, name: asset.fileName ?? `photo.${ext}`, type }] }, mode);
      refresh();
      return job.id;
    } catch (err) {
      Alert.alert("Couldn't send the image", err instanceof ApiError ? err.message : "Try again.");
      return null;
    } finally {
      setBusy(false);
    }
  }, [client, mode, refresh]);

  return { pick, busy, ready: Boolean(client) };
}
