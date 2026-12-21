/**
 * Fresh start: back up every table (as db:backup does), then delete all study data — the event log, the cached point
 * states, settings (daily time, closed notices), app activity and tutor conversations — in one transaction. Kept:
 * reports ("Nahlásit chybu" — they are about the content, not her progress), the admin's content review and the schema.
 *   DATABASE_URL='postgres://…' pnpm db:reset          backup + what would be deleted (changes nothing)
 *   DATABASE_URL='postgres://…' pnpm db:reset --yes    backup, then delete
 * Production: only while MAINTENANCE=1 is deployed, so no open tab writes during or after it (docs/deploy.md).
 */
import { backup, connect, formatCounts, listTables } from "./db-raw";

const RESET = ["events", "point_state", "settings", "activity", "tutor_messages", "tutor_conversations"];

const db = await connect();
const yes = process.argv.includes("--yes");
console.log(`Database: ${db.target}`);

const { file, counts } = await backup(db.query);
console.log(`Backup ${file}: ${formatCounts(counts)}`);

const tables = (await listTables(db.query)).filter((t) => RESET.includes(t));
if (!yes) {
  console.log(`Would delete every row of: ${tables.join(", ")} (reports, content review and schema stay). Run again with --yes to do it.`);
} else {
  // One statement = one transaction: all of it or nothing.
  // In RESET's order (messages before the conversations they belong to).
  const ordered = RESET.filter((t) => tables.includes(t));
  await db.query(`DO $$ BEGIN ${ordered.map((t) => `DELETE FROM "${t}";`).join(" ")} END $$`);
  const after: Record<string, number> = {};
  for (const t of await listTables(db.query)) after[t] = Number((await db.query(`SELECT count(*) AS n FROM "${t}"`))[0].n);
  console.log(`Deleted. Now: ${formatCounts(after)}`);
}
await db.close();
