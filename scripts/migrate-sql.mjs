import "dotenv/config";
import console from "node:console";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, URL } from "node:url";

import pg from "pg";

const ENSURE_MIGRATIONS_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
  "id"                  VARCHAR(36) PRIMARY KEY NOT NULL,
  "checksum"            VARCHAR(64) NOT NULL,
  "finished_at"         TIMESTAMPTZ,
  "migration_name"      VARCHAR(255) NOT NULL,
  "logs"                TEXT,
  "rolled_back_at"      TIMESTAMPTZ,
  "started_at"          TIMESTAMPTZ NOT NULL DEFAULT now(),
  "applied_steps_count" INTEGER NOT NULL DEFAULT 0
);
`;

export function readMigrationFiles(migrationsDir) {
  if (!existsSync(migrationsDir)) return [];
  const entries = readdirSync(migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  const migrations = [];
  for (const name of entries) {
    const sqlPath = path.join(migrationsDir, name, "migration.sql");
    if (!existsSync(sqlPath)) continue;
    const sql = readFileSync(sqlPath, "utf8");
    const checksum = createHash("sha256").update(sql).digest("hex");
    migrations.push({ name, sql, checksum });
  }
  return migrations;
}

export async function applySqlMigrations({ client, migrationsDir }) {
  const migrations = readMigrationFiles(migrationsDir);
  if (migrations.length === 0) {
    return { applied: [], skipped: [] };
  }

  await client.query(ENSURE_MIGRATIONS_TABLE_SQL);
  const existing = await client.query(
    `SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`,
  );
  const appliedSet = new Set(existing.rows.map((row) => row.migration_name));

  const applied = [];
  const skipped = [];

  for (const migration of migrations) {
    if (appliedSet.has(migration.name)) {
      skipped.push(migration.name);
      continue;
    }

    await client.query("BEGIN");
    try {
      await client.query(migration.sql);
      await client.query(
        `INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, applied_steps_count)
         VALUES ($1, $2, now(), $3, 1)`,
        [randomUUID(), migration.checksum, migration.name],
      );
      await client.query("COMMIT");
      applied.push(migration.name);
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    }
  }

  return { applied, skipped };
}

export function resolveMigrationPoolConfig(env = process.env) {
  const rawUrl = (env.DIRECT_URL || env.DATABASE_URL || "").trim();
  if (!rawUrl) {
    throw new Error("DIRECT_URL or DATABASE_URL is required to run SQL migrations");
  }

  const noVerifySsl = (env.DATABASE_SSL_NO_VERIFY || "").trim().toLowerCase() === "true";
  let connectionString = rawUrl;
  if (noVerifySsl) {
    try {
      const parsed = new URL(rawUrl);
      parsed.searchParams.delete("sslmode");
      connectionString = parsed.toString();
    } catch {
      connectionString = rawUrl;
    }
  }

  return {
    connectionString,
    max: 2,
    connectionTimeoutMillis: 15_000,
    ...(noVerifySsl ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}

async function main() {
  const migrationsDir = path.resolve(process.cwd(), "prisma", "migrations");
  const pool = new pg.Pool(resolveMigrationPoolConfig(process.env));
  const client = await pool.connect();

  try {
    const result = await applySqlMigrations({ client, migrationsDir });
    console.log(
      `[db:migrate] Done. Applied: ${result.applied.length} (${result.applied.join(", ") || "none"}), Skipped: ${result.skipped.length}`,
    );
  } finally {
    client.release();
    await pool.end();
  }
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  main().catch((error) => {
    console.error("[db:migrate] Migration failed:", error);
    process.exit(1);
  });
}
