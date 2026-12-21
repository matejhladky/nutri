/**
 * The tutor chat on the client: how a page reaches it (the learner's API, or the admin's try-out in the preview) and
 * reading the streamed reply.
 */
import type { TutorEvent, TutorPost } from "@/lib/tutor";

export type TutorApi = {
  /** Ask; the response streams TutorEvents as NDJSON (or is a JSON refusal with a non-2xx status). */
  send: (body: TutorPost, signal: AbortSignal) => Promise<Response>;
  flag: (messageId: number, flagged: boolean) => Promise<boolean>;
};

const json = (method: string, body: unknown, signal?: AbortSignal): RequestInit => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
  signal,
});

/** The admin's try-out: no learner, its own endpoint (stored as 'admin'). */
export const adminTutor: TutorApi = {
  send: (body, signal) => fetch("/api/admin/tutor", json("POST", body, signal)),
  flag: async (messageId, flagged) => (await fetch("/api/admin/tutor", json("PATCH", { messageId, flagged }))).ok,
};

/** For the learner's store: `call` adds her header and handles a lost or switched session. */
export const learnerTutor = (call: (path: string, init: RequestInit) => Promise<Response>): TutorApi => ({
  send: (body, signal) => call("/api/tutor", json("POST", body, signal)),
  flag: async (messageId, flagged) => (await call("/api/tutor", json("PATCH", { messageId, flagged }))).ok,
});

/** The reply, event by event, as it arrives. */
export async function* readEvents(res: Response): AsyncGenerator<TutorEvent> {
  if (!res.body) return;
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    for (let i = buf.indexOf("\n"); i >= 0; i = buf.indexOf("\n")) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) yield JSON.parse(line) as TutorEvent;
    }
  }
  if (buf.trim()) yield JSON.parse(buf) as TutorEvent;
}
