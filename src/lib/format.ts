import { dayDiff } from "@/engine/time";

/** Czech plural: plural(1,"den","dny","dní") → "1 den", 3 → "3 dny", 5 → "5 dní". */
export function plural(n: number, one: string, few: string, many: string, withNumber = true): string {
  const word = n === 1 ? one : n >= 2 && n <= 4 ? few : many;
  return withNumber ? `${n} ${word}` : word;
}

export function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 5) return "Dobrou noc";
  if (h < 10) return "Dobré ráno";
  if (h < 18) return "Dobrý den";
  return "Dobrý večer";
}

const WEEKDAY_IN = ["v neděli", "v pondělí", "v úterý", "ve středu", "ve čtvrtek", "v pátek", "v sobotu"];

/** "v pátek 4. 12." */
export function czDayWithWeekday(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${WEEKDAY_IN[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d}. ${m}.`;
}

/** "6. 12. 2026" */
export function czDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d}. ${m}. ${y}`;
}

/**
 * The preposition before a number: "ze 186", "ze 7", but "z 8", "z 25" — "ze" when the number is read starting with
 * s, š, z, ž, tř or čt (sto, sedm, šest, tři, čtyři, třicet…).
 */
export function zOrZe(n: number): "z" | "ze" {
  const ze = (lead: number) => [3, 4, 6, 7].includes(lead);
  if (n < 10) return ze(n) ? "ze" : "z";
  if (n < 20) return [13, 14, 16, 17].includes(n) ? "ze" : "z";
  if (n < 100) return ze(Math.floor(n / 10)) ? "ze" : "z";
  if (n < 1000) return n < 200 || ze(Math.floor(n / 100)) ? "ze" : "z";
  return "z";
}

const TZ = "Europe/Prague";
const calendarDay = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: TZ });
/** "dnes 9:14", "včera 22:41", "čt 26. 11. 18:03" (Prague time). */
export function when(iso: string, now: Date): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString("cs-CZ", { hour: "numeric", minute: "2-digit", timeZone: TZ });
  const ago = dayDiff(calendarDay(d), calendarDay(now));
  const day =
    ago === 0 ? "dnes" : ago === 1 ? "včera" : new Intl.DateTimeFormat("cs-CZ", { timeZone: TZ, weekday: "short", day: "numeric", month: "numeric" }).format(d);
  return `${day} ${time}`;
}
