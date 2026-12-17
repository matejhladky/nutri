import { FeedbackList, type FeedbackNote } from "@/components/admin/FeedbackList";
import { pointsById } from "@/lib/content";
import { itemKey } from "@/lib/review";
import { currentItem, listLooks } from "@/server/review";

export const dynamic = "force-dynamic";

/** Připomínky: every note from Revize, newest first, with whether its item has changed since (for the copied text). */
export default async function FeedbackPage() {
  const notes: FeedbackNote[] = (await listLooks())
    .filter((l) => l.note !== null && l.snapshot)
    .reverse()
    .map((l) => {
      const now = currentItem(l);
      return {
        id: l.id,
        key: itemKey(l),
        pointId: l.pointId,
        exerciseId: l.exerciseId,
        topicId: now ? (pointsById.get(l.pointId)?.topicId ?? null) : null,
        note: l.note!,
        tags: l.tags,
        snapshot: l.snapshot!,
        sentAt: l.sentAt,
        resolvedAt: l.resolvedAt,
        changedSince: !!now && now.hash !== l.hash,
        gone: !now,
      };
    });
  return <FeedbackList initial={notes} />;
}
