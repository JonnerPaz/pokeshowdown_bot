export interface SqlMigrationFile {
  name: string;
  sql: string;
  checksum: string;
}

export interface SqlQueryClient {
  query(sql: string, params?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
}

export function readMigrationFiles(migrationsDir: string): SqlMigrationFile[];

export interface MigrationPoolConfig {
  connectionString: string;
  max: number;
  connectionTimeoutMillis: number;
  ssl?: { rejectUnauthorized: boolean };
}

export function resolveMigrationPoolConfig(
  env?: Record<string, string | undefined>,
): MigrationPoolConfig;

export function applySqlMigrations(options: {
  client: SqlQueryClient;
  migrationsDir: string;
}): Promise<{ applied: string[]; skipped: string[] }>;
