import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, SESSION_COOKIE, verifyAdminToken, verifySessionToken } from "@/server/session";

/** The maintenance sign (src/app/udrzba). Shown in place of every page while MAINTENANCE=1. */
const MAINTENANCE_PAGE = "/udrzba";
const maintenanceOn = () => process.env.MAINTENANCE?.trim() === "1";

/**
 * Optimistic gate (pages and API routes check again themselves):
 *  - MAINTENANCE=1 → see `maintenance` below; nothing else is reachable, logins and admin included;
 *  - /login, /api/login → open;
 *  - /admin, /api/admin → admin session only (a learner session never opens them);
 *  - everything else → learner session (an admin session never opens a learner's app or API).
 */
export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const isApi = path.startsWith("/api/");
  if (maintenanceOn()) return maintenance(req, isApi);
  if (path === MAINTENANCE_PAGE) return NextResponse.redirect(new URL("/", req.url));
  if (path === "/login" || path === "/api/login") return NextResponse.next();

  const deny = (login: string) =>
    isApi ? NextResponse.json({ error: "unauthorized" }, { status: 401 }) : NextResponse.redirect(new URL(login, req.url));

  if (path === "/admin" || path.startsWith("/admin/") || path.startsWith("/api/admin/")) {
    if (path === "/admin/login" || path === "/api/admin/login") return NextResponse.next();
    return (await verifyAdminToken(req.cookies.get(ADMIN_COOKIE)?.value)) ? NextResponse.next() : deny("/admin/login");
  }
  return (await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value)) ? NextResponse.next() : deny("/login");
}

/**
 * Maintenance: every page shows the sign (same URL, so a reload keeps showing it); every API call answers 401, which
 * sends an open tab to /login — and so to the sign — instead of an error, and stores nothing. Both session cookies are
 * cleared on the way, so nobody is still signed in when maintenance ends (rotate SESSION_SECRET as well: that also
 * covers devices that never come back during maintenance).
 */
function maintenance(req: NextRequest, isApi: boolean) {
  const res = isApi
    ? NextResponse.json({ error: "Nutri je teď zavřené kvůli údržbě." }, { status: 401 })
    : NextResponse.rewrite(new URL(MAINTENANCE_PAGE, req.url));
  for (const name of [SESSION_COOKIE, ADMIN_COOKIE]) {
    if (req.cookies.has(name)) res.cookies.set(name, "", { path: "/", maxAge: 0 });
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|manifest).*)"],
};
