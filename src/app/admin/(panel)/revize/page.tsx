import { ReviewScreen, type ReviewEntry, type Scope } from "@/components/admin/ReviewScreen";
import { content } from "@/lib/content";
import { statusLabel, toReview } from "@/lib/review";
import { listLooks, withStatus } from "@/server/review";

export const dynamic = "force-dynamic";

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

/** Revize: what is new or changed ("K revizi", the default) — or a whole topic, in study order. */
export default async function ReviewPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const looks = await listLooks();
  const all = withStatus(looks);
  const queue = all.filter((x) => toReview(x.status));
  const topics = [...content.topics].sort((a, b) => a.order - b.order);
  const topic = topics.find((t) => t.id === one(sp.tema));
  const entries: ReviewEntry[] = (topic ? all.filter((x) => x.item.topicId === topic.id) : queue).map(({ item, status, looks }) => ({
    key: item.key,
    pointId: item.pointId,
    exerciseId: item.exerciseId,
    hash: item.hash,
    label: statusLabel(status),
    notes: looks.filter((l) => l.note !== null && !l.resolvedAt).map((l) => ({ id: l.id, note: l.note!, tags: l.tags })),
  }));
  const scopes: Scope[] = [
    { id: "", label: `K revizi (${queue.length})` },
    ...topics.map((t) => ({ id: t.id, label: `${t.title} (${all.filter((x) => x.item.topicId === t.id).length})` })),
  ];
  // A new list (other scope, or reloaded after looks were added) starts a fresh screen.
  return <ReviewScreen key={`${topic?.id ?? ""}:${looks.length}`} scope={topic?.id ?? ""} scopes={scopes} entries={entries} startKey={one(sp.polozka)} />;
}
