export interface DonationConfig {
  starsEnabled: boolean;
  paypalUrl?: string | undefined;
  binanceUrl?: string | undefined;
  binancePayId?: string | undefined;
  kofiUrl?: string | undefined;
}

export const STAR_PRESET_AMOUNTS = [25, 50, 150, 500, 1000] as const;
export const MIN_STAR_AMOUNT = 1;
export const MAX_STAR_AMOUNT = 10_000;
export const DONATE_PAYLOAD_PREFIX = "donate:stars:";

function resolveHttpsUrl(raw: string | undefined, envKey: string): string | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  if (!value.startsWith("https://")) {
    console.warn(`${envKey} must start with https://; ignoring invalid donation URL`);
    return undefined;
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return undefined;
    return value.replace(/\/+$/, "");
  } catch {
    console.warn(`${envKey} is not a valid URL; ignoring invalid donation URL`);
    return undefined;
  }
}

function resolveBinancePayId(raw: string | undefined): string | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  if (!/^[a-zA-Z0-9_-]{4,64}$/.test(value)) {
    console.warn("DONATE_BINANCE_PAY_ID has invalid format; ignoring");
    return undefined;
  }
  return value;
}

export function resolveDonationConfig(
  env: Record<string, string | undefined> = process.env,
): DonationConfig {
  const rawStars = env.DONATE_STARS_ENABLED?.trim().toLowerCase();
  const starsEnabled = rawStars === undefined || rawStars === "" ? true : rawStars !== "false";

  return {
    starsEnabled,
    paypalUrl: resolveHttpsUrl(env.DONATE_PAYPAL_URL, "DONATE_PAYPAL_URL"),
    binanceUrl: resolveHttpsUrl(env.DONATE_BINANCE_URL, "DONATE_BINANCE_URL"),
    binancePayId: resolveBinancePayId(env.DONATE_BINANCE_PAY_ID),
    kofiUrl: resolveHttpsUrl(env.DONATE_KOFI_URL, "DONATE_KOFI_URL"),
  };
}

export function hasAnyDonationMethod(config: DonationConfig): boolean {
  return Boolean(
    config.starsEnabled ||
    config.paypalUrl ||
    config.binanceUrl ||
    config.binancePayId ||
    config.kofiUrl,
  );
}

export function parseStarAmount(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < MIN_STAR_AMOUNT || parsed > MAX_STAR_AMOUNT) {
    return null;
  }
  return parsed;
}

export function buildStarsPayload(amount: number, userId?: number): string {
  const userPart = userId ? String(userId) : "anon";
  return `${DONATE_PAYLOAD_PREFIX}${amount}:${userPart}`;
}

export function isValidStarsPayload(payload: string, expectedAmount: number): boolean {
  if (!payload.startsWith(DONATE_PAYLOAD_PREFIX)) return false;
  const rest = payload.slice(DONATE_PAYLOAD_PREFIX.length);
  const [amountStr] = rest.split(":");
  if (!amountStr) return false;
  const amount = parseStarAmount(amountStr);
  return amount !== null && amount === expectedAmount;
}
