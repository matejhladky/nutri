import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { isLearnerId } from "@/lib/learner";
import { CAT_COOKIE, CATS, catForVisit, SHOW_GREETER } from "@/lib/cats";
import { adminLearners, learnerOverview, requireAdmin } from "@/server/admin";
import { CatGreeter } from "@/components/admin/CatGreeter";
import { LearnerOverview } from "@/components/admin/LearnerOverview";

export const dynamic = "force-dynamic";

export default async function LearnerPage({ params }: { params: Promise<{ learner: string }> }) {
  await requireAdmin();
  const { learner } = await params;
  if (!isLearnerId(learner) || !adminLearners().some((l) => l.id === learner)) notFound();
  // A new cat on every page open (picked here, so it shows at once), never the one seen last — while the greeter is on.
  const cat = SHOW_GREETER ? CATS[catForVisit((await cookies()).get(CAT_COOKIE)?.value)] : undefined;
  return (
    <>
      {cat && <CatGreeter cat={cat} />}
      <LearnerOverview data={await learnerOverview(learner)} />
    </>
  );
}
