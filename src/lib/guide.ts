/**
 * "Jak na to do pátku": each learner's own page in the menu until the exam (/jak-na-to) — where she stands (live
 * numbers), what to change, and how the app picks what she studies. Her personal notice links here; closing the
 * notice keeps the page in the menu. Texts may use her live numbers (`NewsContext`, src/lib/news.ts) and the light
 * markup of src/lib/rich.ts ([[Dnes]] = an app element, **bold**, blank line = paragraph).
 */
import { daysUntilExam } from "@/engine/time";
import { REVIEW_DAYS } from "@/engine/planner";
import type { LearnerId } from "./learner";
import { answers, keyPoints, until, Until, type Text } from "./news";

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

/** "Poslední dva dny" — the review days in words. */
const LAST_DAYS: Record<number, string> = { 1: "Poslední den", 2: "Poslední dva dny", 3: "Poslední tři dny", 4: "Poslední čtyři dny" };

const EXAM_RULE =
  "Písemka má 75 otázek z celé látky. Potřebuješ 80 % celkem a k tomu aspoň polovinu v každé oblasti – jedna skvěle zvládnutá oblast tu chybějící nevynahradí.";

/** How the app decides what she studies — the same for both, in plain words (src/engine: scheduler + planner). */
const HOW_IT_WORKS: NonNullable<Guide["more"]> = {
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
      `**Bere klíčové napřed, ze všech oblastí.** Klíčových poznatků je ${c.keyTotal}. Appka je rozkládá tak, aby žádná oblast nezůstala pozadu, a přednost mají věci, na kterých závisí bezpečnost klienta, a modelové případy. Doplňující přijdou na řadu, až je klíčové hotové.`,
    (c) =>
      `**Plán na dnešek hlídá čas.** Každý den spočítá, kolik opakování je na řadě a kolik nových věcí se vejde, aby ses ${until(c)} dostala ke všemu klíčovému. ${LAST_DAYS[REVIEW_DAYS] ?? `Posledních ${REVIEW_DAYS} dní`} před zkouškou přidá nanejvýš klíčové věci, které ještě chybí – hlavně opakuješ to, co je nejvíc na hraně.`,
    "Výsledek: čas jde tam, kde nejvíc pomůže. Neopakuješ zbytečně, co už umíš, chytíš, co by ti jinak uteklo, a pokryješ všechno, co zkouška chce.",
  ],
};

const GUIDES: Partial<Record<LearnerId, Guide>> = {
  l1: {
    title: "Jak na to do pátku",
    short: "Jak na to",
    lead: (c) =>
      `Pracuješ správně a efektivně – appka ti předhazuje poznatky ze všech oblastí tak, jak má. Super práce. Jen je toho zatím málo: za posledních 7 dní ${answers(c.week)}, a některé dny jen pár.`,
    sections: [
      {
        heading: "Proč je to důležité",
        paragraphs: [EXAM_RULE, "[[Plán na dnešek]] je spočítaný tak, aby ses ke klíčovým poznatkům dostala včas. Jenže jen když ho dojedeš celý."],
      },
      {
        heading: "Co s tím",
        paragraphs: [
          (c) =>
            c.keyLeft
              ? `${Until(c)} ti chybí **${keyPoints(c.keyLeft)}**. Nové poznatky appka přidává ${until(c)}, potom už hlavně opakuješ.`
              : "Klíčové poznatky máš všechny – teď je hlavně udržet.",
          "Dojeď každý den celý plán. Když zbude chvilka, [[Pokračovat dál]] ti přidá další klíčové poznatky.",
          (c) => `Lehčí dny teď stojí nejvíc: co nestihneš ${until(c)}, to se před zkouškou už pořádně neusadí.`,
        ],
      },
      {
        heading: "Co se změnilo",
        paragraphs: ["[[Procvičit toto téma]] teď bere nejdřív klíčové poznatky. Kdybys chtěla projet třeba Lidské tělo, dostaneš nejdřív to důležité."],
      },
    ],
    more: HOW_IT_WORKS,
  },
  l2: {
    title: "Jak na to do pátku",
    short: "Jak na to",
    lead: "Odpovědí máš spoustu a pamatuješ si je dobře. Jen ses zatím držela hlavně v tématech, která máš celá i s doplňkovými věcmi – a jinde ti klíčové věci chybí.",
    sections: [
      {
        heading: "Proč je to důležité",
        paragraphs: [EXAM_RULE, "Proto appka bere nové poznatky ze všech oblastí a klíčové napřed. Doplňující přijdou na řadu, až budou klíčové hotové."],
      },
      {
        heading: "Co s tím",
        paragraphs: [
          "Nové věci ber přes [[Dnes]] → [[Začít]]. Až máš plán hotový, [[Pokračovat dál]] ti přidá další klíčové poznatky.",
          "[[Témata]] nech na opakování toho, co už znáš.",
          (c) => (c.keyLeft ? `S tvým tempem to ${until(c)} v pohodě stihneš.` : "Klíčové poznatky máš všechny – teď je hlavně udržet."),
        ],
      },
      {
        heading: "Co se změnilo",
        paragraphs: ["[[Procvičit toto téma]] teď bere nejdřív klíčové poznatky. Doplňující z tématu přijdou na řadu, až uvidíš klíčové ze všech témat."],
      },
    ],
    more: HOW_IT_WORKS,
  },
};

/** Her page, if she has one. */
export const guideFor = (learner: LearnerId): Guide | null => GUIDES[learner] ?? null;

/** Her page as a menu item: until the day before the exam. */
export const guideInMenu = (learner: LearnerId, examDate: string, now: Date): Guide | null =>
  daysUntilExam(now, examDate) > 0 ? guideFor(learner) : null;
