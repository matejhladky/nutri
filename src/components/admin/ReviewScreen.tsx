"use client";
/**
 * Revize: one content item at a time, as the real card she sees in the app (inside PreviewProvider: nothing is
 * recorded, no learner request), with the reviewer's controls below it: a note, fine, previous / next (also ← → and
 * a swipe). The list stays as loaded while working; the URL keeps the position for a reload.
 */
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode, type RefObject, type TouchEvent } from "react";
import { PreviewProvider } from "@/client/store";
import { pointsById } from "@/lib/content";
import { EXAM_DATE } from "@/lib/exam";
import { NOTE_TAGS, seedFor } from "@/lib/review";
import { ExerciseCard } from "@/components/study/ExerciseCard";
import { IntroCard } from "@/components/study/IntroCard";
import { NotesOpen, useKeys } from "@/components/study/shared";
import { Button, Icon } from "@/components/ui";

export type EntryNote = { id: number; note: string; tags: string[] };
export type ReviewEntry = {
  key: string;
  pointId: string;
  exerciseId: string;
  hash: string;
  /** "Nové", "Upraveno", "Upraveno po připomínce" — or null when unchanged. */
  label: string | null;
  /** Open notes on it (any version). */
  notes: EntryNote[];
};
export type Scope = { id: string; label: string };

type Done = { id: number; kind: "fine" | "note" };

const API = "/api/admin/review";

export function ReviewScreen({ scope, scopes, entries, startKey }: { scope: string; scopes: Scope[]; entries: ReviewEntry[]; startKey?: string }) {
  const router = useRouter();
  const [i, setI] = useState(() => Math.max(0, entries.findIndex((e) => e.key === startKey)));
  const [done, setDone] = useState<Record<string, Done>>({});
  const [added, setAdded] = useState<Record<string, EntryNote[]>>({});
  const [noteOpen, setNoteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const card = useRef<HTMLDivElement>(null);

  const entry: ReviewEntry | undefined = entries[i]; // undefined: past the last one
  const point = entry ? pointsById.get(entry.pointId) : undefined;
  const exercise = entry?.exerciseId ? point?.exercises.find((e) => e.id === entry.exerciseId) : undefined;
  const fine = !!entry && done[entry.key]?.kind === "fine";

  function go(j: number) {
    const k = Math.max(0, Math.min(entries.length, j));
    if (k === i) return;
    setI(k);
    setError(null);
    setNoteOpen(false);
    const url = new URL(window.location.href);
    if (k < entries.length) url.searchParams.set("polozka", entries[k].key);
    else url.searchParams.delete("polozka");
    window.history.replaceState(null, "", url);
    window.scrollTo({ top: 0 });
  }
  useKeys({ ArrowLeft: () => go(i - 1), ArrowRight: () => go(i + 1) }, !noteOpen);
  const swipe = useSwipe(card, (dir) => go(i + dir), !noteOpen && !!entry);

  async function send(method: "POST" | "DELETE", payload: object): Promise<{ id?: number } | null> {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(API, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      const data = (await r.json().catch(() => ({}))) as { id?: number; error?: string };
      if (!r.ok) {
        setError(data.error ?? `Nepodařilo se uložit (${r.status}).`);
        return null;
      }
      return data;
    } catch {
      setError("Nepodařilo se spojit se serverem.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function markFine() {
    if (!entry || busy) return;
    const res = await send("POST", { action: "fine", pointId: entry.pointId, exerciseId: entry.exerciseId, hash: entry.hash });
    if (!res?.id) return;
    setDone((d) => ({ ...d, [entry.key]: { id: res.id!, kind: "fine" } }));
    go(i + 1);
  }

  async function undoFine() {
    const mark = entry && done[entry.key];
    if (!entry || !mark || busy) return;
    if (!(await send("DELETE", { id: mark.id }))) return;
    setDone((d) => {
      const next = { ...d };
      delete next[entry.key];
      return next;
    });
  }

  async function saveNote(note: string, tags: string[]) {
    if (!entry || busy) return;
    const res = await send("POST", { action: "note", pointId: entry.pointId, exerciseId: entry.exerciseId, hash: entry.hash, note, tags });
    if (!res?.id) return;
    setAdded((a) => ({ ...a, [entry.key]: [...(a[entry.key] ?? []), { id: res.id!, note: note.trim(), tags }] }));
    setDone((d) => ({ ...d, [entry.key]: { id: res.id!, kind: "note" } }));
    setNoteOpen(false);
    go(i + 1);
  }

  return (
    // The width of the study screen, so the card is laid out as in the app.
    <div className="mx-auto flex w-full max-w-[680px] flex-col gap-8">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h1 className="sr-only">Revize obsahu</h1>
        <select
          aria-label="Co procházet"
          value={scope}
          onChange={(e) => {
            e.currentTarget.blur();
            router.push(e.currentTarget.value ? `/admin/revize?tema=${e.currentTarget.value}` : "/admin/revize");
          }}
          className="max-w-full rounded-full border border-line-strong bg-card py-2 pr-3 pl-4 text-[15px] font-medium text-ink"
        >
          {scopes.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        {entry && (
          <div className="flex items-center gap-3 text-[14px] text-faint tabular-nums">
            {entry.label && <Tag tone={entry.label === "Nové" ? "sage" : "amber"}>{entry.label}</Tag>}
            <span>
              {i + 1} / {entries.length}
            </span>
          </div>
        )}
      </header>

      {entries.length === 0 ? (
        <p className="py-8 text-muted">Nic nového k revizi.</p>
      ) : !entry ? (
        <div className="flex flex-col items-start gap-5 py-8">
          <h2 className="font-serif text-[26px] font-medium">Hotovo</h2>
          <Button variant="secondary" onClick={() => go(0)}>
            Zpět na začátek
          </Button>
        </div>
      ) : !point ? (
        <p className="py-8 text-muted">Tahle položka už v obsahu není.</p>
      ) : (
        <>
          {/* A card's own buttons stay in the flow here (in the app a phone pins them to the bottom). */}
          <div
            ref={card}
            {...swipe}
            className="touch-pan-y [&_[data-action-bar]]:static [&_[data-action-bar]]:mt-2 [&_[data-action-bar]]:border-0 [&_[data-action-bar]]:bg-transparent [&_[data-action-bar]]:p-0 [&_[data-action-bar]]:backdrop-blur-none"
          >
            <PreviewProvider examDate={EXAM_DATE}>
              <NotesOpen value>
                {exercise ? (
                  // The option order comes from the item, so the server and the browser show the same one.
                  <ExerciseCard key={entry.key} point={point} exercise={exercise} seed={seedFor(entry.key)} reason="review" review onRecord={() => {}} onNext={() => go(i + 1)} />
                ) : (
                  <IntroCard key={entry.key} point={point} onDone={() => go(i + 1)} />
                )}
              </NotesOpen>
            </PreviewProvider>
          </div>

          <div className="flex flex-col gap-4 border-t border-line pt-5">
            <div className="flex items-center gap-2">
              <NavButton label="Předchozí" onClick={() => go(i - 1)} disabled={i === 0}>
                <Icon name="back" />
              </NavButton>
              <Button variant="secondary" className="flex-1 !px-3 whitespace-nowrap" onClick={() => setNoteOpen(true)} disabled={busy}>
                Připomínka
              </Button>
              <Button
                variant={fine ? "secondary" : "primary"}
                aria-pressed={fine}
                className="flex-1 !px-3 whitespace-nowrap"
                onClick={fine ? undoFine : markFine}
                disabled={busy}
              >
                {fine && <Icon name="check" size={18} />}V pořádku
              </Button>
              <NavButton label="Další" onClick={() => go(i + 1)}>
                <Icon name="chevron" />
              </NavButton>
            </div>
            {error && (
              <p role="alert" className="text-center text-[14px] text-clay-600">
                {error}
              </p>
            )}
            <Notes notes={[...entry.notes, ...(added[entry.key] ?? [])]} />
          </div>

          <NoteSheet key={entry.key} open={noteOpen} busy={busy} onClose={() => setNoteOpen(false)} onSave={saveNote} />
        </>
      )}
    </div>
  );
}

/** Horizontal swipe on a touch screen: the card follows the finger, and past ~70 px moves to the next / previous item. */
function useSwipe(ref: RefObject<HTMLDivElement | null>, onSwipe: (dir: 1 | -1) => void, enabled: boolean) {
  const start = useRef<{ x: number; y: number; horizontal: boolean } | null>(null);
  const settle = () => {
    const el = ref.current;
    if (!el) return;
    el.style.transition = "transform 160ms ease-out";
    el.style.transform = "";
  };
  return {
    onTouchStart(e: TouchEvent) {
      const target = e.target as HTMLElement;
      if (!enabled || e.touches.length !== 1 || target.closest("input, textarea, select")) return;
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, horizontal: false };
    },
    onTouchMove(e: TouchEvent) {
      const s = start.current;
      const el = ref.current;
      if (!s || !el) return;
      const dx = e.touches[0].clientX - s.x;
      const dy = e.touches[0].clientY - s.y;
      if (!s.horizontal) {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
          start.current = null; // a scroll, not a swipe
          return;
        }
        if (Math.abs(dx) < 10) return;
        s.horizontal = true;
      }
      el.style.transition = "none";
      el.style.transform = `translateX(${dx * 0.5}px)`;
    },
    onTouchEnd(e: TouchEvent) {
      const s = start.current;
      start.current = null;
      if (!s?.horizontal) return;
      settle();
      const dx = e.changedTouches[0].clientX - s.x;
      if (Math.abs(dx) > 70) onSwipe(dx < 0 ? 1 : -1);
    },
    onTouchCancel() {
      start.current = null;
      settle();
    },
  };
}

function Notes({ notes }: { notes: EntryNote[] }) {
  if (!notes.length) return null;
  return (
    <section aria-label="Připomínky k této položce" className="flex flex-col gap-1.5 rounded-2xl bg-amber-50 px-4 py-3 text-[15px] leading-snug">
      {notes.map((n) => (
        <p key={n.id}>
          {n.tags.length > 0 && (
            <span className="font-medium">
              {n.tags.join(", ")}
              {n.note ? ": " : ""}
            </span>
          )}
          {n.note}
        </p>
      ))}
    </section>
  );
}

function Tag({ tone, children }: { tone: "sage" | "amber"; children: ReactNode }) {
  const tones = { sage: "bg-sage-50 text-sage-700", amber: "bg-amber-50 text-amber-700" };
  return <span className={`rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold ${tones[tone]}`}>{children}</span>;
}

function NavButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="flex size-11 shrink-0 items-center justify-center rounded-[14px] text-muted hover:bg-ink/[0.04] hover:text-ink disabled:opacity-30"
    >
      {children}
    </button>
  );
}

function NoteSheet({ open, busy, onClose, onSave }: { open: boolean; busy: boolean; onClose: () => void; onSave: (note: string, tags: string[]) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [text, setText] = useState("");
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const ready = !!text.trim() || tags.length > 0;
  const save = () => {
    if (ready && !busy) onSave(text, tags);
  };
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="note-title"
      className="m-0 mt-auto w-full max-w-none rounded-t-3xl border-t border-line bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-ink backdrop:bg-ink/40 md:m-auto md:w-[min(34rem,calc(100%-2rem))] md:rounded-3xl md:border md:p-6"
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <h2 id="note-title" className="text-[19px] font-semibold">
          Připomínka
        </h2>
        <div role="group" aria-label="Štítky" className="flex flex-wrap gap-2">
          {NOTE_TAGS.map((t) => {
            const on = tags.includes(t);
            return (
              <button
                key={t}
                type="button"
                aria-pressed={on}
                onClick={() => setTags(on ? tags.filter((x) => x !== t) : [...tags, t])}
                className={`rounded-full border px-3 py-1.5 text-[14px] ${on ? "border-sage-600 bg-sage-600 font-medium text-white" : "border-line-strong text-muted hover:text-ink"}`}
              >
                {t}
              </button>
            );
          })}
        </div>
        <textarea
          autoFocus
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              save();
            }
          }}
          aria-label="Text připomínky"
          className="w-full rounded-2xl border border-line-strong bg-paper px-4 py-3 text-[16px] leading-snug"
        />
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Zrušit
          </Button>
          <Button type="submit" disabled={!ready || busy}>
            Uložit
          </Button>
        </div>
      </form>
    </dialog>
  );
}
