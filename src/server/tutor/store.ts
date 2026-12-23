import "server-only";
/**
 * Tutor conversations. Every query is scoped to one owner — a learner, or 'admin' for the owner's try-outs — so no
 * conversation can be read, continued or flagged from another account.
 */
import { randomUUID } from "node:crypto";
import type { LearnerId } from "@/lib/learner";
import { TutorContext } from "@/lib/tutor";
import { getDb, type Db } from "../db";
import type { Turn, TutorReply } from "./provider";

export type TutorOwner = LearnerId | "admin";

const db_ = (db?: Db) => (db ? Promise.resolve(db) : getDb());

export async function createConversation(owner: TutorOwner, ctx: TutorContext, db?: Db): Promise<string> {
  const id = randomUUID();
  await (await db_(db)).query(`INSERT INTO tutor_conversations (id, learner_id, point_id, context) VALUES ($1, $2, $3, $4)`, [
    id,
    owner,
    ctx.pointId,
    JSON.stringify(ctx),
  ]);
  return id;
}

/** The context a conversation was opened from; null when it isn't this owner's (or doesn't exist). */
export async function conversationContext(owner: TutorOwner, id: string, db?: Db): Promise<TutorContext | null> {
  const rows = await (await db_(db)).query<{ context: unknown }>(`SELECT context FROM tutor_conversations WHERE id = $1 AND learner_id = $2`, [id, owner]);
  if (!rows.length) return null;
  const raw = typeof rows[0].context === "string" ? JSON.parse(rows[0].context) : rows[0].context;
  const parsed = TutorContext.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/** Her message (`auto`: sent for her by the app, the correction after an answer). */
export async function addQuestion(owner: TutorOwner, conversationId: string, text: string, db?: Db, auto = false): Promise<number> {
  const rows = await (await db_(db)).query<{ id: number }>(
    `INSERT INTO tutor_messages (conversation_id, learner_id, role, text, auto) VALUES ($1, $2, 'user', $3, $4) RETURNING id`,
    [conversationId, owner, text, auto],
  );
  return Number(rows[0].id);
}

export async function addReply(
  owner: TutorOwner,
  conversationId: string,
  replyTo: number,
  r: Pick<TutorReply, "text" | "stop"> & { model: string | null; usage: TutorReply["usage"] },
  db?: Db,
): Promise<number> {
  const rows = await (await db_(db)).query<{ id: number }>(
    `INSERT INTO tutor_messages (conversation_id, learner_id, role, reply_to, text, stop_reason, model, usage)
     VALUES ($1, $2, 'assistant', $3, $4, $5, $6, $7) RETURNING id`,
    [conversationId, owner, replyTo, r.text, r.stop, r.model, r.usage ? JSON.stringify(r.usage) : null],
  );
  return Number(rows[0].id);
}

/** Replies that count: the model finished (or ran out of room). Refused, failed and interrupted ones don't. */
const ANSWERED = `stop_reason IN ('end_turn', 'max_tokens')`;

/** The conversation as the model sees it: each of her messages that got a reply, with that reply, in order. */
export async function history(owner: TutorOwner, conversationId: string, db?: Db): Promise<Turn[]> {
  const rows = await (await db_(db)).query<{ question: string; reply: string }>(
    `SELECT q.text AS question, a.text AS reply
       FROM tutor_messages q
       JOIN tutor_messages a ON a.reply_to = q.id AND a.role = 'assistant' AND a.${ANSWERED} AND a.learner_id = q.learner_id
      WHERE q.conversation_id = $1 AND q.learner_id = $2 AND q.role = 'user'
      ORDER BY q.id`,
    [conversationId, owner],
  );
  return rows.flatMap((r) => [
    { role: "user" as const, text: r.question },
    { role: "assistant" as const, text: r.reply },
  ]);
}

/**
 * Her messages since a moment (all conversations), and in one conversation. `auto`: only the ones the app sent for
 * her (true) or only hers (false); both when left out.
 */
export async function countQuestions(owner: TutorOwner, opts: { since?: Date; conversationId?: string; auto?: boolean }, db?: Db): Promise<number> {
  const where = [`learner_id = $1`, `role = 'user'`];
  const params: unknown[] = [owner];
  if (opts.auto !== undefined) where.push(`auto = $${params.push(opts.auto)}`);
  if (opts.since) where.push(`created_at > $${params.push(opts.since.toISOString())}`);
  if (opts.conversationId) where.push(`conversation_id = $${params.push(opts.conversationId)}`);
  const rows = await (await db_(db)).query<{ n: number }>(`SELECT count(*)::int AS n FROM tutor_messages WHERE ${where.join(" AND ")}`, params);
  return Number(rows[0].n);
}

/** Flag one of the replies she got (or take the flag back). False when there is no such reply of hers. */
export async function setFlag(owner: TutorOwner, messageId: number, flagged: boolean, db?: Db): Promise<boolean> {
  const rows = await (await db_(db)).query(
    `UPDATE tutor_messages SET flagged_at = ${flagged ? "now()" : "NULL"}
      WHERE id = $1 AND learner_id = $2 AND role = 'assistant' RETURNING id`,
    [messageId, owner],
  );
  return rows.length > 0;
}

export type TutorMessageRow = {
  id: number;
  role: "user" | "assistant";
  text: string;
  /** Sent for her by the app (the correction after an answer). */
  auto: boolean;
  stopReason: string | null;
  createdAt: string;
  flaggedAt: string | null;
};
export type ConversationRow = { id: string; pointId: string; context: TutorContext | null; createdAt: string; messages: TutorMessageRow[] };

const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : new Date(String(v)).toISOString());

/** Her latest conversations with every message, newest first (admin; pass the read-only database). */
export async function listConversations(owner: TutorOwner, limit: number, db: Db): Promise<ConversationRow[]> {
  const convs = await db.query<{ id: string; point_id: string; context: unknown; created_at: unknown }>(
    `SELECT c.id, c.point_id, c.context, c.created_at FROM tutor_conversations c
      WHERE c.learner_id = $1
      ORDER BY (SELECT max(m.id) FROM tutor_messages m WHERE m.conversation_id = c.id) DESC NULLS LAST, c.created_at DESC
      LIMIT $2`,
    [owner, limit],
  );
  if (!convs.length) return [];
  const msgs = await db.query<{ id: number; conversation_id: string; role: string; text: string; auto: boolean | null; stop_reason: string | null; created_at: unknown; flagged_at: unknown }>(
    `SELECT id, conversation_id, role, text, auto, stop_reason, created_at, flagged_at FROM tutor_messages
      WHERE learner_id = $1 AND conversation_id = ANY($2::text[]) ORDER BY id`,
    [owner, convs.map((c) => c.id)],
  );
  return convs.map((c) => {
    const raw = typeof c.context === "string" ? JSON.parse(c.context) : c.context;
    const ctx = TutorContext.safeParse(raw);
    return {
      id: c.id,
      pointId: c.point_id,
      context: ctx.success ? ctx.data : null,
      createdAt: iso(c.created_at),
      messages: msgs
        .filter((m) => m.conversation_id === c.id)
        .map((m) => ({
          id: Number(m.id),
          role: m.role === "assistant" ? "assistant" : "user",
          text: m.text,
          auto: !!m.auto,
          stopReason: m.stop_reason,
          createdAt: iso(m.created_at),
          flaggedAt: m.flagged_at ? iso(m.flagged_at) : null,
        })),
    };
  });
}
