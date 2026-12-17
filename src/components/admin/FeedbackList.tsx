"use client";
/**
 * Připomínky: the notes from Revize, ready to copy for the author (Claude) in one go — the copied text carries what
 * each item looked like. Copying hands the new ones over; a note resolves itself when its item, changed since, is
 * marked fine in Revize — or here by hand.
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { exportNotes, type NoteForExport } from "@/lib/review";
import { Button } from "@/components/ui";

export type FeedbackNote = NoteForExport & {
  id: number;
  key: string;
  /** Where to open it in Revize (null: no longer in the content). */
  topicId: string | null;
  sentAt: string | null;
  resolvedAt: string | null;
};

const API = "/api/admin/review";
const today = () => new Intl.DateTimeFormat("cs-CZ", { day: "numeric", month: "numeric", year: "numeric", timeZone: "Europe/Prague" }).format(new Date());
const reviewHref = (n: FeedbackNote) => `/admin/revize?tema=${n.topicId}&polozka=${encodeURIComponent(n.key)}`;

export function FeedbackList({ initial }: { initial: FeedbackNote[] }) {
  const [notes, setNotes] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [manual, setManual] = useState<{ text: string; ids: number[] } | null>(null);
  const open = notes.filter((n) => !n.resolvedAt);
  const fresh = open.filter((n) => !n.sentAt);
  const sent = open.filter((n) => n.sentAt);
  const resolved = notes.filter((n) => n.resolvedAt);

  async function call(method: "PATCH" | "DELETE", payload: object): Promise<boolean> {
    setBusy(true);
    try {
      const r = await fetch(API, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      if (!r.ok) setStatus(`Nepodařilo se uložit (${r.status}).`);
      return r.ok;
    } catch {
      setStatus("Nepodařilo se spojit se serverem.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const update = (ids: number[], patch: Partial<FeedbackNote>) => setNotes((ns) => ns.map((n) => (ids.includes(n.id) ? { ...n, ...patch } : n)));

  async function handOver(ids: number[]) {
    if (ids.length && (await call("PATCH", { ids, sent: true }))) update(ids, { sentAt: new Date().toISOString() });
  }

  async function copy(list: FeedbackNote[]) {
    const text = exportNotes([...list].sort((a, b) => a.id - b.id), today());
    const ids = list.filter((n) => !n.sentAt).map((n) => n.id);
    setStatus(null);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // No clipboard here (e.g. a phone on plain http): show the text to copy by hand.
      setManual({ text, ids });
      return;
    }
    setManual(null);
    await handOver(ids);
    setStatus("Zkopírováno.");
  }

  async function resolve(n: FeedbackNote, done: boolean) {
    if (await call("PATCH", { ids: [n.id], resolved: done })) update([n.id], { resolvedAt: done ? new Date().toISOString() : null });
  }

  async function remove(n: FeedbackNote) {
    if (!window.confirm("Smazat tuhle připomínku?")) return;
    if (await call("DELETE", { id: n.id })) setNotes((ns) => ns.filter((x) => x.id !== n.id));
  }

  const card = (n: FeedbackNote) => <NoteCard key={n.id} n={n} busy={busy} onResolve={(done) => resolve(n, done)} onDelete={() => remove(n)} />;

  return (
    <div className="mx-auto flex w-full max-w-[680px] flex-col gap-10">
      <h1 className="text-[30px] font-semibold tracking-tight lg:text-[36px]">Připomínky</h1>

      <Section
        title="Nové"
        count={fresh.length}
        action={
          fresh.length > 0 && (
            <Button onClick={() => copy(fresh)} disabled={busy}>
              Zkopírovat pro Clauda
            </Button>
          )
        }
      >
        {status && (
          <p role="status" className="rounded-2xl bg-sage-50 px-4 py-3 text-[15px] text-sage-700">
            {status}
          </p>
        )}
        {manual && (
          <div className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4">
            <p className="text-[15px] text-muted">Schránka tu nejde použít.</p>
            <textarea
              readOnly
              value={manual.text}
              rows={10}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Text připomínek"
              className="w-full rounded-xl border border-line-strong bg-paper p-3 font-mono text-[13px] leading-snug"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={async () => {
                  await handOver(manual.ids);
                  setManual(null);
                  setStatus(null);
                }}
              >
                Mám zkopírováno
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setManual(null)}>
                Zavřít
              </Button>
            </div>
          </div>
        )}
        {fresh.length > 0 && <ol className="flex flex-col gap-3">{fresh.map(card)}</ol>}
      </Section>

      {sent.length > 0 && (
        <Section
          title="Předané Claudovi"
          count={sent.length}
          action={
            <Button variant="secondary" onClick={() => copy(sent)} disabled={busy}>
              Zkopírovat znovu
            </Button>
          }
        >
          <ol className="flex flex-col gap-3">{sent.map(card)}</ol>
        </Section>
      )}

      {resolved.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer text-[17px] font-semibold text-muted hover:text-ink">Vyřešené ({resolved.length})</summary>
          <ol className="mt-4 flex flex-col gap-3">{resolved.map(card)}</ol>
        </details>
      )}
    </div>
  );
}

function Section({ title, count, action, children }: { title: string; count: number; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[20px] font-semibold">
          {title} <span className="font-normal text-faint tabular-nums">{count}</span>
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function NoteCard({ n, busy, onResolve, onDelete }: { n: FeedbackNote; busy: boolean; onResolve: (done: boolean) => void; onDelete: () => void }) {
  const s = n.snapshot;
  const title = s.kind === "intro" ? s.title : s.exercise.prompt;
  return (
    <li className="flex flex-col gap-2 rounded-2xl border border-line bg-card px-5 pt-4 pb-2">
      {n.gone ? (
        <p className="line-clamp-2 text-[15px] text-faint">{title}</p>
      ) : (
        <Link href={reviewHref(n)} className="line-clamp-2 text-[15px] text-muted hover:text-ink">
          {title}
        </Link>
      )}
      <p className="text-[16.5px] leading-snug">
        {n.tags.map((t) => (
          <span key={t} className="mr-1.5 inline-block rounded-full bg-amber-50 px-2 py-0.5 text-[13px] font-medium text-amber-700">
            {t}
          </span>
        ))}
        {n.note}
      </p>
      <div className="-ml-3 flex flex-wrap items-center gap-1">
        <Button variant="ghost" size="sm" disabled={busy} onClick={() => onResolve(!n.resolvedAt)}>
          {n.resolvedAt ? "Znovu otevřít" : "Vyřešeno"}
        </Button>
        <Button variant="ghost" size="sm" disabled={busy} onClick={onDelete}>
          Smazat
        </Button>
      </div>
    </li>
  );
}
