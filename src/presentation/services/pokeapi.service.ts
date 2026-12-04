import { PokemonBuilder } from "../../domain/entities/PokemonBuilder.entity.js";
import { SHINY_ODDS, TOTAL_OF_POKEMON } from "../../domain/data/constants.js";
import { EvolutionClient, MemoryCache, type Pokemon, PokemonClient } from "pokenode-ts";
import { PokemonEntity } from "../../domain/entities/pokemon.entity.js";
import { logWarn } from "../../features/common/logger.js";

interface EncounterConfig {
  shinyOdds: number;
  spawnPoolSize: number;
}

export interface BasePokemonStats {
  hp: number;
  attack: number;
  defense: number;
  specialAttack: number;
  specialDefense: number;
  speed: number;
}

export interface PokedexEntryData {
  id: number;
  name: string;
  types: string[];
  heightM: number;
  weightKg: number;
  ability: string;
  flavorText: string;
  spriteUrl: string;
  stats: BasePokemonStats;
  isLegendary: boolean;
  isMythical: boolean;
}

export interface PokeApiServiceOptions {
  requestTimeoutMs?: number | undefined;
}

export class PokeApiService {
  private static readonly CACHE_TTL_MS = 60 * 60 * 1000;
  private static readonly DEFAULT_REQUEST_TIMEOUT_MS = 8_000;
  private api: PokemonClient;
  private evolution: EvolutionClient;
  private encounterConfig: EncounterConfig;
  private readonly requestTimeoutMs: number;
  constructor(options: PokeApiServiceOptions = {}) {
    const cache = new MemoryCache({ ttl: PokeApiService.CACHE_TTL_MS });
    this.api = new PokemonClient({ cache });
    this.evolution = new EvolutionClient({ cache });
    this.encounterConfig = PokeApiService.resolveEncounterConfig();
    this.requestTimeoutMs = options.requestTimeoutMs ?? PokeApiService.DEFAULT_REQUEST_TIMEOUT_MS;
  }

  private withTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
    const ms = this.requestTimeoutMs;
    if (ms <= 0) return promise;

    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        logWarn("pokeapi.timeout", { label, timeoutMs: ms });
        reject(new Error(`PokeAPI request timed out after ${ms}ms (${label})`));
      }, ms);
      if (typeof timer.unref === "function") {
        timer.unref();
      }
      promise.then(
        (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        (error) => {
          clearTimeout(timer);
          reject(error);
        },
      );
    });
  }

  public async createStarterPokemon(): Promise<[PokemonEntity, PokemonEntity, PokemonEntity]> {
    // Creates a random ID array with 3 random numbers
    const starterList = [
      "bulbasaur",
      "charmander",
      "squirtle",
      "chikorita",
      "cyndaquil",
      "totodile",
      "treecko",
      "torchic",
      "mudkip",
      "turtwig",
      "chimchar",
      "piplup",
      "snivy",
      "tepig",
      "oshawott",
      "chespin",
      "fennekin",
      "froakie",
      "rowlet",
      "litten",
      "popplio",
    ];

    const uniqueNames = new Set<string>();
    const SELECTION_SIZE = 3;
    while (uniqueNames.size < SELECTION_SIZE) {
      const pokemonName = this.randomizer(starterList);
      if (typeof pokemonName === "string" && !uniqueNames.has(pokemonName)) {
        uniqueNames.add(pokemonName);
      }
    }

    const [p1, p2, p3] = [...uniqueNames].map((name) => this.createPokemon(name));

    const [starter, starter2, starter3] = (await Promise.all([p1, p2, p3])) as [
      PokemonEntity,
      PokemonEntity,
      PokemonEntity,
    ];

    return [starter, starter2, starter3];
  }

  public async createPokemon(pokemon?: string | number): Promise<PokemonEntity> {
    if (pokemon && typeof pokemon === "string") {
      const requestPokemon = await this.withTimeout(
        this.api.getPokemonByName(pokemon),
        `getPokemonByName:${pokemon}`,
      );
      return this.buildPokemon(requestPokemon);
    }

    if (pokemon && typeof pokemon === "number") {
      const requestPokemon = await this.withTimeout(
        this.api.getPokemonById(pokemon),
        `getPokemonById:${pokemon}`,
      );
      return this.buildPokemon(requestPokemon);
    }

    // get a random pokemon
    const randomId = this.randomizer() as number;
    const requestPokemon = await this.withTimeout(
      this.api.getPokemonById(randomId),
      `getPokemonById:${String(randomId)}`,
    );
    return this.buildPokemon(requestPokemon, this.rollForShiny());
  }

  public async evolvePokemon(pokemon: PokemonEntity): Promise<PokemonEntity> {
    const pokemonToEvolve = await this.resolveSpecies(pokemon.name);
    if (!pokemonToEvolve.evolution_chain?.url) {
      return pokemon;
    }

    const evoQuery = +pokemonToEvolve.evolution_chain.url.split("/").at(-2)!;
    const { chain } = await this.withTimeout(
      this.evolution.getEvolutionChainById(evoQuery),
      `getEvolutionChainById:${evoQuery}`,
    );
    const currentSpeciesName = pokemonToEvolve.name;

    let nextSpeciesName: string | undefined;

    if (currentSpeciesName === chain.species.name || pokemon.name === chain.species.name) {
      if (chain.evolves_to.length > 0) {
        const branch = chain.evolves_to[Math.floor(Math.random() * chain.evolves_to.length)];
        nextSpeciesName = branch?.species.name;
      }
    } else {
      const currentBranch = chain.evolves_to.find(
        (e) => e.species.name === currentSpeciesName || e.species.name === pokemon.name,
      );
      if (currentBranch && currentBranch.evolves_to.length > 0) {
        const nextBranch =
          currentBranch.evolves_to[Math.floor(Math.random() * currentBranch.evolves_to.length)];
        nextSpeciesName = nextBranch?.species.name;
      }
    }

    if (!nextSpeciesName) {
      return pokemon;
    }

    const targetVarietyName = await this.resolveDefaultVarietyName(nextSpeciesName);
    return await this.createPokemon(targetVarietyName);
  }

  public async getPokemonBaseStats(name: string): Promise<BasePokemonStats> {
    const fallbackStats: BasePokemonStats = {
      hp: 60,
      attack: 60,
      defense: 60,
      specialAttack: 60,
      specialDefense: 60,
      speed: 60,
    };

    try {
      const pokemon = await this.withTimeout(
        this.api.getPokemonByName(name.toLowerCase()),
        `getPokemonBaseStats:${name.toLowerCase()}`,
      );
      const statsMap = new Map<string, number>();
      for (const s of pokemon.stats) {
        statsMap.set(s.stat.name, s.base_stat);
      }

      return {
        hp: statsMap.get("hp") ?? fallbackStats.hp,
        attack: statsMap.get("attack") ?? fallbackStats.attack,
        defense: statsMap.get("defense") ?? fallbackStats.defense,
        specialAttack: statsMap.get("special-attack") ?? fallbackStats.specialAttack,
        specialDefense: statsMap.get("special-defense") ?? fallbackStats.specialDefense,
        speed: statsMap.get("speed") ?? fallbackStats.speed,
      };
    } catch {
      return fallbackStats;
    }
  }

  public async getPokedexEntry(pokemonNameOrId: string | number): Promise<PokedexEntryData | null> {
    try {
      const query =
        typeof pokemonNameOrId === "string"
          ? pokemonNameOrId.trim().toLowerCase()
          : pokemonNameOrId;
      let pokemon: Pokemon;
      if (typeof query === "string") {
        try {
          pokemon = await this.withTimeout(
            this.api.getPokemonByName(query),
            `getPokedexEntry:${query}`,
          );
        } catch {
          const defaultVariety = await this.resolveDefaultVarietyName(query);
          pokemon = await this.withTimeout(
            this.api.getPokemonByName(defaultVariety),
            `getPokedexEntry:${defaultVariety}`,
          );
        }
      } else {
        pokemon = await this.withTimeout(
          this.api.getPokemonById(query),
          `getPokedexEntry:${query}`,
        );
      }
      const stats = await this.getPokemonBaseStats(pokemon.name);

      let flavorText = "No Pokédex data recorded.";
      let isLegendary = false;
      let isMythical = false;

      try {
        const speciesName = pokemon.species?.name ?? pokemon.name;
        const species = await this.withTimeout(
          this.api.getPokemonSpeciesByName(speciesName),
          `getPokemonSpeciesByName:${speciesName}`,
        );
        isLegendary = species.is_legendary;
        isMythical = species.is_mythical;
        const enEntry = species.flavor_text_entries.find((entry) => entry.language.name === "en");
        if (enEntry?.flavor_text) {
          flavorText = enEntry.flavor_text.replace(/[\n\f]/g, " ").trim();
        }
      } catch {
        // species lookup fallback
      }

      const spriteUrl =
        pokemon.sprites.other?.["official-artwork"]?.front_default ??
        pokemon.sprites.front_default ??
        "";

      return {
        id: pokemon.id,
        name: pokemon.name,
        types: pokemon.types.map((t) => t.type.name),
        heightM: pokemon.height / 10,
        weightKg: pokemon.weight / 10,
        ability: pokemon.abilities[0]?.ability?.name ?? "unknown",
        flavorText,
        spriteUrl,
        stats,
        isLegendary,
        isMythical,
      };
    } catch {
      return null;
    }
  }

  public async getPokemonCaptureRate(name: string): Promise<number> {
    try {
      const species = await this.resolveSpecies(name);
      return species.capture_rate ?? 120;
    } catch {
      return 120;
    }
  }

  private async resolveSpecies(name: string) {
    const normalized = name.trim().toLowerCase();
    try {
      return await this.withTimeout(
        this.api.getPokemonSpeciesByName(normalized),
        `getPokemonSpeciesByName:${normalized}`,
      );
    } catch {
      const apiPokemon = await this.withTimeout(
        this.api.getPokemonByName(normalized),
        `resolveSpecies:${normalized}`,
      );
      return await this.withTimeout(
        this.api.getPokemonSpeciesByName(apiPokemon.species.name),
        `getPokemonSpeciesByName:${apiPokemon.species.name}`,
      );
    }
  }

  private async resolveDefaultVarietyName(speciesName: string): Promise<string> {
    const normalized = speciesName.trim().toLowerCase();
    try {
      const species = await this.withTimeout(
        this.api.getPokemonSpeciesByName(normalized),
        `resolveDefaultVariety:${normalized}`,
      );
      return species.varieties?.find((v) => v.is_default)?.pokemon?.name ?? normalized;
    } catch {
      return normalized;
    }
  }

  /**
   * Rolls a random number to determine if the pokemon is shiny
   */
  private rollForShiny(): boolean {
    return Math.floor(Math.random() * this.encounterConfig.shinyOdds) === 0;
  }

  private buildPokemon(pokemon: Pokemon, isShiny = false): PokemonEntity {
    const builder = new PokemonBuilder();
    const frontDefault =
      pokemon.sprites.other?.["official-artwork"]?.front_default ??
      pokemon.sprites.front_default ??
      "";
    const frontShiny = pokemon.sprites.front_shiny ?? frontDefault;
    const backDefault = pokemon.sprites.back_default ?? frontDefault;
    const backShiny = pokemon.sprites.back_shiny ?? frontShiny;

    return builder
      .setName(pokemon.name)
      .setTypes(pokemon.types.map((type) => type.type.name))
      .setAbility(pokemon.abilities[0]?.ability?.name ?? "unknown")
      .setShiny(isShiny)
      .setSprite({
        frontShiny,
        frontDefault,
        backShiny,
        backDefault,
      })
      .build();
  }

  private randomizer<T>(array?: T[]): T | number {
    if (Array.isArray(array) && array.length > 0) {
      // gets a random number from an array
      return array.at(Math.floor(Math.random() * array.length)) ?? 0;
    }
    return Math.floor(Math.random() * this.encounterConfig.spawnPoolSize + 1);
  }

  private static resolveEncounterConfig(): EncounterConfig {
    return {
      shinyOdds: PokeApiService.readPositiveInt(process.env.SHINY_ODDS, SHINY_ODDS),
      spawnPoolSize: PokeApiService.readPositiveInt(process.env.SPAWN_POOL_SIZE, TOTAL_OF_POKEMON),
    };
  }

  private static readPositiveInt(raw: string | undefined, fallback: number): number {
    if (raw === undefined) return fallback;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
  }
}
