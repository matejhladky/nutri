import { describe, expect, it } from "vitest";
import { content } from "./content";
import { recallFirst } from "./recall";

const single = (prompt: string) => recallFirst({ prompt, multiple: false });

describe("recall first", () => {
  it("asks from memory what can be answered without the options", () => {
    for (const p of ["Kde se tvoří gastrin?", "Šeroslepost je typickým projevem nedostatku…", "Nedostatek kterého prvku se může projevit kazivostí zubů?", "Kolik vápníku v těle je uloženo v kostech a zubech?", "Který tuk se nehodí k tepelné úpravě kvůli nejnižšímu kouřovému bodu?"])
      expect(single(p), p).toBe(true);
  });

  it("shows the options at once where the question needs them", () => {
    for (const p of ["Který výrok o vitaminu A neplatí?", "Co z toho nepatří mezi fytochemikálie?", "Co žaludek netvoří?", "Co není funkcí jater?", "Které tvrzení o anabolismu je správné?", "Která reakce na ostýchavou klientku je nevhodná?", "Který z těchto vitaminů si lidské tělo neumí vytvořit?", "Sušenky nesou tvrzení „se sníženým obsahem tuku“. Co platí?"])
      expect(single(p), p).toBe(false);
    expect(recallFirst({ prompt: "Kde se tvoří gastrin?", multiple: true })).toBe(false);
  });

  it("covers most of the four-option questions", () => {
    const choice = content.points.flatMap((p) => p.exercises.filter((e) => e.type === "choice"));
    const share = choice.filter(recallFirst).length / choice.length;
    expect(share).toBeGreaterThan(0.6);
    expect(share).toBeLessThan(0.9);
  });
});
