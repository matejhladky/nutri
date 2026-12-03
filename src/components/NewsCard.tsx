"use client";
/**
 * A "Novinka" notice on Dnes: casual, visible, dismissed for good (on every device) with one tap. Text in paragraphs
 * (app elements as chips, src/lib/rich.ts); the buttons sit below it. With a link, opening it is the main action
 * and closing the notice the quiet one.
 */
import Link from "next/link";
import { useEffect } from "react";
import { useStudy } from "@/client/store";
import { text, type NewsContext, type NewsItem } from "@/lib/news";
import { plainText } from "@/lib/rich";
import { RichText } from "./RichText";
import { Icon } from "./ui";

export function NewsCard({ item, ctx, onDismiss }: { item: NewsItem; ctx: NewsContext; onDismiss: () => void }) {
  const { track } = useStudy();
  useEffect(() => track("news-shown", item.id), [item.id, track]);
  const title = plainText(text(item.title, ctx));
  const filled = "inline-flex min-h-10 items-center gap-1 rounded-xl bg-clay-600 px-4 text-[14.5px] font-semibold text-white hover:bg-clay-600/90 lg:min-h-11 lg:px-5 lg:text-[15px]";
  return (
    <section aria-label={title} className="mt-5 flex flex-col gap-2 rounded-[18px] border border-clay-600/20 bg-clay-50 py-4 pr-4 pl-[18px] lg:mt-6 lg:gap-2.5 lg:px-[22px] lg:py-[18px]">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2">
          <span aria-hidden className="flex h-[22px] w-[22px] flex-none items-center justify-center rounded-full bg-clay-600 text-[14px] leading-none font-extrabold text-white">
            !
          </span>
          <span className="text-[13.5px] font-bold text-clay-600">Novinka</span>
        </span>
        <button type="button" aria-label="Zavřít" onClick={onDismiss} className="-m-1.5 flex h-8 w-8 items-center justify-center rounded-full text-clay-600 hover:bg-clay-600/10 lg:hidden">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <h2 className="text-[16.5px] leading-snug font-semibold lg:text-[17px]">{title}</h2>
      <RichText text={text(item.body, ctx)} className="max-w-[680px] gap-2" paragraphClassName="text-[14.5px] leading-relaxed text-[#3d2a2e]" />
      <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
        {item.link && (
          <Link href={`${item.link.href}?z=novinka`} className={filled}>
            {item.link.label}
            <Icon name="chevron" size={16} />
          </Link>
        )}
        <button
          type="button"
          onClick={onDismiss}
          className={
            item.link
              ? "min-h-10 rounded-xl border border-clay-600/35 px-4 text-[14.5px] font-semibold text-clay-600 hover:bg-clay-600/[0.07] lg:min-h-11 lg:px-5 lg:text-[15px]"
              : filled
          }
        >
          {item.button}
        </button>
        {item.altButton && (
          <button
            type="button"
            onClick={onDismiss}
            className="min-h-10 rounded-xl border border-clay-600/35 px-4 text-[14.5px] font-semibold text-clay-600 hover:bg-clay-600/[0.07] lg:min-h-11 lg:px-5 lg:text-[15px]"
          >
            {item.altButton}
          </button>
        )}
      </div>
    </section>
  );
}
