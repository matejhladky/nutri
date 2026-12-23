import type { Choreography } from "./dance";

/**
 * The narwhal's dance to "Cesta ti nikdo nezkrátí" (src/lib/song.ts): 77.8 BPM, the first bar at 0.116 s, 4 beats a
 * bar. Beats were measured from the audio, the words timed by a speech-recognition pass over it (22 Dec 2026), so a
 * cue can be half a beat off. Comments name the moment by a few words of the lyrics.
 */
export const CESTA: Choreography = {
  beat: 0.7712,
  first: 0.116,
  parts: [
    { at: 0, style: "float" }, // strings: "Ahoj, Lucko"
    { at: 24, style: "nod" }, // verse 1
    { at: 55, style: "bob" }, // "Narval ti v telefonu…"
    { at: 68, style: "hop" }, // "…ani on to nevzdá"
    { at: 72, style: "chorus" },
    { at: 88, style: "sway" }, // violin
    { at: 100, style: "float" }, // the dip
    { at: 104, style: "nod" }, // verse 2: reading, line by line
    { at: 120, style: "bob" }, // "další appka"
    { at: 124, style: "quiz" }, // "jednu otázku. Pak další."
    { at: 128, style: "bob" }, // the tram: Anděl, Karlák, Národní, Černý Most
    { at: 136, style: "hop" }, // "Co neplatí, co netvoří…"
    { at: 144, style: "wobble" }, // "pomalu mizí"
    { at: 151, style: "triplet" }, // "Glukóza, fruktóza…"
    { at: 166, style: "headbang" }, // double time: "A tak jedeš dál"
    { at: 180, style: "still" }, // "…Vánoce", a sigh
    { at: 188, style: "sway" }, // "Pátýho prosince…"
    { at: 201, style: "nod" }, // "…tě vrátili z vrátnice"
    { at: 210, style: "float" }, // "Tak začnem od nuly"
    { at: 218, style: "sway" }, // "kousek skla"
    { at: 226, style: "nod" }, // "jdeš oklikou"
    { at: 236, style: "chorus" },
    { at: 252, style: "bob" }, // verse 3: "Patnáctýho ledna…"
    { at: 278, style: "quiz" }, // question, answer, question, answer
    { at: 288, style: "sway" }, // "A co teď?"
    { at: 296, style: "chorus" }, // the last chorus and the coda
    { at: 328, style: "float" }, // "Pamatuješ si ten večer…"
    { at: 364, style: "still" },
  ],
  cues: [
    { at: 7, move: "greet", beats: 2 }, // "Ahoj, Lucko"
    { at: 20, move: "tilt", beats: 2 }, // "Kdo ti přeje dobrý ráno…?"
    { at: 23, move: "proud", beats: 2 }, // "… Já."
    { at: 42, move: "tilt", beats: 2 }, // "Ptám se potřetí"
    { at: 45, move: "curl", beats: 2 }, // "schoulíš do deky"
    { at: 47, move: "hearts", beats: 2 }, // "chce to objetí"
    { at: 59, move: "bubble", beats: 1 }, // "bublinka"
    { at: 60, move: "spin", beats: 2 }, // "otočka"
    { at: 70, move: "jump", beats: 2 }, // "nevzdá"
    { at: 80, move: "sleep", beats: 2 }, // "nechá spát"
    { at: 120, move: "tilt", beats: 2 }, // "Prej jsem jenom další appka"
    { at: 132, move: "sleep", beats: 2 }, // "chtělas vystoupit na Národní"
    { at: 134, move: "jump", beats: 2 }, // "vítej na Čerňáku"
    { at: 140, move: "spin", beats: 2 }, // "naruby"
    { at: 142, move: "tilt", beats: 2 }, // "past vidíš až po zvonění"
    { at: 163, move: "dizzy", beats: 3 }, // "v hlavě máš Babylon"
    { at: 175, move: "sparkle", beats: 2 }, // "déčko ze slunce"
    { at: 182, move: "flop", beats: 6 }, // the sigh after "Vánoce"
    { at: 199, move: "wink", beats: 2 }, // "Aspoň komplexní sacharidy"
    { at: 208, move: "proud", beats: 2 }, // "mladá krasavice"
    { at: 224, move: "sparkle", beats: 2 }, // "svítí ve tmě"
    { at: 244, move: "sleep", beats: 2 }, // "nechá spát"
    { at: 271, move: "proud", beats: 2 }, // "mám to v datech"
    { at: 273, move: "puff", beats: 3 }, // "na jeden nádech"
    { at: 276, move: "flop", beats: 2 }, // "nevydržel"
    { at: 294, move: "tilt", beats: 2 }, // "A co teď?"
    { at: 306, move: "sleep", beats: 2 }, // "nechá spát"
    { at: 309, move: "jump", beats: 2 }, // "nezkrátil"
    { at: 312, move: "hearts", beats: 4 }, // "nemusím lhát"
    { at: 326, move: "jump", beats: 2 }, // the coda's last bar
    { at: 349, move: "look", beats: 4 }, // "Víš, co jsem ti tehdy neřek?"
    { at: 354, move: "hearts", beats: 4 }, // "…byl pyšnej"
    { at: 361, move: "greet", beats: 2 }, // "Už tenkrát."
  ],
  path: [
    // drifting while the strings play
    { at: 0, x: 0, dir: 1 },
    { at: 6, x: -0.25 },
    { at: 12, x: 0.25 },
    { at: 18, x: -0.1 },
    { at: 24, x: 0 },
    // verse 1: to and fro, still for the blanket and the hug
    { at: 29, x: 0.55 },
    { at: 33, x: 0.55 },
    { at: 39, x: -0.4 },
    { at: 41, x: -0.4 },
    { at: 44, x: 0 },
    { at: 49, x: 0 },
    { at: 53, x: -0.8 },
    // "plave tam a zpátky", "bublinka, otočka a zase od začátku", "nemá kam doplavat, a stejně plave dál"
    { at: 55, x: -0.8 },
    { at: 57.8, x: 0.8 },
    { at: 59, x: -0.1 },
    { at: 62, x: -0.1 },
    { at: 63, x: -0.8 },
    { at: 65.2, x: 1 },
    { at: 67.4, x: -0.6 },
    { at: 70, x: 0 },
    { at: 72, x: 0 },
    // chorus: wide, asleep in place on "spát"
    { at: 75, x: -0.5 },
    { at: 80, x: 0.5 },
    { at: 82, x: 0.5 },
    { at: 86, x: -0.5 },
    { at: 88, x: 0 },
    // violin, then off to the start of a line
    { at: 92, x: 0.5 },
    { at: 96, x: -0.4 },
    { at: 103, x: -0.75 },
    // verse 2: "dělíš, dělíš, dělíš", reading along the line and back, to its end, "Znova. Hezky zleva."
    { at: 104, x: -0.45 },
    { at: 104.6, x: -0.45 },
    { at: 105.4, x: -0.15 },
    { at: 105.8, x: -0.15 },
    { at: 106.8, x: 0.2 },
    { at: 108, x: 0.2 },
    { at: 111, x: 0.75 },
    { at: 112, x: -0.4 },
    { at: 117, x: 1 },
    { at: 117.6, x: 1 },
    { at: 119, x: -1 },
    { at: 123, x: 0 },
    { at: 126.5, x: 0 },
    // the tram: to the start of the line, stop, stop, asleep past Národní, the end of the line
    { at: 127.8, x: -0.9 },
    { at: 128.9, x: -0.45 },
    { at: 130, x: -0.45 },
    { at: 131, x: 0 },
    { at: 131.6, x: 0 },
    { at: 133.8, x: 0.55 },
    { at: 135, x: 1 },
    // "co…, co…, co… a co…": a step back for each
    { at: 135.6, x: 1 },
    { at: 136.5, x: 0.7 },
    { at: 137.5, x: 0.4 },
    { at: 138.5, x: 0.1 },
    { at: 139.5, x: -0.2 },
    // slowly fading, then the triplets back and forth
    { at: 144, x: -0.2 },
    { at: 148, x: 0.3 },
    { at: 151, x: 0 },
    { at: 153, x: -0.3 },
    { at: 155, x: 0.3 },
    { at: 157, x: -0.3 },
    { at: 159, x: 0.3 },
    { at: 161, x: 0 },
    // double time: driving on, then flat out on its back
    { at: 166, x: 0 },
    { at: 170, x: 0.9 },
    { at: 174, x: -0.9 },
    { at: 178, x: 0.3 },
    { at: 188, x: 0.3 },
    { at: 193, x: -0.3 },
    { at: 198, x: 0.5 },
    // "tě vrátili": sent back, "do lavice"
    { at: 203.5, x: 0.5 },
    { at: 205.5, x: -0.5 },
    { at: 209.8, x: -0.5 },
    // "od nuly": back to the start, then a detour ("oklikou") that gets there anyway
    { at: 212.5, x: -1 },
    { at: 218, x: -1 },
    { at: 224, x: -0.3 },
    { at: 226, x: -0.3 },
    { at: 230, x: 0.9 },
    { at: 233, x: 0.2 },
    { at: 236, x: 0 },
    // chorus
    { at: 240, x: -0.5 },
    { at: 244, x: 0.5 },
    { at: 246, x: 0.5 },
    { at: 250, x: -0.5 },
    { at: 252, x: 0 },
    // verse 3
    { at: 256, x: 0.6 },
    { at: 262, x: -0.6 },
    { at: 266, x: 0 },
    // questions and answers: turning to ask, turning to answer
    { at: 278, x: 0, dir: 1 },
    { at: 279, x: 0, dir: -1 },
    { at: 280, x: 0, dir: 1 },
    { at: 281, x: 0, dir: -1 },
    { at: 282, x: 0, dir: 1 },
    { at: 283, x: 0, dir: -1 },
    { at: 284, x: 0, dir: 1 },
    { at: 285, x: 0, dir: -1 },
    { at: 286, x: 0, dir: 1 },
    { at: 287, x: 0, dir: -1 },
    { at: 288, x: 0 },
    { at: 292, x: -0.4 },
    { at: 296, x: 0 },
    // the last chorus and the coda: all over the box
    { at: 300, x: 0.6 },
    { at: 304, x: -0.6 },
    { at: 306, x: -0.6 },
    { at: 309, x: 0 },
    { at: 316, x: 0 },
    { at: 318, x: -0.85 },
    { at: 322, x: 0.85 },
    { at: 326, x: 0 },
    // the outro: drifting to the middle, and staying there
    { at: 334, x: -0.2 },
    { at: 342, x: 0.2 },
    { at: 348, x: 0 },
  ],
};
