/**
 * Export every table to backups/nutri-<timestamp>.json (gitignored) WITHOUT touching the schema — run it before a
 * deployment that migrates. Reads DATABASE_URL (Neon), or the local PGlite directory (PGLITE_DIR / .pglite).
 *   DATABASE_URL='postgres://…' pnpm db:backup
 */
import { backup, connect, formatCounts } from "./db-raw";

const db = await connect();
const { file, counts } = await backup(db.query);
await db.close();
console.log(`${file}: ${formatCounts(counts)}`);
