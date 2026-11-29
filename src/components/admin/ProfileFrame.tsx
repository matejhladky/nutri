"use client";
/** Her page as she sees it on her phone right now; reloadable, or open on its own. */
import { useState } from "react";

export function ProfileFrame({ src, title }: { src: string; title: string }) {
  const [stamp, setStamp] = useState(0);
  const pill = "rounded-full px-3 py-1 text-muted hover:bg-ink/[0.04] hover:text-ink";
  return (
    <div className="flex flex-col gap-3">
      <div className="-ml-3 flex flex-wrap items-center gap-1 text-[14px]">
        <button type="button" onClick={() => setStamp(Date.now())} className={pill}>
          Obnovit
        </button>
        <a href={src} target="_blank" rel="noreferrer" className={pill}>
          Otevřít zvlášť
        </a>
      </div>
      <div className="w-full max-w-[402px] overflow-hidden rounded-[32px] border-[6px] border-ink/85 bg-paper">
        <iframe key={stamp} src={src} title={title} className="block h-[760px] w-full" />
      </div>
    </div>
  );
}
