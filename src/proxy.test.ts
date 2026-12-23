import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "./proxy";
import { createAdminToken, createSessionToken } from "./server/session";

const env = process.env as Record<string, string | undefined>;
const req = (path: string, cookies: Record<string, string> = {}) =>
  new NextRequest(`http://localhost${path}`, {
    headers: { cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join("; ") },
  });
const rewrittenTo = (res: Response) => res.headers.get("x-middleware-rewrite");

beforeEach(() => {
  env.SESSION_SECRET = "test-secret-0123456789abcdef";
  env.LEARNER_1_PASSPHRASE = "jarni louka";
});
afterEach(() => {
  delete env.MAINTENANCE;
  delete env.ADMIN_PASSPHRASE;
});

describe("maintenance mode (MAINTENANCE=1)", () => {
  beforeEach(() => {
    env.MAINTENANCE = "1";
  });

  it("shows the sign in place of every learner page, her login included", async () => {
    for (const path of ["/", "/studium", "/login", "/temata/telo"]) {
      const res = await proxy(req(path));
      expect(rewrittenTo(res), path).toBe("http://localhost/udrzba");
    }
  });

  it("closes the learner API with 401 (an open tab goes to /login and so to the sign), even with a valid session", async () => {
    const { token } = await createSessionToken("l1");
    for (const path of ["/api/state", "/api/events", "/api/login", "/api/tutor"]) {
      const res = await proxy(req(path, { nutri_session: token }));
      expect(res.status, path).toBe(401);
    }
  });

  it("keeps the admin area open to the admin only", async () => {
    env.ADMIN_PASSPHRASE = "zimni les";
    expect((await proxy(req("/admin/login"))).status).toBe(200);
    expect((await proxy(req("/api/admin/login"))).status).toBe(200);
    expect((await proxy(req("/admin/revize"))).headers.get("location")).toBe("http://localhost/admin/login");
    expect((await proxy(req("/api/admin/review"))).status).toBe(401);
    const { token: learner } = await createSessionToken("l1");
    expect((await proxy(req("/admin/revize", { nutri_session: learner }))).headers.get("location")).toBe("http://localhost/admin/login");
    const { token: admin } = await createAdminToken();
    for (const path of ["/admin", "/admin/revize", "/api/admin/review"]) {
      const res = await proxy(req(path, { nutri_admin: admin }));
      expect([res.status, rewrittenTo(res)], path).toEqual([200, null]);
    }
  });

  it("clears the learner's session cookie, not the admin's", async () => {
    const res = await proxy(req("/", { nutri_session: "x", nutri_admin: "y" }));
    const cleared = res.headers.getSetCookie().filter((c) => /Max-Age=0/i.test(c) && /Path=\//.test(c));
    expect(cleared.map((c) => c.split("=")[0])).toEqual(["nutri_session"]);
  });
});

describe("normal mode", () => {
  it("keeps the sign out of reach and the gate as before", async () => {
    expect((await proxy(req("/udrzba"))).headers.get("location")).toBe("http://localhost/");
    expect(rewrittenTo(await proxy(req("/login")))).toBeNull();
    expect((await proxy(req("/login"))).status).toBe(200);
    expect((await proxy(req("/studium"))).headers.get("location")).toBe("http://localhost/login");
    expect((await proxy(req("/api/state"))).status).toBe(401);
    const { token } = await createSessionToken("l1");
    expect((await proxy(req("/studium", { nutri_session: token }))).status).toBe(200);
  });

  it("serves her song (public/audio) only to a signed-in learner", async () => {
    const song = "/audio/nutri.mp3";
    expect((await proxy(req(song))).headers.get("location")).toBe("http://localhost/login");
    const { token } = await createSessionToken("l1");
    expect((await proxy(req(song, { nutri_session: token }))).status).toBe(200);
  });
});
