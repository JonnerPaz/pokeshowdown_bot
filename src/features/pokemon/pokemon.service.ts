import type { PokemonDataSource } from "../../domain/datasource/pokemon.datasource.js";
import type { UserDataSource } from "../../domain/datasource/user.datasource.js";
import type { PokemonEntity } from "../../domain/entities/pokemon.entity.js";
import type { UserEntity } from "../../domain/entities/users.entity.js";
import { EVOLVE_CAP, MAX_PKMN_PARTY } from "../../domain/data/constants.js";
import {
  type BallType,
  DEFAULT_FLEE_RATE,
  getUserBallCount,
  rollCatchAttempt,
  rollFlee,
} from "../../domain/items/ballTypes.js";
import type { MetricsService } from "../../presentation/services/metrics.service.js";
import type {
  BasePokemonStats,
  PokeApiService,
} from "../../presentation/services/pokeapi.service.js";
import type { RateLimiterService } from "../../presentation/services/rateLimiter.service.js";
import { formatTypeBadges, renderStat } from "../common/pokemonFormat.js";
import { escapeMarkdown } from "../common/stringHelper.js";

export const TYPE_EMOJIS: Record<string, string> = {
  normal: "⚪ Normal",
  fire: "🔥 Fire",
  water: "💧 Water",
  grass: "🌿 Grass",
  electric: "⚡ Electric",
  ice: "❄️ Ice",
  fighting: "🥊 Fighting",
  poison: "☠️ Poison",
  ground: "🏜️ Ground",
  flying: "🦅 Flying",
  psychic: "🔮 Psychic",
  bug: "🐛 Bug",
  rock: "🪨 Rock",
  ghost: "👻 Ghost",
  dragon: "🐉 Dragon",
  steel: "⚙️ Steel",
  dark: "🌑 Dark",
  fairy: "✨ Fairy",
};

export function getPokemonTypeDisplay(types: string[]): string {
  return types
    .map((t) => {
      const lower = t.toLowerCase();
      return TYPE_EMOJIS[lower] ?? `🏷️ ${t.charAt(0).toUpperCase() + t.slice(1)}`;
    })
    .join(" / ");
}

export function formatPokemonCarouselCard(
  pokemon: PokemonEntity,
  user: UserEntity,
  index: number,
  total: number,
  viewMode: "party" | "box" = "party",
): string {
  const isBuddy = user.buddyPokemonId === pokemon.id;
  const buddyPrefix = isBuddy ? "⭐ " : "";
  const shinyBadge = pokemon.isShiny ? " ✨" : "";
  const rawDisplayName = pokemon.nickname
    ? `${pokemon.nickname} (${pokemon.name.charAt(0).toUpperCase() + pokemon.name.slice(1)})`
    : pokemon.name.charAt(0).toUpperCase() + pokemon.name.slice(1);
  const displayName = escapeMarkdown(rawDisplayName);
  const level = getPokemonLevel(pokemon.timesCaught);
  const typesDisplay = getPokemonTypeDisplay(pokemon.types);
  const abilityDisplay = escapeMarkdown(
    pokemon.ability.charAt(0).toUpperCase() + pokemon.ability.slice(1),
  );

  const evolutionSection =
    pokemon.timesCaught >= EVOLVE_CAP
      ? `🧬 *Evolution:* Ready to evolve! (/evolve)`
      : `🧬 *Evolution:* ${pokemon.timesCaught}/${EVOLVE_CAP} catches (${EVOLVE_CAP - pokemon.timesCaught} more needed)`;

  const headerTitle = viewMode === "box" ? `📦 *Your PC Storage Box*` : `🎒 *Your Pokémon Party*`;
  const statusDisplay = isBuddy
    ? `⭐ Active Companion Buddy${viewMode === "box" ? " (Boxed)" : ""}`
    : viewMode === "box"
      ? "📦 Stored in Box"
      : "🎒 Battle Party Member";

  return (
    `${headerTitle} (${index + 1}/${total})\n` +
    `${buddyPrefix}*${displayName}*${shinyBadge} (Lv. ${level})\n` +
    `────────────────────────\n` +
    `🏷️ *Type:* ${typesDisplay}\n` +
    `🛡️ *Ability:* ${abilityDisplay}\n` +
    `🎯 *Catches:* ${pokemon.timesCaught}x\n` +
    `${evolutionSection}\n` +
    `📌 *Status:* ${statusDisplay}\n` +
    `────────────────────────`
  );
}

export function formatSwapPrompt(boxPokemon: PokemonEntity): string {
  const pName = boxPokemon.nickname
    ? `${boxPokemon.nickname} (${boxPokemon.name.charAt(0).toUpperCase() + boxPokemon.name.slice(1)})`
    : boxPokemon.name.charAt(0).toUpperCase() + boxPokemon.name.slice(1);
  return (
    `🔄 *Swap Pokémon with Battle Party*\n────────────────────────\n` +
    `Your battle party is currently full (6/6).\n\n` +
    `Which party member would you like to send to the *PC Storage Box* to make room for *${escapeMarkdown(pName)}*?`
  );
}

export function formatPartyRosterText(user: UserEntity): string {
  const partyList = user.party.length > 0 ? user.party : user.pokemons;
  const total = partyList.length;
  const username = escapeMarkdown(user.username);
  let text = `🎒 *Trainer @${username}'s Party* (${total}/6)\n────────────────────────\n`;

  partyList.forEach((p, idx) => {
    const isBuddy = user.buddyPokemonId === p.id;
    const buddyStar = isBuddy ? "⭐ " : "";
    const shinyStar = p.isShiny ? " ✨" : "";
    const pName = p.nickname
      ? `${p.nickname} (${p.name.charAt(0).toUpperCase() + p.name.slice(1)})`
      : p.name.charAt(0).toUpperCase() + p.name.slice(1);
    const escapedName = escapeMarkdown(pName);
    const level = getPokemonLevel(p.timesCaught);
    const types = getPokemonTypeDisplay(p.types);
    const evolveBadge = p.timesCaught >= EVOLVE_CAP ? " • 🧬 Ready!" : "";

    text += `${idx + 1}. ${buddyStar}*${escapedName}*${shinyStar} • Lv. ${level}${evolveBadge}\n`;
    text += `   ${types} • 🛡️ ${escapeMarkdown(p.ability)} • ${p.timesCaught}x caught\n\n`;
  });

  const buddy = user.pokemons.find((p) => p.id === user.buddyPokemonId) ?? partyList[0];
  const buddyName = buddy
    ? escapeMarkdown(buddy.nickname ? `${buddy.nickname} (${buddy.name})` : buddy.name)
    : "None";

  const boxCount = user.box.length;
  const boxNotice = boxCount > 0 ? `\n📦 *PC Storage Box:* ${boxCount} Pokémon stored (/box)` : "";

  text += `────────────────────────\n⭐ *Buddy:* ${buddyName} • 🏆 *Record:* ${user.wins}W - ${user.losses}L${boxNotice}`;
  return text;
}

export function getPokemonFrontSprite(pokemon: PokemonEntity): string {
  return pokemon.isShiny ? pokemon.sprites.frontShiny : pokemon.sprites.frontDefault;
}

/** Battle level derived from how many times the pokemon has been caught. */
export function getPokemonLevel(timesCaught: number): number {
  return Math.min(100, 20 + timesCaught * 5);
}

/** Builds the Markdown caption used by `/pokemonsummary`. */
export function buildPokemonSummaryCaption(
  pokemon: PokemonEntity,
  baseStats: BasePokemonStats,
): string {
  const total =
    baseStats.hp +
    baseStats.attack +
    baseStats.defense +
    baseStats.specialAttack +
    baseStats.specialDefense +
    baseStats.speed;

  return [
    "📊 *POKÉMON SUMMARY*",
    `*Name:* ${escapeMarkdown(pokemon.name.toUpperCase())}`,
    `*Nickname:* ${pokemon.nickname ? escapeMarkdown(pokemon.nickname) : "None"}`,
    `*Shiny:* ${pokemon.isShiny ? "✨ Yes" : "No"}`,
    `*Type:* ${formatTypeBadges(pokemon.types)}`,
    `*Ability:* ${escapeMarkdown(pokemon.ability)}`,
    `*Caught:* ${pokemon.timesCaught}x`,
    `*Level:* ${getPokemonLevel(pokemon.timesCaught)}`,
    "",
    "📈 *Base Stats:*",
    `\`${renderStat("HP", baseStats.hp)}\``,
    `\`${renderStat("Attack", baseStats.attack)}\``,
    `\`${renderStat("Defense", baseStats.defense)}\``,
    `\`${renderStat("Sp.Atk", baseStats.specialAttack)}\``,
    `\`${renderStat("Sp.Def", baseStats.specialDefense)}\``,
    `\`${renderStat("Speed", baseStats.speed)}\``,
    `*Total:* ${total}`,
  ].join("\n");
}

export async function evolvePokemonOperation(
  pokemon: PokemonEntity,
  pokeApi: PokeApiService,
  pokemonDataSource: PokemonDataSource,
  ownerId?: number,
): Promise<PokemonEntity> {
  const evolvedPokemon = await pokeApi.evolvePokemon(pokemon);
  if (evolvedPokemon.name === pokemon.name) {
    return pokemon;
  }

  const remainingCaught = Math.max(0, pokemon.timesCaught - EVOLVE_CAP);

  // If the trainer already owns the evolved form (same shiny variant), merge the
  // catch counter into that row and drop the pre-evolution duplicate instead of
  // ending up with two rows sharing the same name.
  if (ownerId !== undefined) {
    const existing = await pokemonDataSource.findUserPokemonByNameAndVariant(
      ownerId,
      evolvedPokemon.name,
      pokemon.isShiny,
    );

    if (existing && existing.id !== pokemon.id) {
      const merged = await pokemonDataSource.updatePokemon(existing, {
        timesCaught: existing.timesCaught + 1 + remainingCaught,
        ...(pokemon.isInParty && !existing.isInParty ? { isInParty: true } : {}),
      });
      if (pokemon.id !== null) {
        await pokemonDataSource.deletePokemon(pokemon);
      }
      return merged;
    }
  }

  return await pokemonDataSource.updatePokemon(pokemon, {
    name: evolvedPokemon.name,
    types: evolvedPokemon.types,
    ability: evolvedPokemon.ability,
    sprites: evolvedPokemon.sprites,
    isShiny: pokemon.isShiny,
    timesCaught: 1 + remainingCaught,
  });
}

export function getReleaseReward(pokemon: PokemonEntity): {
  pokeballs: number;
  greatballs: number;
  text: string;
} {
  if (pokemon.isShiny) {
    return {
      pokeballs: 5,
      greatballs: 1,
      text: "+5 🔴 Pokéballs & +1 🔵 Great Ball ✨",
    };
  }
  return {
    pokeballs: 3,
    greatballs: 0,
    text: "+3 🔴 Pokéballs",
  };
}

export function formatReleaseConfirmationPrompt(pokemon: PokemonEntity): string {
  const pName = pokemon.nickname
    ? `${pokemon.nickname} (${pokemon.name.charAt(0).toUpperCase() + pokemon.name.slice(1)})`
    : pokemon.name.charAt(0).toUpperCase() + pokemon.name.slice(1);
  const reward = getReleaseReward(pokemon);
  const level = getPokemonLevel(pokemon.timesCaught);
  const shinyMark = pokemon.isShiny ? " ✨" : "";

  return (
    `👋 *Release Pokémon Confirmation*\n────────────────────────\n` +
    `Are you sure you want to release *${escapeMarkdown(pName)}*${shinyMark} (Lv. ${level}) back into the wild?\n\n` +
    `🎁 *Professor Oak's Research Grant:* ${reward.text}\n` +
    `⚠️ *Warning:* This action is irreversible! Once released, this Pokémon cannot be recovered.`
  );
}

export function formatReleasePickPrompt(): string {
  return (
    `👋 *Release Pokémon into the Wild*\n────────────────────────\n` +
    `Select which Pokémon you want to transfer to Professor Oak for research data.\n\n` +
    `🎁 *Rewards:* Freeing a Pokémon rewards you with Pokéballs (+3 for normal, +5 & Great Ball for shiny)!`
  );
}

export function formatTradePokemonLabel(pokemon: PokemonEntity): string {
  const base = pokemon.nickname ? `${pokemon.nickname} (${pokemon.name})` : pokemon.name;
  return `${base}${pokemon.isShiny ? " ✨" : ""}`;
}

export function findTradePokemon(
  pokemons: PokemonEntity[],
  rawQuery: string,
): PokemonEntity | undefined {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return undefined;
  return (
    pokemons.find((el) => el.name.toLowerCase() === query) ??
    pokemons.find((el) => el.nickname?.toLowerCase() === query)
  );
}

export type CatchAttemptResult =
  | { status: "rate_limited" }
  | { status: "no_balls"; updatedUser: null }
  | { status: "resolved" }
  | {
      status: "caught";
      stacked: boolean;
      timesCaught?: number | undefined;
      isInParty?: boolean | undefined;
      partySize?: number | undefined;
      updatedUser: UserEntity;
    }
  | { status: "fled" | "missed"; updatedUser: UserEntity };

export interface ExecuteCatchAttemptParams {
  user: UserEntity;
  userId: number;
  pokemon: PokemonEntity;
  captureRate: number;
  ballType: BallType;
  fleeChance?: number | undefined;
  userDataSource: UserDataSource;
  pokemonDataSource: PokemonDataSource;
  rateLimiter?: RateLimiterService | undefined;
  metrics?: MetricsService | undefined;
  beforeDeduct?: (() => boolean) | undefined;
  onBeforeDeductSuccess?: (() => void) | undefined;
  onCaught?: (() => void) | undefined;
  onFled?: (() => void) | undefined;
}

/**
 * Shared catch resolution path for both solo and group encounters:
 * validates rate limit & inventory, atomically deducts a ball, rolls catch/flee,
 * and persists either a stacked catch or a new party/PC Box Pokémon.
 */
export async function executeCatchAttempt(
  params: ExecuteCatchAttemptParams,
): Promise<CatchAttemptResult> {
  const {
    user,
    userId,
    pokemon,
    captureRate,
    ballType,
    userDataSource,
    pokemonDataSource,
    rateLimiter,
    metrics,
  } = params;

  if (rateLimiter && !rateLimiter.isAllowed(userId, "catch")) {
    return { status: "rate_limited" };
  }

  if (getUserBallCount(user, ballType) <= 0) {
    return { status: "no_balls", updatedUser: null };
  }

  if (rateLimiter) {
    rateLimiter.hit(userId, "catch");
  }

  if (params.beforeDeduct && !params.beforeDeduct()) {
    return { status: "resolved" };
  }

  const updatedUser = await userDataSource.decrementBall(user, ballType);
  if (!updatedUser) {
    return { status: "no_balls", updatedUser: null };
  }

  params.onBeforeDeductSuccess?.();

  const attempt = rollCatchAttempt(captureRate, ballType);
  if (attempt.caught) {
    params.onCaught?.();
    metrics?.recordEvent("catch.success");

    const existing = await pokemonDataSource.findUserPokemonByNameAndVariant(
      user.id!,
      pokemon.name,
      pokemon.isShiny,
    );

    if (existing) {
      const nextCount = existing.timesCaught + 1;
      await pokemonDataSource.updatePokemon(existing, { timesCaught: nextCount });
      return {
        status: "caught",
        stacked: true,
        timesCaught: nextCount,
        updatedUser,
      };
    }

    const party = (user.pokemons ?? []).filter((p) => p.isInParty !== false);
    const goesToParty = party.length < MAX_PKMN_PARTY;
    pokemon.isInParty = goesToParty;
    const created = await pokemonDataSource.createPokemon(pokemon, user);
    return {
      status: "caught",
      stacked: false,
      isInParty: created.isInParty,
      partySize: Math.min(MAX_PKMN_PARTY, party.length + 1),
      updatedUser,
    };
  }

  const fled = rollFlee(params.fleeChance ?? DEFAULT_FLEE_RATE);
  if (fled) {
    params.onFled?.();
    metrics?.recordEvent("catch.flee");
    return { status: "fled", updatedUser };
  }

  metrics?.recordEvent("catch.miss");
  return { status: "missed", updatedUser };
}
