export interface PgPoolOptions {
  connectionString: string;
  max: number;
  idleTimeoutMillis: number;
  connectionTimeoutMillis: number;
  ssl?: { rejectUnauthorized: boolean };
}

export const DEFAULT_DB_POOL_MAX = 5;
export const MAX_DB_POOL_MAX = 50;
export const DEFAULT_DB_IDLE_TIMEOUT_MS = 30_000;
export const DEFAULT_DB_CONNECTION_TIMEOUT_MS = 10_000;

function stripSslModeParam(connectionString: string): string {
  try {
    const parsed = new URL(connectionString);
    if (!parsed.searchParams.has("sslmode")) {
      return connectionString;
    }
    parsed.searchParams.delete("sslmode");
    return parsed.toString();
  } catch {
    return connectionString;
  }
}

function parsePoolMax(raw: string | undefined): number {
  if (!raw?.trim()) return DEFAULT_DB_POOL_MAX;
  const parsed = Number(raw.trim());
  if (!Number.isInteger(parsed) || parsed < 1) return DEFAULT_DB_POOL_MAX;
  return Math.min(parsed, MAX_DB_POOL_MAX);
}

export function buildPgPoolConfig(
  env: Record<string, string | undefined> = process.env,
): PgPoolOptions {
  const rawUrl = env.DATABASE_URL?.trim() ?? "";
  const noVerifySsl = env.DATABASE_SSL_NO_VERIFY?.trim().toLowerCase() === "true";

  return {
    connectionString: noVerifySsl ? stripSslModeParam(rawUrl) : rawUrl,
    max: parsePoolMax(env.DB_POOL_MAX),
    idleTimeoutMillis: DEFAULT_DB_IDLE_TIMEOUT_MS,
    connectionTimeoutMillis: DEFAULT_DB_CONNECTION_TIMEOUT_MS,
    ...(noVerifySsl ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}
