"use client";
/** Her conversations with the tutor, read-only, newest first; a reply she flagged stands out. */
import Link from "next/link";
import { pointsById } from "@/lib/content";
import { when } from "@/lib/format";
import type { ConversationRow } from "@/server/tutor/store";
import { ClaudeMark, Formatted } from "../study/Tutor";

const PLACE = { intro: "z výkladu", topic: "z Témat", exercise: "po otázce" } as const;
/** A reply that did not end normally (she saw an error, or nothing). */
const ENDED: Record<string, string> = {
  refusal: "odmítnuto (neviděla nic)",
  error: "nedokončeno (chyba)",
  aborted: "nedokončeno (přerušeno)",
  max_tokens: "useknuto (délka)",
};

export function Conversations({ conversations, now }: { conversations: ConversationRow[]; now: Date }) {
  return (
    <section aria-labelledby="rozhovory">
      <h2 id="rozhovory" className="mb-1 flex items-center gap-2 text-[15px] font-semibold text-muted">
        <ClaudeMark size={16} />
        Rozhovory
      </h2>
      {!conversations.length ? (
        <p className="border-b border-line py-3 text-[15px] text-faint">Zatím se na nic neptala.</p>
      ) : (
        <ul>
          {conversations.map((c) => {
            const p = pointsById.get(c.pointId);
            const ex = c.context?.exerciseId ? p?.exercises.find((e) => e.id === c.context?.exerciseId) : undefined;
            // The correction the app asked for after her answer is not her question.
            const asked = c.messages.filter((m) => m.role === "user" && !m.auto).length;
            const corrected = c.messages.some((m) => m.auto);
            const a = c.context?.answer;
            const own = a?.type === "choice" ? a.recall : a?.type === "reveal" || a?.type === "explain" ? a.text : undefined;
            const flagged = c.messages.some((m) => m.flaggedAt);
            const last = c.messages.at(-1)?.createdAt ?? c.createdAt;
            return (
              <li key={c.id} className="border-b border-line">
                <details className="group">
                  <summary className="flex cursor-pointer list-none flex-col gap-0.5 py-3 hover:text-sage-700">
                    <span className="flex items-baseline justify-between gap-4">
                      <span className="text-[16px] leading-snug">{p?.title ?? c.pointId}</span>
                      <span className="shrink-0 text-[13.5px] text-faint tabular-nums">{when(last, now)}</span>
                    </span>
                    <span className="text-[14px] text-muted">
                      {[c.context && PLACE[c.context.place], corrected && "oprava", asked && `${asked}× se zeptala`].filter(Boolean).join(", ")}
                      {flagged && <span className="text-clay-600">, nahlásila odpověď</span>}
                    </span>
                  </summary>
                  <div className="flex flex-col gap-4 pb-5">
                    {ex && (
                      <Link href={`/admin/nahled/${p!.id}/${ex.id}`} className="text-[14px] text-muted hover:text-sage-700">
                        {ex.prompt}
                      </Link>
                    )}
                    {c.messages.map((m) =>
                      m.role === "user" && m.auto ? (
                        own && (
                          <p key={m.id} className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-sage-50 px-4 py-2.5 text-[15.5px] leading-snug whitespace-pre-wrap">
                            {own}
                          </p>
                        )
                      ) : m.role === "user" ? (
                        <p key={m.id} className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-sage-50 px-4 py-2.5 text-[15.5px] leading-snug whitespace-pre-wrap">
                          {m.text}
                        </p>
                      ) : (
                        <div
                          key={m.id}
                          className={`flex flex-col gap-2.5 font-serif text-[15.5px] leading-[1.6] text-ink/90 ${m.flaggedAt ? "border-l-2 border-clay-600 pl-3" : ""}`}
                        >
                          {m.stopReason !== "refusal" && m.text && <Formatted text={m.text} />}
                          {m.stopReason && ENDED[m.stopReason] && <p className="font-sans text-[13.5px] text-faint">{ENDED[m.stopReason]}</p>}
                        </div>
                      ),
                    )}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
