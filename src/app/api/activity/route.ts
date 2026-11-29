import { NextResponse } from "next/server";
import { authLearner, badRequest } from "@/server/http";
import { ActivitySchema, recordActivity } from "@/server/store";

/** The learner's app reports what she did (opened the app, saw / closed / opened a notice, finished the plan). */
export async function POST(req: Request) {
  const auth = await authLearner();
  if ("denied" in auth) return auth.denied;
  const parsed = ActivitySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.message);
  await recordActivity(auth.learner, parsed.data.kind, parsed.data.ref);
  return new NextResponse(null, { status: 204 });
}
