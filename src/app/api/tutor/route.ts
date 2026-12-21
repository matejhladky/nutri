/** The tutor chat for the signed-in learner: ask (POST, streams the reply), flag a reply (PATCH). TUTOR=on only. */
import { NextResponse } from "next/server";
import { TUTOR_TEXT } from "@/lib/tutor";
import { authLearner } from "@/server/http";
import { tutorFlag, tutorPost } from "@/server/tutor/handler";
import { tutorMode } from "@/server/tutor/mode";

export const maxDuration = 60;

export async function POST(req: Request) {
  const auth = await authLearner();
  if ("denied" in auth) return auth.denied;
  if (tutorMode() !== "on") return NextResponse.json({ error: TUTOR_TEXT.off, reason: "off" }, { status: 404 });
  return tutorPost(auth.learner, req);
}

export async function PATCH(req: Request) {
  const auth = await authLearner();
  if ("denied" in auth) return auth.denied;
  if (tutorMode() !== "on") return NextResponse.json({ error: TUTOR_TEXT.off, reason: "off" }, { status: 404 });
  return tutorFlag(auth.learner, req);
}
