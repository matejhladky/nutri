/** Paragraphs of a learner-facing text with app elements as chips and bold (markup: src/lib/rich.ts). */
import { richParagraphs } from "@/lib/rich";

export function RichText({ text, className = "", paragraphClassName = "" }: { text: string; className?: string; paragraphClassName?: string }) {
  return (
    <div className={`flex flex-col ${className}`}>
      {richParagraphs(text).map((tokens, i) => (
        <p key={i} className={paragraphClassName}>
          {tokens.map((t, j) =>
            t.kind === "ui" ? (
              <span
                key={j}
                data-chip=""
                className="mx-[0.08em] rounded-[6px] border border-ink/15 bg-white/85 px-[0.38em] py-[0.04em] font-sans text-[0.92em] font-semibold whitespace-nowrap text-ink not-italic [box-decoration-break:clone]"
              >
                {t.value}
              </span>
            ) : t.kind === "bold" ? (
              <strong key={j} className="font-semibold text-ink">
                {t.value}
              </strong>
            ) : (
              <span key={j}>{t.value}</span>
            ),
          )}
        </p>
      ))}
    </div>
  );
}
