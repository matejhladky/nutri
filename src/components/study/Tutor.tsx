"use client";
/**
 * The tutor on a card. "Zeptat se": a chat about the point on screen. The correction: right after some answers
 * (lib/tutor.ts, wantsCorrection) the app asks the tutor for her, and its reply shows under the answer; "Zeptat se"
 * then goes on with that same conversation. The conversation lives with the card — closing the sheet keeps it (a reply
 * still arriving finishes), moving on to another card ends it.
 */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { useStudy } from "@/client/store";
import { readEvents, type TutorApi } from "@/client/tutor";
import { CORRECTION_REQUEST, TUTOR_LIMITS, TUTOR_TEXT, type TutorContext, type TutorPost, type TutorRefusal } from "@/lib/tutor";
import { parseReply, type Span } from "@/lib/tutor-format";
import { Icon } from "../ui";

type Msg = {
  key: number;
  role: "user" | "assistant";
  text: string;
  /** Her message sent by the app (the correction request): not shown. */
  auto?: boolean;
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

  /** Her message (`auto`: the correction, asked for her by the app). */
  const send = useCallback(
    async (raw: string, auto = false) => {
      const text = auto ? CORRECTION_REQUEST : raw.trim().slice(0, TUTOR_LIMITS.message);
      if (!tutor || !text || busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      if (!auto) setDraft("");
      const q: Msg = { key: ++seq, role: "user", text, auto };
      const a: Msg = { key: ++seq, role: "assistant", text: "", state: "streaming" };
      setMessages((ms) => [...ms, q, a]);
      const ctrl = new AbortController();
      inflight.current = ctrl;
      let state: Msg["state"] = "failed";
      try {
        const to = conversation.current ? { conversationId: conversation.current } : { context };
        const body = (auto ? { ...to, correction: true } : { ...to, message: text }) as TutorPost;
        const res = await tutor.send(body, ctrl.signal);
        if (!res.ok) {
          const r = (await res.json().catch(() => null)) as TutorRefusal | null;
          if (r?.reason) {
            // Not asked at all. Hers: take the message back into the field and say why. A correction: none today.
            setMessages((ms) => ms.filter((m) => m.key !== q.key && m.key !== a.key));
            state = undefined;
            if (auto) return;
            setDraft(text);
            setBlocked({ message: r.error, restart: r.reason === "conversation-full" || r.reason === "gone" });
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
    void send(q.text, q.auto);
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

type Conversation = ReturnType<typeof useChat>;
export type Chat = Conversation & {
  /** A correction of her answer is on its way or here (not when there is none today, or it was refused). */
  correcting: boolean;
};

/**
 * The conversation about a card. `correct`: ask for the correction of her answer right away (once; a moment later,
 * so a remount in development doesn't ask twice).
 */
export function useTutorChat(context: TutorContext, correct = false): Chat {
  const { tutor } = useStudy();
  const chat = useChat(tutor, context);
  const asked = useRef(false);
  const [sent, setSent] = useState(false);
  const { send } = chat;
  useEffect(() => {
    if (!correct || !tutor || asked.current) return;
    const t = setTimeout(() => {
      asked.current = true;
      setSent(true);
      void send("", true);
    }, 0);
    return () => clearTimeout(t);
  }, [correct, tutor, send]);
  const i = chat.messages.findIndex((m) => m.auto);
  // Before it is sent, and while it stands (an exchange the server turned down is removed; a refusal shows nothing).
  const correcting = correct && !!tutor && (!sent || (i >= 0 && chat.messages[i + 1]?.state !== "refused"));
  return { ...chat, correcting };
}

/**
 * The correction under her answer, as it arrives, with "Zeptat se" (`ask`) to go on from it. Shown while
 * `chat.correcting`; otherwise the card shows `ask` in its usual place.
 */
export function Correction({ chat, ask }: { chat: Chat; ask: ReactNode }) {
  const i = chat.messages.findIndex((m) => m.auto);
  const m = i >= 0 ? chat.messages[i + 1] : undefined;
  return (
    <section aria-label="Oprava" className="flex gap-3 rounded-2xl bg-sage-50 px-4 py-3.5 md:px-5">
      <span className="mt-[3px] shrink-0">
        <ClaudeMark />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {m?.role === "assistant" ? <Reply m={m} onRetry={() => chat.retry(m.key)} onFlag={() => void chat.flag(m)} footer={ask} /> : <Typing />}
        {m?.role !== "assistant" && ask}
      </div>
    </section>
  );
}

/** The button that opens the chat, and the chat (`chat`: the card's own, with its correction). Nothing when off. */
export function AskButton({ context, title, chat: given }: { context: TutorContext; title: string; chat?: Conversation }) {
  const { tutor } = useStudy();
  const [open, setOpen] = useState(false);
  const own = useChat(tutor, context);
  const chat = given ?? own;
  if (!tutor) return null;
  const starter = context.answer ? "Vysvětli mi správnou odpověď" : "Vysvětli mi to jinak";
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-10 items-center gap-2 self-start rounded-full border border-line-strong bg-card px-4 text-[15px] font-medium text-sage-700 hover:border-sage-500"
      >
        <ClaudeMark />
        Zeptat se
      </button>
      {open && <TutorSheet title={title} chat={chat} starter={starter} onClose={() => setOpen(false)} />}
    </>
  );
}

const stop = (e: TouchEvent) => e.stopPropagation(); // not a swipe of the card underneath (admin Revize)
const finePointer = () => typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches;

function TutorSheet({ title, chat, starter, onClose }: { title: string; chat: Conversation; starter: string; onClose: () => void }) {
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
          <ClaudeMark />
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
            m.auto ? null : m.role === "user" ? (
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

/** A reply; `footer` goes beside "Nahlásit" (the correction's "Zeptat se"). */
function Reply({ m, onRetry, onFlag, footer }: { m: Msg; onRetry: () => void; onFlag: () => void; footer?: ReactNode }) {
  if (m.state === "refused") return <p className="text-[15.5px] text-muted">{TUTOR_TEXT.refusal}</p>;
  const flag = m.state === "done" && m.id && (
    <button
      type="button"
      onClick={onFlag}
      aria-pressed={!!m.flagged}
      className={`text-[13.5px] underline-offset-4 hover:underline ${m.flagged ? "text-clay-600" : "text-faint hover:text-ink"}`}
    >
      {m.flagged ? "Nahlášeno" : "Nahlásit"}
    </button>
  );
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
      {footer ? (
        <div className="mt-1 flex items-center justify-between gap-3">
          {footer}
          {flag}
        </div>
      ) : (
        flag && <div>{flag}</div>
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

/** Claude's mark (Simple Icons), in Claude's colour: wherever the tutor answers or can be asked. */
export function ClaudeMark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="#d97757" aria-hidden className="shrink-0">
      <path d="m4.714 15.956 4.718-2.648.079-.23-.08-.128h-.23l-.79-.048-2.695-.073-2.337-.097-2.265-.122-.57-.121-.535-.704.055-.353.48-.321.685.06 1.518.104 2.277.157 1.651.098 2.447.255h.389l.054-.158-.133-.097-.103-.098-2.356-1.596-2.55-1.688-1.336-.972-.722-.491L2 6.223l-.158-1.008.656-.722.88.06.224.061.893.686 1.906 1.476 2.49 1.833.364.304.146-.104.018-.072-.164-.274-1.354-2.446-1.445-2.49-.644-1.032-.17-.619a3 3 0 0 1-.103-.729L6.287.133 6.7 0l.995.134.42.364.619 1.415L9.735 4.14l1.555 3.03.455.898.243.832.09.255h.159V9.01l.127-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.583.28.48.685-.067.444-.286 1.851-.558 2.903-.365 1.942h.213l.243-.242.983-1.306 1.652-2.064.728-.82.85-.904.547-.431h1.032l.759 1.129-.34 1.166-1.063 1.347-.88 1.142-1.263 1.7-.79 1.36.074.11.188-.02 2.853-.606 1.542-.28 1.84-.315.832.388.09.395-.327.807-1.967.486-2.307.462-3.436.813-.043.03.049.061 1.548.146.662.036h1.62l3.018.225.79.522.473.638-.08.485-1.213.62-1.64-.389-3.825-.91-1.31-.329h-.183v.11l1.093 1.068 2.003 1.81 2.508 2.33.127.578-.321.455-.34-.049-2.204-1.657-.85-.747-1.925-1.62h-.127v.17l.443.649 2.343 3.521.122 1.08-.17.353-.607.213-.668-.122-1.372-1.924-1.415-2.168-1.141-1.943-.14.08-.674 7.254-.316.37-.728.28-.607-.461-.322-.747.322-1.476.388-1.924.316-1.53.285-1.9.17-.632-.012-.042-.14.018-1.432 1.967-2.18 2.945-1.724 1.845-.413.164-.716-.37.066-.662.401-.589 2.386-3.036 1.439-1.882.929-1.086-.006-.158h-.055L4.138 18.56l-1.13.146-.485-.456.06-.746.231-.243 1.907-1.312Z" />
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
