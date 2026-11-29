"use client";
/**
 * "Kočka dne": greets Mari at the top of the admin overview — the greeting, and a cat below it. A different cat on
 * every page open (the server picks it, avoiding the one she saw last: remembered here in a cookie). The whole image,
 * never cropped: most are memes with captions.
 */
import Image from "next/image";
import { useEffect } from "react";
import { CAT_COOKIE, type Cat } from "@/lib/cats";

export function CatGreeter({ cat }: { cat: Cat }) {
  useEffect(() => {
    document.cookie = `${CAT_COOKIE}=${cat.id}; path=/admin; max-age=${60 * 60 * 24 * 30}; samesite=lax`;
  }, [cat.id]);
  return (
    <section aria-labelledby="ahoj-mari" data-cat={cat.id} className="mb-12 flex flex-col gap-5 lg:mb-14">
      <div className="flex flex-col gap-1">
        <h2 id="ahoj-mari" className="font-serif text-[34px] leading-tight font-medium lg:text-[40px]">
          Ahoj Mari 👋
        </h2>
        <p className="text-[16px] text-muted">Tady je tvoje kočka dne 🐾</p>
      </div>
      <Image
        src={cat.src}
        alt={cat.title ?? "Kočka dne"}
        width={cat.width}
        height={cat.height}
        unoptimized
        loading="eager"
        className="h-auto max-h-[460px] w-auto max-w-full self-start rounded-[18px] border border-line"
      />
    </section>
  );
}
