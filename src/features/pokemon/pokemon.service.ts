import type { PokemonDataSource } from "../../domain/datasource/pokemon.datasource.js";
import type { UserDataSource } from "../../domain/datasource/user.datasource.js";
import type { PokemonEntity } from "../../domain/entities/pokemon.entity.js";
import type { UserEntity } from "../../domain/entities/users.entity.js";
import { EVOLVE_CAP, MAX_PKMN_PARTY, SHINY_CAP } from "../../domain/data/constants.js";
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
  evolveCap: number = EVOLVE_CAP,
): Promise<PokemonEntity> {
  const evolvedPokemon = await pokeApi.evolvePokemon(pokemon);
  if (evolvedPokemon.name === pokemon.name) {
    return pokemon;
  }

  const remainingCaught = Math.max(0, pokemon.timesCaught - evolveCap);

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

export function formatReleasePickPrompt(page = 0, totalPages = 1): string {
  const pageSuffix = totalPages > 1 ? ` (${page + 1}/${totalPages})` : "";
  return (
    `👋 *Release Pokémon into the Wild*${pageSuffix}\n────────────────────────\n` +
    `Select which Pokémon you want to transfer to Professor Oak for research data.\n\n` +
    `🎁 *Rewards:* Freeing a Pokémon rewards you with Pokéballs (+3 for normal, +5 & Great Ball for shiny)!\n` +
    `💡 Quick release: \`/release <name>\` or \`/release batch\``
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

export const KNOWN_POKEMON_TYPES = new Set([
  "normal",
  "fire",
  "water",
  "electric",
  "grass",
  "ice",
  "fighting",
  "poison",
  "ground",
  "flying",
  "psychic",
  "bug",
  "rock",
  "ghost",
  "dragon",
  "dark",
  "steel",
  "fairy",
]);

export interface BoxFilter {
  type?: string | undefined;
  shiny?: boolean | undefined;
  query?: string | undefined;
}

export function hasActiveBoxFilter(filter: BoxFilter): boolean {
  return Boolean(filter.type || filter.shiny !== undefined || filter.query);
}

export function parseBoxFilterTokens(tokens: string[]): BoxFilter {
  const filter: BoxFilter = {};
  const queryParts: string[] = [];

  for (const raw of tokens) {
    const token = raw.trim().toLowerCase();
    if (!token) continue;

    if (token === "shiny" || token === "variocolor") {
      filter.shiny = true;
      continue;
    }
    if (token === "nonshiny" || token === "non-shiny" || token === "regular") {
      filter.shiny = false;
      continue;
    }
    if (token.startsWith("type:") && token.length > 5) {
      const candidate = token.slice(5);
      if (KNOWN_POKEMON_TYPES.has(candidate)) {
        filter.type = candidate;
        continue;
      }
    }
    if (!filter.type && KNOWN_POKEMON_TYPES.has(token)) {
      filter.type = token;
      continue;
    }

    queryParts.push(token.replace(/[:~]/g, ""));
  }

  const joinedQuery = queryParts.join(" ").trim();
  if (joinedQuery) {
    filter.query = joinedQuery;
  }

  return filter;
}

export function parseBoxFilterArgs(rawText: string): BoxFilter {
  const tokens = rawText.trim().split(/\s+/).slice(1);
  return parseBoxFilterTokens(tokens);
}

export function filterBoxPokemons(box: PokemonEntity[], filter: BoxFilter): PokemonEntity[] {
  return box.filter((pokemon) => {
    if (filter.type) {
      const hasType = pokemon.types.some((t) => t.toLowerCase() === filter.type);
      if (!hasType) return false;
    }
    if (filter.shiny !== undefined && pokemon.isShiny !== filter.shiny) {
      return false;
    }
    if (filter.query) {
      const nameMatch = pokemon.name.toLowerCase().includes(filter.query);
      const nickMatch = pokemon.nickname?.toLowerCase().includes(filter.query) ?? false;
      if (!nameMatch && !nickMatch) return false;
    }
    return true;
  });
}

export function encodeBoxFilter(filter: BoxFilter): string {
  const typePart = filter.type ?? "";
  const shinyPart = filter.shiny === true ? "1" : filter.shiny === false ? "0" : "";
  const queryPart = (filter.query ?? "").replace(/[:~]/g, "").slice(0, 16);
  return `${typePart}~${shinyPart}~${queryPart}`;
}

export function decodeBoxFilter(token: string): BoxFilter {
  const [typePart = "", shinyPart = "", queryPart = ""] = token.split("~");
  const filter: BoxFilter = {};
  if (typePart && KNOWN_POKEMON_TYPES.has(typePart)) {
    filter.type = typePart;
  }
  if (shinyPart === "1") {
    filter.shiny = true;
  } else if (shinyPart === "0") {
    filter.shiny = false;
  }
  if (queryPart) {
    filter.query = queryPart;
  }
  return filter;
}

export function formatBoxFilterSummary(filter: BoxFilter): string {
  const parts: string[] = [];
  if (filter.type) {
    parts.push(`Type: ${filter.type.charAt(0).toUpperCase() + filter.type.slice(1)}`);
  }
  if (filter.shiny === true) {
    parts.push("✨ Shiny");
  } else if (filter.shiny === false) {
    parts.push("Non-Shiny");
  }
  if (filter.query) {
    parts.push(`Search: "${escapeMarkdown(filter.query)}"`);
  }
  return parts.join(" • ");
}

export interface BatchReleasePlan {
  releasable: PokemonEntity[];
  skippedShinies: PokemonEntity[];
  skippedBuddy: boolean;
  skippedLastGuard: boolean;
  totalReward: { pokeballs: number; greatballs: number };
}

export function buildBatchReleasePlan(
  user: UserEntity,
  filter: BoxFilter,
  includeShinies: boolean = false,
): BatchReleasePlan {
  const matched = filterBoxPokemons(user.box, filter);
  const skippedShinies: PokemonEntity[] = [];
  const releasable: PokemonEntity[] = [];
  let skippedBuddy = false;

  for (const pokemon of matched) {
    if (pokemon.id === null) continue;
    if (user.buddyPokemonId !== null && pokemon.id === user.buddyPokemonId) {
      skippedBuddy = true;
      continue;
    }
    if (!includeShinies && pokemon.isShiny) {
      skippedShinies.push(pokemon);
      continue;
    }
    releasable.push(pokemon);
  }

  let skippedLastGuard = false;
  const maxReleasable = Math.max(0, user.pokemons.length - 1);
  if (releasable.length > maxReleasable) {
    releasable.length = maxReleasable;
    skippedLastGuard = true;
  }

  let pokeballs = 0;
  let greatballs = 0;
  for (const pokemon of releasable) {
    const reward = getReleaseReward(pokemon);
    pokeballs += reward.pokeballs;
    greatballs += reward.greatballs;
  }

  return {
    releasable,
    skippedShinies,
    skippedBuddy,
    skippedLastGuard,
    totalReward: { pokeballs, greatballs },
  };
}

export function formatBatchReleasePreview(
  plan: BatchReleasePlan,
  filter: BoxFilter,
  includeShinies: boolean,
): string {
  const filterLabel = formatBoxFilterSummary(filter);
  const filterLine = filterLabel
    ? `🔍 *Filter:* ${filterLabel}\n`
    : "📦 *Scope:* All Storage Box\n";

  const previewNames = plan.releasable.slice(0, 8).map((p) => {
    const cap = p.name.charAt(0).toUpperCase() + p.name.slice(1);
    const label = p.nickname ? `${p.nickname} (${cap})` : cap;
    return `• ${escapeMarkdown(label)}${p.isShiny ? " ✨" : ""}`;
  });
  if (plan.releasable.length > 8) {
    previewNames.push(`• _...and ${plan.releasable.length - 8} more_`);
  }

  const protectedNotes: string[] = [];
  if (plan.skippedBuddy) protectedNotes.push("⭐ Active Buddy protected");
  if (plan.skippedShinies.length > 0) {
    protectedNotes.push(`✨ ${plan.skippedShinies.length} Shiny Pokémon protected`);
  }
  if (plan.skippedLastGuard) protectedNotes.push("🛡️ Kept 1 Pokémon as your companion");

  const rewardParts = [`+${plan.totalReward.pokeballs} 🔴 Pokéballs`];
  if (plan.totalReward.greatballs > 0) {
    rewardParts.push(`+${plan.totalReward.greatballs} 🔵 Great Balls`);
  }

  const shinyWarning = includeShinies
    ? "\n✨ *SHINY WARNING:* This batch includes Shiny Pokémon!"
    : "";

  return (
    `🧹 *Batch Release Preview (${plan.releasable.length})*\n────────────────────────\n` +
    filterLine +
    `\n${previewNames.join("\n")}\n\n` +
    (protectedNotes.length > 0 ? `🛡️ *Protected:* ${protectedNotes.join(" • ")}\n` : "") +
    `🎁 *Total Reward:* ${rewardParts.join(" & ")}\n` +
    `⚠️ *Warning:* Releasing ${plan.releasable.length} Pokémon is irreversible!${shinyWarning}`
  );
}

export const EVOLVE_PAGE_SIZE = 6;
export const SHINY_PAGE_SIZE = 6;
export const RELEASE_PAGE_SIZE = 8;
export const POKEMON_MENU_TIMEOUT_MS = 2 * 60 * 1000;

function formatPokemonDisplayName(pokemon: PokemonEntity): string {
  const capitalized = pokemon.name.charAt(0).toUpperCase() + pokemon.name.slice(1);
  return pokemon.nickname ? `${pokemon.nickname} (${capitalized})` : capitalized;
}

export function getEvolvablePokemons(
  user: UserEntity,
  evolveCap: number = EVOLVE_CAP,
): PokemonEntity[] {
  return user.pokemons
    .filter((p) => p.timesCaught >= evolveCap)
    .sort((a, b) => Number(b.isInParty) - Number(a.isInParty) || b.timesCaught - a.timesCaught);
}

export function findEvolveCandidate(
  pokemons: PokemonEntity[],
  rawQuery: string,
  evolveCap: number = EVOLVE_CAP,
): PokemonEntity | undefined {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return undefined;
  const matches = pokemons.filter(
    (p) => p.name.toLowerCase() === query || p.nickname?.toLowerCase() === query,
  );
  return matches.find((p) => p.timesCaught >= evolveCap) ?? matches[0];
}

export function formatNoEvolvableMessage(user: UserEntity, evolveCap: number = EVOLVE_CAP): string {
  const closest = [...user.pokemons].sort((a, b) => b.timesCaught - a.timesCaught)[0];
  const closestLine = closest
    ? `\nClosest: *${escapeMarkdown(formatPokemonDisplayName(closest))}* (${closest.timesCaught}/${evolveCap} catches)`
    : "";
  return (
    `🧬 *No Pokémon ready to evolve yet.*\n` +
    `Catch the same Pokémon at least *${evolveCap}* times to unlock evolution.${closestLine}`
  );
}

export function formatEvolveMenuMessage(
  user: UserEntity,
  eligible: PokemonEntity[],
  page: number,
  statusLine?: string,
  evolveCap: number = EVOLVE_CAP,
): string {
  const totalPages = Math.max(1, Math.ceil(eligible.length / EVOLVE_PAGE_SIZE));
  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const slice = eligible.slice(safePage * EVOLVE_PAGE_SIZE, (safePage + 1) * EVOLVE_PAGE_SIZE);
  const pageTag = totalPages > 1 ? ` (${safePage + 1}/${totalPages})` : "";

  const lines = slice.map((p) => {
    const label = escapeMarkdown(formatPokemonDisplayName(p));
    const shiny = p.isShiny ? " ✨" : "";
    const level = getPokemonLevel(p.timesCaught);
    const loc = p.isInParty ? "" : " · Box";
    return `• *${label}*${shiny} (Lv. ${level} · ${p.timesCaught}x${loc})`;
  });

  const statusBlock = statusLine ? `\n${statusLine}\n` : "";

  return (
    `🧬 *Evolve Pokémon*${pageTag} — @${escapeMarkdown(user.username)}\n` +
    `━━━━━━━━━━━━━━━━━━\n` +
    `Tap a Pokémon to evolve it (costs *${evolveCap}* catches):\n\n` +
    `${lines.join("\n")}\n` +
    `━━━━━━━━━━━━━━━━━━` +
    `${statusBlock}\n` +
    `💡 Quick evolve: \`/evolve <name>\``
  );
}

export function formatEvolveSuccessMessage(
  user: UserEntity,
  previous: PokemonEntity,
  evolved: PokemonEntity,
): string {
  const fromName = escapeMarkdown(formatPokemonDisplayName(previous));
  const toName = escapeMarkdown(evolved.name.charAt(0).toUpperCase() + evolved.name.slice(1));
  const shiny = evolved.isShiny ? " ✨" : "";
  return (
    `🧬 *Evolution Complete!* — @${escapeMarkdown(user.username)}\n` +
    `*${fromName}* evolved into *${toName}*${shiny}!`
  );
}

export function getShinyEligiblePokemons(
  user: UserEntity,
  shinyCap: number = SHINY_CAP,
): PokemonEntity[] {
  return user.pokemons
    .filter((p) => !p.isShiny && p.timesCaught >= shinyCap)
    .sort((a, b) => Number(b.isInParty) - Number(a.isInParty) || b.timesCaught - a.timesCaught);
}

export function findShinyCandidate(
  pokemons: PokemonEntity[],
  rawQuery: string,
  shinyCap: number = SHINY_CAP,
): PokemonEntity | undefined {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return undefined;
  const matches = pokemons.filter(
    (p) => p.name.toLowerCase() === query || p.nickname?.toLowerCase() === query,
  );
  return (
    matches.find((p) => !p.isShiny && p.timesCaught >= shinyCap) ??
    matches.find((p) => !p.isShiny) ??
    matches[0]
  );
}

export function formatNoShinyEligibleMessage(
  user: UserEntity,
  shinyCap: number = SHINY_CAP,
): string {
  const nonShinies = user.pokemons.filter((p) => !p.isShiny);
  if (nonShinies.length === 0) {
    return "✨ *All your Pokémon are already Shiny!*";
  }
  const closest = [...nonShinies].sort((a, b) => b.timesCaught - a.timesCaught)[0];
  const closestLine = closest
    ? `\nClosest: *${escapeMarkdown(formatPokemonDisplayName(closest))}* (${closest.timesCaught}/${shinyCap} catches)`
    : "";
  return (
    `✨ *No Pokémon ready to turn Shiny yet.*\n` +
    `You need at least *${shinyCap}* catches of a non-Shiny Pokémon.${closestLine}`
  );
}

export function formatShinyMenuMessage(
  user: UserEntity,
  eligible: PokemonEntity[],
  page: number,
  statusLine?: string,
  shinyCap: number = SHINY_CAP,
): string {
  const totalPages = Math.max(1, Math.ceil(eligible.length / SHINY_PAGE_SIZE));
  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const slice = eligible.slice(safePage * SHINY_PAGE_SIZE, (safePage + 1) * SHINY_PAGE_SIZE);
  const pageTag = totalPages > 1 ? ` (${safePage + 1}/${totalPages})` : "";

  const lines = slice.map((p) => {
    const label = escapeMarkdown(formatPokemonDisplayName(p));
    const level = getPokemonLevel(p.timesCaught);
    const loc = p.isInParty ? "" : " · Box";
    return `• *${label}* (Lv. ${level} · ${p.timesCaught}x${loc})`;
  });

  const statusBlock = statusLine ? `\n${statusLine}\n` : "";

  return (
    `✨ *Unlock Shiny*${pageTag} — @${escapeMarkdown(user.username)}\n` +
    `━━━━━━━━━━━━━━━━━━\n` +
    `Tap a Pokémon to make it Shiny (costs *${shinyCap}* catches):\n\n` +
    `${lines.join("\n")}\n` +
    `━━━━━━━━━━━━━━━━━━` +
    `${statusBlock}\n` +
    `💡 Quick shiny: \`/shiny <name>\``
  );
}

export function formatShinySuccessMessage(user: UserEntity, pokemon: PokemonEntity): string {
  const label = escapeMarkdown(formatPokemonDisplayName(pokemon));
  return `✨ *Shiny Unlocked!* — @${escapeMarkdown(user.username)}\n*${label}* is now Shiny! ✨`;
}

export function findReleaseCandidate(
  pokemons: PokemonEntity[],
  rawQuery: string,
  buddyPokemonId?: number | null,
): PokemonEntity | undefined {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return undefined;
  const matches = pokemons.filter(
    (p) => p.name.toLowerCase() === query || p.nickname?.toLowerCase() === query,
  );
  return (
    matches.find((p) => !p.isInParty && p.id !== buddyPokemonId) ??
    matches.find((p) => p.id !== buddyPokemonId) ??
    matches[0]
  );
}
