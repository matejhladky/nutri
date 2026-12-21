"use client";
/**
 * "Zeptat se": a chat with the tutor about the point on screen. The conversation lives with the card — closing the
 * sheet keeps it (a reply still arriving finishes), moving on to another card ends it.
 */
import { useCallback, useEffect, useId, useRef, useState, type TouchEvent } from "react";
import { useStudy } from "@/client/store";
import { readEvents, type TutorApi } from "@/client/tutor";
import { TUTOR_LIMITS, TUTOR_TEXT, type TutorContext, type TutorRefusal } from "@/lib/tutor";
import { parseReply, type Span } from "@/lib/tutor-format";
import { Icon } from "../ui";

type Msg = {
  key: number;
  role: "user" | "assistant";
  text: string;
  /** Replies: the stored id (once done) and how it went. */
  id?: number;
  state?: "streaming" | "done" | "failed" | "refused";
  flagged?: boolean;
};
type Blocked = { message: string; restart: boolean };

let seq = 0;

function useChat(tutor: TutorApi | null, context: TutorContext) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  const [draft, setDraft] = useState("");
  const conversation = useRef<string | null>(null);
  const inflight = useRef<AbortController | null>(null);
  const busyRef = useRef(false);

  // The card is gone: stop a reply still arriving (the server keeps what came).
  useEffect(() => () => inflight.current?.abort(), []);

  const patch = useCallback((key: number, p: Partial<Msg>) => setMessages((ms) => ms.map((m) => (m.key === key ? { ...m, ...p } : m))), []);

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim().slice(0, TUTOR_LIMITS.message);
      if (!tutor || !text || busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      setDraft("");
      const q: Msg = { key: ++seq, role: "user", text };
      const a: Msg = { key: ++seq, role: "assistant", text: "", state: "streaming" };
      setMessages((ms) => [...ms, q, a]);
      const ctrl = new AbortController();
      inflight.current = ctrl;
      let state: Msg["state"] = "failed";
      try {
        const body = conversation.current ? { conversationId: conversation.current, message: text } : { context, message: text };
        const res = await tutor.send(body, ctrl.signal);
        if (!res.ok) {
          const r = (await res.json().catch(() => null)) as TutorRefusal | null;
          if (r?.reason) {
            // Not asked at all: take the message back into the field and say why.
            setMessages((ms) => ms.filter((m) => m.key !== q.key && m.key !== a.key));
            setDraft(text);
            setBlocked({ message: r.error, restart: r.reason === "conversation-full" || r.reason === "gone" });
            state = undefined;
          }
          return;
        }
        let reply = "";
        for await (const ev of readEvents(res)) {
          if (ev.type === "start") conversation.current = ev.conversationId;
          else if (ev.type === "text") patch(a.key, { text: (reply += ev.text) });
          else if (ev.type === "done") {
            state = "done";
            patch(a.key, { id: ev.messageId });
          } else if (ev.type === "error") state = ev.reason === "refusal" ? "refused" : "failed";
        }
      } catch {
        if (ctrl.signal.aborted) return;
      } finally {
        if (state) patch(a.key, { state, ...(state === "refused" ? { text: "" } : {}) });
        if (inflight.current === ctrl) inflight.current = null;
        busyRef.current = false;
        setBusy(false);
      }
    },
    [tutor, context, patch],
  );

  /** A failed reply: ask the same again (the failed exchange never reaches the model). */
  const retry = (key: number) => {
    const i = messages.findIndex((m) => m.key === key);
    const q = messages[i - 1];
    if (!q || q.role !== "user" || busyRef.current) return;
    setMessages((ms) => ms.filter((m) => m.key !== key && m.key !== q.key));
    void send(q.text);
  };

  const restart = () => {
    conversation.current = null;
    setMessages([]);
    setBlocked(null);
  };

  const flag = async (m: Msg) => {
    if (!tutor || !m.id) return;
    const next = !m.flagged;
    patch(m.key, { flagged: next });
    const ok = await tutor.flag(m.id, next).catch(() => false);
    if (!ok) patch(m.key, { flagged: !next });
  };

  return { messages, busy, blocked, draft, setDraft, send, retry, restart, flag };
}

type Chat = ReturnType<typeof useChat>;

/** The button that opens the chat, and the chat. Nothing when the tutor is off for this page. */
export function AskButton({ context, title }: { context: TutorContext; title: string }) {
  const { tutor } = useStudy();
  const [open, setOpen] = useState(false);
  const chat = useChat(tutor, context);
  if (!tutor) return null;
  const starter = context.answer ? "Vysvětli mi správnou odpověď" : "Vysvětli mi to jinak";
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-10 items-center gap-2 self-start rounded-full border border-line-strong bg-card px-4 text-[15px] font-medium text-sage-700 hover:border-sage-500"
      >
        <ChatIcon />
        Zeptat se
      </button>
      {open && <TutorSheet title={title} chat={chat} starter={starter} onClose={() => setOpen(false)} />}
    </>
  );
}

const stop = (e: TouchEvent) => e.stopPropagation(); // not a swipe of the card underneath (admin Revize)
const finePointer = () => typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches;

function TutorSheet({ title, chat, starter, onClose }: { title: string; chat: Chat; starter: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const pinned = useRef(true);
  const titleId = useId();
  const { messages, busy, blocked, draft, setDraft, send } = chat;
  /** A new conversation on a computer: ready to type. (On a phone the keyboard waits until she taps.) */
  const focusField = useRef(!messages.length);

  // Opened once per mount; it closes by unmounting.
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    if (focusField.current && finePointer()) field.current?.focus();
  }, []);

  // Follow a reply as it grows, unless she has scrolled up to read.
  useEffect(() => {
    const el = log.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  // The field grows with what she writes (up to its max height).
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [draft]);

  const submit = () => {
    pinned.current = true;
    void send(draft);
  };

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => (e.preventDefault(), onClose())}
      aria-labelledby={titleId}
      onTouchStart={stop}
      onTouchMove={stop}
      onTouchEnd={stop}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-paper p-0 text-ink backdrop:bg-ink/40 md:m-auto md:h-[min(46rem,calc(100dvh-4rem))] md:w-[min(42rem,calc(100%-2rem))] md:rounded-3xl md:border md:border-line"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-3 border-b border-line py-2 pr-2 pl-5">
          <h2 id={titleId} className="min-w-0 flex-1 truncate text-[16px] font-semibold">
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label="Zavřít" className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/[0.04] hover:text-ink">
            <Icon name="close" />
          </button>
        </header>

        <div
          ref={log}
          onScroll={(e) => {
            const el = e.currentTarget;
            pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
          }}
          className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-5"
        >
          {messages.map((m) =>
            m.role === "user" ? (
              <p key={m.key} className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-sage-50 px-4 py-2.5 text-[16px] leading-snug whitespace-pre-wrap">
                {m.text}
              </p>
            ) : (
              <Reply key={m.key} m={m} onRetry={() => chat.retry(m.key)} onFlag={() => void chat.flag(m)} />
            ),
          )}
        </div>

        <div className="flex flex-col gap-3 border-t border-line px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {blocked ? (
            <div className="flex flex-wrap items-center justify-between gap-3 py-1.5" role="status">
              <p className="text-[15px] text-muted">{blocked.message}</p>
              {blocked.restart && (
                <button type="button" onClick={chat.restart} className="rounded-full border border-line-strong bg-card px-4 py-2 text-[15px] font-medium text-sage-700 hover:border-sage-500">
                  Nový rozhovor
                </button>
              )}
            </div>
          ) : (
            <>
              {!messages.length && (
                <button
                  type="button"
                  onClick={() => void send(starter)}
                  className="self-start rounded-full border border-line-strong bg-card px-4 py-2 text-[15px] text-ink hover:border-sage-500"
                >
                  {starter}
                </button>
              )}
              <form
                className="flex items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  submit();
                }}
              >
                <textarea
                  ref={field}
                  rows={1}
                  value={draft}
                  maxLength={TUTOR_LIMITS.message}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && finePointer()) {
                      e.preventDefault();
                      submit();
                    }
                  }}
                  aria-label="Tvoje otázka"
                  placeholder="Tvoje otázka…"
                  className="max-h-40 min-h-12 flex-1 resize-none rounded-[22px] border border-line-strong bg-card px-4 py-3 text-[16px] leading-snug outline-none focus:border-sage-600"
                />
                <button
                  type="submit"
                  aria-label="Odeslat"
                  disabled={busy || !draft.trim()}
                  className="grid size-12 shrink-0 place-items-center rounded-full bg-sage-600 text-white hover:bg-sage-700 disabled:opacity-45"
                >
                  <SendIcon />
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}

function Reply({ m, onRetry, onFlag }: { m: Msg; onRetry: () => void; onFlag: () => void }) {
  if (m.state === "refused") return <p className="text-[15.5px] text-muted">{TUTOR_TEXT.refusal}</p>;
  return (
    <div className="flex flex-col gap-2">
      {m.text ? (
        <div className="flex flex-col gap-3 font-serif text-[16.5px] leading-[1.6] text-ink/90">
          <Formatted text={m.text} />
        </div>
      ) : (
        m.state === "streaming" && <Typing />
      )}
      {m.state === "failed" && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-clay-600" role="alert">
          {TUTOR_TEXT.failed}
          <button type="button" onClick={onRetry} className="font-medium text-sage-700 underline underline-offset-4">
            Zkusit znovu
          </button>
        </p>
      )}
      {m.state === "done" && m.id && (
        <button
          type="button"
          onClick={onFlag}
          aria-pressed={!!m.flagged}
          className={`self-start text-[13.5px] underline-offset-4 hover:underline ${m.flagged ? "text-clay-600" : "text-faint hover:text-ink"}`}
        >
          {m.flagged ? "Nahlášeno" : "Nahlásit"}
        </button>
      )}
    </div>
  );
}

function Typing() {
  return (
    <span className="flex h-6 items-center gap-1.5" role="status" aria-label="Píšu odpověď">
      {[0, 1, 2].map((i) => (
        <span key={i} className="size-1.5 animate-pulse rounded-full bg-sage-500 motion-reduce:animate-none" style={{ animationDelay: `${i * 0.2}s` }} />
      ))}
    </span>
  );
}

function Line({ parts }: { parts: Span[] }) {
  return parts.map((p, i) =>
    p.bold ? (
      <strong key={i} className="font-semibold text-ink">
        {p.text}
      </strong>
    ) : (
      <span key={i}>{p.text}</span>
    ),
  );
}

/** A reply: paragraphs, bold and lists (src/lib/tutor-format.ts). */
export function Formatted({ text }: { text: string }) {
  return parseReply(text).map((b, i) => {
    if (!b.list)
      return (
        <p key={i}>
          {b.lines.map((l, j) => (
            <span key={j}>
              {j > 0 && <br />}
              <Line parts={l} />
            </span>
          ))}
        </p>
      );
    const items = b.items.map((it, j) => (
      <li key={j}>
        <Line parts={it} />
      </li>
    ));
    return b.ordered ? (
      <ol key={i} className="-mt-1 flex list-decimal flex-col gap-1 pl-6">
        {items}
      </ol>
    ) : (
      <ul key={i} className="-mt-1 flex list-disc flex-col gap-1 pl-6">
        {items}
      </ul>
    );
  });
}

function ChatIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.1A8 8 0 1 1 20 12Z" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
    </svg>
  );
}
