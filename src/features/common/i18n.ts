import { getAllCommands } from "../../presentation/controllers/commands.js";
import type { AppContext } from "../../presentation/data/types.js";
import { EN_ADMIN_MESSAGES, ES_ADMIN_MESSAGES } from "./i18n/admin.js";
import { EN_BATTLE_MESSAGES, ES_BATTLE_MESSAGES } from "./i18n/battle.js";
import { EN_CORE_MESSAGES, ES_CORE_MESSAGES } from "./i18n/core.js";
import { EN_ECONOMY_MESSAGES, ES_ECONOMY_MESSAGES } from "./i18n/economy.js";
import { EN_POKEMON_MESSAGES, ES_POKEMON_MESSAGES } from "./i18n/pokemon.js";
import { EN_SETTINGS_MESSAGES, ES_SETTINGS_MESSAGES } from "./i18n/settings.js";

export type BotLocale = "en" | "es";

export const EN_MESSAGES = {
  ...EN_CORE_MESSAGES,
  ...EN_ECONOMY_MESSAGES,
  ...EN_BATTLE_MESSAGES,
  ...EN_POKEMON_MESSAGES,
  ...EN_ADMIN_MESSAGES,
  ...EN_SETTINGS_MESSAGES,
} as const;

export type MessageKey = keyof typeof EN_MESSAGES;

export const ES_MESSAGES: Record<MessageKey, string> = {
  ...ES_CORE_MESSAGES,
  ...ES_ECONOMY_MESSAGES,
  ...ES_BATTLE_MESSAGES,
  ...ES_POKEMON_MESSAGES,
  ...ES_ADMIN_MESSAGES,
  ...ES_SETTINGS_MESSAGES,
};

const ENGLISH_COMMANDS = new Set(
  getAllCommands("en", { includeRestricted: true }).map((c) => c.command.toLowerCase()),
);

export const SPANISH_ONLY_COMMANDS = new Set(
  getAllCommands("es", { includeRestricted: true })
    .map((c) => c.command.toLowerCase())
    .filter((cmd) => !ENGLISH_COMMANDS.has(cmd)),
);

export type LocaleSource =
  BotLocale | string | Pick<AppContext, "from" | "message" | "groupLocale"> | null | undefined;

export function resolveLocale(source?: LocaleSource): BotLocale {
  if (!source) return "en";
  if (source === "en" || source === "es") return source;
  if (typeof source === "string") {
    return source.toLowerCase().startsWith("es") ? "es" : "en";
  }

  // Group-level language override (Option A): when an admin pins a group's
  // language to "en" or "es", all bot messages in that group use it.
  if (source.groupLocale === "en" || source.groupLocale === "es") {
    return source.groupLocale;
  }

  const text = source.message?.text?.trim().toLowerCase() ?? "";
  if (text.startsWith("/")) {
    const commandToken = text.slice(1).split(/[\s@]/, 1)[0] ?? "";
    if (SPANISH_ONLY_COMMANDS.has(commandToken)) {
      return "es";
    }
  }

  const lang = source.from?.language_code?.toLowerCase() ?? "";
  if (lang.startsWith("es")) {
    return "es";
  }

  return "en";
}

export function t(
  source: LocaleSource,
  key: MessageKey,
  vars?: Record<string, string | number>,
): string {
  const locale = resolveLocale(source);
  const template = locale === "es" ? ES_MESSAGES[key] : EN_MESSAGES[key];
  if (!vars) return template;

  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) => {
    const value = vars[name];
    return value === undefined ? match : String(value);
  });
}
