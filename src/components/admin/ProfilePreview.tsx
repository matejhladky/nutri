"use client";
/**
 * Her real pages rendered from a read-only snapshot of her data (admin profile preview, shown in an iframe so the
 * phone layout is real). Inert: nothing can be clicked, typed or focused, and no request is made.
 */
import { SnapshotProvider, type ProfileSnapshot } from "@/client/store";
import { AppFrame } from "@/components/AppFrame";
import { GuideView } from "@/components/GuideView";
import { TodayView } from "@/components/today/TodayView";
import { GUIDE_HREF, guideFor } from "@/lib/guide";

export function ProfilePreview({ data, page }: { data: ProfileSnapshot; page: "today" | "guide" }) {
  const guide = guideFor(data.learner.id);
  return (
    <SnapshotProvider data={data}>
      <div inert>
        <AppFrame pathname={page === "today" ? "/" : GUIDE_HREF}>
          {page === "today" ? <TodayView /> : guide ? <GuideView guide={guide} from="menu" /> : <p className="py-16 text-muted">Tuhle stránku nemá.</p>}
        </AppFrame>
      </div>
    </SnapshotProvider>
  );
}
