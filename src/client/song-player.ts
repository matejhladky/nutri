/**
 * Her song's player (src/lib/song.ts): one per app load, outside React, so the song plays on while she studies. The
 * play button (SongButton) starts and pauses it; the narwhal (Narwhal) dances to it, reading the song's time.
 */
import { useSyncExternalStore } from "react";
import type { Song } from "@/lib/song";

export type PlayerState = {
  song: Song | null;
  playing: boolean;
  /** 0–1 of the song. */
  progress: number;
  /** How many times a song has played to its end (the narwhal bows). */
  ends: number;
};

const IDLE: PlayerState = { song: null, playing: false, progress: 0, ends: 0 };
let audio: HTMLAudioElement | null = null;
let state = IDLE;
const listeners = new Set<() => void>();
const set = (next: Partial<PlayerState>) => {
  state = { ...state, ...next };
  for (const l of listeners) l();
};

export const subscribePlayer = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const playerState = () => state;
export const usePlayer = () => useSyncExternalStore(subscribePlayer, playerState, () => IDLE);

/** Where the song is, in s. */
export const songTime = () => audio?.currentTime ?? 0;

function audioFor(song: Song): HTMLAudioElement {
  if (audio && state.song?.src === song.src) return audio;
  audio?.pause();
  const a = new Audio(song.src);
  a.preload = "none";
  a.addEventListener("play", () => set({ playing: true }));
  // at the end a pause comes just before `ended`: that one is the end, not a pause
  a.addEventListener("pause", () => {
    if (!a.ended) set({ playing: false });
  });
  a.addEventListener("timeupdate", () => set({ progress: a.duration ? a.currentTime / a.duration : 0 }));
  a.addEventListener("ended", () => {
    a.currentTime = 0;
    set({ playing: false, progress: 0, ends: state.ends + 1 });
  });
  audio = a;
  set({ song, playing: false, progress: 0 });
  return a;
}

/** The phone's lock screen and media controls show the song's title. */
function announce(song: Song) {
  if (!("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: song.title,
    artist: "Nutri",
    artwork: [{ src: "/apple-icon", sizes: "180x180", type: "image/png" }],
  });
}

/** Plays or pauses the song; `fromStart` runs when it starts from the beginning. */
export function toggleSong(song: Song, fromStart: () => void) {
  const a = audioFor(song);
  if (!a.paused) return a.pause();
  if (a.currentTime < 1) fromStart();
  announce(song);
  a.play().catch(() => set({ playing: false }));
}
