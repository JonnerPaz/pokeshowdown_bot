export interface SqlMigrationFile {
  name: string;
  sql: string;
  checksum: string;
}

export interface SqlQueryClient {
  query(sql: string, params?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
}

export function readMigrationFiles(migrationsDir: string): SqlMigrationFile[];

export function applySqlMigrations(options: {
  client: SqlQueryClient;
  migrationsDir: string;
}): Promise<{ applied: string[]; skipped: string[] }>;
