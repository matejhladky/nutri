import "server-only";
/**
 * The tutor's API, shared by the learner route (/api/tutor) and the admin's try-out (/api/admin/tutor): check the
 * request and the limits, store her message, stream the reply as NDJSON (src/lib/tutor.ts, TutorEvent) and store it.
 */
import { NextResponse } from "next/server";
import { CORRECTION_REQUEST, TUTOR_LIMITS, TUTOR_TEXT, TutorFlag, TutorPost, type TutorContext, type TutorEvent, type TutorRefusal } from "@/lib/tutor";
import { badRequest } from "../http";
import { checkContext, systemPrompt } from "./prompt";
import { describeError, tutorProvider } from "./provider";
import { addQuestion, addReply, conversationContext, countQuestions, createConversation, history, setFlag, type TutorOwner } from "./store";

const refuse = (status: number, body: TutorRefusal) => NextResponse.json(body, { status });
const DAY_MS = 24 * 3600_000;

export async function tutorPost(owner: TutorOwner, req: Request): Promise<Response> {
  const provider = tutorProvider();
  if (!provider) return refuse(404, { error: TUTOR_TEXT.off, reason: "off" });
  const parsed = TutorPost.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.message);
  const body = parsed.data;
  // The correction after an answer: asked for her by the app, counted apart from her own messages.
  const auto = "correction" in body;
  const message = "message" in body ? body.message : CORRECTION_REQUEST;

  let context: TutorContext | null;
  let conversationId: string | null = null;
  if ("conversationId" in body) {
    conversationId = body.conversationId;
    // Checked again: the content may have changed since (a point gone, an exercise retired).
    const stored = await conversationContext(owner, conversationId);
    context = stored && checkContext(stored);
    if (!context) return refuse(404, { error: TUTOR_TEXT.gone, reason: "gone" });
    if ((await countQuestions(owner, { conversationId })) >= TUTOR_LIMITS.perConversation) {
      return refuse(429, { error: TUTOR_TEXT.conversationFull, reason: "conversation-full" });
    }
  } else {
    context = checkContext(body.context);
    if (!context) return refuse(404, { error: TUTOR_TEXT.gone, reason: "gone" });
  }
  const limit = auto ? TUTOR_LIMITS.correctionsPerDay : TUTOR_LIMITS.perDay;
  if ((await countQuestions(owner, { since: new Date(Date.now() - DAY_MS), auto })) >= limit) {
    return refuse(429, { error: TUTOR_TEXT.dayFull, reason: "day-full" });
  }

  conversationId ??= await createConversation(owner, context);
  const id = conversationId;
  const turns = [...(await history(owner, id)), { role: "user" as const, text: message }];
  const questionId = await addQuestion(owner, id, message, undefined, auto);
  const system = systemPrompt(context);

  const abort = new AbortController();
  req.signal.addEventListener("abort", () => abort.abort(), { once: true });
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: TutorEvent) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`));
        } catch {
          /* she has gone; the reply is still stored below */
        }
      };
      send({ type: "start", conversationId: id });
      let streamed = "";
      try {
        const r = await provider.reply({ system, turns, signal: abort.signal }, (text) => {
          streamed += text;
          send({ type: "text", text });
        });
        const messageId = await addReply(owner, id, questionId, r);
        send(r.stop === "refusal" ? { type: "error", reason: "refusal", message: TUTOR_TEXT.refusal } : { type: "done", messageId });
      } catch (e) {
        const aborted = abort.signal.aborted;
        if (!aborted) console.error("tutor: reply failed:", describeError(e));
        await addReply(owner, id, questionId, { text: streamed, stop: aborted ? "aborted" : "error", model: null, usage: null }).catch((err) =>
          console.error("tutor: storing the failed reply failed:", describeError(err)),
        );
        send({ type: "error", reason: "failed", message: TUTOR_TEXT.failed });
      } finally {
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
    cancel() {
      abort.abort();
    },
  });
  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" },
  });
}

export async function tutorFlag(owner: TutorOwner, req: Request): Promise<Response> {
  const parsed = TutorFlag.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.message);
  const ok = await setFlag(owner, parsed.data.messageId, parsed.data.flagged);
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "not found" }, { status: 404 });
}
