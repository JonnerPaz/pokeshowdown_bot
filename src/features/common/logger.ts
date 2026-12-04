export type LogLevel = "info" | "warn" | "error";

export type LogMeta = Record<string, unknown>;

function serializeMetaValue(value: unknown): unknown {
  if (value instanceof Error) {
    return { name: value.name, message: value.message };
  }
  if (typeof value === "bigint") {
    return value.toString();
  }
  return value;
}

function sanitizeMeta(meta?: LogMeta): LogMeta | undefined {
  if (!meta) return undefined;
  const sanitized: LogMeta = {};
  for (const [key, value] of Object.entries(meta)) {
    if (value === undefined) continue;
    sanitized[key] = serializeMetaValue(value);
  }
  return Object.keys(sanitized).length > 0 ? sanitized : undefined;
}

function emit(level: LogLevel, event: string, meta?: LogMeta): void {
  const isTest = process.env.VITEST === "true" || process.env.NODE_ENV === "test";
  if (isTest && level === "info") {
    return;
  }

  const cleanMeta = sanitizeMeta(meta);
  const ts = new Date().toISOString();

  if (process.env.NODE_ENV === "production") {
    const line = JSON.stringify({
      ts,
      level,
      event,
      ...(cleanMeta ? { meta: cleanMeta } : {}),
    });
    if (level === "error") console.error(line);
    else if (level === "warn") console.warn(line);
    else console.log(line);
    return;
  }

  const metaSuffix = cleanMeta ? ` ${JSON.stringify(cleanMeta)}` : "";
  const formatted = `[${ts}] ${level.toUpperCase()} ${event}${metaSuffix}`;
  if (level === "error") console.error(formatted);
  else if (level === "warn") console.warn(formatted);
  else console.log(formatted);
}

export function logInfo(event: string, meta?: LogMeta): void {
  emit("info", event, meta);
}

export function logWarn(event: string, meta?: LogMeta): void {
  emit("warn", event, meta);
}

export function logError(event: string, meta?: LogMeta): void {
  emit("error", event, meta);
}
