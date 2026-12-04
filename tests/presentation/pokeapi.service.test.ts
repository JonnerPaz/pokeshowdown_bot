import { describe, expect, it, vi } from "vitest";
import { PokeApiService } from "../../src/presentation/services/pokeapi.service.js";
import { PokemonEntity } from "../../src/domain/entities/pokemon.entity.js";

function makeRawPokemon(name: string, speciesName: string, id = 487) {
  return {
    id,
    name,
    height: 45,
    weight: 7500,
    species: { name: speciesName, url: `https://pokeapi.co/api/v2/pokemon-species/${id}/` },
    types: [{ type: { name: "ghost" } }, { type: { name: "dragon" } }],
    abilities: [{ ability: { name: "pressure" } }],
    stats: [
      { stat: { name: "hp" }, base_stat: 150 },
      { stat: { name: "attack" }, base_stat: 100 },
      { stat: { name: "defense" }, base_stat: 120 },
      { stat: { name: "special-attack" }, base_stat: 100 },
      { stat: { name: "special-defense" }, base_stat: 120 },
      { stat: { name: "speed" }, base_stat: 90 },
    ],
    sprites: {
      front_default: `https://example.com/${name}.png`,
      front_shiny: `https://example.com/${name}-shiny.png`,
      back_default: `https://example.com/${name}-back.png`,
      back_shiny: `https://example.com/${name}-back-shiny.png`,
      other: {
        "official-artwork": {
          front_default: `https://example.com/${name}-art.png`,
        },
      },
    },
  };
}

describe("PokeApiService form-suffixed species resolution", () => {
  it("resolves species name for form-suffixed legendaries in getPokemonCaptureRate", async () => {
    const service = new PokeApiService();
    const internal = service as unknown as {
      api: {
        getPokemonByName: ReturnType<typeof vi.fn>;
        getPokemonSpeciesByName: ReturnType<typeof vi.fn>;
      };
    };

    internal.api.getPokemonByName = vi
      .fn()
      .mockResolvedValue(makeRawPokemon("giratina-altered", "giratina", 487));
    internal.api.getPokemonSpeciesByName = vi.fn().mockImplementation(async (name: string) => {
      if (name !== "giratina") throw new Error("404 Not Found");
      return { capture_rate: 3 };
    });

    const rate = await service.getPokemonCaptureRate("giratina-altered");
    expect(rate).toBe(3);
    expect(internal.api.getPokemonSpeciesByName).toHaveBeenCalledWith("giratina");
  });

  it("evolves form-suffixed pre-evolutions and resolves default variety for form-suffixed evolutions", async () => {
    const service = new PokeApiService();
    const internal = service as unknown as {
      api: {
        getPokemonByName: ReturnType<typeof vi.fn>;
        getPokemonSpeciesByName: ReturnType<typeof vi.fn>;
      };
      evolution: {
        getEvolutionChainById: ReturnType<typeof vi.fn>;
      };
    };

    internal.api.getPokemonByName = vi.fn().mockImplementation(async (name: string) => {
      if (name === "pumpkaboo-average") {
        return makeRawPokemon("pumpkaboo-average", "pumpkaboo", 710);
      }
      if (name === "gourgeist-average") {
        return makeRawPokemon("gourgeist-average", "gourgeist", 711);
      }
      throw new Error(`404 Not Found: ${name}`);
    });

    internal.api.getPokemonSpeciesByName = vi.fn().mockImplementation(async (name: string) => {
      if (name === "pumpkaboo") {
        return {
          name: "pumpkaboo",
          evolution_chain: { url: "https://pokeapi.co/api/v2/evolution-chain/366/" },
          varieties: [{ is_default: true, pokemon: { name: "pumpkaboo-average" } }],
        };
      }
      if (name === "gourgeist") {
        return {
          name: "gourgeist",
          evolution_chain: { url: "https://pokeapi.co/api/v2/evolution-chain/366/" },
          varieties: [{ is_default: true, pokemon: { name: "gourgeist-average" } }],
        };
      }
      throw new Error(`404 Not Found: ${name}`);
    });

    internal.evolution.getEvolutionChainById = vi.fn().mockResolvedValue({
      chain: {
        species: { name: "pumpkaboo" },
        evolves_to: [{ species: { name: "gourgeist" }, evolves_to: [] }],
      },
    });

    const pumpkaboo = new PokemonEntity({
      id: 1,
      name: "pumpkaboo-average",
      types: ["ghost", "grass"],
      ability: "pickup",
      isShiny: false,
      sprites: {
        frontDefault: "https://example.com/pumpkaboo.png",
        frontShiny: "https://example.com/pumpkaboo-shiny.png",
        backDefault: "https://example.com/pumpkaboo-back.png",
        backShiny: "https://example.com/pumpkaboo-back-shiny.png",
      },
      timesCaught: 5,
    });

    const evolved = await service.evolvePokemon(pumpkaboo);
    expect(evolved.name).toBe("gourgeist-average");
  });

  it("resolves base species queries and species lore in getPokedexEntry", async () => {
    const service = new PokeApiService();
    const internal = service as unknown as {
      api: {
        getPokemonByName: ReturnType<typeof vi.fn>;
        getPokemonById: ReturnType<typeof vi.fn>;
        getPokemonSpeciesByName: ReturnType<typeof vi.fn>;
      };
    };

    const rawGiratina = makeRawPokemon("giratina-altered", "giratina", 487);
    internal.api.getPokemonByName = vi.fn().mockImplementation(async (name: string) => {
      if (name === "giratina-altered") return rawGiratina;
      throw new Error(`404 Not Found: ${name}`);
    });
    internal.api.getPokemonById = vi.fn().mockResolvedValue(rawGiratina);
    internal.api.getPokemonSpeciesByName = vi.fn().mockImplementation(async (name: string) => {
      if (name !== "giratina") throw new Error(`404 Not Found: ${name}`);
      return {
        is_legendary: true,
        is_mythical: false,
        varieties: [{ is_default: true, pokemon: { name: "giratina-altered" } }],
        flavor_text_entries: [
          {
            language: { name: "en" },
            flavor_text: "A Pokémon that lives in the Distortion World.",
          },
        ],
      };
    });

    const byBaseName = await service.getPokedexEntry("giratina");
    expect(byBaseName).not.toBeNull();
    expect(byBaseName?.name).toBe("giratina-altered");
    expect(byBaseName?.isLegendary).toBe(true);
    expect(byBaseName?.flavorText).toContain("Distortion World");

    const byId = await service.getPokedexEntry(487);
    expect(byId?.isLegendary).toBe(true);
    expect(byId?.flavorText).toContain("Distortion World");
  });

  it("rejects hung PokéAPI requests after the configured requestTimeoutMs", async () => {
    const service = new PokeApiService({ requestTimeoutMs: 25 });
    const internal = service as unknown as {
      api: {
        getPokemonByName: ReturnType<typeof vi.fn>;
      };
    };

    internal.api.getPokemonByName = vi.fn().mockImplementation(() => new Promise(() => {}));

    await expect(service.createPokemon("pikachu")).rejects.toThrow(/timed out/i);
  });
});
