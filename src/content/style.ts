/**
 * Questions are plain sentences — her request after the first attempt (2026-12): the test highlights nothing, so a
 * question that shouts its trap ("Která látka NENÍ…", "NEtvoří") trains her to rely on a signal the exam won't give.
 * No word in capitals for emphasis and no markup in what she reads before answering (prompt, options, hint).
 * Abbreviations are fine, but only the ones listed here, so an emphasis can't pass for one: a question that needs a
 * new abbreviation adds it to the list. Codes with digits (CO₂, HbA1c) and {placeholders} are not words here.
 */
export const ABBREVIATIONS: ReadonlySet<string> = new Set(
  (
    "AA AAS AB ABSI ACE ACR ACSM ACTH ADA ADH ADP AGE AI AIS AK ALA ALT AND AST ATBC ATP BCAA BCM BDA BF " +
    "BIA BIO BJSM BMI BMR BV CARET CAV CCK CDC CFU CICO CLA CNS CO COOH CRP CT CZ DACH DAO DC DDD DE " +
    "DEKA DEXA DFE DGE DHA DHEA DIAAS DLW DM DMT DNA DOAC DSM DXA EAA EAACI EAS EASO EAT ECT ECW ED EFSA " +
    "EGCG EHRA EMA EPA ES ESC ESH ESPEN ESPGHAN EU FAO FDA FFM FM FODMAP FOS FSH GDPR GG GGT GI GIT GLA " +
    "GLUT GM GMO GN GOS HACCP HCl HDL HTP IBD IBS ICD ICT ICW IF II IIFYM III InBody INR INS IOC ISO " +
    "ISSN IU IV IX JPGN KDIGO KHS KTJ KVO LA LCHF LDL LH McArdle MCPD MET MK MKN MPO MPS MSM MUFA MZ MZe " +
    "NaCl NAD NADH NADP NEAT NED NH NHS NICE NIDDK NIH NIOSH NOVA NT ODS OH OSPDL PAL PAU PCB PDCAAS PKU " +
    "PPP PRI PROT PubMed PUFA RASFF RAW RDA RE RED REDs RHP RNA SARMs SCF ScienceDirect SFA SpV " +
    "StatPearls STH SU SVL SVS SZPI SZÚ SÚKL TAG TBW TDEE TEF TSH UHT UL UNU US USA UV UZPP VDD VFA VI " +
    "VII VLDL WHO WHR WHtR WikiSkripta WPC WPI WTO XL XX XY ČCN ČDS ČOI ČPS ČR ČSB"
  ).split(" "),
);

const MARKUP = /\*\*|__|<\/?(?:b|i|u|em|strong|mark|span)\b[^>]*>/g;

/** What reads as emphasis in a question text: capitalised words that are not listed abbreviations, and markup. */
export function emphasisIn(text: string): string[] {
  const words = text.replace(/\{\w+\}/g, " ").match(/[\p{L}\p{N}]+/gu) ?? [];
  const shouted = words.filter((w) => !/\p{N}/u.test(w) && (w.match(/\p{Lu}/gu)?.length ?? 0) >= 2 && !ABBREVIATIONS.has(w));
  return [...shouted, ...(text.match(MARKUP) ?? [])];
}
