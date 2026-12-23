import "server-only";
/**
 * The model behind the tutor. The only file that talks to Anthropic. The API key comes from ANTHROPIC_API_KEY and
 * nothing else: without it the tutor is off — the client is never left to find other credentials on the machine.
 * TUTOR_FAKE=1 (tests, local work; refused on Vercel production) swaps in a scripted model that costs nothing.
 */
import Anthropic from "@anthropic-ai/sdk";
import type { SystemBlock } from "./prompt";
import { CORRECTION_REQUEST } from "@/lib/tutor";

export const TUTOR_MODEL = "claude-opus-5-5";
/** Thinking counts towards it as well as the reply (about 150 words). */
const MAX_TOKENS = 8000;

export type Turn = { role: "user" | "assistant"; text: string };
export type TutorUsage = { input: number; output: number; cacheRead: number; cacheWrite: number };
export type TutorReply = {
  text: string;
  /** end_turn, max_tokens or refusal (the model and its fallback both declined: show nothing of it). */
  stop: string;
  model: string;
  usage: TutorUsage | null;
};
export type TutorProvider = {
  reply: (req: { system: SystemBlock[]; turns: Turn[]; signal: AbortSignal }, onText: (delta: string) => void) => Promise<TutorReply>;
};

const g = globalThis as unknown as { __nutriAnthropic?: Anthropic };

export function tutorProvider(): TutorProvider | null {
  if (process.env.TUTOR_FAKE?.trim() === "1" && process.env.VERCEL_ENV !== "production") return fake;
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return null;
  g.__nutriAnthropic ??= new Anthropic({
    apiKey,
    // Anthropic itself, whatever the environment says: the SDK follows ANTHROPIC_BASE_URL and adds the headers in
    // ANTHROPIC_CUSTOM_HEADERS, which the owner's machine sets for Claude Code (the work account's gateway).
    baseURL: "https://api.anthropic.com",
    defaultHeaders: withoutEnvHeaders(),
    // ANTHROPIC_LOG=debug would log the requests, her messages included.
    logLevel: "warn",
    // One retry, for the quick failures (overloaded, a dropped connection); 45 s for the reply to start (the SDK's
    // timer stops once it does). The route's 60 s (maxDuration) bounds the rest: a reply cut there shows as failed.
    maxRetries: 1,
    timeout: 45_000,
  });
  const client = g.__nutriAnthropic;
  return { reply: (req, onText) => anthropicReply(client, req, onText) };
}

/** Each header ANTHROPIC_CUSTOM_HEADERS names ("Name: value" lines, read as the SDK reads them), set to null = left out. */
function withoutEnvHeaders(): Record<string, null> {
  const names = (process.env.ANTHROPIC_CUSTOM_HEADERS ?? "").split("\n").map((line) => line.slice(0, Math.max(0, line.indexOf(":"))).trim());
  return Object.fromEntries(names.filter(Boolean).map((name) => [name, null]));
}

async function anthropicReply(
  client: Anthropic,
  { system, turns, signal }: Parameters<TutorProvider["reply"]>[0],
  onText: (delta: string) => void,
): Promise<TutorReply> {
  const stream = client.beta.messages.stream(
    {
      model: TUTOR_MODEL,
      max_tokens: MAX_TOKENS,
      output_config: { effort: "low" },
      system: system.map((b) => ({ type: "text" as const, text: b.text, ...(b.cache ? { cache_control: { type: "ephemeral" as const } } : {}) })),
      messages: turns.map((t) => (t.role === "user" ? { role: "user" as const, content: t.text } : { role: "assistant" as const, content: t.text })),
      // The conversation so far, cached for her next message.
      cache_control: { type: "ephemeral" },
      // A safety classifier declining a harmless question (it happens) hands it to another model instead of failing.
      fallbacks: "default",
      betas: ["server-side-fallback-2026-07-01"],
    },
    { signal },
  );
  stream.on("text", (delta) => onText(delta));
  const msg = await stream.finalMessage();
  const u = msg.usage;
  return {
    text: msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(""),
    stop: msg.stop_reason ?? "unknown",
    model: msg.model,
    usage: { input: u.input_tokens, output: u.output_tokens, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0 },
  };
}

/**
 * For logs: what went wrong, without anything she wrote (the API's messages describe the request, not its text).
 * Class names are minified in a production build; the SDK's errors carry their own (`_errorName`).
 */
export function describeError(e: unknown): string {
  if (!(e instanceof Error)) return String(e).slice(0, 300);
  const name = (x: Error) => (x.constructor as { _errorName?: string })._errorName ?? x.name;
  const parts = [name(e)];
  if (e instanceof Anthropic.APIError) {
    parts.push(...[e.status, e.type, e.errorCode, e.requestID].filter((x) => x != null).map(String), e.apiMessage ?? e.message);
  } else parts.push(e.message);
  // A connection error's reason is in its cause (fetch failed → ECONNRESET, a certificate, DNS…).
  let cause = e.cause;
  for (let i = 0; i < 3 && cause instanceof Error; i++, cause = cause.cause) {
    parts.push(`← ${(cause as { code?: string }).code ?? name(cause)}: ${cause.message}`);
  }
  return parts.join(" · ").slice(0, 600);
}

// ---------- scripted model (TUTOR_FAKE=1) ----------

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new Error("aborted"));
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(t), reject(new Error("aborted"))), { once: true });
  });

/**
 * Answers in Czech from what it was given: the point's title (so a test sees the context arrived) and how many of
 * her messages the conversation holds (so it sees the history). "[odmítnout]" in her message ends in a refusal,
 * "[chyba]" fails halfway.
 */
const fake: TutorProvider = {
  async reply({ system, turns, signal }, onText) {
    const prompt = system.map((b) => b.text).join("\n");
    const title = /She is asking about the point "([^"]+)"/.exec(prompt)?.[1] ?? "?";
    const asked = turns.filter((t) => t.role === "user");
    const last = asked.at(-1)?.text ?? "";
    // The correction after an answer: says so, and repeats her own words if she wrote any (so a test sees they arrived).
    const own = /in her own words: „([^“]*)“/.exec(prompt)?.[1];
    const text =
      last === CORRECTION_REQUEST
        ? `Zkušební oprava k poznatku „${title}“.${own ? ` Napsala jsi: ${own}` : ""}\n\n- **co sedí**: první bod\n- **co opravit**: druhý bod`
        : `Zkušební odpověď ${asked.length} k poznatku „${title}“.\n\nTady je **hlavní myšlenka** ve dvou bodech:\n- první bod\n- druhý bod\n\nPtala ses: ${last}`;
    const chunks = text.match(/[\s\S]{1,12}/g) ?? [];
    let sent = "";
    for (const [i, c] of chunks.entries()) {
      await sleep(15, signal);
      if (last.includes("[chyba]") && i === Math.floor(chunks.length / 2)) throw new Error("scripted failure");
      onText(c);
      sent += c;
      if (last.includes("[odmítnout]") && i === 2) return { text: sent, stop: "refusal", model: "fake", usage: null };
    }
    return { text, stop: "end_turn", model: "fake", usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
  },
};
