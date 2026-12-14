import type { PokedexEntryData } from "../../presentation/services/pokeapi.service.js";
import type { UserEntity } from "../../domain/entities/users.entity.js";
import type { PokemonEntity } from "../../domain/entities/pokemon.entity.js";
import { getPokemonTypeDisplay, getPokemonLevel } from "../pokemon/pokemon.service.js";
import { t, type BotLocale } from "../common/i18n.js";
import { escapeMarkdown } from "../common/stringHelper.js";

export function formatInlinePokedexCard(entry: PokedexEntryData, locale: BotLocale = "en"): string {
  const titleName = escapeMarkdown(entry.name.charAt(0).toUpperCase() + entry.name.slice(1));
  const typesDisplay = getPokemonTypeDisplay(entry.types);
  const abilityDisplay = escapeMarkdown(
    entry.ability.charAt(0).toUpperCase() + entry.ability.slice(1),
  );
  const flavorText = entry.flavorText
    ? escapeMarkdown(entry.flavorText)
    : t(locale, "inline.noFlavorText");

  return t(locale, "inline.pokedexCard", {
    id: entry.id,
    titleName,
    types: typesDisplay,
    ability: abilityDisplay,
    height: entry.heightM.toFixed(1),
    weight: entry.weightKg.toFixed(1),
    hp: entry.stats.hp,
    atk: entry.stats.attack,
    def: entry.stats.defense,
    spa: entry.stats.specialAttack,
    spd: entry.stats.specialDefense,
    spe: entry.stats.speed,
    flavorText,
  });
}

export function formatInlineBuddyCard(
  user: UserEntity,
  buddy: PokemonEntity,
  locale: BotLocale = "en",
): string {
  const username = escapeMarkdown(user.username);
  const rawDisplayName = buddy.nickname
    ? `${buddy.nickname} (${buddy.name.charAt(0).toUpperCase() + buddy.name.slice(1)})`
    : buddy.name.charAt(0).toUpperCase() + buddy.name.slice(1);
  const displayName = escapeMarkdown(rawDisplayName);
  const shinyBadge = buddy.isShiny ? " ✨" : "";
  const level = getPokemonLevel(buddy.timesCaught);
  const typesDisplay = getPokemonTypeDisplay(buddy.types);
  const abilityDisplay = escapeMarkdown(
    buddy.ability.charAt(0).toUpperCase() + buddy.ability.slice(1),
  );

  const totalBattles = user.wins + user.losses;
  const winRate =
    totalBattles > 0
      ? `${Math.round((user.wins / totalBattles) * 100)}%`
      : t(locale, "inline.winRateNone");

  return t(locale, "inline.buddyCard", {
    username,
    displayName,
    shinyBadge,
    level,
    types: typesDisplay,
    ability: abilityDisplay,
    timesCaught: buddy.timesCaught,
    wins: user.wins,
    losses: user.losses,
    winRate,
  });
}

export function formatInlineTeamCard(user: UserEntity, locale: BotLocale = "en"): string {
  const username = escapeMarkdown(user.username);
  const party = user.party.slice(0, 6);

  if (user.pokemons.length === 0) {
    return t(locale, "inline.teamEmpty", { username });
  }

  if (party.length === 0) {
    return t(locale, "inline.teamNoActive", { username });
  }

  const lines = party.map((pkmn, idx) => {
    const isBuddy = user.buddyPokemonId === pkmn.id;
    const buddyBadge = isBuddy ? "⭐ " : "";
    const shiny = pkmn.isShiny ? " ✨" : "";
    const name = escapeMarkdown(
      pkmn.nickname
        ? `${pkmn.nickname} (${pkmn.name.charAt(0).toUpperCase() + pkmn.name.slice(1)})`
        : pkmn.name.charAt(0).toUpperCase() + pkmn.name.slice(1),
    );
    const level = getPokemonLevel(pkmn.timesCaught);
    const types = getPokemonTypeDisplay(pkmn.types);
    const lvLabel = locale === "es" ? "Nv." : "Lv.";
    return `${idx + 1}. ${buddyBadge}*${name}*${shiny} (${lvLabel} ${level}) — ${types}`;
  });

  return t(locale, "inline.teamCard", {
    username,
    owned: user.pokemons.length,
    lines: lines.join("\n"),
  });
}
