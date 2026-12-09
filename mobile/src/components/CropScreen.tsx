import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, Image, Modal, PanResponder, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "./ui";
import { useActiveChecks } from "../lib/activeChecks";
import { WHOLE, boxRect, cropsToSend, dragBox, fitRect, isWhole, partAt, type CropBox, type CropPart, type Rect } from "../lib/crop";
import { finishCrop, type CropRequest } from "../lib/cropQueue";
import { sendProblem } from "../lib/send";
import { useSettings } from "../lib/settings";
import { useColors } from "../lib/theme";

/** How far from a corner or side (in points) a touch still takes hold of it. */
const REACH = 28;
/** The smallest the box gets, in points on screen. */
const MIN_SIDE = 48;

/**
 * The crop screen (the owner asked for it in December 2026, with "Crop photos before troonooz
 * submission" in Settings): it sits on top of Home, which shows faintly behind it, with each
 * picture in turn as large as it fits and a box around the part to scoop. Drag a corner or a side
 * to resize the box, or inside it to move it; Whole Picture puts it back around everything. Scoop
 * It sends the pictures with their boxes (the server cuts them: src/server/crop.ts) and opens the
 * scoop; Cancel stays on Home and sends nothing.
 */
export function CropScreen({ request }: { request: CropRequest }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { client } = useSettings();
  const { refresh } = useActiveChecks();
  const { images } = request;
  const [index, setIndex] = useState(0);
  const [boxes, setBoxes] = useState<CropBox[]>(() => images.map(() => WHOLE));
  const [sizes, setSizes] = useState<({ w: number; h: number } | null)[]>(() => images.map(() => null));
  const [area, setArea] = useState<{ w: number; h: number } | null>(null);
  const [busy, setBusy] = useState(false);

  // Each picture's size, to show it as large as it fits.
  useEffect(() => {
    images.forEach((img, i) => {
      Image.getSize(
        img.uri,
        (w, h) => setSizes((s) => s.map((v, k) => (k === i ? { w, h } : v))),
        () => setSizes((s) => s.map((v, k) => (k === i ? { w: 3, h: 4 } : v))),
      );
    });
  }, [images]);

  const size = sizes[index];
  const pic: Rect | null = size && area ? fitRect(size.w, size.h, area.w, area.h) : null;
  const box = boxes[index] ?? WHOLE;
  const frame = pic ? boxRect(box, pic) : null;

  // The drag reads the latest picture and box through refs: the responder is made once.
  const now = useRef({ pic, box, index });
  now.current = { pic, box, index };
  const hold = useRef<{ part: CropPart; start: CropBox; pic: Rect; index: number } | null>(null);
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const { pic: p, box: b, index: i } = now.current;
        if (!p) return;
        const part = partAt(boxRect(b, p), e.nativeEvent.locationX, e.nativeEvent.locationY, REACH);
        hold.current = part ? { part, start: b, pic: p, index: i } : null;
      },
      onPanResponderMove: (_e, g) => {
        const h = hold.current;
        if (!h) return;
        const min = { w: Math.min(1, MIN_SIDE / h.pic.width), h: Math.min(1, MIN_SIDE / h.pic.height) };
        const next = dragBox(h.start, h.part, g.dx / h.pic.width, g.dy / h.pic.height, min);
        setBoxes((all) => all.map((v, k) => (k === h.index ? next : v)));
      },
      onPanResponderRelease: () => {
        hold.current = null;
      },
      onPanResponderTerminate: () => {
        hold.current = null;
      },
    }),
  );

  const last = index === images.length - 1;
  const cancel = () => finishCrop(request);
  const scoop = async () => {
    if (!last) {
      setIndex(index + 1);
      return;
    }
    if (!client) return;
    setBusy(true);
    try {
      const crops = cropsToSend(boxes);
      const job = await client.check({ images, urls: request.urls, text: request.text }, request.mode, request.source, crops);
      refresh();
      finishCrop(request);
      router.push({ pathname: "/report/[id]", params: { id: job.id } });
      // A troonooz from before cropping scoops the pictures whole: say so.
      if (crops && job.cropped === undefined) {
        Alert.alert("Scooped the whole picture", "The troonooz on your computer can't crop yet, so it scooped the whole picture. Update troonooz on your computer to crop.");
      }
    } catch (err) {
      const problem = sendProblem(err, request.what);
      Alert.alert(problem.title, problem.message);
    } finally {
      setBusy(false);
    }
  };

  const white = "#ffffff";
  return (
    <Modal visible transparent animationType="fade" onRequestClose={cancel} statusBarTranslucent>
      {/* Home shows faintly behind it. */}
      <View style={[styles.screen, { backgroundColor: c.isDark ? "rgba(3, 6, 12, 0.92)" : "rgba(15, 23, 42, 0.88)", paddingTop: insets.top + 10, paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View style={styles.head}>
          <Text style={[styles.title, { color: white }]} accessibilityRole="header">
            Crop your {request.what === "screenshot" ? "screenshot" : "picture"}
          </Text>
          <Text style={[styles.hint, { color: "rgba(255, 255, 255, 0.75)" }]}>
            Drag the corners or sides around the part to scoop, or drag inside the box to move it.
            {images.length > 1 ? ` Picture ${index + 1} of ${images.length}.` : ""}
          </Text>
        </View>

        <View
          style={styles.area}
          onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
          accessible
          accessibilityLabel={isWhole(box) ? "The whole picture is selected" : "Part of the picture is selected"}
          accessibilityHint="Drag the corners or sides of the box to crop. Whole Picture selects everything."
          {...pan.panHandlers}
        >
          {pic && frame ? (
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Image source={{ uri: images[index]!.uri }} style={{ position: "absolute", left: pic.left, top: pic.top, width: pic.width, height: pic.height }} resizeMode="stretch" />
              {/* What's left out is dimmed. */}
              <View style={[styles.shade, { left: pic.left, top: pic.top, width: pic.width, height: frame.top - pic.top }]} />
              <View style={[styles.shade, { left: pic.left, top: frame.top + frame.height, width: pic.width, height: pic.top + pic.height - frame.top - frame.height }]} />
              <View style={[styles.shade, { left: pic.left, top: frame.top, width: frame.left - pic.left, height: frame.height }]} />
              <View style={[styles.shade, { left: frame.left + frame.width, top: frame.top, width: pic.left + pic.width - frame.left - frame.width, height: frame.height }]} />
              {/* The box, with thirds to line things up, its corners and the middle of each side. */}
              <View style={[styles.frame, { left: frame.left, top: frame.top, width: frame.width, height: frame.height, borderColor: white }]}>
                {[1, 2].map((k) => (
                  <View key={`v${k}`} style={[styles.third, { left: `${(k * 100) / 3}%`, top: 0, bottom: 0, width: StyleSheet.hairlineWidth }]} />
                ))}
                {[1, 2].map((k) => (
                  <View key={`h${k}`} style={[styles.third, { top: `${(k * 100) / 3}%`, left: 0, right: 0, height: StyleSheet.hairlineWidth }]} />
                ))}
              </View>
              {(["nw", "ne", "sw", "se"] as const).map((k) => (
                <View
                  key={k}
                  style={[
                    styles.corner,
                    {
                      borderColor: c.hue.yellow,
                      left: k.includes("w") ? frame.left - 3 : frame.left + frame.width - CORNER + 3,
                      top: k.includes("n") ? frame.top - 3 : frame.top + frame.height - CORNER + 3,
                      borderLeftWidth: k.includes("w") ? 4 : 0,
                      borderRightWidth: k.includes("e") ? 4 : 0,
                      borderTopWidth: k.includes("n") ? 4 : 0,
                      borderBottomWidth: k.includes("s") ? 4 : 0,
                    },
                  ]}
                />
              ))}
              {(["n", "s"] as const).map((k) => (
                <View key={k} style={[styles.side, { backgroundColor: c.hue.yellow, width: 26, height: 4, left: frame.left + frame.width / 2 - 13, top: (k === "n" ? frame.top : frame.top + frame.height) - 2 }]} />
              ))}
              {(["w", "e"] as const).map((k) => (
                <View key={k} style={[styles.side, { backgroundColor: c.hue.yellow, width: 4, height: 26, top: frame.top + frame.height / 2 - 13, left: (k === "w" ? frame.left : frame.left + frame.width) - 2 }]} />
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.buttons}>
          <Button title="Cancel" kind="plain" color={white} onPress={cancel} style={[styles.button, styles.narrow]} accessibilityHint="Sends nothing and stays on Home" />
          <Button
            title="Whole Picture"
            kind="secondary"
            onPress={() => setBoxes((all) => all.map((v, k) => (k === index ? WHOLE : v)))}
            disabled={isWhole(box)}
            style={[styles.button, styles.wide]}
          />
          <Button title={last ? "Scoop It" : "Next"} onPress={() => void scoop()} busy={busy} style={styles.button} accessibilityHint={last ? "Sends it for a scoop" : "Crops the next picture"} />
        </View>
      </View>
    </Modal>
  );
}

/** The corner marks' size, in points. */
const CORNER = 22;

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 14 },
  head: { gap: 4, paddingHorizontal: 4, paddingBottom: 12 },
  title: { fontSize: 20, fontWeight: "700" },
  hint: { fontSize: 14, lineHeight: 19 },
  area: { flex: 1 },
  shade: { position: "absolute", backgroundColor: "rgba(0, 0, 0, 0.55)" },
  frame: { position: "absolute", borderWidth: 1.5 },
  third: { position: "absolute", backgroundColor: "rgba(255, 255, 255, 0.5)" },
  corner: { position: "absolute", width: CORNER, height: CORNER },
  side: { position: "absolute", borderRadius: 2 },
  buttons: { flexDirection: "row", gap: 8, paddingTop: 12 },
  button: { flex: 1, paddingHorizontal: 6 },
  // "Whole Picture" on one line.
  narrow: { flex: 0.8 },
  wide: { flex: 1.35 },
});
