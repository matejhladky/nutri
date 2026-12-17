/**
 * Her own page in the menu until the exam (/jak-na-to) — where she stands (live numbers), what to change, and how the
 * app picks what she studies. A personal notice can link here; closing the notice keeps the page in the menu. Texts
 * may use her live numbers (`NewsContext`, src/lib/news.ts) and the light
 * markup of src/lib/rich.ts ([[Dnes]] = an app element, **bold**, blank line = paragraph).
 */
import { daysUntilExam } from "@/engine/time";
import type { LearnerId } from "./learner";
import { until, type Text } from "./news";

export const GUIDE_HREF = "/jak-na-to";

export type Guide = {
  /** Page heading, and the menu label on a computer. */
  title: string;
  /** Menu label in the phone's bottom bar (short). */
  short: string;
  lead: Text;
  sections: { heading: string; paragraphs: Text[] }[];
  /** Closing section after the days to the exam, set apart by a divider carrying `label` ("Pro zajímavost"). */
  more?: { label: string; heading: string; paragraphs: Text[] };
};

/** The written test's pass rule (content/criteria.yaml): "okruh" = one of the standard's criteria. */
export const EXAM_RULE =
  "Písemka má 75 otázek z celé látky, z každého okruhu aspoň tři. Potřebuješ 80 % celkem a k tomu v každém okruhu aspoň polovinu – u tří otázek tedy dvě. Jeden skvěle zvládnutý okruh ten chybějící nevynahradí.";

/** How the app decides what she studies, in plain words (src/engine: scheduler + planner). */
export const HOW_IT_WORKS: NonNullable<Guide["more"]> = {
  label: "Pro zajímavost",
  heading: "Jak appka vybírá, co se učíš",
  paragraphs: [
    "Pravděpodobně znáš „tradiční“ způsob učení – psaní poznámek, jejich opakované čtení, a když jsi hodně crazy, tak i zvýrazňovač. Problém je, že je to dost pasivní: většina lidí jen čte, opakuje témata v nahodilých odstupech a opakuje „všechno“ – i to, co už umí – místo toho, aby se zaměřila na to, co ještě neumí.",
    "Appka ti proto nepředhazuje náhodné otázky. Stojí na dvou principech, které výzkum učení ověřil jako nejefektivnější: **mozek musí aktivně pracovat**, aby si odpověď vybavil, a **věci se musí opakovat ve správném pořadí a s odstupem**, aby v hlavě zůstaly. Zároveň se snaží, abys věci jen nebiflovala nazpaměť, ale rozuměla jim i intuitivně, uměla je použít a viděla, jak spolu jednotlivá témata souvisí.",
    "V praxi za tebe automaticky dělá tohle:",
    "**Ptá se, místo aby ti věci jen ukazovala.** Co si musíš vybavit sama, si pamatuješ mnohem líp, než co si jen přečteš. Proto jsou skoro všude otázky – a proto je [[Nevím]] v pořádku: hned potom dostaneš vysvětlení a uloží se ti líp, než kdybys ho jen četla.",
    "**Opakuje těsně předtím, než bys zapomněla.** Paměť slábne předvídatelně. Appka u každého poznatku odhaduje, jak dobře ho umíš, a vrátí ho ve chvíli, kdy je šance, že si vzpomeneš, zhruba 90 %. Každé takové vybavení paměť zpevní, takže další opakování přijde zas později – nejdřív za den, pak za pár dní, pak za týden. Co umíš, nechá chvíli být; co spleteš, vrátí se brzo.",
    "**Učí chápat, ne biflovat.** Ke každému poznatku dostaneš krátký výklad, u otázek „Vysvětli“ říkáš věci vlastními slovy, podobné pojmy dostaneš blízko sebe, aby sis je nepletla, a modelové případy tě nechají vědomosti použít jako s opravdovou klientkou.",
    "**Míchá témata.** Střídání je chvíli náročnější než jet kapitolu po kapitole, ale naučí tě rozlišovat podobné věci a vydrží déle. Na zkoušce taky nepřijdou otázky seřazené podle kapitol.",
    (c) =>
      `**Písemka napřed, ale ne jen ona.** Písemný test rozhoduje, jestli půjdeš dál, takže dostává víc času – nejvíc trávení, metabolismus, hormony, minerály a bílkoviny – a jeho otázky chodí hlavně tak, jak budou u zkoušky: jedna správná odpověď ze čtyř. Klíčových poznatků je ${c.keyTotal}; appka je rozkládá tak, aby žádný okruh nezůstal pozadu, a ústní a praktickou část drží v chodu.`,
    (c) =>
      `**Plán na dnešek hlídá čas.** Každý den spočítá, kolik opakování je na řadě a kolik nových věcí se vejde, aby ses ${until(c)} dostala ke všemu klíčovému. ${c.reviewDays.charAt(0).toUpperCase()}${c.reviewDays.slice(1)} před ${c.examAdj} zkouškou už patří hlavně opakování toho, co je nejvíc na hraně; nového přibude nanejvýš něco klíčového, co ještě chybí.`,
    "Výsledek: čas jde tam, kde nejvíc pomůže. Neopakuješ zbytečně, co už umíš, chytíš, co by ti jinak uteklo, a pokryješ všechno, co zkouška chce.",
  ],
};

/**
 * Her own page, if she has one. None at the moment: the December 2026 pages ("Jak na to do soboty", one per learner)
 * are in git history (before 2026-12-16). EXAM_RULE and HOW_IT_WORKS are ready to reuse in the next one.
 */
const GUIDES: Partial<Record<LearnerId, Guide>> = {};

/** Her page, if she has one. */
export const guideFor = (learner: LearnerId): Guide | null => GUIDES[learner] ?? null;

/** Her page as a menu item: until the day before the exam. */
export const guideInMenu = (learner: LearnerId, examDate: string, now: Date, guide = guideFor(learner)): Guide | null =>
  daysUntilExam(now, examDate) > 0 ? guide : null;
