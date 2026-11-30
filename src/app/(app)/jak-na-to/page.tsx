"use client";
import { notFound, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useStudy } from "@/client/store";
import { GuideView } from "@/components/GuideView";
import { guideFor } from "@/lib/guide";

/** Her "Jak na to do soboty" page (menu); `?z=novinka` when she came through her notice's link. */
function GuidePage() {
  const { learner } = useStudy();
  const from = useSearchParams().get("z") === "novinka" ? "novinka" : "menu";
  const guide = guideFor(learner.id);
  if (!guide) notFound();
  return <GuideView guide={guide} from={from} />;
}

export default function GuideRoute() {
  return (
    <Suspense>
      <GuidePage />
    </Suspense>
  );
}
