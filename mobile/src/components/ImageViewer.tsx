import { useEffect, useState } from "react";
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ImageSourcePropType } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * What was reviewed, full size, over everything else: pinch to zoom, tap ✕ (or anywhere when not
 * zoomed) to close. Shows the small preview instead when the server didn't keep the original
 * (reviews from before December 2026).
 */
export function ImageViewer({
  visible,
  source,
  fallback,
  onClose,
}: {
  visible: boolean;
  /** The original image from the server. */
  source: { uri: string; headers?: Record<string, string> } | null;
  /** The small preview, used when the original can't be loaded. */
  fallback?: string;
  onClose(): void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (visible) {
      setFailed(false);
      setLoading(true);
    }
  }, [visible, source?.uri]);
  const shown: ImageSourcePropType | null = source && !failed ? source : fallback ? { uri: fallback } : null;
  const boxH = height - insets.top - insets.bottom;
  return (
    <Modal visible={visible} animationType="fade" presentationStyle="overFullScreen" transparent onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <ScrollView
          style={{ marginTop: insets.top, marginBottom: insets.bottom }}
          contentContainerStyle={styles.center}
          maximumZoomScale={5}
          minimumZoomScale={1}
          centerContent
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
        >
          <Pressable onPress={onClose} accessible={false}>
            {shown ? (
              <Image
                source={shown}
                style={{ width, height: boxH }}
                resizeMode="contain"
                accessibilityLabel="What was reviewed, full size"
                onLoad={() => setLoading(false)}
                onError={() => {
                  setLoading(false);
                  if (!failed) setFailed(true);
                }}
              />
            ) : (
              <View style={[styles.empty, { width, height: boxH }]}>
                <Text style={styles.note}>This review's image wasn't kept.</Text>
              </View>
            )}
          </Pressable>
        </ScrollView>
        {loading && shown ? <ActivityIndicator style={StyleSheet.absoluteFill} color="#ffffff" pointerEvents="none" /> : null}
        {failed && fallback ? (
          <Text style={[styles.note, styles.banner, { bottom: insets.bottom + 16 }]} pointerEvents="none">
            Only a small preview was kept for this review.
          </Text>
        ) : null}
        <Pressable
          onPress={onClose}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={[styles.close, { top: insets.top + 10 }]}
        >
          <Text style={styles.closeText}>✕</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0, 0, 0, 0.94)" },
  center: { flexGrow: 1, alignItems: "center", justifyContent: "center" },
  empty: { alignItems: "center", justifyContent: "center" },
  note: { color: "rgba(255, 255, 255, 0.8)", fontSize: 14, textAlign: "center" },
  banner: { position: "absolute", left: 16, right: 16 },
  close: {
    position: "absolute",
    right: 16,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.16)",
  },
  closeText: { color: "#ffffff", fontSize: 17, fontWeight: "700" },
});
