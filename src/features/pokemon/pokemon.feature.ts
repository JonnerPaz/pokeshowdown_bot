import { Composer, InlineKeyboard, InputMediaBuilder } from "grammy";
import { CommandGroup } from "@grammyjs/commands";
import { createConversation } from "@grammyjs/conversations";
import type { AppContext } from "../../presentation/data/types.js";
import type { PokemonConversationDeps } from "./pokemon.conversations.js";
import type { BallType } from "../../domain/items/ballTypes.js";
import { GroupEncounterService } from "./groupEncounter.service.js";
import {
  GENERATE_RESTRICTED_MESSAGE,
  pokemonSummaryConversation,
  generatePokemonConversation,
  evolvePokemonConversation,
  shinyPokemonConversation,
  tradeConversation,
  nicknameConversation,
} from "./pokemon.conversations.js";
import {
  buildBatchReleasePlan,
  decodeBoxFilter,
  filterBoxPokemons,
  formatBatchReleasePreview,
  formatBoxFilterSummary,
  formatPokemonCarouselCard,
  formatPartyRosterText,
  formatSwapPrompt,
  formatReleaseConfirmationPrompt,
  formatReleasePickPrompt,
  getReleaseReward,
  getPokemonFrontSprite,
  hasActiveBoxFilter,
  parseBoxFilterArgs,
  parseBoxFilterTokens,
  type BoxFilter,
} from "./pokemon.service.js";
import {
  createBatchReleaseKeyboard,
  createBoxTypePickerKeyboard,
  createPokemonCarouselKeyboard,
  createPartyRosterKeyboard,
  createSwapPartyKeyboard,
  createReleasePickKeyboard,
  createReleaseConfirmKeyboard,
  type ReleaseOrigin,
} from "./pokemon.keyboards.js";
import type { UserEntity } from "../../domain/entities/users.entity.js";
import { MAX_TEAM_PRESETS } from "../../domain/entities/teamPreset.entity.js";
import {
  createTeamPresetsKeyboard,
  formatTeamPresetsMessage,
  parseTeamCommand,
  resolvePresetTarget,
} from "./teamPreset.service.js";
import {
  GROUP_SCHEDULED_MAX_MISSED,
  GROUP_SCHEDULED_SPAWN_INTERVAL_MS,
  MAX_PKMN_PARTY,
} from "../../domain/data/constants.js";
import { isGroupChat } from "../common/chatHelper.js";
import {
  exitActiveConversations,
  registerFeatureCommand,
  registerFeatureConversationCommand,
} from "../common/commandHelper.js";
import { displayCommandError } from "../common/errorHandler.js";
import { escapeMarkdown, isAllowedDeveloperUsername } from "../common/stringHelper.js";

export function createPokemonFeature(deps: PokemonConversationDeps): Composer<AppContext> {
  const feature = new Composer<AppContext>();
  const commandGroup = new CommandGroup<AppContext>();

  const groupEncounterService = deps.groupEncounterService ?? new GroupEncounterService();
  const effectiveDeps: PokemonConversationDeps = {
    ...deps,
    groupEncounterService,
  };
  const GROUP_SYNC_THROTTLE_MS = 5 * 60 * 1000;
  const lastGroupSyncAt = new Map<number, number>();

  // Group chat lifecycle sync (bot added / removed)
  feature.on("my_chat_member", async (ctx, next) => {
    const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
    if (isGroup && effectiveDeps.groupChatDataSource) {
      const chatId = BigInt(ctx.chat.id);
      const status = ctx.myChatMember.new_chat_member.status;
      if (status === "member" || status === "administrator") {
        const title = "title" in ctx.chat ? ctx.chat.title : undefined;
        await effectiveDeps.groupChatDataSource
          .upsertGroup(chatId, { title })
          .catch((err) => console.error("groupChat.upsertGroup on join failed", { err }));
        lastGroupSyncAt.set(ctx.chat.id, Date.now());
      } else if (status === "left" || status === "kicked") {
        await effectiveDeps.groupChatDataSource
          .deleteGroup(chatId)
          .catch((err) => console.error("groupChat.deleteGroup on leave failed", { err }));
        lastGroupSyncAt.delete(ctx.chat.id);
      }
    }
    await next();
  });

  // Group chat spontaneous spawn tracking
  feature.on("message", async (ctx, next) => {
    const isGroup = ctx.chat?.type === "group" || ctx.chat?.type === "supergroup";
    if (isGroup && ctx.chat) {
      const chatIdNum = ctx.chat.id;
      const chatId = BigInt(chatIdNum);
      if (effectiveDeps.groupChatDataSource) {
        const now = Date.now();
        const lastSync = lastGroupSyncAt.get(chatIdNum) ?? 0;
        if (now - lastSync >= GROUP_SYNC_THROTTLE_MS) {
          lastGroupSyncAt.set(chatIdNum, now);
          const title = "title" in ctx.chat ? ctx.chat.title : undefined;
          await effectiveDeps.groupChatDataSource
            .upsertGroup(chatId, { title, touchMessage: true, resetMissed: true })
            .catch((err) => console.error("groupChat.upsertGroup on message failed", { err }));
        }
      }

      const shouldSpawn = groupEncounterService.trackMessage(chatIdNum, ctx.from?.id);
      if (shouldSpawn) {
        await groupEncounterService
          .spawnGroupPokemon(ctx.api, chatIdNum, { pokeApi: deps.pokeApi })
          .then(async () => {
            effectiveDeps.metrics?.recordEvent("group_spawn");
            if (effectiveDeps.groupChatDataSource) {
              await effectiveDeps.groupChatDataSource
                .recordSpawn(chatId, new Date())
                .catch((err) => console.error("groupChat.recordSpawn failed", { err }));
            }
          })
          .catch((err) => {
            console.error("Spontaneous group spawn failed:", err);
          });
      }
    }
    await next();
  });

  // Group catch callback query listener
  feature.callbackQuery(
    /^gcatch:([a-zA-Z0-9_-]+):(pokeball|greatball|ultraball|masterball)$/,
    async (ctx) => {
      const encounterId = ctx.match[1]!;
      const ballType = ctx.match[2]! as BallType;
      await groupEncounterService.handleGroupCatchAttempt(
        ctx,
        encounterId,
        ballType,
        effectiveDeps,
      );
    },
  );

  function buildBoxView(user: UserEntity, filter: BoxFilter, targetIndex: number) {
    const filtered = filterBoxPokemons(user.box, filter);
    if (filtered.length === 0) return null;

    const safeIndex = ((targetIndex % filtered.length) + filtered.length) % filtered.length;
    const currentPokemon = filtered[safeIndex]!;
    const spriteUrl = getPokemonFrontSprite(currentPokemon);
    const filterSummary = formatBoxFilterSummary(filter);
    const baseCaption = formatPokemonCarouselCard(
      currentPokemon,
      user,
      safeIndex,
      filtered.length,
      "box",
    );
    const caption = filterSummary ? `🔍 *Filter:* ${filterSummary}\n\n${baseCaption}` : baseCaption;
    const reply_markup = createPokemonCarouselKeyboard(user, safeIndex, "box", filter, filtered);
    return { spriteUrl, caption, reply_markup };
  }

  // Filtered Box Carousel Navigation
  feature.callbackQuery(/^pkmn:b:nav:(\d+):([^:]*):(\d+)$/, async (ctx) => {
    const targetIndex = Number(ctx.match[1]);
    const filter = decodeBoxFilter(ctx.match[2] ?? "");
    const targetUserId = ctx.match[3]!;
    if (String(ctx.from?.id) !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This is not your Pokémon storage! Use /box to view your own.",
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user) return;

    const view = buildBoxView(user, filter, targetIndex);
    if (!view) {
      await ctx.answerCallbackQuery({
        text: "📦 No Pokémon match the active filter.",
        show_alert: true,
      });
      return;
    }

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageMedia(
        InputMediaBuilder.photo(view.spriteUrl, { caption: view.caption, parse_mode: "Markdown" }),
        { reply_markup: view.reply_markup },
      )
      .catch(() => {});
  });

  // Toggle Shiny Filter in Box
  feature.callbackQuery(/^pkmn:b:sh:([^:]*):(\d+)$/, async (ctx) => {
    const filter = decodeBoxFilter(ctx.match[1] ?? "");
    const targetUserId = ctx.match[2]!;
    if (String(ctx.from?.id) !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This is not your Pokémon storage!",
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user) return;

    const nextFilter: BoxFilter = {
      ...filter,
      shiny: filter.shiny === true ? undefined : true,
    };
    const view = buildBoxView(user, nextFilter, 0);
    if (!view) {
      await ctx.answerCallbackQuery({
        text: "✨ No Shiny Pokémon in your Box match the current filter!",
        show_alert: true,
      });
      return;
    }

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageMedia(
        InputMediaBuilder.photo(view.spriteUrl, { caption: view.caption, parse_mode: "Markdown" }),
        { reply_markup: view.reply_markup },
      )
      .catch(() => {});
  });

  // Open Type Filter Picker in Box
  feature.callbackQuery(/^pkmn:b:types:([^:]*):(\d+)$/, async (ctx) => {
    const filter = decodeBoxFilter(ctx.match[1] ?? "");
    const targetUserId = ctx.match[2]!;
    if (String(ctx.from?.id) !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This is not your Pokémon storage!",
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user) return;

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageCaption({
        caption: "🏷️ *Select a Type to filter your Storage Box:*",
        parse_mode: "Markdown",
        reply_markup: createBoxTypePickerKeyboard(user, filter),
      })
      .catch(() => {});
  });

  // Apply Type Filter in Box
  feature.callbackQuery(/^pkmn:b:type:([^:]*):([^:]*):(\d+)$/, async (ctx) => {
    const selectedType = ctx.match[1] ?? "";
    const filter = decodeBoxFilter(ctx.match[2] ?? "");
    const targetUserId = ctx.match[3]!;
    if (String(ctx.from?.id) !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This is not your Pokémon storage!",
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user) return;

    const nextFilter: BoxFilter = {
      ...filter,
      type: selectedType || undefined,
    };
    const view = buildBoxView(user, nextFilter, 0);
    if (!view) {
      await ctx.answerCallbackQuery({
        text: "🏷️ No Pokémon match that type + filter combination!",
        show_alert: true,
      });
      return;
    }

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageMedia(
        InputMediaBuilder.photo(view.spriteUrl, { caption: view.caption, parse_mode: "Markdown" }),
        { reply_markup: view.reply_markup },
      )
      .catch(() => {});
  });

  // Reset Box Filters
  feature.callbackQuery(/^pkmn:b:clr:(\d+)$/, async (ctx) => {
    const targetUserId = ctx.match[1]!;
    if (String(ctx.from?.id) !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This is not your Pokémon storage!",
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user) return;

    const view = buildBoxView(user, {}, 0);
    if (!view) {
      await ctx.answerCallbackQuery({
        text: "📦 Your Storage Box is empty!",
        show_alert: true,
      });
      return;
    }

    await ctx.answerCallbackQuery({ text: "🔄 Filters cleared!" });
    if (ctx.callbackQuery.message?.photo) {
      await ctx
        .editMessageMedia(
          InputMediaBuilder.photo(view.spriteUrl, {
            caption: view.caption,
            parse_mode: "Markdown",
          }),
          { reply_markup: view.reply_markup },
        )
        .catch(() => {});
    } else {
      await ctx.replyWithPhoto(view.spriteUrl, {
        caption: view.caption,
        parse_mode: "Markdown",
        reply_markup: view.reply_markup,
      });
    }
  });

  // Batch Release Preview (Safe mode, excluding shinies) & Shiny-Included Prompt
  feature.callbackQuery(/^pkmn:b:(rel|relall):([^:]*):(\d+)$/, async (ctx) => {
    const includeShinies = ctx.match[1] === "relall";
    const filter = decodeBoxFilter(ctx.match[2] ?? "");
    const targetUserId = ctx.match[3]!;
    if (String(ctx.from?.id) !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This is not your Pokémon storage!",
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user) return;

    const plan = buildBatchReleasePlan(user, filter, includeShinies);
    if (plan.releasable.length === 0 && plan.skippedShinies.length === 0) {
      await ctx.answerCallbackQuery({
        text: "🛡️ No eligible Pokémon to release (Buddy and last Pokémon are protected).",
        show_alert: true,
      });
      return;
    }

    const previewText = formatBatchReleasePreview(plan, filter, includeShinies);
    const reply_markup = createBatchReleaseKeyboard(plan, filter, includeShinies, targetUserId);

    await ctx.answerCallbackQuery();
    if (ctx.callbackQuery.message?.photo) {
      await ctx
        .editMessageCaption({ caption: previewText, parse_mode: "Markdown", reply_markup })
        .catch(() => {});
    } else {
      await ctx
        .editMessageText(previewText, { parse_mode: "Markdown", reply_markup })
        .catch(() => {});
    }
  });

  // Execute Batch Release
  feature.callbackQuery(/^pkmn:b:reldo:(safe|all):([^:]*):(\d+)$/, async (ctx) => {
    const includeShinies = ctx.match[1] === "all";
    const filter = decodeBoxFilter(ctx.match[2] ?? "");
    const targetUserId = ctx.match[3]!;
    if (String(ctx.from?.id) !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This is not your Pokémon storage!",
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user || user.id === null) return;

    const plan = buildBatchReleasePlan(user, filter, includeShinies);
    if (plan.releasable.length === 0) {
      await ctx.answerCallbackQuery({
        text: "🛡️ No eligible Pokémon left to release.",
        show_alert: true,
      });
      return;
    }

    const ids = plan.releasable.map((p) => p.id!);
    const deletedCount = await effectiveDeps.pokemonDataSource.deletePokemonsBatch(ids, user.id);
    if (deletedCount === 0) {
      await ctx.answerCallbackQuery({
        text: "Pokémon already released or not found!",
        show_alert: true,
      });
      return;
    }

    const rewardedPokemon = plan.releasable.slice(0, deletedCount);
    let pokeballs = 0;
    let greatballs = 0;
    for (const p of rewardedPokemon) {
      const reward = getReleaseReward(p);
      pokeballs += reward.pokeballs;
      greatballs += reward.greatballs;
    }

    await effectiveDeps.userDataSource.addBalls(ctx.from!.id, { pokeballs, greatballs });

    const rewardParts = [`+${pokeballs} 🔴 Pokéballs`];
    if (greatballs > 0) {
      rewardParts.push(`+${greatballs} 🔵 Great Balls`);
    }

    const resultText =
      `👋 *Batch Release Complete!*\n\n` +
      `Released *${deletedCount}* Pokémon from your Storage Box.\n` +
      `🎁 *Professor Oak's Grant:* ${rewardParts.join(" & ")}`;

    await ctx.answerCallbackQuery({ text: `Released ${deletedCount} Pokémon!` });
    if (ctx.callbackQuery.message?.photo) {
      await ctx
        .editMessageCaption({
          caption: resultText,
          parse_mode: "Markdown",
          reply_markup: new InlineKeyboard(),
        })
        .catch(() => {});
    } else {
      await ctx
        .editMessageText(resultText, {
          parse_mode: "Markdown",
          reply_markup: new InlineKeyboard(),
        })
        .catch(() => {});
    }
  });

  // Carousel Navigation callback listener (supports party and box modes)
  feature.callbackQuery(/^pkmn:nav:(?:(party|box):)?(\d+):(\d+)$/, async (ctx) => {
    const viewMode = (ctx.match[1] as "party" | "box") ?? "party";
    const targetIndex = Number(ctx.match[2]);
    const targetUserId = ctx.match[3]!;
    const callerId = String(ctx.from?.id);

    if (callerId !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This is not your Pokémon party! Use /pokemons or /box to view your own.",
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user) {
      await ctx.answerCallbackQuery({ text: "User not registered!", show_alert: true });
      return;
    }

    const list =
      viewMode === "party" ? (user.party.length > 0 ? user.party : user.pokemons) : user.box;
    if (list.length === 0) {
      await ctx.answerCallbackQuery({
        text: viewMode === "box" ? "📦 Storage Box is empty!" : "🎒 Party is empty!",
        show_alert: true,
      });
      return;
    }

    const safeIndex = ((targetIndex % list.length) + list.length) % list.length;
    const currentPokemon = list[safeIndex]!;
    const spriteUrl = getPokemonFrontSprite(currentPokemon);
    const caption = formatPokemonCarouselCard(
      currentPokemon,
      user,
      safeIndex,
      list.length,
      viewMode,
    );
    const reply_markup = createPokemonCarouselKeyboard(user, safeIndex, viewMode);

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageMedia(InputMediaBuilder.photo(spriteUrl, { caption, parse_mode: "Markdown" }), {
        reply_markup,
      })
      .catch(() => {});
  });

  // Carousel View Mode Switch callback listener (Party <-> Box)
  feature.callbackQuery(/^pkmn:switch:(party|box):(\d+):(\d+)$/, async (ctx) => {
    const viewMode = ctx.match[1] as "party" | "box";
    const targetIndex = Number(ctx.match[2]);
    const targetUserId = ctx.match[3]!;
    const callerId = String(ctx.from?.id);

    if (callerId !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This is not your Pokémon storage! Use /pokemons or /box to view your own.",
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user) return;

    const list =
      viewMode === "party" ? (user.party.length > 0 ? user.party : user.pokemons) : user.box;
    if (list.length === 0) {
      await ctx.answerCallbackQuery({
        text: viewMode === "box" ? "📦 Storage Box is currently empty!" : "🎒 Party is empty!",
        show_alert: true,
      });
      return;
    }

    const safeIndex = ((targetIndex % list.length) + list.length) % list.length;
    const currentPokemon = list[safeIndex]!;
    const spriteUrl = getPokemonFrontSprite(currentPokemon);
    const caption = formatPokemonCarouselCard(
      currentPokemon,
      user,
      safeIndex,
      list.length,
      viewMode,
    );
    const reply_markup = createPokemonCarouselKeyboard(user, safeIndex, viewMode);

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageMedia(InputMediaBuilder.photo(spriteUrl, { caption, parse_mode: "Markdown" }), {
        reply_markup,
      })
      .catch(() => {});
  });

  // Carousel Buddy Set callback listener
  feature.callbackQuery(/^pkmn:buddy:(\d+):(\d+)(?::(party|box))?:(\d+)$/, async (ctx) => {
    const pokemonId = Number(ctx.match[1]);
    const currentIndex = Number(ctx.match[2]);
    const viewMode = (ctx.match[3] as "party" | "box") ?? "party";
    const targetUserId = ctx.match[4]!;
    const callerId = String(ctx.from?.id);

    if (callerId !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This is not your Pokémon party! Use /pokemons to view your own.",
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user || user.pokemons.length === 0) return;

    const targetPokemon = user.pokemons.find((p) => p.id === pokemonId);
    if (!targetPokemon) {
      await ctx.answerCallbackQuery({
        text: "Pokémon not found in your collection!",
        show_alert: true,
      });
      return;
    }

    user.buddyPokemonId = pokemonId;
    await effectiveDeps.userDataSource.updateUser(user, { buddyPokemonId: pokemonId });

    const list =
      viewMode === "party" ? (user.party.length > 0 ? user.party : user.pokemons) : user.box;
    const safeIndex = ((currentIndex % list.length) + list.length) % list.length;
    const currentPokemon = list[safeIndex]!;
    const caption = formatPokemonCarouselCard(
      currentPokemon,
      user,
      safeIndex,
      list.length,
      viewMode,
    );
    const reply_markup = createPokemonCarouselKeyboard(user, safeIndex, viewMode);

    const pName =
      targetPokemon.nickname ??
      targetPokemon.name.charAt(0).toUpperCase() + targetPokemon.name.slice(1);

    await ctx.answerCallbackQuery({
      text: `⭐ ${pName} is now your active companion buddy!`,
      show_alert: false,
    });

    await ctx.editMessageCaption({ caption, parse_mode: "Markdown", reply_markup }).catch(() => {});
  });

  // Deposit party Pokémon into PC Storage Box
  feature.callbackQuery(/^pkmn:deposit:(\d+):(\d+)$/, async (ctx) => {
    const pokemonId = Number(ctx.match[1]);
    const targetUserId = ctx.match[2]!;
    const callerId = String(ctx.from?.id);

    if (callerId !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This is not your Pokémon party!",
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user || user.id === null) return;

    if (!user.party.some((p) => p.id === pokemonId)) {
      await ctx.answerCallbackQuery({
        text: "Pokémon not found in your battle party!",
        show_alert: true,
      });
      return;
    }

    const targetPokemon = user.party.find((p) => p.id === pokemonId);
    if (!targetPokemon) {
      await ctx.answerCallbackQuery({
        text: "Pokémon not found in your battle party!",
        show_alert: true,
      });
      return;
    }

    if (user.party.length <= 1) {
      await ctx.answerCallbackQuery({
        text: "🚫 You cannot deposit your last party Pokémon! Keep at least 1 in your party.",
        show_alert: true,
      });
      return;
    }

    await effectiveDeps.pokemonDataSource.setPokemonPartyStatus(pokemonId, false, user.id);
    const refreshed = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!refreshed || refreshed.party.length === 0) return;

    const currentPokemon = refreshed.party[0]!;
    const spriteUrl = getPokemonFrontSprite(currentPokemon);
    const caption = formatPokemonCarouselCard(
      currentPokemon,
      refreshed,
      0,
      refreshed.party.length,
      "party",
    );
    const reply_markup = createPokemonCarouselKeyboard(refreshed, 0, "party");

    await ctx.answerCallbackQuery({
      text: "⬇️ Pokémon sent to your PC Storage Box! 📦",
      show_alert: false,
    });

    await ctx
      .editMessageMedia(InputMediaBuilder.photo(spriteUrl, { caption, parse_mode: "Markdown" }), {
        reply_markup,
      })
      .catch(() => {});
  });

  // Withdraw boxed Pokémon into active Battle Party
  feature.callbackQuery(/^pkmn:withdraw:(\d+):(\d+)$/, async (ctx) => {
    const pokemonId = Number(ctx.match[1]);
    const targetUserId = ctx.match[2]!;
    const callerId = String(ctx.from?.id);

    if (callerId !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This is not your Pokémon box!",
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user || user.id === null) return;

    if (!user.box.some((p) => p.id === pokemonId)) {
      await ctx.answerCallbackQuery({
        text: "Boxed Pokémon not found!",
        show_alert: true,
      });
      return;
    }

    const targetPokemon = user.box.find((p) => p.id === pokemonId);
    if (!targetPokemon) {
      await ctx.answerCallbackQuery({
        text: "Pokémon not found in your Storage Box!",
        show_alert: true,
      });
      return;
    }

    if (user.party.length >= MAX_PKMN_PARTY) {
      await ctx.answerCallbackQuery({
        text: "🚫 Your battle party is already full (6/6)! Use Swap instead.",
        show_alert: true,
      });
      return;
    }

    await effectiveDeps.pokemonDataSource.setPokemonPartyStatus(pokemonId, true, user.id);
    const refreshed = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!refreshed) return;

    await ctx.answerCallbackQuery({
      text: "⬆️ Pokémon moved into your active Battle Party! ✨",
      show_alert: false,
    });

    if (refreshed.box.length > 0) {
      const currentPokemon = refreshed.box[0]!;
      const spriteUrl = getPokemonFrontSprite(currentPokemon);
      const caption = formatPokemonCarouselCard(
        currentPokemon,
        refreshed,
        0,
        refreshed.box.length,
        "box",
      );
      const reply_markup = createPokemonCarouselKeyboard(refreshed, 0, "box");
      await ctx
        .editMessageMedia(InputMediaBuilder.photo(spriteUrl, { caption, parse_mode: "Markdown" }), {
          reply_markup,
        })
        .catch(() => {});
    } else {
      const currentPokemon = refreshed.party[0]!;
      const spriteUrl = getPokemonFrontSprite(currentPokemon);
      const caption = formatPokemonCarouselCard(
        currentPokemon,
        refreshed,
        0,
        refreshed.party.length,
        "party",
      );
      const reply_markup = createPokemonCarouselKeyboard(refreshed, 0, "party");
      await ctx
        .editMessageMedia(InputMediaBuilder.photo(spriteUrl, { caption, parse_mode: "Markdown" }), {
          reply_markup,
        })
        .catch(() => {});
    }
  });

  // Pick party member to swap with boxed Pokémon
  feature.callbackQuery(/^pkmn:swap:pick:(\d+):(\d+)$/, async (ctx) => {
    const boxPokemonId = Number(ctx.match[1]);
    const targetUserId = ctx.match[2]!;
    const callerId = String(ctx.from?.id);

    if (callerId !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This is not your Pokémon box!",
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user) return;

    const boxPokemon = user.box.find((p) => p.id === boxPokemonId);
    if (!boxPokemon) {
      await ctx.answerCallbackQuery({ text: "Boxed Pokémon not found!", show_alert: true });
      return;
    }

    const caption = formatSwapPrompt(boxPokemon);
    const reply_markup = createSwapPartyKeyboard(boxPokemonId, user.party, targetUserId);

    await ctx.answerCallbackQuery();
    await ctx.editMessageCaption({ caption, parse_mode: "Markdown", reply_markup }).catch(() => {});
  });

  // Execute atomic swap between boxed Pokémon and party Pokémon
  feature.callbackQuery(/^pkmn:swap:do:(\d+):(\d+):(\d+)$/, async (ctx) => {
    const boxPokemonId = Number(ctx.match[1]);
    const partyPokemonId = Number(ctx.match[2]);
    const targetUserId = ctx.match[3]!;
    const callerId = String(ctx.from?.id);

    if (callerId !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This is not your Pokémon box!",
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user || user.id === null) return;

    if (
      !user.box.some((p) => p.id === boxPokemonId) ||
      !user.party.some((p) => p.id === partyPokemonId)
    ) {
      await ctx.answerCallbackQuery({
        text: "Selected Pokémon are no longer in the expected party/box slots!",
        show_alert: true,
      });
      return;
    }

    await effectiveDeps.pokemonDataSource.swapPokemonPartyStatus(
      boxPokemonId,
      partyPokemonId,
      user.id,
    );
    const refreshed = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!refreshed || refreshed.party.length === 0) return;

    await ctx.answerCallbackQuery({
      text: "🔄 Successfully swapped Pokémon! ✨",
      show_alert: false,
    });

    const targetIdx = refreshed.party.findIndex((p) => p.id === boxPokemonId);
    const safeIdx = targetIdx !== -1 ? targetIdx : 0;
    const currentPokemon = refreshed.party[safeIdx]!;
    const spriteUrl = getPokemonFrontSprite(currentPokemon);
    const caption = formatPokemonCarouselCard(
      currentPokemon,
      refreshed,
      safeIdx,
      refreshed.party.length,
      "party",
    );
    const reply_markup = createPokemonCarouselKeyboard(refreshed, safeIdx, "party");

    await ctx
      .editMessageMedia(InputMediaBuilder.photo(spriteUrl, { caption, parse_mode: "Markdown" }), {
        reply_markup,
      })
      .catch(() => {});
  });

  // Cancel Release from /release text picker
  feature.callbackQuery(/^pkmn:rel:cancel:(\d+)$/, async (ctx) => {
    const targetUserId = ctx.match[1]!;
    if (String(ctx.from?.id) !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This is not your Pokémon party!",
        show_alert: true,
      });
      return;
    }

    await ctx.answerCallbackQuery({ text: "Release cancelled." });
    await ctx
      .editMessageText("👋 Release cancelled.", { reply_markup: new InlineKeyboard() })
      .catch(() => {});
  });

  // Release Confirmation Prompt callback listener
  feature.callbackQuery(/^pkmn:rel:ask:(\d+):(\d+):(party|box|list):(\d+)$/, async (ctx) => {
    const pokemonId = Number(ctx.match[1]);
    const currentIndex = Number(ctx.match[2]);
    const viewMode = ctx.match[3] as ReleaseOrigin;
    const targetUserId = ctx.match[4]!;
    const callerId = String(ctx.from?.id);

    if (callerId !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This is not your Pokémon party! Use /pokemons or /box to view your own.",
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user) return;

    if (user.pokemons.length <= 1) {
      await ctx.answerCallbackQuery({
        text: "🚫 You cannot release your only Pokémon! You must keep at least 1 companion with you.",
        show_alert: true,
      });
      return;
    }

    const targetPokemon = user.pokemons.find((p) => p.id === pokemonId);
    if (!targetPokemon) {
      await ctx.answerCallbackQuery({
        text: "Pokémon not found in your collection!",
        show_alert: true,
      });
      return;
    }

    const caption = formatReleaseConfirmationPrompt(targetPokemon);
    const reply_markup = createReleaseConfirmKeyboard(
      pokemonId,
      currentIndex,
      viewMode,
      targetUserId,
    );

    await ctx.answerCallbackQuery();
    if (viewMode === "list") {
      await ctx.editMessageText(caption, { parse_mode: "Markdown", reply_markup }).catch(() => {});
    } else {
      await ctx
        .editMessageCaption({ caption, parse_mode: "Markdown", reply_markup })
        .catch(() => {});
    }
  });

  // Execute Release and Grant Pokéball Rewards callback listener
  feature.callbackQuery(/^pkmn:rel:do:(\d+):(\d+):(party|box|list):(\d+)$/, async (ctx) => {
    const pokemonId = Number(ctx.match[1]);
    const currentIndex = Number(ctx.match[2]);
    const viewMode = ctx.match[3] as ReleaseOrigin;
    const targetUserId = ctx.match[4]!;
    const callerId = String(ctx.from?.id);

    if (callerId !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This is not your Pokémon party!",
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user || user.id === null) return;

    if (user.pokemons.length <= 1) {
      await ctx.answerCallbackQuery({
        text: "🚫 You cannot release your only Pokémon!",
        show_alert: true,
      });
      return;
    }

    const targetPokemon = user.pokemons.find((p) => p.id === pokemonId);
    if (!targetPokemon) {
      await ctx.answerCallbackQuery({
        text: "Pokémon already released or not found!",
        show_alert: true,
      });
      return;
    }

    const deleted = await effectiveDeps.pokemonDataSource.deletePokemon(pokemonId, user.id);
    if (!deleted) {
      await ctx.answerCallbackQuery({
        text: "Pokémon already released or not found!",
        show_alert: true,
      });
      return;
    }

    const reward = getReleaseReward(targetPokemon);
    await effectiveDeps.userDataSource.addBalls(ctx.from!.id, {
      pokeballs: reward.pokeballs,
      greatballs: reward.greatballs,
    });

    const pName =
      targetPokemon.nickname ??
      targetPokemon.name.charAt(0).toUpperCase() + targetPokemon.name.slice(1);

    await ctx.answerCallbackQuery({
      text: `👋 Bye-bye, ${pName}! Professor Oak rewarded you with ${reward.text}! 🎒`,
      show_alert: true,
    });

    const refreshed = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!refreshed || refreshed.pokemons.length === 0) return;

    if (viewMode === "list") {
      if (refreshed.pokemons.length <= 1) {
        await ctx
          .editMessageText(
            `👋 Released *${escapeMarkdown(pName)}*! Professor Oak rewarded you with ${reward.text}.`,
            { parse_mode: "Markdown", reply_markup: new InlineKeyboard() },
          )
          .catch(() => {});
      } else {
        await ctx
          .editMessageText(formatReleasePickPrompt(), {
            parse_mode: "Markdown",
            reply_markup: createReleasePickKeyboard(refreshed),
          })
          .catch(() => {});
      }
      return;
    }

    const list =
      viewMode === "party"
        ? refreshed.party.length > 0
          ? refreshed.party
          : refreshed.box
        : refreshed.box.length > 0
          ? refreshed.box
          : refreshed.party;
    const targetMode =
      viewMode === "party"
        ? refreshed.party.length > 0
          ? "party"
          : "box"
        : refreshed.box.length > 0
          ? "box"
          : "party";

    const safeIndex = ((currentIndex % list.length) + list.length) % list.length;
    const currentPokemon = list[safeIndex]!;
    const spriteUrl = getPokemonFrontSprite(currentPokemon);
    const caption = formatPokemonCarouselCard(
      currentPokemon,
      refreshed,
      safeIndex,
      list.length,
      targetMode,
    );
    const reply_markup = createPokemonCarouselKeyboard(refreshed, safeIndex, targetMode);

    await ctx
      .editMessageMedia(InputMediaBuilder.photo(spriteUrl, { caption, parse_mode: "Markdown" }), {
        reply_markup,
      })
      .catch(() => {});
  });

  // Carousel Roster Overview callback listener
  feature.callbackQuery(/^pkmn:roster:(\d+):(\d+)$/, async (ctx) => {
    const currentIndex = Number(ctx.match[1]);
    const targetUserId = ctx.match[2]!;
    const callerId = String(ctx.from?.id);

    if (callerId !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This is not your Pokémon party! Use /pokemons to view your own.",
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user || user.pokemons.length === 0) return;

    const rosterCaption = formatPartyRosterText(user);
    const reply_markup = createPartyRosterKeyboard(user, currentIndex);

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageCaption({
        caption: rosterCaption,
        parse_mode: "Markdown",
        reply_markup,
      })
      .catch(() => {});
  });

  // No-op callback listener (e.g. for page indicator buttons)
  feature.callbackQuery("pkmn:noop", async (ctx) => {
    await ctx.answerCallbackQuery();
  });

  // Mount conversations
  feature.use(
    createConversation<AppContext, AppContext>(
      (conv, ctx) => pokemonSummaryConversation(conv, ctx, effectiveDeps),
      { id: "pokemonSummary", parallel: true },
    ),
  );
  feature.use(
    createConversation<AppContext, AppContext>(
      (conv, ctx) => generatePokemonConversation(conv, ctx, effectiveDeps),
      { id: "generatePokemon", parallel: true },
    ),
  );
  feature.use(
    createConversation<AppContext, AppContext>(
      (conv, ctx) => evolvePokemonConversation(conv, ctx, effectiveDeps),
      { id: "evolvePokemon", parallel: true },
    ),
  );
  feature.use(
    createConversation<AppContext, AppContext>(
      (conv, ctx) => shinyPokemonConversation(conv, ctx, effectiveDeps),
      { id: "shinyPokemon", parallel: true },
    ),
  );
  feature.use(
    createConversation<AppContext, AppContext>(
      (conv, ctx) => tradeConversation(conv, ctx, effectiveDeps),
      { id: "trade", parallel: true },
    ),
  );
  feature.use(
    createConversation<AppContext, AppContext>(
      (conv, ctx) => nicknameConversation(conv, ctx, effectiveDeps),
      { id: "nickname", parallel: true },
    ),
  );

  // Fallback catch listener for expired or orphaned encounters
  feature.callbackQuery(/^catch(:.+)?$/, async (ctx) => {
    await ctx.answerCallbackQuery({
      text: "💨 This wild Pokémon has already fled! Use /generate_pokemon to find another.",
      show_alert: true,
    });
    await ctx.editMessageReplyMarkup({ reply_markup: new InlineKeyboard() }).catch(() => {});
  });

  // Fallback trade listener for expired or orphaned trade invites/confirmations,
  // and for buttons pressed by a trainer who is not the one being asked
  feature.callbackQuery(/^trade-(accept|confirm|reject):.+$/, async (ctx) => {
    const tradeIsRunning = "trade" in ctx.conversation.active();
    await ctx.answerCallbackQuery({
      text: "⌛ This trade button has expired or is not meant for you. Use /trade to start a new trade.",
      show_alert: true,
    });
    // Keep the live trade buttons usable when the click came from the wrong trainer
    if (!tradeIsRunning) {
      await ctx.editMessageReplyMarkup({ reply_markup: new InlineKeyboard() }).catch(() => {});
    }
  });

  // Mount /pokemons interactive carousel command
  registerFeatureCommand(commandGroup, "MY_POKEMONS", async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(userId);
    if (!user) {
      await ctx.reply("You are not registered! Use /start or /register to begin your journey.");
      return;
    }

    if (user.pokemons.length === 0) {
      await ctx.reply(
        "You don't have any pokemon yet! Use /generate_pokemon to find wild pokemon.",
      );
      return;
    }

    const party = user.party.length > 0 ? user.party : user.pokemons;
    // Start carousel at active buddy or first pokemon in party
    const buddyIndex =
      user.buddyPokemonId !== null && user.buddyPokemonId !== undefined
        ? party.findIndex((p) => p.id === user.buddyPokemonId)
        : -1;
    const initialIndex = buddyIndex !== -1 ? buddyIndex : 0;
    const currentPokemon = party[initialIndex]!;

    const spriteUrl = getPokemonFrontSprite(currentPokemon);
    const caption = formatPokemonCarouselCard(
      currentPokemon,
      user,
      initialIndex,
      party.length,
      "party",
    );
    const reply_markup = createPokemonCarouselKeyboard(user, initialIndex, "party");

    await ctx.replyWithPhoto(spriteUrl, {
      caption,
      parse_mode: "Markdown",
      reply_markup,
    });
  });

  // Mount /box PC Storage Box command (supports optional type/shiny/name filters)
  registerFeatureCommand(commandGroup, "BOX", async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(userId);
    if (!user) {
      await ctx.reply("You are not registered! Use /start or /register to begin your journey.");
      return;
    }

    if (user.box.length === 0) {
      await ctx.reply(
        "📦 *Your PC Storage Box is empty!*\n\nWhen your battle party is full (6/6), newly caught Pokémon are automatically sent here. You can also send party members to your box using /pokemons.",
        { parse_mode: "Markdown" },
      );
      return;
    }

    const filter = parseBoxFilterArgs(ctx.message?.text ?? "");
    const view = buildBoxView(user, filter, 0);
    if (!view) {
      const filterLabel = formatBoxFilterSummary(filter);
      await ctx.reply(
        `🔍 *No Pokémon in your Storage Box match that filter.*\n\nActive filter: ${filterLabel || "None"}`,
        {
          parse_mode: "Markdown",
          reply_markup: hasActiveBoxFilter(filter)
            ? new InlineKeyboard().text("🔄 Reset Filters", `pkmn:b:clr:${userId}`)
            : new InlineKeyboard(),
        },
      );
      return;
    }

    await ctx.replyWithPhoto(view.spriteUrl, {
      caption: view.caption,
      parse_mode: "Markdown",
      reply_markup: view.reply_markup,
    });
  });

  // Mount /release command (supports `/release` picker and `/release batch [filters]`)
  registerFeatureCommand(commandGroup, "RELEASE", async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(userId);
    if (!user) {
      await ctx.reply("You are not registered! Use /start or /register to begin your journey.");
      return;
    }

    if (user.pokemons.length <= 1) {
      await ctx.reply(
        "🚫 *You cannot release your only Pokémon!*\nYou must always keep at least 1 companion with you on your journey.",
        { parse_mode: "Markdown" },
      );
      return;
    }

    const tokens = (ctx.message?.text ?? "").trim().split(/\s+/).slice(1);
    const firstToken = tokens[0]?.toLowerCase();
    if (firstToken === "batch" || firstToken === "lote") {
      if (user.box.length === 0) {
        await ctx.reply(
          "📦 *Your PC Storage Box is empty!* Batch release only targets boxed Pokémon.",
          {
            parse_mode: "Markdown",
          },
        );
        return;
      }

      const filter = parseBoxFilterTokens(tokens.slice(1));
      const plan = buildBatchReleasePlan(user, filter, false);
      if (plan.releasable.length === 0 && plan.skippedShinies.length === 0) {
        await ctx.reply(
          "🛡️ *No eligible Pokémon in your Storage Box match that filter.*\n_(Active Buddy and your last Pokémon are always protected.)_",
          { parse_mode: "Markdown" },
        );
        return;
      }

      const previewText = formatBatchReleasePreview(plan, filter, false);
      const reply_markup = createBatchReleaseKeyboard(plan, filter, false, String(userId));
      await ctx.reply(previewText, { parse_mode: "Markdown", reply_markup });
      return;
    }

    const caption = formatReleasePickPrompt();
    const reply_markup = createReleasePickKeyboard(user);

    await ctx.reply(caption, {
      parse_mode: "Markdown",
      reply_markup,
    });
  });

  // Mount conversation commands
  registerFeatureConversationCommand(commandGroup, "POKEMON_SUMMARY", "pokemonSummary");
  registerFeatureCommand(commandGroup, "POKEMON_GENERATE", async (ctx) => {
    if (!isAllowedDeveloperUsername(ctx.from?.username, effectiveDeps.generateAllowedUsername)) {
      await ctx.reply(GENERATE_RESTRICTED_MESSAGE);
      return;
    }
    try {
      await exitActiveConversations(ctx, "generatePokemon");
      await ctx.conversation.enter("generatePokemon");
    } catch (error) {
      await displayCommandError(error as Error, ctx);
    }
  });
  registerFeatureConversationCommand(commandGroup, "EVOLVE", "evolvePokemon");
  registerFeatureConversationCommand(commandGroup, "SHINY", "shinyPokemon");
  registerFeatureConversationCommand(commandGroup, "TRADE", "trade");
  registerFeatureConversationCommand(commandGroup, "NICKNAME", "nickname");

  // Mount /spawns (/apariciones) group admin command
  registerFeatureCommand(commandGroup, "GROUP_SPAWNS", async (ctx) => {
    if (!isGroupChat(ctx) || !ctx.chat) {
      await ctx.reply(
        "🌿 Periodic wild spawns only apply to group chats. Use /spawns inside a group to check or configure them.",
      );
      return;
    }

    if (!effectiveDeps.groupChatDataSource) {
      await ctx.reply("Periodic group spawns are not configured on this server.");
      return;
    }

    const chatId = BigInt(ctx.chat.id);
    const title = "title" in ctx.chat ? ctx.chat.title : undefined;
    const rawArg = (ctx.message?.text ?? "").trim().split(/\s+/)[1]?.toLowerCase() ?? "";

    if (!rawArg || rawArg === "status" || rawArg === "estado") {
      const group = await effectiveDeps.groupChatDataSource.upsertGroup(chatId, { title });
      const intervalHours = Math.round(GROUP_SCHEDULED_SPAWN_INTERVAL_MS / (60 * 60 * 1000));
      const isPaused =
        group.scheduledSpawnsEnabled && group.consecutiveMissed >= GROUP_SCHEDULED_MAX_MISSED;
      const statusLabel = !group.scheduledSpawnsEnabled
        ? "🔴 Disabled"
        : isPaused
          ? "⏸️ Paused (inactive group — send a message or run /spawns on)"
          : "🟢 Active";

      await ctx.reply(
        `🌿 *Group Periodic Spawns*\n\n` +
          `• Status: ${statusLabel}\n` +
          `• Interval: every ~${intervalHours}h\n` +
          `• Unattended streak: ${group.consecutiveMissed}/${GROUP_SCHEDULED_MAX_MISSED}\n\n` +
          `Admins can toggle with \`/spawns on\` or \`/spawns off\`.`,
        { parse_mode: "Markdown" },
      );
      return;
    }

    const enable = rawArg === "on" || rawArg === "activar";
    const disable = rawArg === "off" || rawArg === "desactivar";
    if (!enable && !disable) {
      await ctx.reply("Usage: `/spawns`, `/spawns on`, or `/spawns off`.", {
        parse_mode: "Markdown",
      });
      return;
    }

    const userId = ctx.from?.id;
    if (!userId) return;

    const member = await ctx.api.getChatMember(ctx.chat.id, userId).catch(() => null);
    const isAdmin = member?.status === "administrator" || member?.status === "creator";
    if (!isAdmin) {
      await ctx.reply("🚫 Only group administrators can change periodic spawn settings.");
      return;
    }

    await effectiveDeps.groupChatDataSource.upsertGroup(chatId, { title });
    await effectiveDeps.groupChatDataSource.setScheduledSpawnsEnabled(chatId, enable);
    lastGroupSyncAt.set(ctx.chat.id, Date.now());

    if (enable) {
      await ctx.reply("🟢 Periodic wild Pokémon spawns are now *enabled* for this group!", {
        parse_mode: "Markdown",
      });
    } else {
      await ctx.reply(
        "🔴 Periodic wild Pokémon spawns are now *disabled* for this group. Message-triggered spawns remain active.",
        { parse_mode: "Markdown" },
      );
    }
  });

  // Mount /team (/equipo) Battle Team Presets command
  registerFeatureCommand(commandGroup, "TEAM", async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;

    if (!effectiveDeps.teamPresetDataSource) {
      await ctx.reply("Team presets are not configured on this server.");
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(userId);
    if (!user || user.id === null) {
      await ctx.reply("You are not registered! Use /start or /register to begin your journey.");
      return;
    }

    const parsed = parseTeamCommand(ctx.message?.text ?? "");
    const presets = await effectiveDeps.teamPresetDataSource.findByUserId(user.id);

    if (parsed.action === "error") {
      await ctx.reply(parsed.message, { parse_mode: "Markdown" });
      return;
    }

    if (parsed.action === "list") {
      await ctx.reply(formatTeamPresetsMessage(user, presets), {
        parse_mode: "Markdown",
        reply_markup: createTeamPresetsKeyboard(presets, String(userId)),
      });
      return;
    }

    if (parsed.action === "save") {
      const party = user.party.length > 0 ? user.party : user.pokemons.slice(0, MAX_PKMN_PARTY);
      const pokemonIds = party.map((p) => p.id).filter((id): id is number => id !== null);
      if (pokemonIds.length === 0) {
        await ctx.reply("You need at least 1 Pokémon in your active party to save a preset.");
        return;
      }

      const existing = presets.find((p) => p.name.toLowerCase() === parsed.name.toLowerCase());
      if (!existing && presets.length >= MAX_TEAM_PRESETS) {
        await ctx.reply(
          `🚫 You already have ${MAX_TEAM_PRESETS}/${MAX_TEAM_PRESETS} presets. Delete or overwrite an existing one first.`,
        );
        return;
      }

      const format = parsed.format ?? (pokemonIds.length <= 3 ? "3v3" : "6v6");
      const saved = await effectiveDeps.teamPresetDataSource.savePreset({
        userId: user.id,
        name: existing ? existing.name : parsed.name,
        format,
        pokemonIds,
      });
      const updatedPresets = await effectiveDeps.teamPresetDataSource.findByUserId(user.id);
      await ctx.reply(
        formatTeamPresetsMessage(
          user,
          updatedPresets,
          `✅ Saved preset *${escapeMarkdown(saved.name)}* [${saved.format}]!`,
        ),
        {
          parse_mode: "Markdown",
          reply_markup: createTeamPresetsKeyboard(updatedPresets, String(userId)),
        },
      );
      return;
    }

    if (parsed.action === "load") {
      const target = resolvePresetTarget(presets, parsed.target);
      if (!target) {
        await ctx.reply("❌ Preset not found. Use `/team` to view your saved presets.", {
          parse_mode: "Markdown",
        });
        return;
      }

      const activatedIds = await effectiveDeps.pokemonDataSource.applyPartyPreset(
        user.id,
        target.pokemonIds,
      );
      if (activatedIds.length === 0) {
        await ctx.reply(
          "⚠️ None of the Pokémon in that preset are still in your collection! Update or delete it.",
        );
        return;
      }

      const refreshedUser =
        (await effectiveDeps.userDataSource.findUserByTelegramId(userId)) ?? user;
      await ctx.reply(
        formatTeamPresetsMessage(
          refreshedUser,
          presets,
          `📥 Loaded preset *${escapeMarkdown(target.name)}* (${activatedIds.length} Pokémon active)!`,
        ),
        {
          parse_mode: "Markdown",
          reply_markup: createTeamPresetsKeyboard(presets, String(userId)),
        },
      );
      return;
    }

    if (parsed.action === "rename") {
      const target = resolvePresetTarget(presets, parsed.target);
      if (!target || target.id === null) {
        await ctx.reply("❌ Preset not found. Use `/team` to view your saved presets.", {
          parse_mode: "Markdown",
        });
        return;
      }

      const conflict = presets.find(
        (p) => p.id !== target.id && p.name.toLowerCase() === parsed.newName.toLowerCase(),
      );
      if (conflict) {
        await ctx.reply("🚫 You already have another preset with that name.");
        return;
      }

      const renamed = await effectiveDeps.teamPresetDataSource.renamePreset(
        target.id,
        user.id,
        parsed.newName,
      );
      const updatedPresets = await effectiveDeps.teamPresetDataSource.findByUserId(user.id);
      await ctx.reply(
        formatTeamPresetsMessage(
          user,
          updatedPresets,
          renamed
            ? `✏️ Renamed preset to *${escapeMarkdown(renamed.name)}*!`
            : "❌ Failed to rename preset.",
        ),
        {
          parse_mode: "Markdown",
          reply_markup: createTeamPresetsKeyboard(updatedPresets, String(userId)),
        },
      );
      return;
    }

    if (parsed.action === "delete") {
      const target = resolvePresetTarget(presets, parsed.target);
      if (!target || target.id === null) {
        await ctx.reply("❌ Preset not found. Use `/team` to view your saved presets.", {
          parse_mode: "Markdown",
        });
        return;
      }

      await effectiveDeps.teamPresetDataSource.deletePreset(target.id, user.id);
      const updatedPresets = await effectiveDeps.teamPresetDataSource.findByUserId(user.id);
      await ctx.reply(
        formatTeamPresetsMessage(
          user,
          updatedPresets,
          `🗑️ Deleted preset *${escapeMarkdown(target.name)}*.`,
        ),
        {
          parse_mode: "Markdown",
          reply_markup: createTeamPresetsKeyboard(updatedPresets, String(userId)),
        },
      );
    }
  });

  // Inline callbacks for /team preset Load & Delete
  feature.callbackQuery(/^pkmn:team:(load|del):(\d+):(\d+)$/, async (ctx) => {
    const action = ctx.match[1] as "load" | "del";
    const presetId = Number(ctx.match[2]);
    const targetUserId = ctx.match[3]!;
    if (String(ctx.from?.id) !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: "🚫 These team presets belong to another trainer! Use /team to manage yours.",
        show_alert: true,
      });
      return;
    }

    if (!effectiveDeps.teamPresetDataSource) {
      await ctx.answerCallbackQuery({ text: "Team presets unavailable.", show_alert: true });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user || user.id === null) return;

    const preset = await effectiveDeps.teamPresetDataSource.findById(presetId, user.id);
    if (!preset) {
      await ctx.answerCallbackQuery({ text: "Preset not found.", show_alert: true });
      return;
    }

    if (action === "load") {
      const activatedIds = await effectiveDeps.pokemonDataSource.applyPartyPreset(
        user.id,
        preset.pokemonIds,
      );
      if (activatedIds.length === 0) {
        await ctx.answerCallbackQuery({
          text: "No valid Pokémon left in this preset!",
          show_alert: true,
        });
        return;
      }
      const refreshedUser =
        (await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id)) ?? user;
      const presets = await effectiveDeps.teamPresetDataSource.findByUserId(user.id);
      await ctx.answerCallbackQuery({ text: `Loaded ${preset.name}!` });
      await ctx
        .editMessageText(
          formatTeamPresetsMessage(
            refreshedUser,
            presets,
            `📥 Loaded preset *${escapeMarkdown(preset.name)}* (${activatedIds.length} Pokémon active)!`,
          ),
          {
            parse_mode: "Markdown",
            reply_markup: createTeamPresetsKeyboard(presets, targetUserId),
          },
        )
        .catch(() => {});
      return;
    }

    await effectiveDeps.teamPresetDataSource.deletePreset(presetId, user.id);
    const updatedPresets = await effectiveDeps.teamPresetDataSource.findByUserId(user.id);
    await ctx.answerCallbackQuery({ text: `Deleted ${preset.name}!` });
    await ctx
      .editMessageText(
        formatTeamPresetsMessage(
          user,
          updatedPresets,
          `🗑️ Deleted preset *${escapeMarkdown(preset.name)}*.`,
        ),
        {
          parse_mode: "Markdown",
          reply_markup: createTeamPresetsKeyboard(updatedPresets, targetUserId),
        },
      )
      .catch(() => {});
  });

  feature.use(commandGroup.middleware());
  return feature;
}
