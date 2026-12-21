import type { GroupChatEntity } from "../../domain/entities/groupChat.entity.js";
import type {
  GroupLanguageSetting,
  GroupMessageSpawnRate,
  GroupTournamentRewardTier,
} from "../../domain/entities/groupSettings.js";
import { t, type BotLocale } from "../common/i18n.js";
import { escapeMarkdown } from "../common/stringHelper.js";

export type SettingsTab = "home" | "lang" | "spawns" | "rewards" | "gameplay" | "reset";

function onOffLabel(enabled: boolean, locale: BotLocale): string {
  return enabled ? t(locale, "settings.val.on") : t(locale, "settings.val.off");
}

function languageLabel(lang: GroupLanguageSetting, locale: BotLocale): string {
  if (lang === "es") return t(locale, "settings.val.langEs");
  if (lang === "en") return t(locale, "settings.val.langEn");
  return t(locale, "settings.val.langAuto");
}

function spawnRateLabel(rate: GroupMessageSpawnRate, locale: BotLocale): string {
  if (rate === "relaxed") return t(locale, "settings.val.rateRelaxed");
  if (rate === "quiet") return t(locale, "settings.val.rateQuiet");
  return t(locale, "settings.val.rateNormal");
}

function rewardTierLabel(tier: GroupTournamentRewardTier, locale: BotLocale): string {
  if (tier === "off") return t(locale, "settings.val.rewardOff");
  if (tier === "generous") return t(locale, "settings.val.rewardGenerous");
  return t(locale, "settings.val.rewardStandard");
}

export function formatSettingsTab(
  group: GroupChatEntity,
  tab: SettingsTab,
  locale: BotLocale = "en",
): string {
  const groupTitle = group.title
    ? escapeMarkdown(group.title)
    : t(locale, "settings.groupTitleFallback");

  const commonVars = {
    groupTitle,
    language: languageLabel(group.language, locale),
    periodic: onOffLabel(group.scheduledSpawnsEnabled, locale),
    interval: group.scheduledSpawnIntervalHours,
    activity: onOffLabel(group.messageSpawnsEnabled, locale),
    rate: spawnRateLabel(group.messageSpawnRate, locale),
    timeout: group.encounterTimeoutMinutes,
    rewardTier: rewardTierLabel(group.tournamentRewardTier, locale),
    battleRewards: onOffLabel(group.battleRewardsEnabled, locale),
    tournaments: onOffLabel(group.tournamentsEnabled, locale),
    defaultFormat: group.defaultTournamentFormat.toUpperCase(),
    battles: onOffLabel(group.battlesEnabled, locale),
    announce: onOffLabel(group.announceBattleResults, locale),
    trades: onOffLabel(group.tradesEnabled, locale),
    shinyCap: group.shinyCap,
    evolveCap: group.evolveCap,
  };

  switch (tab) {
    case "lang":
      return t(locale, "settings.tabLang", commonVars);
    case "spawns":
      return t(locale, "settings.tabSpawns", commonVars);
    case "rewards":
      return t(locale, "settings.tabRewards", commonVars);
    case "gameplay":
      return t(locale, "settings.tabGameplay", commonVars);
    case "reset":
      return t(locale, "settings.resetConfirm", commonVars);
    case "home":
    default:
      return t(locale, "settings.home", commonVars);
  }
}
