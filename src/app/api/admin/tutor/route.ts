/**
 * The owner's try-out of the tutor in the admin preview (TUTOR=admin or on). Stored under 'admin', never under a
 * learner: the preview stays free of learner data.
 */
import { NextResponse } from "next/server";
import { TUTOR_TEXT } from "@/lib/tutor";
import { authAdmin } from "@/server/http";
import { tutorFlag, tutorPost } from "@/server/tutor/handler";
import { tutorMode } from "@/server/tutor/mode";

export const maxDuration = 60;

export async function POST(req: Request) {
  const denied = await authAdmin();
  if (denied) return denied;
  if (tutorMode() === "off") return NextResponse.json({ error: TUTOR_TEXT.off, reason: "off" }, { status: 404 });
  return tutorPost("admin", req);
}

export async function PATCH(req: Request) {
  const denied = await authAdmin();
  if (denied) return denied;
  if (tutorMode() === "off") return NextResponse.json({ error: TUTOR_TEXT.off, reason: "off" }, { status: 404 });
  return tutorFlag("admin", req);
}
