import { randomUUID } from "node:crypto";
import type { AppContext, AppConversation } from "../../presentation/data/types.js";
import type { UserDataSource } from "../../domain/datasource/user.datasource.js";
import type { PokeApiService } from "../../presentation/services/pokeapi.service.js";
import { UserEntity } from "../../domain/entities/users.entity.js";
import { CONVERSATION_TIMEOUT_MS } from "../../domain/data/constants.js";
import { resolveLocale, t } from "../common/i18n.js";
import { createStarterKeyboard, createDeleteAccountKeyboard } from "./auth.keyboards.js";

export interface AuthConversationDeps {
  userDataSource: UserDataSource;
  pokeApi: PokeApiService;
}

export async function startConversation(_conv: AppConversation, ctx: AppContext) {
  return await ctx.reply(t(ctx, "auth.startWelcomeLegacy"));
}

export async function registerConversation(
  conv: AppConversation,
  ctx: AppContext,
  deps: AuthConversationDeps,
) {
  const locale = resolveLocale(ctx);

  if (!ctx.from?.username) {
    await ctx.reply(t(locale, "auth.usernameRequired"));
    return;
  }

  const user = await conv.external(() => deps.userDataSource.findUserByTelegramId(ctx.from!.id));

  if (user) {
    await ctx.reply(t(locale, "auth.alreadyRegistered"));
    return;
  }

  await ctx.reply(t(locale, "auth.welcomeSelectStarter"));

  const nonce = await conv.external(() => randomUUID().slice(0, 8));
  const starters = await conv.external(() => deps.pokeApi.createStarterPokemon());
  const [photos, keyboard] = createStarterKeyboard(starters, nonce, locale);

  const media = await ctx.api.sendMediaGroup(ctx.chat!.id, photos);
  const promptMsg = await ctx.reply(t(locale, "auth.selectOneFollowing"), {
    reply_markup: keyboard,
  });

  const startedSelected = await conv
    .waitForCallbackQuery(new RegExp(`^starter:${nonce}:(?:0|1|2|cancel)$`), {
      maxMilliseconds: CONVERSATION_TIMEOUT_MS,
    })
    .andFrom(ctx.from!);

  await startedSelected.answerCallbackQuery().catch(() => {});

  for (const photo of media) {
    await ctx.api.deleteMessage(ctx.chat!.id, photo.message_id).catch(() => {});
  }
  await ctx.api.deleteMessage(ctx.chat!.id, promptMsg.message_id).catch(() => {});

  const selection = startedSelected.callbackQuery.data.slice(`starter:${nonce}:`.length);
  const selectedIndex = selection === "cancel" ? -1 : Number(selection);
  const selectedStarter =
    Number.isInteger(selectedIndex) && selectedIndex >= 0 ? starters[selectedIndex] : undefined;

  if (!selectedStarter) {
    await ctx.reply(t(locale, "auth.registrationCancelled"));
    return;
  }

  const pokemonName = selectedStarter.name;
  const starter = await conv.external(() => deps.pokeApi.createPokemon(pokemonName));

  const createdUser = await conv.external(() =>
    deps.userDataSource.createUser(
      new UserEntity({
        id: null,
        telegramId: ctx.from!.id,
        username: ctx.from!.username as string,
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [starter],
      }),
    ),
  );

  await ctx.reply(t(locale, "auth.registrationComplete", { username: createdUser.username }));
}

export async function deleteAccountConversation(
  conv: AppConversation,
  ctx: AppContext,
  deps: AuthConversationDeps,
) {
  const locale = resolveLocale(ctx);
  const userId = ctx.from?.id;
  if (!userId) {
    await ctx.reply(t(locale, "common.notRegisteredShort"));
    return;
  }

  const isUserRegistered = await conv.external(() =>
    deps.userDataSource.findUserByTelegramId(userId),
  );

  if (!isUserRegistered) {
    await ctx.reply(t(locale, "common.notRegisteredShort"));
    return;
  }

  const nonce = await conv.external(() => randomUUID().slice(0, 8));
  const keyboard = createDeleteAccountKeyboard(nonce, locale);
  const choice = await ctx.reply(t(locale, "auth.deleteConfirmPrompt"), {
    reply_markup: keyboard,
  });

  const data = await conv
    .waitForCallbackQuery(new RegExp(`^delete-(?:account|cancelled):${nonce}$`), {
      maxMilliseconds: CONVERSATION_TIMEOUT_MS,
    })
    .andFrom(ctx.from!);

  await data.answerCallbackQuery().catch(() => {});

  if (data.callbackQuery.data !== `delete-account:${nonce}`) {
    await ctx.api.deleteMessage(choice.chat.id, choice.message_id).catch(() => {});
    await ctx.reply(t(locale, "auth.deleteCancelled"));
    return;
  }

  await conv.external(() => deps.userDataSource.deleteUserByTelegramId(userId));

  await ctx.api.deleteMessage(choice.chat.id, choice.message_id).catch(() => {});
  return await data.reply(t(locale, "auth.deleteComplete"));
}
