import { describe, expect, it } from "vitest";
import { pointsById } from "@/lib/content";
import { CORRECTION_REQUEST, TUTOR_LIMITS, type TutorEvent } from "@/lib/tutor";

// In-memory embedded Postgres and the scripted model; set before anything opens them.
process.env.PGLITE_DIR = "memory://";
process.env.TUTOR_FAKE = "1";
const store = await import("./store");
const { tutorPost, tutorFlag } = await import("./handler");
const { getDb, readOnly } = await import("../db");

const ctx = { pointId: "pot.alergeny", place: "intro" } as const;
const ok = { text: "odpověď", stop: "end_turn", model: "m", usage: null };

describe("tutor store", () => {
  it("keeps each learner's conversations to herself", async () => {
    const id = await store.createConversation("l1", ctx);
    const q = await store.addQuestion("l1", id, "otázka");
    const a = await store.addReply("l1", id, q, ok);
    expect(await store.conversationContext("l1", id)).toEqual(ctx);
    expect(await store.conversationContext("l2", id)).toBeNull();
    expect(await store.conversationContext("admin", id)).toBeNull();
    expect(await store.history("l2", id)).toEqual([]);
    expect(await store.setFlag("l2", a, true)).toBe(false);
    expect(await store.setFlag("l1", q, true)).toBe(false); // her own message is not a reply
    expect(await store.setFlag("l1", a, true)).toBe(true);
    const db = readOnly(await getDb());
    expect(await store.listConversations("l2", 10, db)).toEqual([]);
    const [c] = await store.listConversations("l1", 10, db);
    expect(c.messages.map((m) => [m.role, m.text, !!m.flaggedAt])).toEqual([
      ["user", "otázka", false],
      ["assistant", "odpověď", true],
    ]);
  });

  it("gives the model only the answered messages, each with its own reply", async () => {
    const id = await store.createConversation("l1", ctx);
    const q1 = await store.addQuestion("l1", id, "první");
    const q2 = await store.addQuestion("l1", id, "druhá"); // sent before the first reply came
    await store.addReply("l1", id, q2, { ...ok, text: "na druhou" });
    await store.addReply("l1", id, q1, { ...ok, text: "na první" });
    const q3 = await store.addQuestion("l1", id, "odmítnutá");
    await store.addReply("l1", id, q3, { ...ok, text: "kus", stop: "refusal" });
    const q4 = await store.addQuestion("l1", id, "selhala");
    await store.addReply("l1", id, q4, { ...ok, text: "kus", stop: "error" });
    await store.addQuestion("l1", id, "bez odpovědi");
    expect(await store.history("l1", id)).toEqual([
      { role: "user", text: "první" },
      { role: "assistant", text: "na první" },
      { role: "user", text: "druhá" },
      { role: "assistant", text: "na druhou" },
    ]);
    expect(await store.countQuestions("l1", { conversationId: id })).toBe(5);
  });
});

const post = (owner: "l1" | "l2", body: unknown) =>
  tutorPost(owner, new Request("http://localhost/api/tutor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));

async function events(res: Response): Promise<TutorEvent[]> {
  return (await res.text())
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as TutorEvent);
}

describe("tutor API (scripted model)", () => {
  it("streams the reply, stores it and continues the conversation with its history", async () => {
    const first = await events(await post("l2", { context: ctx, message: "Proč?" }));
    expect(first[0].type).toBe("start");
    const conversationId = (first[0] as Extract<TutorEvent, { type: "start" }>).conversationId;
    const reply = first.flatMap((e) => (e.type === "text" ? [e.text] : [])).join("");
    expect(reply).toContain(`Zkušební odpověď 1 k poznatku „${pointsById.get(ctx.pointId)!.title}“`);
    const done = first.at(-1) as Extract<TutorEvent, { type: "done" }>;
    expect(done.type).toBe("done");

    const second = await events(await post("l2", { conversationId, message: "A dál?" }));
    expect(second.flatMap((e) => (e.type === "text" ? [e.text] : [])).join("")).toContain("Zkušební odpověď 2");
    expect(await store.history("l2", conversationId)).toHaveLength(4);

    // Another learner can neither continue it nor flag its replies.
    const foreign = await post("l1", { conversationId, message: "Moje?" });
    expect(foreign.status).toBe(404);
    const flag = (owner: "l1" | "l2") =>
      tutorFlag(owner, new Request("http://localhost/api/tutor", { method: "PATCH", body: JSON.stringify({ messageId: done.messageId, flagged: true }) }));
    expect((await flag("l1")).status).toBe(404);
    expect((await flag("l2")).status).toBe(200);
  });

  it("ends a refused reply with the refusal and keeps it out of the history", async () => {
    const ev = await events(await post("l2", { context: ctx, message: "[odmítnout]" }));
    expect(ev.at(-1)).toMatchObject({ type: "error", reason: "refusal" });
    const id = (ev[0] as Extract<TutorEvent, { type: "start" }>).conversationId;
    expect(await store.history("l2", id)).toEqual([]);
    const failed = await events(await post("l2", { conversationId: id, message: "[chyba]" }));
    expect(failed.at(-1)).toMatchObject({ type: "error", reason: "failed" });
    expect(await store.history("l2", id)).toEqual([]);
  });

  it("corrects her answer when the app asks for it, then goes on as a conversation", async () => {
    const answered = { pointId: "pot.alergeny", place: "exercise", exerciseId: "jak", answer: { type: "choice", selected: [0], guessed: false, recall: "lepek a mléko" } };
    const ev = await events(await post("l2", { context: answered, correction: true }));
    const reply = ev.flatMap((e) => (e.type === "text" ? [e.text] : [])).join("");
    expect(reply).toContain("Zkušební oprava k poznatku");
    expect(reply).toContain("Napsala jsi: lepek a mléko");
    const conversationId = (ev[0] as Extract<TutorEvent, { type: "start" }>).conversationId;
    const more = await events(await post("l2", { conversationId, message: "A proč?" }));
    expect(more.at(-1)?.type).toBe("done");
    const [c] = await store.listConversations("l2", 1, readOnly(await getDb()));
    expect(c.messages.map((m) => [m.role, m.auto])).toEqual([
      ["user", true],
      ["assistant", false],
      ["user", false],
      ["assistant", false],
    ]);
    expect(c.messages[0].text).toBe(CORRECTION_REQUEST);
  });

  it("counts the corrections apart from her own messages", async () => {
    const answered = { pointId: "pot.alergeny", place: "exercise", exerciseId: "jak", answer: { type: "dontKnow" } } as const;
    const mine = await store.createConversation("l1", ctx);
    for (let i = 0; i < TUTOR_LIMITS.perDay; i++) await store.addQuestion("l1", mine, `q${i}`);
    expect((await post("l1", { context: ctx, message: "ještě" })).status).toBe(429);
    expect((await post("l1", { context: answered, correction: true })).status).toBe(200);
    const auto = await store.createConversation("l1", answered);
    for (let i = 0; i < TUTOR_LIMITS.correctionsPerDay; i++) await store.addQuestion("l1", auto, CORRECTION_REQUEST, undefined, true);
    const full = await post("l1", { context: answered, correction: true });
    expect(full.status).toBe(429);
    expect(await full.json()).toMatchObject({ reason: "day-full" });
  });

  it("refuses an unknown point, a bad body, and messages over the limits", async () => {
    expect((await post("l1", { context: { pointId: "no.such", place: "intro" }, message: "?" })).status).toBe(404);
    expect((await post("l1", { context: ctx, message: "" })).status).toBe(400);
    expect((await post("l1", { context: ctx, message: "x".repeat(1001) })).status).toBe(400);

    const id = await store.createConversation("l1", ctx);
    for (let i = 0; i < 20; i++) await store.addQuestion("l1", id, `q${i}`);
    const full = await post("l1", { conversationId: id, message: "ještě" });
    expect(full.status).toBe(429);
    expect(await full.json()).toMatchObject({ reason: "conversation-full" });

    const other = await store.createConversation("l1", ctx);
    for (let i = 0; i < 20; i++) await store.addQuestion("l1", other, `q${i}`);
    const day = await post("l1", { context: ctx, message: "ještě" });
    expect(day.status).toBe(429);
    expect(await day.json()).toMatchObject({ reason: "day-full" });
    // The other learner still can.
    expect((await post("l2", { context: ctx, message: "já ano" })).status).toBe(200);
  });
});
