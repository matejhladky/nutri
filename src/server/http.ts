import "server-only";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { LEARNER_HEADER, type LearnerId } from "@/lib/learner";
import { ADMIN_COOKIE, SESSION_COOKIE, verifyAdminToken, verifySessionToken } from "./session";

/**
 * The signed-in learner, or the response to send instead:
 * 401 without a valid session; 409 when the page that sent the request was rendered for another learner
 * (stale tab after switching accounts on the same device) — its data must not land in, or come from, this account.
 */
export async function authLearner(): Promise<{ learner: LearnerId } | { denied: NextResponse }> {
  const learner = await verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  if (!learner) return { denied: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  if ((await headers()).get(LEARNER_HEADER) !== learner) {
    return { denied: NextResponse.json({ error: "learner mismatch" }, { status: 409 }) };
  }
  return { learner };
}

/** For admin API routes (the proxy checks too): null for an admin session, otherwise the 401 to send. */
export async function authAdmin(): Promise<NextResponse | null> {
  if (await verifyAdminToken((await cookies()).get(ADMIN_COOKIE)?.value)) return null;
  return NextResponse.json({ error: "unauthorized" }, { status: 401 });
}

export function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}
