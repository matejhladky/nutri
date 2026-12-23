/**
 * Her song, if she has one: a small play button on Dnes (src/components/today/SongButton.tsx). Lucka's is the owner's
 * surprise of 22 Dec 2026. The file sits in public/audio/ (tags and cover art stripped) behind the learner gate
 * (src/proxy.ts): only a signed-in learner gets it.
 */
import type { Choreography } from "./dance";
import { CESTA } from "./dance-cesta";
import type { LearnerId } from "./learner";

/** `dance`: how the narwhal dances to it (src/lib/dance.ts). */
export type Song = { src: string; title: string; dance?: Choreography };

const SONGS: Partial<Record<LearnerId, Song>> = {
  l1: {
    src: "/audio/nutri.mp3",
    title: "Cesta ti nikdo nezkrátí",
    dance: CESTA,
  },
};

export const songFor = (learner: LearnerId): Song | null => SONGS[learner] ?? null;
