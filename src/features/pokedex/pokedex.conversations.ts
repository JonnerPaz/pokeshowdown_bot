import type { AppContext, AppConversation } from "../../presentation/data/types.js";
import type { PokeApiService } from "../../presentation/services/pokeapi.service.js";
import type { UserDataSource } from "../../domain/datasource/user.datasource.js";
import { CONVERSATION_TIMEOUT_MS } from "../../domain/data/constants.js";
import { resolveLocale, t } from "../common/i18n.js";
import { escapeMarkdown } from "../common/stringHelper.js";
import { formatTypeBadges, renderStat } from "../common/pokemonFormat.js";

export interface PokedexConversationDeps {
  pokeApi: PokeApiService;
  userDataSource: UserDataSource;
}

export async function pokedexConversation(
  conv: AppConversation,
  ctx: AppContext,
  deps: PokedexConversationDeps,
) {
  const locale = resolveLocale(ctx);
  const rawText = ctx.message?.text ?? "";
  const parts = rawText.split(/\s+/).slice(1);
  let target = parts.join(" ").trim();

  if (!target) {
    await ctx.reply(t(locale, "pokedex.askPrompt"));
    const answer = await conv
      .waitFrom(ctx.from!.id, { maxMilliseconds: CONVERSATION_TIMEOUT_MS })
      .andFor(":text")
      .unless((c) => Boolean(c.message?.text?.startsWith("/")), { next: true });
    target = answer.message?.text?.trim() ?? "";
  }

  if (!target) {
    await ctx.reply(t(locale, "pokedex.cancelled"));
    return;
  }

  const entry = await conv.external(() => deps.pokeApi.getPokedexEntry(target));
  if (!entry) {
    await ctx.reply(t(locale, "pokedex.notFound", { target }));
    return;
  }

  const user = await conv.external(() => deps.userDataSource.findUserByTelegramId(ctx.from!.id));
  const owned = user?.pokemons.find((p) => p.name.toLowerCase() === entry.name.toLowerCase());
  const ownedStatus = owned
    ? t(locale, "pokedex.ownedStatus", {
        timesCaught: owned.timesCaught,
        shinyTag: owned.isShiny ? t(locale, "pokedex.shinyTag") : "",
      })
    : t(locale, "pokedex.notOwnedStatus");

  const formattedTypes = formatTypeBadges(entry.types);

  const totalStats =
    entry.stats.hp +
    entry.stats.attack +
    entry.stats.defense +
    entry.stats.specialAttack +
    entry.stats.specialDefense +
    entry.stats.speed;

  const caption = [
    t(locale, "pokedex.entryTitle", { id: String(entry.id).padStart(3, "0") }),
    `*${entry.name.toUpperCase()}*`,
    t(locale, "pokedex.typeLabel", { types: formattedTypes }),
    t(locale, "pokedex.heightWeightLabel", {
      height: entry.heightM.toFixed(1),
      weight: entry.weightKg.toFixed(1),
    }),
    t(locale, "pokedex.abilityLabel", { ability: entry.ability }),
    "",
    t(locale, "pokedex.statusLabel", { status: ownedStatus }),
    "",
    `_"${escapeMarkdown(entry.flavorText)}"_`,
    "",
    t(locale, "pokedex.baseStatsHeader"),
    `\`${renderStat(t(locale, "pokedex.statHp"), entry.stats.hp)}\``,
    `\`${renderStat(t(locale, "pokedex.statAttack"), entry.stats.attack)}\``,
    `\`${renderStat(t(locale, "pokedex.statDefense"), entry.stats.defense)}\``,
    `\`${renderStat(t(locale, "pokedex.statSpAtk"), entry.stats.specialAttack)}\``,
    `\`${renderStat(t(locale, "pokedex.statSpDef"), entry.stats.specialDefense)}\``,
    `\`${renderStat(t(locale, "pokedex.statSpeed"), entry.stats.speed)}\``,
    t(locale, "pokedex.totalLabel", { total: totalStats }),
  ].join("\n");

  try {
    if (entry.spriteUrl) {
      await ctx.api.sendPhoto(ctx.chat!.id, entry.spriteUrl, {
        caption,
        parse_mode: "Markdown",
      });
      return;
    }
  } catch {
    // photo delivery fallback
  }

  await ctx.reply(caption, { parse_mode: "Markdown" });
}
