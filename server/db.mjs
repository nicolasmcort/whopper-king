/**
 * Neon Postgres client (server-side only).
 * Do NOT import this from Vite/React — DATABASE_URL must never ship to the browser.
 * FastAPI on Lightsail will use the same DATABASE_URL from Parameter Store / .env.
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { neon } from "@neondatabase/serverless";

function loadEnvFile(filename) {
  const path = resolve(process.cwd(), filename);
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnvFile(".env");
loadEnvFile(".env.local");

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error(
    "DATABASE_URL missing. Run `neon deploy` (or `neon env pull`) in the project root.",
  );
}

/** Tagged-template SQL helper against Neon (pooled). */
export const sql = neon(databaseUrl);

export async function pingDatabase() {
  const rows = await sql`
    select
      1 as ok,
      current_database() as database,
      current_user as db_user,
      version() as version
  `;
  return rows[0];
}
