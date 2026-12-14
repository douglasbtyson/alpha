import { Stack, router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Sending, type SendState } from "../components/Sending";
import { showMyHq } from "../components/TopBar";
import { checkInputFromShare } from "../lib/incoming";
import { localCopies, sendProblem, serverProblem } from "../lib/send";
import { useActiveChecks } from "../lib/activeChecks";
import { useSettings } from "../lib/settings";
import { useIncomingShare } from "../lib/share";

/** How long to wait for the shared item before saying nothing arrived. */
const WAIT_MS = 4000;

/**
 * The Share sheet's "Review with troonooz" opens this: it sends the shared screenshot, photo, link,
 * or text for a review and shows the report.
 */
export default function ShareScreen() {
  const { ready, client, mode } = useSettings();
  const { refresh: refreshChecks } = useActiveChecks();
  const share = useIncomingShare();
  const [state, setState] = useState<SendState>({ phase: "working", message: "Opening what you shared…" });
  const started = useRef(false);

  useEffect(() => {
    if (!ready || !share.ready || started.current) return;
    if (!share.content) {
      // The shared item can arrive a moment after the screen opens.
      const timer = setTimeout(() => {
        if (started.current) return;
        setState({
          phase: "problem",
          title: "Nothing was shared",
          message: share.error ?? "Share a screenshot, photo, link, or text to troonooz from the Share button in Photos, Safari, or most apps.",
        });
      }, WAIT_MS);
      return () => clearTimeout(timer);
    }
    started.current = true;
    const input = checkInputFromShare(share.content);
    if (!input) {
      share.reset();
      setState({ phase: "problem", title: "troonooz can't review this", message: "Share a screenshot, photo, link, or text. Videos and other files aren't supported from the Share sheet yet." });
      return;
    }
    if (!client) {
      setState({
        phase: "problem",
        title: "Connect to your troonooz server first",
        message: "Enter your server's address in Settings, then share again.",
        action: { title: "Open Settings", onPress: () => router.replace("/settings") /* opens the Settings screen over the page underneath */ },
      });
      return;
    }
    const what = input.images.length ? (input.images.length > 1 ? "images" : "image") : input.urls.length ? "link" : "text";
    (async () => {
      setState({ phase: "working", message: "Connecting to your troonooz server…" });
      const unreachable = await serverProblem(client);
      if (unreachable) {
        started.current = false;
        setState(unreachable);
        return;
      }
      setState({ phase: "working", message: mode === "thorough" ? "Starting a thorough review…" : "Starting a quick review…" });
      const copies = await localCopies(input.images);
      try {
        await client.check({ ...input, images: copies.images }, mode);
        share.reset();
        refreshChecks();
        // It shows in progress on HQ's top line, which takes this screen's place (the owner asked for this in December 2026).
        showMyHq();
      } catch (err) {
        started.current = false;
        setState(sendProblem(err, what));
      } finally {
        copies.cleanup();
      }
    })();
  }, [ready, share.ready, share.content, share.error, client, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <Stack.Screen options={{ title: "Starting the review" }} />
      <Sending state={state} />
    </>
  );
}
