import { InlineKeyboard } from "grammy";

import type { GroupChatEntity } from "../../domain/entities/groupChat.entity.js";
import {
  ALLOWED_ENCOUNTER_TIMEOUT_MINUTES,
  ALLOWED_SPAWN_INTERVAL_HOURS,
  EVOLVE_CAP_PRESETS,
  SHINY_CAP_PRESETS,
} from "../../domain/entities/groupSettings.js";
import { t, type BotLocale } from "../common/i18n.js";
import type { SettingsTab } from "./settings.format.js";

function mark(active: boolean, label: string): string {
  return active ? `✅ ${label}` : label;
}

function stateBadge(enabled: boolean, locale: BotLocale): string {
  return enabled ? t(locale, "settings.val.on") : t(locale, "settings.val.off");
}

export function createSettingsKeyboard(
  group: GroupChatEntity,
  tab: SettingsTab,
  locale: BotLocale = "en",
): InlineKeyboard {
  const kb = new InlineKeyboard();

  if (tab === "home") {
    return kb
      .text(t(locale, "settings.btnTabLang"), "cfg:tab:lang")
      .text(t(locale, "settings.btnTabSpawns"), "cfg:tab:spawns")
      .row()
      .text(t(locale, "settings.btnTabRewards"), "cfg:tab:rewards")
      .text(t(locale, "settings.btnTabGameplay"), "cfg:tab:gameplay")
      .row()
      .text(t(locale, "settings.btnReset"), "cfg:tab:reset")
      .text(t(locale, "settings.btnClose"), "cfg:close");
  }

  if (tab === "lang") {
    return kb
      .text(
        mark(group.language === "auto", t(locale, "settings.val.langAuto")),
        "cfg:set:lang:auto",
      )
      .row()
      .text(mark(group.language === "en", t(locale, "settings.val.langEn")), "cfg:set:lang:en")
      .text(mark(group.language === "es", t(locale, "settings.val.langEs")), "cfg:set:lang:es")
      .row()
      .text(t(locale, "settings.btnBack"), "cfg:tab:home")
      .text(t(locale, "settings.btnClose"), "cfg:close");
  }

  if (tab === "spawns") {
    kb.text(
      t(locale, "settings.btnPeriodic", {
        state: stateBadge(group.scheduledSpawnsEnabled, locale),
      }),
      `cfg:set:periodic:${group.scheduledSpawnsEnabled ? "0" : "1"}`,
    ).row();

    // Row of interval presets (strict minimum 3h)
    ALLOWED_SPAWN_INTERVAL_HOURS.forEach((hours, idx) => {
      kb.text(
        mark(group.scheduledSpawnIntervalHours === hours, `${hours}h`),
        `cfg:set:int:${hours}`,
      );
      if (idx === 2) kb.row();
    });
    kb.row();

    kb.text(
      t(locale, "settings.btnActivity", {
        state: stateBadge(group.messageSpawnsEnabled, locale),
      }),
      `cfg:set:msgspawns:${group.messageSpawnsEnabled ? "0" : "1"}`,
    ).row();

    kb.text(
      mark(group.messageSpawnRate === "normal", t(locale, "settings.btnRateNormal")),
      "cfg:set:rate:normal",
    )
      .text(
        mark(group.messageSpawnRate === "relaxed", t(locale, "settings.btnRateRelaxed")),
        "cfg:set:rate:relaxed",
      )
      .text(
        mark(group.messageSpawnRate === "quiet", t(locale, "settings.btnRateQuiet")),
        "cfg:set:rate:quiet",
      )
      .row();

    for (const mins of ALLOWED_ENCOUNTER_TIMEOUT_MINUTES) {
      kb.text(mark(group.encounterTimeoutMinutes === mins, `${mins}m`), `cfg:set:timeout:${mins}`);
    }
    kb.row();

    return kb
      .text(t(locale, "settings.btnBack"), "cfg:tab:home")
      .text(t(locale, "settings.btnClose"), "cfg:close");
  }

  if (tab === "rewards") {
    return kb
      .text(
        mark(group.tournamentRewardTier === "off", t(locale, "settings.btnRewardOff")),
        "cfg:set:treward:off",
      )
      .text(
        mark(group.tournamentRewardTier === "standard", t(locale, "settings.btnRewardStandard")),
        "cfg:set:treward:standard",
      )
      .text(
        mark(group.tournamentRewardTier === "generous", t(locale, "settings.btnRewardGenerous")),
        "cfg:set:treward:generous",
      )
      .row()
      .text(
        t(locale, "settings.btnBattleRewards", {
          state: stateBadge(group.battleRewardsEnabled, locale),
        }),
        `cfg:set:brewards:${group.battleRewardsEnabled ? "0" : "1"}`,
      )
      .row()
      .text(t(locale, "settings.btnBack"), "cfg:tab:home")
      .text(t(locale, "settings.btnClose"), "cfg:close");
  }

  if (tab === "gameplay") {
    const nextFmt = group.defaultTournamentFormat === "3v3" ? "6v6" : "3v3";
    return kb
      .text(
        t(locale, "settings.btnTournaments", {
          state: stateBadge(group.tournamentsEnabled, locale),
        }),
        `cfg:set:tournaments:${group.tournamentsEnabled ? "0" : "1"}`,
      )
      .row()
      .text(
        t(locale, "settings.btnDefaultFormat", {
          format: group.defaultTournamentFormat.toUpperCase(),
        }),
        `cfg:set:tformat:${nextFmt}`,
      )
      .row()
      .text(
        t(locale, "settings.btnBattles", { state: stateBadge(group.battlesEnabled, locale) }),
        `cfg:set:battles:${group.battlesEnabled ? "0" : "1"}`,
      )
      .row()
      .text(
        t(locale, "settings.btnAnnounce", {
          state: stateBadge(group.announceBattleResults, locale),
        }),
        `cfg:set:announce:${group.announceBattleResults ? "0" : "1"}`,
      )
      .row()
      .text(
        t(locale, "settings.btnTrades", { state: stateBadge(group.tradesEnabled, locale) }),
        `cfg:set:trades:${group.tradesEnabled ? "0" : "1"}`,
      )
      .row();

    for (const cap of SHINY_CAP_PRESETS) {
      kb.text(mark(group.shinyCap === cap, `✨${cap}`), `cfg:set:shinycap:${cap}`);
    }
    kb.row();

    for (const cap of EVOLVE_CAP_PRESETS) {
      kb.text(mark(group.evolveCap === cap, `🧬${cap}`), `cfg:set:evolvecap:${cap}`);
    }
    kb.row();

    return kb
      .text(t(locale, "settings.btnBack"), "cfg:tab:home")
      .text(t(locale, "settings.btnClose"), "cfg:close");
  }

  // reset confirmation tab
  return kb
    .text(t(locale, "settings.btnConfirmReset"), "cfg:reset:do")
    .text(t(locale, "settings.btnCancel"), "cfg:tab:home");
}
