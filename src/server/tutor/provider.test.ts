import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  delete (globalThis as { __nutriAnthropic?: unknown }).__nutriAnthropic;
});

describe("tutorProvider", () => {
  it("calls Anthropic itself with its own key: the environment's gateway, headers and token are left out", async () => {
    vi.stubEnv("TUTOR_FAKE", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-test-key");
    vi.stubEnv("ANTHROPIC_AUTH_TOKEN", "work-token");
    vi.stubEnv("ANTHROPIC_BASE_URL", "https://gateway.example");
    vi.stubEnv("ANTHROPIC_CUSTOM_HEADERS", "X-Gateway-Token: work-secret\nX-Team: nutri");
    const seen: { url: string; headers: Headers }[] = [];
    vi.stubGlobal("fetch", async (url: string | URL | Request, init?: RequestInit) => {
      seen.push({ url: String(url), headers: new Headers(init?.headers) });
      const body = { type: "error", error: { type: "invalid_request_error", message: "test" } };
      return new Response(JSON.stringify(body), { status: 400, headers: { "content-type": "application/json", "request-id": "req_test" } });
    });
    delete (globalThis as { __nutriAnthropic?: unknown }).__nutriAnthropic;
    const { tutorProvider, describeError } = await import("./provider");

    const turns = [{ role: "user" as const, text: "ahoj" }];
    const error = await tutorProvider()!
      .reply({ system: [{ text: "x" }], turns, signal: new AbortController().signal }, () => {})
      .catch((e: unknown) => e);

    expect(seen).toHaveLength(1);
    expect(seen[0].url).toMatch(/^https:\/\/api\.anthropic\.com\/v1\/messages/);
    const headers = JSON.stringify([...seen[0].headers]);
    expect(headers).toContain("sk-ant-test-key");
    expect(headers).not.toMatch(/work-token|work-secret|x-gateway-token|x-team/i);
    expect(describeError(error)).toBe("BadRequestError · 400 · invalid_request_error · req_test · test");
  });
});
