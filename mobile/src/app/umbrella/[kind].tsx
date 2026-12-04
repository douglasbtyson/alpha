import { Stack, router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { CheckTree, type TreeHead } from "../../components/CheckTree";
import { StarField } from "../../components/StarField";
import { UmbrellaLinks } from "../../components/UmbrellaLinks";
import { Body, Button, Card } from "../../components/ui";
import { ApiError } from "../../lib/api";
import { openLink } from "../../lib/links";
import { useSettings } from "../../lib/settings";
import { useColors } from "../../lib/theme";
import type { RelatedAudits } from "../../lib/types";
import { UMBRELLA, umbrellaKind, umbrellaSub, umbrellaTopics } from "../../lib/umbrella";

const openReport = (id: string) => router.push({ pathname: "/report/[id]", params: { id } });

/**
 * An umbrella tree, in 3D like an audit: Recent Audits or Similar Audits at the top, and each audit
 * as a branch underneath. Tap a branch to see its verdict (and, for similar ones, what it shares),
 * then Open this audit. `id` is the audit you came from.
 */
export default function UmbrellaScreen() {
  const c = useColors();
  const params = useLocalSearchParams<{ kind?: string; id?: string }>();
  const kind = umbrellaKind(params.kind) ?? "recent";
  const id = String(params.id ?? "");
  const { client, reduceMotion } = useSettings();
  const [data, setData] = useState<RelatedAudits | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!client || !id) return;
    setError(null);
    try {
      setData(await client.related(id));
    } catch (err) {
      const old = err instanceof ApiError && /unknown api route/i.test(err.message);
      setError(old ? "Your troonooz server needs updating for this. On your computer, run update.cmd, then try again." : (err as Error).message);
    }
  }, [client, id]);

  useEffect(() => {
    void load();
  }, [load]);

  const other = kind === "recent" ? "similar" : "recent";
  const title = <Stack.Screen options={{ title: UMBRELLA[kind].title }} />;

  if (error || !data) {
    return (
      <View style={styles.flex}>
        {title}
        <StarField reduceMotion />
        {error ? (
          <View style={styles.page}>
            <Card>
              <Text style={[styles.heading, { color: c.text }]}>Couldn't load {UMBRELLA[kind].title}</Text>
              <Body muted style={styles.gap}>
                {error}
              </Body>
              <Button title="Try again" onPress={() => void load()} style={styles.gapBig} />
            </Card>
          </View>
        ) : (
          <View style={[styles.flex, styles.center]}>
            <ActivityIndicator color={c.accent} size="large" />
          </View>
        )}
      </View>
    );
  }

  const topics = umbrellaTopics(kind, data, id);
  const head: TreeHead = {
    value: String(topics.length),
    color: c.accent,
    soft: c.accentSoft,
    subject: `${UMBRELLA[kind].icon} ${UMBRELLA[kind].title}`,
    sub: umbrellaSub(kind, data),
    label: `${topics.length} ${kind === "recent" ? "recent" : "similar"} audit${topics.length === 1 ? "" : "s"}`,
  };
  return (
    <View style={styles.flex}>
      {title}
      <CheckTree
        key={kind}
        head={head}
        topics={topics}
        reduceMotion={reduceMotion}
        onOpenUrl={openLink}
        onOpenReport={openReport}
        extra={
          <View style={styles.extra}>
            {!topics.length ? (
              <Body muted style={styles.empty}>
                {kind === "similar"
                  ? "No similar audits yet. Audits that share a story, picture, seller, website, or topic with this one show up here."
                  : "No audits yet."}
              </Body>
            ) : null}
            <UmbrellaLinks id={id} only={[other]} replace />
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center" },
  page: { flex: 1, padding: 16 },
  heading: { fontSize: 20, fontWeight: "800" },
  gap: { marginTop: 6 },
  gapBig: { marginTop: 14 },
  extra: { gap: 12 },
  empty: { textAlign: "center" },
});
