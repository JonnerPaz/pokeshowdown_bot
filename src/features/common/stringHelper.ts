/**
 * Escapes special Markdown characters in raw text for Telegram legacy Markdown format.
 * Reserved characters: _, *, `, [, \
 */
export function escapeMarkdown(text: string): string {
  return text.replace(/([_*`\\[])/g, "\\$1");
}

/**
 * Normalizes a Telegram username/alias by trimming whitespace, stripping any
 * leading `@`, and lowercasing. Returns `null` when empty or unset.
 */
export function normalizeTelegramUsername(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^@+/, "").toLowerCase();
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Fail-closed authorization check matching a caller's Telegram username
 * against the configured developer username.
 */
export function isAllowedDeveloperUsername(
  callerUsername: string | null | undefined,
  allowedUsername: string | null | undefined,
): boolean {
  const normalizedAllowed = normalizeTelegramUsername(allowedUsername);
  if (!normalizedAllowed) return false;
  const normalizedCaller = normalizeTelegramUsername(callerUsername);
  return normalizedCaller !== null && normalizedCaller === normalizedAllowed;
}
