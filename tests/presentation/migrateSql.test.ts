import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  applySqlMigrations,
  readMigrationFiles,
  resolveMigrationPoolConfig,
} from "../../scripts/migrate-sql.mjs";
import { buildPgPoolConfig } from "../../src/data/postgres/poolConfig.js";

describe("zero-devDeps SQL migration runner", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      rmSync(tempDirs.pop()!, { recursive: true, force: true });
    }
  });

  function makeTempMigrationsDir(): string {
    const dir = mkdtempSync(path.join(os.tmpdir(), "pokebot-mig-"));
    tempDirs.push(dir);
    mkdirSync(path.join(dir, "20260101_init"));
    writeFileSync(path.join(dir, "20260101_init", "migration.sql"), 'CREATE TABLE "A" (id INT);');
    mkdirSync(path.join(dir, "20260201_second"));
    writeFileSync(path.join(dir, "20260201_second", "migration.sql"), 'CREATE TABLE "B" (id INT);');
    return dir;
  }

  it("reads migration.sql files in chronological order with sha256 checksums", () => {
    const dir = makeTempMigrationsDir();
    const files = readMigrationFiles(dir);
    expect(files.map((f) => f.name)).toEqual(["20260101_init", "20260201_second"]);
    expect(files[0]?.checksum).toMatch(/^[a-f0-9]{64}$/);
  });

  it("skips already-applied migrations and applies pending ones in a transaction", async () => {
    const dir = makeTempMigrationsDir();
    const queries: string[] = [];

    const fakeClient = {
      query: vi.fn(async (sql: string) => {
        queries.push(sql);
        if (sql.includes("SELECT migration_name")) {
          return { rows: [{ migration_name: "20260101_init" }] };
        }
        return { rows: [] };
      }),
    };

    const result = await applySqlMigrations({ client: fakeClient, migrationsDir: dir });
    expect(result.skipped).toEqual(["20260101_init"]);
    expect(result.applied).toEqual(["20260201_second"]);
    expect(queries).toContain("BEGIN");
    expect(queries).toContain('CREATE TABLE "B" (id INT);');
    expect(queries).toContain("COMMIT");
    expect(queries).not.toContain('CREATE TABLE "A" (id INT);');
  });

  it("rolls back on SQL error and rethrows", async () => {
    const dir = makeTempMigrationsDir();
    const queries: string[] = [];

    const fakeClient = {
      query: vi.fn(async (sql: string) => {
        queries.push(sql);
        if (sql.includes("SELECT migration_name")) {
          return { rows: [] };
        }
        if (sql.includes('CREATE TABLE "A"')) {
          throw new Error("syntax error");
        }
        return { rows: [] };
      }),
    };

    await expect(applySqlMigrations({ client: fakeClient, migrationsDir: dir })).rejects.toThrow(
      "syntax error",
    );
    expect(queries).toContain("ROLLBACK");
  });

  it("resolves DIRECT_URL over DATABASE_URL and configures SSL/pool options for Supabase", () => {
    const runtimeConfig = buildPgPoolConfig({
      DATABASE_URL:
        "postgresql://postgres.ref:pass@aws-0-us-east-1.pooler.supabase.com:5432/postgres?sslmode=require",
      DB_POOL_MAX: "8",
      DATABASE_SSL_NO_VERIFY: "true",
    });

    expect(runtimeConfig.max).toBe(8);
    expect(runtimeConfig.connectionString).toBe(
      "postgresql://postgres.ref:pass@aws-0-us-east-1.pooler.supabase.com:5432/postgres",
    );
    expect(runtimeConfig.ssl).toEqual({ rejectUnauthorized: false });

    const migrationConfig = resolveMigrationPoolConfig({
      DATABASE_URL: "postgresql://pooler:6543/postgres",
      DIRECT_URL: "postgresql://direct:5432/postgres?sslmode=require",
      DATABASE_SSL_NO_VERIFY: "true",
    });
    expect(migrationConfig.connectionString).toBe("postgresql://direct:5432/postgres");
    expect(migrationConfig.ssl).toEqual({ rejectUnauthorized: false });
    expect(migrationConfig.max).toBe(2);

    const defaultRuntime = buildPgPoolConfig({
      DATABASE_URL: "postgresql://localhost:5432/db",
      DB_POOL_MAX: "invalid",
    });
    expect(defaultRuntime.max).toBe(5);
    expect(defaultRuntime.ssl).toBeUndefined();
  });
});
