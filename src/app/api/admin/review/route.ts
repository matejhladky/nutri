/**
 * Content review (admin): mark an item fine or leave a note (POST), hand notes over / resolve them (PATCH), undo a
 * mark or delete a note (DELETE). Writes only the admin's own table (src/server/review.ts).
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { authAdmin, badRequest } from "@/server/http";
import { addNote, currentItem, markFine, removeLook, setResolved, setSent, snapshotOf } from "@/server/review";

const Item = { pointId: z.string().min(1).max(120), exerciseId: z.string().max(80), hash: z.string().min(1).max(40) };
const Post = z.discriminatedUnion("action", [
  z.object({ action: z.literal("fine"), ...Item }),
  z.object({ action: z.literal("note"), ...Item, note: z.string().max(4000), tags: z.array(z.string().min(1).max(40)).max(10) }),
]);
const Patch = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(1000),
  sent: z.boolean().optional(),
  resolved: z.boolean().optional(),
});
const Delete = z.object({ id: z.number().int().positive() });

const body = async (req: Request) => req.json().catch(() => null);

export async function POST(req: Request) {
  const denied = await authAdmin();
  if (denied) return denied;
  const parsed = Post.safeParse(await body(req));
  if (!parsed.success) return badRequest(parsed.error.message);
  const b = parsed.data;
  const ref = { pointId: b.pointId, exerciseId: b.exerciseId };
  const item = currentItem(ref);
  if (!item) return NextResponse.json({ error: "Tahle položka v obsahu není." }, { status: 404 });
  // The page was loaded before a deploy changed the item: what was looked at is not what is there now.
  if (item.hash !== b.hash) return NextResponse.json({ error: "Obsah se mezitím změnil – načti stránku znovu." }, { status: 409 });
  if (b.action === "fine") return NextResponse.json({ id: await markFine(ref, item.hash) });
  const note = b.note.trim();
  if (!note && !b.tags.length) return badRequest("Napiš připomínku, nebo vyber štítek.");
  return NextResponse.json({ id: await addNote(ref, item.hash, note, b.tags, snapshotOf(ref)!) });
}

export async function PATCH(req: Request) {
  const denied = await authAdmin();
  if (denied) return denied;
  const parsed = Patch.safeParse(await body(req));
  if (!parsed.success) return badRequest(parsed.error.message);
  const { ids, sent, resolved } = parsed.data;
  if (sent === undefined && resolved === undefined) return badRequest("nothing to change");
  if (sent !== undefined) await setSent(ids, sent);
  if (resolved !== undefined) await setResolved(ids, resolved);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const denied = await authAdmin();
  if (denied) return denied;
  const parsed = Delete.safeParse(await body(req));
  if (!parsed.success) return badRequest(parsed.error.message);
  return (await removeLook(parsed.data.id)) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "not found" }, { status: 404 });
}
