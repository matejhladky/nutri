import { notFound } from "next/navigation";
import { isLearnerId } from "@/lib/learner";
import { adminLearners, learnerSnapshot, requireAdmin } from "@/server/admin";
import { ProfilePreview } from "@/components/admin/ProfilePreview";

export const dynamic = "force-dynamic";
export const metadata = { title: "Nutri — náhled profilu", robots: { index: false } };

/** Her Dnes as she would see it right now — bare (no admin chrome), for the iframe on her admin page. */
export default async function ProfileTodayPage({ params }: { params: Promise<{ learner: string }> }) {
  await requireAdmin();
  const { learner } = await params;
  if (!isLearnerId(learner) || !adminLearners().some((l) => l.id === learner)) notFound();
  return <ProfilePreview data={await learnerSnapshot(learner)} page="today" />;
}
