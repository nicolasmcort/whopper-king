import { pingDatabase } from "../server/db.mjs";

const row = await pingDatabase();
if (!row || Number(row.ok) !== 1) {
  console.error("Neon check failed:", row);
  process.exit(1);
}

console.log("Neon Postgres OK");
console.log(`  database: ${row.database}`);
console.log(`  user:     ${row.db_user}`);
console.log(`  version:  ${String(row.version).split(",")[0]}`);
console.log(`  branch:   ${process.env.NEON_BRANCH ?? "(not set)"}`);
