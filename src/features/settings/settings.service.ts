import { InlineKeyboard } from "grammy";

import {
  ENCOUNTER_TIMEOUT_SEC_PRESETS,
  EVOLVE_CAP_PRESETS,
  SHINY_CAP_PRESETS,
  SPAWN_FREQUENCY_RANGES,
} from "../../domain/data/constants.js";
import type { GroupSettingsPatch } from "../../domain/datasource/groupChat.datasource.js";
import type {
  GroupChatEntity,
  GroupLanguage,
  GroupSpawnFrequency,
} from "../../domain/entities/groupChat.entity.js";
import type { AppContext } from "../../presentation/data/types.js";
import { escapeMarkdown } from "../common/stringHelper.js";

export type SettingsTab = "spawns" | "progression" | "community" | "general";
export type SettingsLocale = "en" | "es";

export const SETTINGS_MENU_TIMEOUT_MS = 2 * 60 * 1000;

export function resolveGroupLocale(
  ctx: AppContext,
  group?: GroupChatEntity | null,
): SettingsLocale {
  if (group?.language === "es" || group?.language === "en") {
    return group.language;
  }
  const text = ctx.message?.text?.trim().toLowerCase() ?? "";
  if (
    text.startsWith("/configuracion") ||
    text.startsWith("/comenzar") ||
    text.startsWith("/donar")
  ) {
    return "es";
  }
  const lang = ctx.from?.language_code?.toLowerCase() ?? "";
  return lang.startsWith("es") ? "es" : "en";
}

function formatFrequencyLabel(locale: SettingsLocale, freq: GroupSpawnFrequency): string {
  const range = SPAWN_FREQUENCY_RANGES[freq];
  if (locale === "es") {
    const name = freq === "fast" ? "Rápido" : freq === "slow" ? "Lento" : "Normal";
    return `${name} (${range.min}–${range.max} msgs)`;
  }
  const name = freq === "fast" ? "Fast" : freq === "slow" ? "Slow" : "Normal";
  return `${name} (${range.min}–${range.max} msgs)`;
}

function formatTimeoutLabel(sec: number): string {
  return `${Math.round(sec / 60)} min`;
}

function formatLanguageLabel(locale: SettingsLocale, lang: GroupLanguage): string {
  if (lang === "es") return "🇪🇸 Español";
  if (lang === "en") return "🇬🇧 English";
  return locale === "es" ? "🌐 Automático" : "🌐 Auto";
}

function onOff(locale: SettingsLocale, enabled: boolean): string {
  if (locale === "es") return enabled ? "🟢 Activado" : "🔴 Desactivado";
  return enabled ? "🟢 Enabled" : "🔴 Disabled";
}

export function formatSettingsTabMessage(
  locale: SettingsLocale,
  group: GroupChatEntity,
  tab: SettingsTab,
  statusLine?: string,
): string {
  const title = group.title
    ? escapeMarkdown(group.title)
    : locale === "es"
      ? "este grupo"
      : "this group";
  const statusBlock = statusLine ? `\n${statusLine}\n` : "";

  if (tab === "spawns") {
    if (locale === "es") {
      return (
        `⚙️ *Configuración del Grupo* — ${title}\n` +
        `━━━━━━━━━━━━━━━━━━\n` +
        `🌿 *Pestaña: Spawns*\n\n` +
        `• Spawns por mensajes: *${onOff(locale, group.messageSpawnsEnabled)}*\n` +
        `• Spawns periódicos: *${onOff(locale, group.scheduledSpawnsEnabled)}*\n` +
        `• Frecuencia de chat: *${formatFrequencyLabel(locale, group.spawnFrequency)}*\n` +
        `• Tiempo de escape: *${formatTimeoutLabel(group.encounterTimeoutSec)}*\n` +
        `━━━━━━━━━━━━━━━━━━${statusBlock}\n` +
        `🛡️ _Solo administradores pueden modificar los ajustes._`
      );
    }
    return (
      `⚙️ *Group Settings* — ${title}\n` +
      `━━━━━━━━━━━━━━━━━━\n` +
      `🌿 *Tab: Spawns*\n\n` +
      `• Chat-activity spawns: *${onOff(locale, group.messageSpawnsEnabled)}*\n` +
      `• Periodic scheduled spawns: *${onOff(locale, group.scheduledSpawnsEnabled)}*\n` +
      `• Chat spawn frequency: *${formatFrequencyLabel(locale, group.spawnFrequency)}*\n` +
      `• Wild flee timer: *${formatTimeoutLabel(group.encounterTimeoutSec)}*\n` +
      `━━━━━━━━━━━━━━━━━━${statusBlock}\n` +
      `🛡️ _Only group administrators can change settings._`
    );
  }

  if (tab === "progression") {
    if (locale === "es") {
      return (
        `⚙️ *Configuración del Grupo* — ${title}\n` +
        `━━━━━━━━━━━━━━━━━━\n` +
        `🧬 *Pestaña: Progresión*\n\n` +
        `• ✨ Costo para Shiny (/shiny): *${group.shinyCap}* caramelos/capturas\n` +
        `• 🧬 Costo para Evolucionar (/evolve): *${group.evolveCap}* caramelos/capturas\n` +
        `━━━━━━━━━━━━━━━━━━${statusBlock}\n` +
        `🛡️ _Solo administradores pueden modificar los ajustes._`
      );
    }
    return (
      `⚙️ *Group Settings* — ${title}\n` +
      `━━━━━━━━━━━━━━━━━━\n` +
      `🧬 *Tab: Progression*\n\n` +
      `• ✨ Shiny cost (/shiny): *${group.shinyCap}* catches/candies\n` +
      `• 🧬 Evolution cost (/evolve): *${group.evolveCap}* catches/candies\n` +
      `━━━━━━━━━━━━━━━━━━${statusBlock}\n` +
      `🛡️ _Only group administrators can change settings._`
    );
  }

  if (tab === "community") {
    if (locale === "es") {
      return (
        `⚙️ *Configuración del Grupo* — ${title}\n` +
        `━━━━━━━━━━━━━━━━━━\n` +
        `⚔️ *Pestaña: Comunidad*\n\n` +
        `• 🔄 Intercambios (/trade): *${onOff(locale, group.tradesEnabled)}*\n` +
        `• ⚔️ Batallas Arena (/battle): *${onOff(locale, group.battlesEnabled)}*\n` +
        `• 🏆 Torneos (/tournament): *${onOff(locale, group.tournamentsEnabled)}*\n` +
        `━━━━━━━━━━━━━━━━━━${statusBlock}\n` +
        `🛡️ _Solo administradores pueden modificar los ajustes._`
      );
    }
    return (
      `⚙️ *Group Settings* — ${title}\n` +
      `━━━━━━━━━━━━━━━━━━\n` +
      `⚔️ *Tab: Community*\n\n` +
      `• 🔄 Trading (/trade): *${onOff(locale, group.tradesEnabled)}*\n` +
      `• ⚔️ Arena Battles (/battle): *${onOff(locale, group.battlesEnabled)}*\n` +
      `• 🏆 Tournaments (/tournament): *${onOff(locale, group.tournamentsEnabled)}*\n` +
      `━━━━━━━━━━━━━━━━━━${statusBlock}\n` +
      `🛡️ _Only group administrators can change settings._`
    );
  }

  if (locale === "es") {
    return (
      `⚙️ *Configuración del Grupo* — ${title}\n` +
      `━━━━━━━━━━━━━━━━━━\n` +
      `🌐 *Pestaña: General*\n\n` +
      `• Idioma del grupo: *${formatLanguageLabel(locale, group.language)}*\n` +
      `• Puedes restablecer toda la configuración a los valores por defecto abajo.\n` +
      `━━━━━━━━━━━━━━━━━━${statusBlock}\n` +
      `🛡️ _Solo administradores pueden modificar los ajustes._`
    );
  }
  return (
    `⚙️ *Group Settings* — ${title}\n` +
    `━━━━━━━━━━━━━━━━━━\n` +
    `🌐 *Tab: General*\n\n` +
    `• Group language: *${formatLanguageLabel(locale, group.language)}*\n` +
    `• You can reset all settings back to defaults below.\n` +
    `━━━━━━━━━━━━━━━━━━${statusBlock}\n` +
    `🛡️ _Only group administrators can change settings._`
  );
}

export function createSettingsKeyboard(
  locale: SettingsLocale,
  group: GroupChatEntity,
  tab: SettingsTab,
): InlineKeyboard {
  const kb = new InlineKeyboard();
  const mark = (target: SettingsTab, label: string): string =>
    tab === target ? `• ${label} •` : label;

  // Row 1 & 2: Navigation Tabs
  kb.text(mark("spawns", "🌿 Spawns"), "settings:tab:spawns")
    .text(
      mark("progression", locale === "es" ? "🧬 Progresión" : "🧬 Progression"),
      "settings:tab:progression",
    )
    .row();
  kb.text(
    mark("community", locale === "es" ? "⚔️ Comunidad" : "⚔️ Community"),
    "settings:tab:community",
  )
    .text(mark("general", "🌐 General"), "settings:tab:general")
    .row();

  if (tab === "spawns") {
    kb.text(
      locale === "es"
        ? `💬 Chat: ${group.messageSpawnsEnabled ? "ON" : "OFF"}`
        : `💬 Chat: ${group.messageSpawnsEnabled ? "ON" : "OFF"}`,
      `settings:set:msgSpawns:${group.messageSpawnsEnabled ? "0" : "1"}`,
    )
      .text(
        locale === "es"
          ? `⏰ Periódicos: ${group.scheduledSpawnsEnabled ? "ON" : "OFF"}`
          : `⏰ Periodic: ${group.scheduledSpawnsEnabled ? "ON" : "OFF"}`,
        `settings:set:schedSpawns:${group.scheduledSpawnsEnabled ? "0" : "1"}`,
      )
      .row();

    const freqs: readonly GroupSpawnFrequency[] = ["fast", "normal", "slow"];
    for (const freq of freqs) {
      const label =
        locale === "es"
          ? freq === "fast"
            ? "Rápido"
            : freq === "slow"
              ? "Lento"
              : "Normal"
          : freq === "fast"
            ? "Fast"
            : freq === "slow"
              ? "Slow"
              : "Normal";
      kb.text(group.spawnFrequency === freq ? `✓ ${label}` : label, `settings:set:freq:${freq}`);
    }
    kb.row();

    for (const sec of ENCOUNTER_TIMEOUT_SEC_PRESETS) {
      const label = `${Math.round(sec / 60)}m`;
      kb.text(
        group.encounterTimeoutSec === sec ? `✓ ⏳ ${label}` : `⏳ ${label}`,
        `settings:set:timeout:${sec}`,
      );
    }
    kb.row();
  } else if (tab === "progression") {
    for (const cap of SHINY_CAP_PRESETS) {
      kb.text(group.shinyCap === cap ? `✓ ✨${cap}` : `✨${cap}`, `settings:set:shinyCap:${cap}`);
    }
    kb.row();

    for (const cap of EVOLVE_CAP_PRESETS) {
      kb.text(group.evolveCap === cap ? `✓ 🧬${cap}` : `🧬${cap}`, `settings:set:evolveCap:${cap}`);
    }
    kb.row();
  } else if (tab === "community") {
    kb.text(
      `🔄 Trade: ${group.tradesEnabled ? "ON" : "OFF"}`,
      `settings:set:trades:${group.tradesEnabled ? "0" : "1"}`,
    )
      .text(
        `⚔️ Battle: ${group.battlesEnabled ? "ON" : "OFF"}`,
        `settings:set:battles:${group.battlesEnabled ? "0" : "1"}`,
      )
      .row();
    kb.text(
      `🏆 Tournament: ${group.tournamentsEnabled ? "ON" : "OFF"}`,
      `settings:set:tournaments:${group.tournamentsEnabled ? "0" : "1"}`,
    ).row();
  } else {
    const langs: readonly GroupLanguage[] = ["auto", "es", "en"];
    for (const lang of langs) {
      const label = lang === "auto" ? "🌐 Auto" : lang === "es" ? "🇪🇸 ES" : "🇬🇧 EN";
      kb.text(group.language === lang ? `✓ ${label}` : label, `settings:set:lang:${lang}`);
    }
    kb.row();
    kb.text(
      locale === "es" ? "🔄 Restablecer valores por defecto" : "🔄 Reset to Defaults",
      "settings:reset",
    ).row();
  }

  kb.text(locale === "es" ? "❌ Cerrar" : "❌ Close", "settings:close");
  return kb;
}

export function parseSettingMutation(
  key: string,
  value: string,
): { tab: SettingsTab; patch: GroupSettingsPatch } | null {
  switch (key) {
    case "msgSpawns":
      if (value !== "0" && value !== "1") return null;
      return { tab: "spawns", patch: { messageSpawnsEnabled: value === "1" } };
    case "schedSpawns":
      if (value !== "0" && value !== "1") return null;
      return { tab: "spawns", patch: { scheduledSpawnsEnabled: value === "1" } };
    case "freq":
      if (value !== "fast" && value !== "normal" && value !== "slow") return null;
      return { tab: "spawns", patch: { spawnFrequency: value } };
    case "timeout": {
      const num = Number(value);
      if (!ENCOUNTER_TIMEOUT_SEC_PRESETS.includes(num as 120 | 300 | 600)) return null;
      return { tab: "spawns", patch: { encounterTimeoutSec: num } };
    }
    case "shinyCap": {
      const num = Number(value);
      if (!SHINY_CAP_PRESETS.includes(num as 5 | 10 | 15 | 20 | 30)) return null;
      return { tab: "progression", patch: { shinyCap: num } };
    }
    case "evolveCap": {
      const num = Number(value);
      if (!EVOLVE_CAP_PRESETS.includes(num as 3 | 5 | 8 | 10)) return null;
      return { tab: "progression", patch: { evolveCap: num } };
    }
    case "trades":
      if (value !== "0" && value !== "1") return null;
      return { tab: "community", patch: { tradesEnabled: value === "1" } };
    case "battles":
      if (value !== "0" && value !== "1") return null;
      return { tab: "community", patch: { battlesEnabled: value === "1" } };
    case "tournaments":
      if (value !== "0" && value !== "1") return null;
      return { tab: "community", patch: { tournamentsEnabled: value === "1" } };
    case "lang":
      if (value !== "auto" && value !== "es" && value !== "en") return null;
      return { tab: "general", patch: { language: value } };
    default:
      return null;
  }
}
