/**
 * Puts a review that has just finished on the notice at the top of the page (lib/newReviews.ts):
 * at once with the title the in-progress block last showed, when the review itself isn't here yet,
 * and again with its own kind and title once it has come from your troonooz server.
 */
import type { Client } from "./api";
import type { Landing } from "./landing";
import { announce } from "./newReviews";
import { isRecord, keepRecord, keptRecord, keptTitle } from "./scoopCache";
import { auditTitle } from "./title";
import { recordKind } from "./tree";
import type { AnalysisRecord } from "./types";

export function announceFinished(landing: Landing, client: Client | null): void {
  const id = landing.reportId;
  const named = landing.held.titles[0] ?? keptTitle(landing.id);
  const tell = (record: AnalysisRecord | null) =>
    announce(
      record
        ? { id, kind: recordKind(record), title: record.report.content?.subject ? auditTitle({ subject: record.report.content.subject }) : named }
        : { id, kind: "posts", title: named },
    );
  const kept = keptRecord(id);
  if (kept) return tell(kept);
  if (!client) return tell(null);
  client.report(id).then(
    (record) => {
      if (isRecord(record)) keepRecord(id, record);
      tell(isRecord(record) ? record : null);
    },
    () => tell(null),
  );
}
