import { notFound } from "next/navigation";
import { isLearnerId } from "@/lib/learner";
import { adminLearners, learnerSnapshot, requireAdmin } from "@/server/admin";
import { ProfilePreview } from "@/components/admin/ProfilePreview";

export const dynamic = "force-dynamic";
export const metadata = { title: "Nutri — náhled stránky Jak na to", robots: { index: false } };

/** Her "Jak na to do soboty" page as she would see it right now (her live numbers), bare for the admin. */
export default async function ProfileGuidePage({ params }: { params: Promise<{ learner: string }> }) {
  await requireAdmin();
  const { learner } = await params;
  if (!isLearnerId(learner) || !adminLearners().some((l) => l.id === learner)) notFound();
  return <ProfilePreview data={await learnerSnapshot(learner)} page="guide" />;
}
