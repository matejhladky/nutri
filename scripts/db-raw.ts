/**
 * Plain connection for the maintenance scripts (db:backup, db:reset): DATABASE_URL (Neon), or the local PGlite
 * directory (PGLITE_DIR / .pglite). Deliberately not src/server/db.ts — that one migrates the schema on connect, and
 * these scripts must work on whatever schema is there.
 */
import { mkdirSync, writeFileSync } from "node:fs";

export type Query = (text: string) => Promise<Record<string, unknown>[]>;

export async function connect(): Promise<{ query: Query; close: () => Promise<void>; target: string }> {
  if (process.env.DATABASE_URL) {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(process.env.DATABASE_URL);
    const host = new URL(process.env.DATABASE_URL).host;
    return { query: async (text) => (await sql.query(text)) as Record<string, unknown>[], close: async () => {}, target: `Neon ${host}` };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR ?? ".pglite";
  const pg = new PGlite(dir);
  return { query: async (text) => (await pg.query<Record<string, unknown>>(text)).rows, close: () => pg.close(), target: `PGlite ${dir}` };
}

export const listTables = async (query: Query) =>
  (await query("SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() ORDER BY 1")).map((r) => String(r.table_name));

/** Every table to backups/nutri-<timestamp>.json (gitignored). Returns the file and the row count per table. */
export async function backup(query: Query): Promise<{ file: string; counts: Record<string, number> }> {
  const dump: Record<string, unknown[]> = {};
  for (const t of await listTables(query)) dump[t] = await query(`SELECT * FROM "${t}"`);
  mkdirSync("backups", { recursive: true });
  const file = `backups/nutri-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  writeFileSync(file, JSON.stringify({ exportedAt: new Date().toISOString(), tables: dump }, null, 1));
  return { file, counts: Object.fromEntries(Object.entries(dump).map(([t, rows]) => [t, rows.length])) };
}

export const formatCounts = (counts: Record<string, number>) =>
  Object.entries(counts)
    .map(([t, n]) => `${t} ${n}`)
    .join(", ");
