"use client";
import { useSyncExternalStore } from "react";
import { useStudy } from "@/client/store";
import { learnerKey } from "@/client/learner-storage";
import { toggleSong, usePlayer } from "@/client/song-player";
import type { LearnerId } from "@/lib/learner";
import type { Song } from "@/lib/song";

/**
 * Her song on Dnes (src/lib/song.ts): a round button beside "Začít" in the plan card. A note in a thin ring; the note
 * hums once soon after Dnes opens, until she first plays it. While the song plays, three bars dance and the ring fills
 * with the song (the narwhal dances too); tapped again, it pauses. The player (src/client/song-player.ts) lives on
 * outside Dnes. Each play from the start is recorded for the admin overview ("song-played").
 */

const noSubscribe = () => () => {};
const heardKey = (learner: LearnerId) => learnerKey("nutri.song.v1", learner);
const heard = (learner: LearnerId) => {
  try {
    return localStorage.getItem(heardKey(learner)) !== null;
  } catch {
    return true;
  }
};

const RING = 2 * Math.PI * 19.4;

export function SongButton({ song, learner, className = "" }: { song: Song; learner: LearnerId; className?: string }) {
  const { track } = useStudy();
  const player = usePlayer();
  const mine = player.song?.src === song.src;
  const playing = mine && player.playing;
  const progress = mine ? player.progress : 0;
  const hum = !useSyncExternalStore(noSubscribe, () => heard(learner), () => true);

  const toggle = () =>
    toggleSong(song, () => {
      track("song-played");
      try {
        localStorage.setItem(heardKey(learner), "1");
      } catch {
        /* storage unavailable */
      }
    });

  return (
    <button
      type="button"
      data-song={playing ? "playing" : progress > 0 ? "paused" : "idle"}
      aria-label={playing ? "Pozastavit písničku" : "Pustit písničku"}
      onClick={toggle}
      className={`relative grid shrink-0 place-items-center rounded-full text-cream hover:bg-cream/10 ${className}`}
    >
      <svg aria-hidden viewBox="0 0 40 40" className="absolute inset-0 -rotate-90">
        <circle cx="20" cy="20" r="19.4" fill="none" strokeWidth="1.2" className="stroke-cream/40" />
        {(playing || progress > 0) && (
          <circle
            cx="20"
            cy="20"
            r="19.4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeDasharray={RING}
            strokeDashoffset={RING * (1 - progress)}
            className="transition-[stroke-dashoffset] duration-300 ease-linear"
          />
        )}
      </svg>
      {playing ? (
        <span aria-hidden className="flex h-4 items-center gap-[3px]">
          {[0.82, 0.61, 1.04].map((s, i) => (
            <span
              key={s}
              className="block h-full w-[3px] animate-song-bar rounded-full bg-current"
              style={{ animationDuration: `${s}s`, animationDelay: `${-i * 0.3}s` }}
            />
          ))}
        </span>
      ) : (
        <svg aria-hidden viewBox="0 0 24 24" width="22" height="22" fill="currentColor" className={`origin-bottom ${hum ? "animate-song-hum" : ""}`}>
          <path d="M8.2 6.6 20 4v3.3L8.2 9.9z" />
          <rect x="8.2" y="7" width="1.7" height="10.6" rx=".5" />
          <rect x="18.3" y="4.6" width="1.7" height="10.8" rx=".5" />
          <ellipse cx="6.5" cy="17.7" rx="3.1" ry="2.35" transform="rotate(-20 6.5 17.7)" />
          <ellipse cx="16.6" cy="15.5" rx="3.1" ry="2.35" transform="rotate(-20 16.6 15.5)" />
        </svg>
      )}
    </button>
  );
}
