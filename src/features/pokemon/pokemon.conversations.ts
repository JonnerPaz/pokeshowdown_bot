import { randomUUID } from "node:crypto";
import { InputMediaBuilder } from "grammy";
import type { InputMediaPhoto } from "grammy/types";
import type { AppContext, AppConversation } from "../../presentation/data/types.js";
import type { GroupChatDataSource } from "../../domain/datasource/groupChat.datasource.js";
import type { TeamPresetDataSource } from "../../domain/datasource/teamPreset.datasource.js";
import type { UserDataSource } from "../../domain/datasource/user.datasource.js";
import type { PokemonDataSource } from "../../domain/datasource/pokemon.datasource.js";
import type { MetricsService } from "../../presentation/services/metrics.service.js";
import type { PokeApiService } from "../../presentation/services/pokeapi.service.js";
import type { RateLimiterService } from "../../presentation/services/rateLimiter.service.js";
import { PokemonEntity } from "../../domain/entities/pokemon.entity.js";
import type { UserEntity } from "../../domain/entities/users.entity.js";
import {
  CONVERSATION_TIMEOUT_MS,
  EVOLVE_CAP,
  MAX_PKMN_PARTY,
  SHINY_CAP,
} from "../../domain/data/constants.js";
import { resolveLocale, t, type BotLocale } from "../common/i18n.js";
import { escapeMarkdown, isAllowedDeveloperUsername } from "../common/stringHelper.js";
import { isGroupChat } from "../common/chatHelper.js";
import {
  buildPokemonSummaryCaption,
  evolvePokemonOperation,
  executeCatchAttempt,
  findTradePokemon,
  formatTradePokemonLabel,
  getPokemonFrontSprite,
} from "./pokemon.service.js";
import type { GroupEncounterService } from "./groupEncounter.service.js";
import type { GroupSettingsService } from "../settings/groupSettings.service.js";
import {
  createCatchKeyboard,
  createTradeConfirmKeyboard,
  createTradeInviteKeyboard,
} from "./pokemon.keyboards.js";
import {
  BALL_CONFIGS,
  type BallType,
  getBallUserField,
  getUserBallCount,
} from "../../domain/items/ballTypes.js";

export const GENERATE_RESTRICTED_MESSAGE =
  "This command is only available for developers. Please avoid using it";

export interface PokemonConversationDeps {
  userDataSource: UserDataSource;
  pokemonDataSource: PokemonDataSource;
  groupChatDataSource?: GroupChatDataSource | undefined;
  teamPresetDataSource?: TeamPresetDataSource | undefined;
  pokeApi: PokeApiService;
  rateLimiter: RateLimiterService;
  metrics?: MetricsService | undefined;
  groupEncounterService?: GroupEncounterService;
  groupSettingsService?: GroupSettingsService | undefined;
  generateAllowedUsername?: string | null | undefined;
}

export { getPokemonFrontSprite };

type PhotoId = { message_id: number };
export async function sendPokemonPhotos(
  ctx: AppContext,
  photos: InputMediaPhoto[],
): Promise<PhotoId[]> {
  if (photos.length === 0) {
    return [];
  }

  // Send one photo
  const singlePhoto = photos.at(0);
  if (photos.length === 1 && singlePhoto) {
    const photoSent = await ctx.api.sendPhoto(ctx.chat!.id, singlePhoto.media);
    return [photoSent];
  }

  // telegram prohibits sending more than 10 photos in a group
  // so it is sent in chunks
  const photoIds: PhotoId[] = [];
  const MAX_PER_GROUP_PHOTOS = 10;
  for (let i = 0; i < photos.length; i += MAX_PER_GROUP_PHOTOS) {
    const chunk = photos.slice(i, i + MAX_PER_GROUP_PHOTOS);
    const sentGroup = await ctx.api.sendMediaGroup(ctx.chat!.id, chunk);
    photoIds.push(...sentGroup);
  }

  return photoIds;
}

async function checkUserExists(
  userId: number,
  conv: AppConversation,
  ctx: AppContext,
  userDataSource: UserDataSource,
  locale: BotLocale,
): Promise<UserEntity | null> {
  const user = await conv.external(() => userDataSource.findUserByTelegramId(userId));
  if (!user) {
    await ctx.reply(t(locale, "common.notRegisteredShort"));
    return null;
  }
  return user;
}

export async function pokemonsConversation(
  conv: AppConversation,
  ctx: AppContext,
  deps: Pick<PokemonConversationDeps, "userDataSource">,
) {
  const locale = resolveLocale(ctx);
  const user = await conv.external(() => deps.userDataSource.findUserByTelegramId(ctx.from!.id));

  if (!user || user.pokemons.length === 0) {
    await ctx.reply(t(locale, "common.notRegisteredShort"));
    return;
  }

  const pokemonPhotos = user.pokemons.map((el) =>
    InputMediaBuilder.photo(getPokemonFrontSprite(el)),
  );

  await ctx.reply(t(locale, "pokemon.yourPokemonsAre"));
  await sendPokemonPhotos(ctx, pokemonPhotos);
  return;
}

export async function pokemonSummaryConversation(
  conv: AppConversation,
  ctx: AppContext,
  deps: Pick<PokemonConversationDeps, "userDataSource" | "pokeApi">,
) {
  const locale = resolveLocale(ctx);
  const user = await checkUserExists(ctx.from!.id, conv, ctx, deps.userDataSource, locale);
  if (!user || user.pokemons.length === 0) return;

  // gets the name of the pokemon when user sends its name alongside the command
  let target = (ctx.message?.text ?? "").split(/\s+/).slice(1).join(" ").trim();

  if (!target) {
    const roster = user.pokemons
      .map((el) => (el.nickname ? `${el.nickname} (${el.name})` : el.name))
      .join(", ");
    await ctx.reply(t(locale, "pokemon.summaryAsk", { roster }));

    const answer = await conv
      .waitFrom(ctx.from!.id, { maxMilliseconds: CONVERSATION_TIMEOUT_MS })
      .andFor(":text")
      .unless((c) => !!c.message?.text?.startsWith("/"), { next: true });

    target = answer.message?.text?.trim() ?? "";
  }

  if (!target) {
    await ctx.reply(t(locale, "pokemon.summaryCancelled"));
    return;
  }

  const query = target.toLowerCase();
  const pokemon = user.pokemons.find(
    (el) => el.name.toLowerCase() === query || el.nickname?.toLowerCase() === query,
  );

  if (!pokemon) {
    await ctx.reply(t(locale, "pokemon.summaryNotOwned", { target }));
    return;
  }

  const baseStats = await conv.external(() => deps.pokeApi.getPokemonBaseStats(pokemon.name));
  const caption = buildPokemonSummaryCaption(pokemon, baseStats, locale);

  try {
    const sprite = getPokemonFrontSprite(pokemon);
    if (sprite) {
      await ctx.api.sendPhoto(ctx.chat!.id, sprite, { caption, parse_mode: "Markdown" });
      return;
    }
  } catch {
    // Fall back to a text-only summary if the photo cannot be delivered.
  }

  await ctx.reply(caption, { parse_mode: "Markdown" });
}

export async function generatePokemonConversation(
  conv: AppConversation,
  ctx: AppContext,
  deps: PokemonConversationDeps,
) {
  const locale = resolveLocale(ctx);

  if (!isAllowedDeveloperUsername(ctx.from?.username, deps.generateAllowedUsername)) {
    await ctx.reply(t(locale, "pokemon.generateRestricted"));
    return;
  }

  const userId = ctx.from!.id;
  const canSpawn = await conv.external(() => {
    if (!deps.rateLimiter.isAllowed(userId, "spawn")) return false;
    deps.rateLimiter.hit(userId, "spawn");
    return true;
  });

  if (!canSpawn) {
    await ctx.reply(t(locale, "pokemon.spawnRateLimited"));
    return;
  }

  const user = await conv.external(() => deps.userDataSource.findUserByTelegramId(userId));
  if (!user || !user.id) {
    await ctx.reply(t(locale, "common.notRegisteredShort"));
    return;
  }

  const isGroup = ctx.chat?.type === "group" || ctx.chat?.type === "supergroup";
  if (isGroup && deps.groupEncounterService) {
    await conv.external(async () => {
      await deps.groupEncounterService!.spawnGroupPokemon(ctx.api, ctx.chat!.id, {
        pokeApi: deps.pokeApi,
      });
    });
    return;
  }

  const currentPokemon = await conv.external(() => deps.pokeApi.createPokemon());
  const captureRate = await conv.external(() =>
    deps.pokeApi.getPokemonCaptureRate(currentPokemon.name),
  );

  const timeoutSec = Math.round(CONVERSATION_TIMEOUT_MS / 1000);
  const escapedWildName = escapeMarkdown(currentPokemon.name);
  const spriteUrl = getPokemonFrontSprite(currentPokemon);
  const photoMsg = spriteUrl
    ? await ctx.api.sendPhoto(ctx.chat!.id, spriteUrl).catch(() => null)
    : null;
  const promptMsg = await ctx.reply(
    t(locale, "pokemon.wildAppearedSolo", { name: escapedWildName, timeoutSec }),
    {
      reply_markup: createCatchKeyboard(user, locale),
      parse_mode: "Markdown",
    },
  );

  while (true) {
    const choice = await conv
      .waitForCallbackQuery(/^catch(:.+)?$/, { maxMilliseconds: CONVERSATION_TIMEOUT_MS })
      .andFrom(ctx.from!);

    const data = choice.callbackQuery.data;
    if (data === "catch:run") {
      await choice.answerCallbackQuery({ text: t(locale, "pokemon.fledSafelyAlert") });
      if (photoMsg) {
        await ctx.api.deleteMessage(choice.chat!.id, photoMsg.message_id).catch(() => {});
      }
      await ctx.api.deleteMessage(choice.chat!.id, promptMsg.message_id).catch(() => {});
      await ctx.reply(t(locale, "pokemon.ranAwayMsg", { name: currentPokemon.name }));
      return;
    }

    const ballType: BallType =
      data === "catch" || data === "catch:pokeball"
        ? "pokeball"
        : (data.replace("catch:", "") as BallType);

    const count = getUserBallCount(user, ballType);
    if (count <= 0) {
      const ballConfig = BALL_CONFIGS[ballType];
      await choice.answerCallbackQuery({
        text: t(locale, "pokemon.noBallsLeftAlert", { ballName: ballConfig.name }),
        show_alert: true,
      });
      continue;
    }

    const field = getBallUserField(ballType);
    const result = await conv.external(() =>
      executeCatchAttempt({
        user,
        userId,
        pokemon: currentPokemon,
        captureRate,
        ballType,
        userDataSource: deps.userDataSource,
        pokemonDataSource: deps.pokemonDataSource,
        rateLimiter: deps.rateLimiter,
        metrics: deps.metrics,
      }),
    );

    if (result.status === "rate_limited") {
      await choice.answerCallbackQuery({
        text: t(locale, "pokemon.catchRateLimitedAlert"),
        show_alert: true,
      });
      continue;
    }

    if (result.status === "no_balls") {
      user[field] = 0;
      await choice.answerCallbackQuery({
        text: t(locale, "pokemon.noBallsLeftAlert", { ballName: BALL_CONFIGS[ballType].name }),
        show_alert: true,
      });
      await ctx.api
        .editMessageReplyMarkup(choice.chat!.id, promptMsg.message_id, {
          reply_markup: createCatchKeyboard(user, locale),
        })
        .catch(() => {});
      continue;
    }

    if (result.status === "resolved") {
      continue;
    }

    user[field] = result.updatedUser[field];
    await choice.answerCallbackQuery();

    if (result.status === "caught") {
      if (photoMsg) {
        await ctx.api.deleteMessage(choice.chat!.id, photoMsg.message_id).catch(() => {});
      }
      await ctx.api.deleteMessage(choice.chat!.id, promptMsg.message_id).catch(() => {});

      const shinyPrefix = currentPokemon.isShiny ? t(locale, "pokemon.shinyAdjective") : "";
      const ballName = BALL_CONFIGS[ballType].name;

      if (result.stacked) {
        await ctx.reply(
          t(locale, "pokemon.caughtStackedMsg", {
            username: user.username,
            shinyPrefix,
            name: currentPokemon.name,
            ballName,
            timesCaught: result.timesCaught ?? 1,
          }),
        );
      } else if (result.isInParty) {
        await ctx.reply(
          t(locale, "pokemon.caughtPartyMsg", {
            username: user.username,
            shinyPrefix,
            name: currentPokemon.name,
            ballName,
            partySize: result.partySize ?? 1,
            maxParty: MAX_PKMN_PARTY,
          }),
        );
      } else {
        await ctx.reply(
          t(locale, "pokemon.caughtBoxMsg", {
            username: user.username,
            shinyPrefix,
            name: currentPokemon.name,
            ballName,
            maxParty: MAX_PKMN_PARTY,
          }),
        );
      }
      return;
    }

    if (result.status === "fled") {
      if (photoMsg) {
        await ctx.api.deleteMessage(choice.chat!.id, photoMsg.message_id).catch(() => {});
      }
      await ctx.api.deleteMessage(choice.chat!.id, promptMsg.message_id).catch(() => {});
      await ctx.reply(
        t(locale, "pokemon.fledSoloMsg", {
          name: currentPokemon.name,
          ballName: BALL_CONFIGS[ballType].name,
        }),
      );
      return;
    }

    // Broke free, but stayed!
    await ctx.api
      .editMessageText(
        choice.chat!.id,
        promptMsg.message_id,
        t(locale, "pokemon.brokeFreeSoloMsg", { name: escapedWildName, timeoutSec }),
        {
          reply_markup: createCatchKeyboard(user, locale),
          parse_mode: "Markdown",
        },
      )
      .catch(() => {});
  }
}

export async function evolvePokemonConversation(
  conv: AppConversation,
  ctx: AppContext,
  deps: Pick<PokemonConversationDeps, "userDataSource" | "pokemonDataSource" | "pokeApi">,
) {
  const locale = resolveLocale(ctx);
  const user = await checkUserExists(ctx.from!.id, conv, ctx, deps.userDataSource, locale);
  if (!user) return;

  const pokemonNames = user.pokemons.map((el) => el.name);
  const pokemonPhotos = user.pokemons.map((el) =>
    InputMediaBuilder.photo(getPokemonFrontSprite(el)),
  );

  await sendPokemonPhotos(ctx, pokemonPhotos).catch(() => {});
  await ctx.reply(t(locale, "pokemon.evolveAsk", { names: pokemonNames.join(", ") }));

  const choice = await conv
    .waitFrom(ctx.from!.id, { maxMilliseconds: CONVERSATION_TIMEOUT_MS })
    .andFor(":text")
    .unless((c) => Boolean(c.message?.text?.startsWith("/")), { next: true });
  const targetName = choice!.message!.text.trim().toLowerCase();
  const matching = user.pokemons.filter((el) => el.name.toLowerCase() === targetName);
  const pokemon = matching.find((el) => el.timesCaught >= EVOLVE_CAP) ?? matching[0];

  if (!pokemon || pokemon.timesCaught < EVOLVE_CAP) {
    await ctx.reply(t(locale, "pokemon.evolveFailed"));
    return;
  }

  const wasBuddy = user.buddyPokemonId === pokemon.id;
  const evolvedPokemon = await conv.external(() =>
    evolvePokemonOperation(pokemon, deps.pokeApi, deps.pokemonDataSource, user.id ?? undefined),
  );

  if (evolvedPokemon.name === pokemon.name) {
    await ctx.reply(t(locale, "pokemon.evolveMaxed"));
    return;
  }

  if (wasBuddy && evolvedPokemon.id !== pokemon.id) {
    await conv.external(() =>
      deps.userDataSource.updateUser(user, { buddyPokemonId: evolvedPokemon.id }),
    );
  }

  await ctx.reply(
    t(locale, "pokemon.evolveSuccess", { from: pokemon.name, to: evolvedPokemon.name }),
  );
  return;
}

export async function shinyPokemonConversation(
  conv: AppConversation,
  ctx: AppContext,
  deps: Pick<PokemonConversationDeps, "userDataSource" | "pokemonDataSource">,
) {
  const locale = resolveLocale(ctx);
  const user = await checkUserExists(ctx.from!.id, conv, ctx, deps.userDataSource, locale);
  if (!user) return;

  const pokemonNames = user.pokemons.map((el) => el.name);
  const pokemonPhotos = user.pokemons.map((el) =>
    InputMediaBuilder.photo(getPokemonFrontSprite(el)),
  );

  await sendPokemonPhotos(ctx, pokemonPhotos).catch(() => {});
  await ctx.reply(t(locale, "pokemon.shinyAsk", { names: pokemonNames.join(", ") }));

  const choice = await conv
    .waitFrom(ctx.from!.id, { maxMilliseconds: CONVERSATION_TIMEOUT_MS })
    .andFor(":text")
    .unless((c) => Boolean(c.message?.text?.startsWith("/")), { next: true });
  const targetName = choice!.message!.text.trim().toLowerCase();
  const matching = user.pokemons.filter((el) => el.name.toLowerCase() === targetName);
  const pokemon = matching.find((el) => !el.isShiny) ?? matching[0];

  if (!pokemon) {
    await ctx.reply(t(locale, "pokemon.dontHavePokemon"));
    return;
  }

  if (pokemon.isShiny) {
    await ctx.reply(t(locale, "pokemon.alreadyShiny", { name: pokemon.name }));
    return;
  }

  if (pokemon.timesCaught < SHINY_CAP) {
    await ctx.reply(t(locale, "pokemon.shinyNeedMore", { cap: SHINY_CAP, name: pokemon.name }));
    return;
  }

  await conv.external(() => {
    const shinyPokemon = PokemonEntity.fromObject(pokemon).spendForShiny(SHINY_CAP);
    return deps.pokemonDataSource.updatePokemon(pokemon, {
      isShiny: shinyPokemon.isShiny,
      timesCaught: shinyPokemon.timesCaught,
    });
  });

  await ctx.reply(t(locale, "pokemon.shinySuccess", { name: pokemon.name }));
  return;
}

async function prepareUserTrade(
  userId: number,
  conv: AppConversation,
  ctx: AppContext,
  userDataSource: UserDataSource,
  locale: BotLocale,
  initialQuery?: string,
): Promise<[UserEntity, PokemonEntity] | [null, null]> {
  const user = await checkUserExists(userId, conv, ctx, userDataSource, locale);

  if (!user) {
    return [null, null];
  }

  if (user.pokemons.length === 0) {
    await ctx.reply(t(locale, "pokemon.noPokemonsYet"));
    return [null, null];
  }

  const trimmedQuery = initialQuery?.trim() ?? "";
  if (trimmedQuery.length > 0) {
    const matched = findTradePokemon(user.pokemons, trimmedQuery);
    if (!matched) {
      await ctx.reply(t(locale, "pokemon.dontHavePokemon"));
      return [null, null];
    }
    return [user, matched];
  }

  const promptMsg = await ctx.reply(t(locale, "pokemon.tradeAsk", { username: user.username }));

  const userInput = await conv
    .waitFrom(userId, { maxMilliseconds: CONVERSATION_TIMEOUT_MS })
    .andFor(":text")
    .unless((c) => Boolean(c.message?.text?.startsWith("/")), { next: true });
  await ctx.api.deleteMessage(ctx.chat!.id, promptMsg.message_id).catch(() => {});

  const inputText = userInput.message?.text?.trim() ?? "";
  const userPkmn = findTradePokemon(user.pokemons, inputText);

  if (!userPkmn) {
    await ctx.reply(t(locale, "pokemon.dontHavePokemon"));
    return [null, null];
  }

  return [user, userPkmn];
}

async function confirmSelection(
  conv: AppConversation,
  ctx: AppContext,
  user: UserEntity,
  userId: number,
  pokemon: PokemonEntity,
  partner: UserEntity,
  partnerPokemon: PokemonEntity,
  tradeId: string,
  locale: BotLocale,
): Promise<boolean> {
  const myLabel = formatTradePokemonLabel(pokemon);
  const partnerLabel = formatTradePokemonLabel(partnerPokemon);
  const msg = await ctx.reply(
    t(locale, "pokemon.tradeConfirmPrompt", {
      username: user.username,
      myLabel,
      partner: partner.username,
      partnerLabel,
    }),
    {
      reply_markup: createTradeConfirmKeyboard(tradeId, userId, locale),
    },
  );

  const tradeResult = await conv
    .waitForCallbackQuery(new RegExp(`^trade-(confirm|reject):${tradeId}:${userId}$`), {
      maxMilliseconds: CONVERSATION_TIMEOUT_MS,
    })
    .andFrom(userId);

  await tradeResult.answerCallbackQuery();

  if (tradeResult.callbackQuery.data.startsWith("trade-reject:")) {
    await ctx.reply(t(locale, "pokemon.tradeCancelled"));
    await ctx.api.deleteMessage(ctx.chat!.id, msg.message_id).catch(() => {});
    return false;
  }

  await ctx.api.deleteMessage(ctx.chat!.id, msg.message_id).catch(() => {});
  return true;
}

export async function tradeConversation(
  conv: AppConversation,
  ctx: AppContext,
  deps: Pick<PokemonConversationDeps, "userDataSource" | "pokemonDataSource" | "metrics">,
) {
  const locale = resolveLocale(ctx);

  if (!isGroupChat(ctx)) {
    await ctx.reply(t(locale, "pokemon.tradeGroupOnly"));
    return;
  }

  if (ctx.groupSettings?.tradesEnabled === false) {
    await ctx.reply(t(locale, "settings.disabled.trades"), { parse_mode: "Markdown" });
    return;
  }

  const tradeId = await conv.external(() => randomUUID());
  const initialQuery = (ctx.message?.text ?? "").split(/\s+/).slice(1).join(" ").trim();

  const [userReq, userReqPkmn] = await prepareUserTrade(
    ctx.from!.id,
    conv,
    ctx,
    deps.userDataSource,
    locale,
    initialQuery,
  );

  // No valid trade data
  if (!userReq || !userReqPkmn) return;

  const reqLabel = formatTradePokemonLabel(userReqPkmn);
  const reqMsg = await ctx.reply(
    t(locale, "pokemon.tradeOffer", { username: userReq.username, label: reqLabel }),
    {
      reply_markup: createTradeInviteKeyboard(tradeId, locale),
    },
  );

  const userCallback = await conv.waitForCallbackQuery(new RegExp(`^trade-accept:${tradeId}$`), {
    maxMilliseconds: CONVERSATION_TIMEOUT_MS,
  });

  if (BigInt(userCallback.callbackQuery.from.id) === BigInt(userReq.telegramId ?? ctx.from!.id)) {
    await userCallback.answerCallbackQuery({
      text: t(locale, "pokemon.tradeSelfError"),
      show_alert: true,
    });
    await ctx.api.deleteMessage(ctx.chat!.id, reqMsg.message_id).catch(() => {});
    await ctx.reply(t(locale, "pokemon.tradeSelfError"));
    return;
  }

  await userCallback.answerCallbackQuery();
  await ctx.api.deleteMessage(ctx.chat!.id, reqMsg.message_id).catch(() => {});

  const [userRes, userResPkmn] = await prepareUserTrade(
    userCallback.callbackQuery.from.id,
    conv,
    ctx,
    deps.userDataSource,
    locale,
  );
  if (!userRes || !userResPkmn) return;

  const resLabel = formatTradePokemonLabel(userResPkmn);
  const previewCaption = t(locale, "pokemon.tradePreview", {
    reqUser: escapeMarkdown(userReq.username),
    reqLabel: escapeMarkdown(reqLabel),
    resUser: escapeMarkdown(userRes.username),
    resLabel: escapeMarkdown(resLabel),
  });

  const previewMsgs = await ctx.api
    .sendMediaGroup(ctx.chat!.id, [
      InputMediaBuilder.photo(getPokemonFrontSprite(userReqPkmn), {
        caption: previewCaption,
        parse_mode: "Markdown",
      }),
      InputMediaBuilder.photo(getPokemonFrontSprite(userResPkmn)),
    ])
    .catch(() => []);

  const cleanupPreview = async () => {
    for (const msg of previewMsgs) {
      await ctx.api.deleteMessage(ctx.chat!.id, msg.message_id).catch(() => {});
    }
  };

  const trainers = [
    {
      user: userReq,
      pokemon: userReqPkmn,
      partner: userRes,
      partnerPokemon: userResPkmn,
      trainerId: ctx.from!.id,
    },
    {
      user: userRes,
      pokemon: userResPkmn,
      partner: userReq,
      partnerPokemon: userReqPkmn,
      trainerId: userCallback.callbackQuery.from.id,
    },
  ];

  for (const { user, pokemon, partner, partnerPokemon, trainerId } of trainers) {
    if (
      !(await confirmSelection(
        conv,
        ctx,
        user,
        trainerId,
        pokemon,
        partner,
        partnerPokemon,
        tradeId,
        locale,
      ))
    ) {
      await cleanupPreview();
      return;
    }
  }

  await cleanupPreview();

  await conv.external(() =>
    deps.pokemonDataSource.tradePokemon(userReq, userReqPkmn, userRes, userResPkmn),
  );
  await conv.external(() => {
    deps.metrics?.recordEvent("trade.completed");
  });

  await ctx.reply(t(locale, "pokemon.tradeSuccess"));
}

export async function nicknameConversation(
  conv: AppConversation,
  ctx: AppContext,
  deps: Pick<PokemonConversationDeps, "userDataSource" | "pokemonDataSource">,
) {
  const locale = resolveLocale(ctx);
  const user = await checkUserExists(ctx.from!.id, conv, ctx, deps.userDataSource, locale);
  if (!user) return;

  const pokemonNames = user.pokemons.map((el) => el.name);
  const pokemonPhotos = user.pokemons.map((el) =>
    InputMediaBuilder.photo(getPokemonFrontSprite(el)),
  );

  await sendPokemonPhotos(ctx, pokemonPhotos).catch(() => {});
  await ctx.reply(t(locale, "pokemon.nicknameAsk", { names: pokemonNames.join(", ") }));

  const choice = await conv
    .waitFrom(ctx.from!.id, { maxMilliseconds: CONVERSATION_TIMEOUT_MS })
    .andFor(":text")
    .unless((c) => Boolean(c.message?.text?.startsWith("/")), { next: true });
  const targetName = choice!.message!.text.trim().toLowerCase();
  const pokemon = user.pokemons.find((el) => el.name.toLowerCase() === targetName);

  if (!pokemon) {
    await ctx.reply(t(locale, "pokemon.dontHavePokemon"));
    return;
  }

  await ctx.reply(t(locale, "pokemon.nicknameEnter", { name: pokemon.name }));
  const nickname = await conv
    .waitFrom(ctx.from!.id, { maxMilliseconds: CONVERSATION_TIMEOUT_MS })
    .andFor(":text")
    .unless((c) => Boolean(c.message?.text?.startsWith("/")), { next: true });

  const newNick = nickname.message?.text?.trim();
  if (!newNick || newNick.length > 20) {
    await ctx.reply(t(locale, "pokemon.nicknameInvalid"));
    return;
  }

  await ctx.reply(t(locale, "pokemon.nicknameConfirm", { name: pokemon.name, nick: newNick }));

  const confirm = await conv
    .waitFrom(ctx.from!.id, { maxMilliseconds: CONVERSATION_TIMEOUT_MS })
    .andFor(":text")
    .unless((c) => Boolean(c.message?.text?.startsWith("/")), { next: true });
  const confirmVal = confirm.message?.text?.trim().toLowerCase() ?? "";
  if (confirmVal !== "yes" && confirmVal !== "si" && confirmVal !== "sí") {
    await ctx.reply(t(locale, "pokemon.nicknameNotChanged"));
    return;
  }

  await conv.external(() =>
    deps.pokemonDataSource.updatePokemon(pokemon, {
      nickname: newNick,
    }),
  );

  await ctx.reply(t(locale, "pokemon.nicknameSuccess", { name: pokemon.name, nick: newNick }));
}
