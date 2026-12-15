import { Composer, InlineKeyboard } from "grammy";
import { CommandGroup } from "@grammyjs/commands";
import type { AppContext } from "../../presentation/data/types.js";
import type { PokemonDataSource } from "../../domain/datasource/pokemon.datasource.js";
import type { UserDataSource } from "../../domain/datasource/user.datasource.js";
import type { PokemonEntity } from "../../domain/entities/pokemon.entity.js";
import { EVOLVE_CAP } from "../../domain/data/constants.js";
import { BALL_CONFIGS, getBallUserField, getUserBallCount } from "../../domain/items/ballTypes.js";
import type { PokeApiService } from "../../presentation/services/pokeapi.service.js";
import { isGroupChat } from "../common/chatHelper.js";
import { registerFeatureCommand } from "../common/commandHelper.js";
import { resolveLocale, t, type BotLocale } from "../common/i18n.js";
import { escapeMarkdown } from "../common/stringHelper.js";
import type { GroupEncounterService } from "../pokemon/groupEncounter.service.js";
import { getPokemonLevel } from "../pokemon/pokemon.service.js";
import {
  buildBagKeyboard,
  buildCandyPokemonKeyboard,
  buildShopKeyboard,
  DAILY_COOLDOWN_MS,
  formatBagMessage,
  formatShopMessage,
  formatShopPurchaseReceipt,
  formatShortDuration,
  getShopRewardField,
  parseShopPurchaseArgs,
  processDailyClaim,
} from "./inventory.service.js";
import { findShopItemById, MAX_SHOP_QUANTITY, SHOP_MENU_TIMEOUT_MS } from "./shop.config.js";

export interface InventoryFeatureDeps {
  userDataSource: UserDataSource;
  pokemonDataSource?: PokemonDataSource | undefined;
  pokeApi?: PokeApiService | undefined;
  groupEncounterService?: GroupEncounterService | undefined;
  shopMenuTimeoutMs?: number | undefined;
}

export function createInventoryFeature(deps: InventoryFeatureDeps): Composer<AppContext> {
  const feature = new Composer<AppContext>();
  const commandGroup = new CommandGroup<AppContext>();
  const dailyInFlight = new Set<number>();
  const shopMenuTimeoutMs = deps.shopMenuTimeoutMs ?? SHOP_MENU_TIMEOUT_MS;
  const shopTimers = new Map<string, ReturnType<typeof setTimeout>>();

  const clearShopAutoDelete = (chatId: number, messageId: number): void => {
    const key = `${chatId}:${messageId}`;
    const existing = shopTimers.get(key);
    if (existing) {
      clearTimeout(existing);
      shopTimers.delete(key);
    }
  };

  const scheduleShopAutoDelete = (
    api: AppContext["api"],
    chatId: number,
    messageId: number,
  ): void => {
    clearShopAutoDelete(chatId, messageId);
    if (shopMenuTimeoutMs <= 0) return;
    const key = `${chatId}:${messageId}`;
    const timer = setTimeout(() => {
      shopTimers.delete(key);
      void api.deleteMessage(chatId, messageId).catch(() => {});
    }, shopMenuTimeoutMs);
    timer.unref?.();
    shopTimers.set(key, timer);
  };

  registerFeatureCommand(commandGroup, "BAG", async (ctx) => {
    if (!ctx.from) return;
    const locale = resolveLocale(ctx);
    const user = await deps.userDataSource.findUserByTelegramId(ctx.from.id);
    if (!user) {
      await ctx.reply(t(locale, "common.notRegistered"));
      return;
    }

    const message = formatBagMessage(user, new Date(), locale);
    const reply_markup = buildBagKeyboard(user, ctx.from.id, locale);
    await ctx.reply(message, {
      parse_mode: "Markdown",
      ...(reply_markup ? { reply_markup } : {}),
    });
  });

  registerFeatureCommand(commandGroup, "DAILY", async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;
    const locale = resolveLocale(ctx);

    if (dailyInFlight.has(userId)) {
      await ctx.reply(t(locale, "inventory.dailyInFlight"));
      return;
    }

    dailyInFlight.add(userId);
    try {
      const user = await deps.userDataSource.findUserByTelegramId(userId);
      if (!user) {
        await ctx.reply(t(locale, "common.notRegistered"));
        return;
      }

      const now = new Date();
      const result = processDailyClaim(user, now);
      if (!result.claimed) {
        await ctx.reply(
          t(locale, "inventory.dailyAlreadyClaimedMsg", {
            remaining: result.formattedRemaining,
          }),
        );
        return;
      }

      const claimed = await deps.userDataSource.claimDaily(userId, {
        now,
        cooldownMs: DAILY_COOLDOWN_MS,
        newStreak: result.newStreak,
        rewards: result.rewards,
      });
      if (!claimed) {
        const latest = await deps.userDataSource.findUserByTelegramId(userId);
        const latestResult = latest ? processDailyClaim(latest, now) : null;
        const remaining =
          latestResult && !latestResult.claimed
            ? latestResult.formattedRemaining
            : t(locale, "common.later");
        await ctx.reply(t(locale, "inventory.dailyAlreadyClaimedMsg", { remaining }));
        return;
      }

      const { rewards, newStreak } = result;
      const bonusLines: string[] = [];
      if (rewards.ultraballs > 0) {
        bonusLines.push(t(locale, "inventory.dailyUltraBonus", { count: rewards.ultraballs }));
      }
      if (rewards.masterballs > 0) {
        bonusLines.push(t(locale, "inventory.dailyMasterBonus", { count: rewards.masterballs }));
      }

      const bonusText = bonusLines.length > 0 ? `\n${bonusLines.join("\n")}` : "";

      await ctx.reply(
        t(locale, "inventory.dailyClaimedMessage", {
          streak: newStreak,
          pokeballs: rewards.pokeballs,
          greatballs: rewards.greatballs,
          bonusText,
        }),
        { parse_mode: "Markdown" },
      );
    } finally {
      dailyInFlight.delete(userId);
    }
  });

  registerFeatureCommand(commandGroup, "SHOP", async (ctx) => {
    if (!ctx.from) return;
    const locale = resolveLocale(ctx);
    const user = await deps.userDataSource.findUserByTelegramId(ctx.from.id);
    if (!user) {
      await ctx.reply(t(locale, "common.notRegistered"));
      return;
    }

    const parsed = parseShopPurchaseArgs(ctx.message?.text ?? "", locale);
    if (parsed.kind === "menu") {
      const sent = await ctx.reply(formatShopMessage(user, undefined, locale), {
        parse_mode: "Markdown",
        reply_markup: buildShopKeyboard(ctx.from.id, user, locale),
      });
      scheduleShopAutoDelete(ctx.api, sent.chat.id, sent.message_id);
      return;
    }

    if (parsed.kind === "error") {
      await ctx.reply(parsed.message);
      return;
    }

    const { item, quantity } = parsed;
    const costAmount = item.cost.amount * quantity;
    const rewardAmount = item.reward.amount * quantity;
    const costConfig = BALL_CONFIGS[item.cost.ballType];

    const updated = await deps.userDataSource.exchangeBalls(ctx.from.id, {
      costField: getBallUserField(item.cost.ballType),
      costAmount,
      rewardField: getShopRewardField(item),
      rewardAmount,
    });

    if (!updated) {
      const current = getUserBallCount(user, item.cost.ballType);
      await ctx.reply(
        t(locale, "inventory.shopNotEnoughCmd", {
          emoji: costConfig.emoji,
          name: costConfig.name,
          costAmount,
          current,
        }),
      );
      return;
    }

    await ctx.reply(formatShopPurchaseReceipt(updated, item, quantity, locale), {
      parse_mode: "Markdown",
    });
  });

  feature.callbackQuery(/^shop:buy:([^:]+):(?:(\d+):)?(\d+)$/, async (ctx) => {
    const itemId = ctx.match[1];
    const quantityRaw = ctx.match[2] ? Number(ctx.match[2]) : 1;
    const callerId = Number(ctx.match[3]);
    if (!ctx.from || !itemId) return;
    const locale = resolveLocale(ctx);

    if (ctx.from.id !== callerId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "inventory.shopNotYoursAlert"),
        show_alert: true,
      });
      return;
    }

    const item = findShopItemById(itemId);
    if (!item) {
      await ctx.answerCallbackQuery({
        text: t(locale, "inventory.shopUnknownItemAlert"),
        show_alert: true,
      });
      return;
    }

    if (!Number.isInteger(quantityRaw) || quantityRaw < 1 || quantityRaw > MAX_SHOP_QUANTITY) {
      await ctx.answerCallbackQuery({
        text: t(locale, "inventory.shopInvalidQtyAlert"),
        show_alert: true,
      });
      return;
    }

    const costAmount = item.cost.amount * quantityRaw;
    const rewardAmount = item.reward.amount * quantityRaw;
    const costConfig = BALL_CONFIGS[item.cost.ballType];
    const updated = await deps.userDataSource.exchangeBalls(ctx.from.id, {
      costField: getBallUserField(item.cost.ballType),
      costAmount,
      rewardField: getShopRewardField(item),
      rewardAmount,
    });

    if (!updated) {
      await ctx.answerCallbackQuery({
        text: t(locale, "inventory.shopNotEnoughAlert", {
          name: costConfig.name,
          costAmount,
          emoji: costConfig.emoji,
        }),
        show_alert: true,
      });
      return;
    }

    await ctx.answerCallbackQuery({
      text: t(locale, "inventory.shopPurchasedAlert", {
        rewardAmount,
        itemName: item.name,
      }),
    });

    const msgChatId = ctx.callbackQuery.message?.chat.id;
    const msgId = ctx.callbackQuery.message?.message_id;
    if (msgChatId !== undefined && msgId !== undefined) {
      scheduleShopAutoDelete(ctx.api, msgChatId, msgId);
    }

    const itemLabel =
      rewardAmount > 1 ? (item.id === "rare_candy" ? "Rare Candies" : `${item.name}s`) : item.name;
    await ctx
      .editMessageText(
        formatShopMessage(
          updated,
          t(locale, "inventory.shopExchangedStatus", {
            costAmount,
            costEmoji: costConfig.emoji,
            rewardAmount,
            rewardEmoji: item.emoji,
            itemLabel,
          }),
          locale,
        ),
        {
          parse_mode: "Markdown",
          reply_markup: buildShopKeyboard(ctx.from.id, updated, locale),
        },
      )
      .catch(() => {});
  });

  feature.callbackQuery(/^shop:close:(\d+)$/, async (ctx) => {
    const callerId = Number(ctx.match[1]);
    if (!ctx.from) return;
    const locale = resolveLocale(ctx);

    if (ctx.from.id !== callerId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "inventory.shopNotYoursAlert"),
        show_alert: true,
      });
      return;
    }

    const msgChatId = ctx.callbackQuery.message?.chat.id;
    const msgId = ctx.callbackQuery.message?.message_id;
    if (msgChatId !== undefined && msgId !== undefined) {
      clearShopAutoDelete(msgChatId, msgId);
    }

    await ctx.answerCallbackQuery({ text: t(locale, "inventory.shopClosedAlert") });

    if (msgChatId !== undefined && msgId !== undefined) {
      await ctx.api.deleteMessage(msgChatId, msgId).catch(async () => {
        await ctx
          .editMessageText(t(locale, "inventory.shopClosedMsg"), { parse_mode: "Markdown" })
          .catch(() => {});
      });
    }
  });

  async function applyRareCandyToPokemon(
    userId: number,
    pokemon: PokemonEntity,
    locale: BotLocale,
  ): Promise<{ text: string }> {
    if (!deps.pokemonDataSource) {
      return { text: t(locale, "common.genericError") };
    }

    const consumed = await deps.userDataSource.consumeItem(userId, "rareCandies");
    if (!consumed) {
      return { text: t(locale, "inventory.useNoCandy") };
    }

    const nextCaught = pokemon.timesCaught + 1;
    await deps.pokemonDataSource.updatePokemon(pokemon, { timesCaught: nextCaught });
    const displayName = escapeMarkdown(
      pokemon.nickname
        ? `${pokemon.nickname} (${pokemon.name.charAt(0).toUpperCase() + pokemon.name.slice(1)})`
        : pokemon.name.charAt(0).toUpperCase() + pokemon.name.slice(1),
    );
    const evolveNote = nextCaught >= EVOLVE_CAP ? t(locale, "inventory.useCandyEvolveNote") : "";
    return {
      text: t(locale, "inventory.useCandySuccess", {
        name: displayName,
        level: getPokemonLevel(nextCaught),
        timesCaught: nextCaught,
        evolveNote,
      }),
    };
  }

  async function triggerIncenseInGroup(
    ctx: AppContext,
    userId: number,
    username: string,
    locale: BotLocale,
  ): Promise<{ ok: boolean; message: string }> {
    if (!isGroupChat(ctx) || !ctx.chat) {
      return { ok: false, message: t(locale, "inventory.useIncenseGroupOnly") };
    }
    if (!deps.groupEncounterService || !deps.pokeApi) {
      return { ok: false, message: t(locale, "common.genericError") };
    }

    const chatId = ctx.chat.id;
    if (deps.groupEncounterService.hasActiveEncounter(chatId)) {
      return { ok: false, message: t(locale, "inventory.useIncenseActiveEncounter") };
    }

    const remainingMs = deps.groupEncounterService.getIncenseCooldownRemainingMs(chatId);
    if (remainingMs > 0) {
      return {
        ok: false,
        message: t(locale, "inventory.useIncenseCooldown", {
          remaining: formatShortDuration(remainingMs),
        }),
      };
    }

    const consumed = await deps.userDataSource.consumeItem(userId, "incenses");
    if (!consumed) {
      return { ok: false, message: t(locale, "inventory.useNoIncense") };
    }

    deps.groupEncounterService.recordIncenseUse(chatId);
    const spawnLocale =
      ctx.groupSettings?.language === "es" || ctx.groupSettings?.language === "en"
        ? ctx.groupSettings.language
        : locale;
    const timeoutMs = ctx.groupSettings
      ? ctx.groupSettings.encounterTimeoutMinutes * 60 * 1000
      : undefined;

    await deps.groupEncounterService.spawnGroupPokemon(
      ctx.api,
      chatId,
      { pokeApi: deps.pokeApi },
      {
        source: "incense",
        locale: spawnLocale,
        timeoutMs,
        triggeredByUsername: username,
      },
    );

    return { ok: true, message: t(locale, "inventory.useIncenseSuccess") };
  }

  // /use (/usar) command for Rare Candy & Incense
  registerFeatureCommand(commandGroup, "USE_ITEM", async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;
    const locale = resolveLocale(ctx);

    const user = await deps.userDataSource.findUserByTelegramId(userId);
    if (!user) {
      await ctx.reply(t(locale, "common.notRegistered"));
      return;
    }

    const tokens = (ctx.message?.text ?? "").trim().split(/\s+/).slice(1);
    const sub = tokens[0]?.toLowerCase() ?? "";
    const argRest = tokens.slice(1).join(" ").trim();

    if (sub === "incense" || sub === "lure" || sub === "incienso") {
      if (user.incenses <= 0) {
        await ctx.reply(t(locale, "inventory.useNoIncense"));
        return;
      }
      const res = await triggerIncenseInGroup(ctx, userId, user.username, locale);
      if (!res.ok) {
        await ctx.reply(res.message, { parse_mode: "Markdown" });
      }
      return;
    }

    if (sub === "candy" || sub === "rarecandy" || sub === "caramelo") {
      if (user.rareCandies <= 0) {
        await ctx.reply(t(locale, "inventory.useNoCandy"));
        return;
      }
      if (user.pokemons.length === 0) {
        await ctx.reply(t(locale, "inventory.useCandyNoPokemon"));
        return;
      }

      if (!argRest) {
        await ctx.reply(t(locale, "inventory.useCandyPickPrompt", { count: user.rareCandies }), {
          parse_mode: "Markdown",
          reply_markup: buildCandyPokemonKeyboard(user, userId, 0, locale),
        });
        return;
      }

      const lower = argRest.toLowerCase();
      const targetPokemon = user.pokemons.find(
        (p) => p.name.toLowerCase() === lower || p.nickname?.toLowerCase() === lower,
      );
      if (!targetPokemon) {
        await ctx.reply(t(locale, "inventory.useCandyNotFound", { query: argRest }));
        return;
      }

      const res = await applyRareCandyToPokemon(userId, targetPokemon, locale);
      await ctx.reply(res.text, { parse_mode: "Markdown" });
      return;
    }

    await ctx.reply(t(locale, "inventory.useUsage"), { parse_mode: "Markdown" });
  });

  // Quick-use buttons from /bag
  feature.callbackQuery(/^inv:use:(candy|incense):(\d+)$/, async (ctx) => {
    const kind = ctx.match[1] as "candy" | "incense";
    const callerId = Number(ctx.match[2]);
    if (!ctx.from) return;
    const locale = resolveLocale(ctx);

    if (ctx.from.id !== callerId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "inventory.useNotYoursAlert"),
        show_alert: true,
      });
      return;
    }

    const user = await deps.userDataSource.findUserByTelegramId(ctx.from.id);
    if (!user) return;

    if (kind === "incense") {
      if (user.incenses <= 0) {
        await ctx.answerCallbackQuery({
          text: t(locale, "inventory.useNoIncense"),
          show_alert: true,
        });
        return;
      }
      const res = await triggerIncenseInGroup(ctx, ctx.from.id, user.username, locale);
      await ctx.answerCallbackQuery({
        text: res.message.replace(/[*_`]/g, ""),
        show_alert: !res.ok,
      });
      return;
    }

    if (user.rareCandies <= 0) {
      await ctx.answerCallbackQuery({ text: t(locale, "inventory.useNoCandy"), show_alert: true });
      return;
    }
    if (user.pokemons.length === 0) {
      await ctx.answerCallbackQuery({
        text: t(locale, "inventory.useCandyNoPokemon"),
        show_alert: true,
      });
      return;
    }

    await ctx.answerCallbackQuery();
    await ctx.reply(t(locale, "inventory.useCandyPickPrompt", { count: user.rareCandies }), {
      parse_mode: "Markdown",
      reply_markup: buildCandyPokemonKeyboard(user, ctx.from.id, 0, locale),
    });
  });

  feature.callbackQuery(/^inv:candy:page:(\d+):(\d+)$/, async (ctx) => {
    const page = Number(ctx.match[1]);
    const callerId = Number(ctx.match[2]);
    if (!ctx.from) return;
    const locale = resolveLocale(ctx);

    if (ctx.from.id !== callerId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "inventory.useNotYoursAlert"),
        show_alert: true,
      });
      return;
    }

    const user = await deps.userDataSource.findUserByTelegramId(ctx.from.id);
    if (!user) return;

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageReplyMarkup({
        reply_markup: buildCandyPokemonKeyboard(user, ctx.from.id, page, locale),
      })
      .catch(() => {});
  });

  feature.callbackQuery(/^inv:candy:pick:(\d+):(\d+)$/, async (ctx) => {
    const pokemonId = Number(ctx.match[1]);
    const callerId = Number(ctx.match[2]);
    if (!ctx.from) return;
    const locale = resolveLocale(ctx);

    if (ctx.from.id !== callerId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "inventory.useNotYoursAlert"),
        show_alert: true,
      });
      return;
    }

    const user = await deps.userDataSource.findUserByTelegramId(ctx.from.id);
    if (!user) return;

    const pokemon = user.pokemons.find((p) => p.id === pokemonId);
    if (!pokemon) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notInCollectionAlert"),
        show_alert: true,
      });
      return;
    }

    const res = await applyRareCandyToPokemon(ctx.from.id, pokemon, locale);
    await ctx.answerCallbackQuery();
    await ctx
      .editMessageText(res.text, {
        parse_mode: "Markdown",
        reply_markup: new InlineKeyboard(),
      })
      .catch(() => {});
  });

  feature.callbackQuery(/^inv:candy:cancel:(\d+)$/, async (ctx) => {
    const callerId = Number(ctx.match[1]);
    if (!ctx.from) return;
    const locale = resolveLocale(ctx);

    if (ctx.from.id !== callerId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "inventory.useNotYoursAlert"),
        show_alert: true,
      });
      return;
    }

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageText(t(locale, "inventory.useCandyCancelled"), {
        reply_markup: new InlineKeyboard(),
      })
      .catch(() => {});
  });

  feature.use(commandGroup.middleware());
  return feature;
}
