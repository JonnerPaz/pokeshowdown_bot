import { Composer, InlineQueryResultBuilder } from "grammy";
import type { AppContext } from "../../presentation/data/types.js";
import type { PokeApiService } from "../../presentation/services/pokeapi.service.js";
import type { UserDataSource } from "../../domain/datasource/user.datasource.js";
import {
  formatInlinePokedexCard,
  formatInlineBuddyCard,
  formatInlineTeamCard,
} from "./inline.service.js";
import { resolveLocale, t } from "../common/i18n.js";
import { escapeMarkdown } from "../common/stringHelper.js";
import { getPokemonFrontSprite, getPokemonLevel } from "../pokemon/pokemon.service.js";

const FALLBACK_BUDDY_SPRITE =
  "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/25.png";

export interface InlineFeatureDeps {
  pokeApi: PokeApiService;
  userDataSource: UserDataSource;
}

export function createInlineFeature(deps: InlineFeatureDeps): Composer<AppContext> {
  const feature = new Composer<AppContext>();

  feature.on("inline_query", async (ctx) => {
    const rawQuery = ctx.inlineQuery.query.trim();
    const query = rawQuery.toLowerCase();
    const userId = ctx.from.id;
    const locale = query === "companero" || query === "equipo" ? "es" : resolveLocale(ctx);

    // 1. Buddy Query: @bot buddy / @bot companero
    if (query === "buddy" || query === "companero") {
      const user = await deps.userDataSource.findUserByTelegramId(userId);

      if (!user) {
        await ctx.answerInlineQuery(
          [
            InlineQueryResultBuilder.article(
              "unregistered_buddy",
              t(locale, "inline.unregisteredTitle"),
              {
                description: t(locale, "inline.unregisteredDesc"),
              },
            ).text(t(locale, "inline.unregisteredText")),
          ],
          { cache_time: 10, is_personal: true },
        );
        return;
      }

      const buddy = user.pokemons.find((p) => p.id === user.buddyPokemonId);
      if (!buddy) {
        await ctx.answerInlineQuery(
          [
            InlineQueryResultBuilder.article("no_buddy", t(locale, "inline.noBuddyTitle"), {
              description: t(locale, "inline.noBuddyDesc"),
            }).text(t(locale, "inline.noBuddyText")),
          ],
          { cache_time: 10, is_personal: true },
        );
        return;
      }

      const photoUrl =
        getPokemonFrontSprite(buddy) ||
        buddy.sprites.frontDefault ||
        buddy.sprites.frontShiny ||
        FALLBACK_BUDDY_SPRITE;

      const cardText = formatInlineBuddyCard(user, buddy, locale);
      const lvLabel = locale === "es" ? "Nv." : "Lv.";
      const title = `⭐ ${buddy.nickname ?? buddy.name.toUpperCase()} (${lvLabel} ${getPokemonLevel(buddy.timesCaught)})`;

      await ctx.answerInlineQuery(
        [
          InlineQueryResultBuilder.photo(`buddy_${buddy.id}`, photoUrl, {
            title,
            description: t(locale, "inline.buddyResultDesc", { username: user.username }),
            caption: cardText,
            parse_mode: "Markdown",
          }),
        ],
        { cache_time: 10, is_personal: true },
      );
      return;
    }

    // 2. Team / Party Query: @bot team / @bot party / @bot equipo
    if (query === "team" || query === "party" || query === "equipo") {
      const user = await deps.userDataSource.findUserByTelegramId(userId);

      if (!user) {
        await ctx.answerInlineQuery(
          [
            InlineQueryResultBuilder.article(
              "unregistered_team",
              t(locale, "inline.unregisteredTitle"),
              {
                description: t(locale, "inline.unregisteredDesc"),
              },
            ).text(t(locale, "inline.unregisteredText")),
          ],
          { cache_time: 10, is_personal: true },
        );
        return;
      }

      const teamCard = formatInlineTeamCard(user, locale);
      await ctx.answerInlineQuery(
        [
          InlineQueryResultBuilder.article(
            `team_${userId}`,
            t(locale, "inline.teamResultTitle", { username: user.username }),
            {
              description: t(locale, "inline.teamResultDesc", { owned: user.pokemons.length }),
            },
          ).text(teamCard, { parse_mode: "Markdown" }),
        ],
        { cache_time: 10, is_personal: true },
      );
      return;
    }

    // 3. Search Pokédex by Pokémon name or national ID: @bot <pokemon>
    if (query.length > 0) {
      try {
        const entry = await deps.pokeApi.getPokedexEntry(query);
        if (entry) {
          const cardText = formatInlinePokedexCard(entry, locale);
          const title = `#${entry.id} ${entry.name.charAt(0).toUpperCase() + entry.name.slice(1)}`;
          const description = t(locale, "inline.pokedexResultDesc", {
            types: entry.types.join(", "),
            ability: entry.ability,
          });

          if (entry.spriteUrl) {
            await ctx.answerInlineQuery(
              [
                InlineQueryResultBuilder.photo(`pkdx_${entry.id}`, entry.spriteUrl, {
                  title,
                  description,
                  caption: cardText,
                  parse_mode: "Markdown",
                }),
              ],
              { cache_time: 300 },
            );
          } else {
            await ctx.answerInlineQuery(
              [
                InlineQueryResultBuilder.article(`pkdx_${entry.id}`, title, {
                  description,
                }).text(cardText, { parse_mode: "Markdown" }),
              ],
              { cache_time: 300 },
            );
          }
          return;
        }
      } catch {
        // Fallback to not found
      }

      // No entry found
      const escapedQuery = escapeMarkdown(rawQuery);
      await ctx.answerInlineQuery(
        [
          InlineQueryResultBuilder.article(
            "not_found",
            t(locale, "inline.notFoundTitle", { query: rawQuery }),
            {
              description: t(locale, "inline.notFoundDesc"),
            },
          ).text(t(locale, "inline.notFoundText", { escapedQuery }), { parse_mode: "Markdown" }),
        ],
        { cache_time: 60 },
      );
      return;
    }

    // 4. Empty Query: Show guide and quick shortcuts
    const user = await deps.userDataSource.findUserByTelegramId(userId);
    const results = [];

    if (user && user.buddyPokemonId) {
      const buddy = user.pokemons.find((p) => p.id === user.buddyPokemonId);
      if (buddy) {
        const photoUrl =
          getPokemonFrontSprite(buddy) ||
          buddy.sprites.frontDefault ||
          buddy.sprites.frontShiny ||
          FALLBACK_BUDDY_SPRITE;
        results.push(
          InlineQueryResultBuilder.photo(`quick_buddy_${buddy.id}`, photoUrl, {
            title: t(locale, "inline.quickBuddyTitle", {
              name: buddy.nickname ?? buddy.name.toUpperCase(),
            }),
            description: t(locale, "inline.quickBuddyDesc", {
              level: getPokemonLevel(buddy.timesCaught),
            }),
            caption: formatInlineBuddyCard(user, buddy, locale),
            parse_mode: "Markdown",
          }),
        );
      }
    }

    if (user) {
      results.push(
        InlineQueryResultBuilder.article(
          "quick_team",
          t(locale, "inline.quickTeamTitle", { owned: user.pokemons.length }),
          {
            description: t(locale, "inline.quickTeamDesc"),
          },
        ).text(formatInlineTeamCard(user, locale), { parse_mode: "Markdown" }),
      );
    }

    results.push(
      InlineQueryResultBuilder.article("guide_search", t(locale, "inline.guideTitle"), {
        description: t(locale, "inline.guideDesc"),
      }).text(t(locale, "inline.guideText"), { parse_mode: "Markdown" }),
    );

    await ctx.answerInlineQuery(results, { cache_time: 10, is_personal: true });
  });

  return feature;
}
