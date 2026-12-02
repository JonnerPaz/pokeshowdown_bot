import { randomUUID } from "node:crypto";
import type { AppContext, AppConversation } from "../../presentation/data/types.js";
import type { UserDataSource } from "../../domain/datasource/user.datasource.js";
import type { PokeApiService } from "../../presentation/services/pokeapi.service.js";
import { UserEntity } from "../../domain/entities/users.entity.js";
import { CONVERSATION_TIMEOUT_MS } from "../../domain/data/constants.js";
import { createStarterKeyboard, createDeleteAccountKeyboard } from "./auth.keyboards.js";

export interface AuthConversationDeps {
  userDataSource: UserDataSource;
  pokeApi: PokeApiService;
}

export async function startConversation(_conv: AppConversation, ctx: AppContext) {
  const msg =
    "Welcome to PokeBotShowdown. This is a bot for pokemon battle and trade. For more information, type /help";
  return await ctx.reply(msg);
}

export async function registerConversation(
  conv: AppConversation,
  ctx: AppContext,
  deps: AuthConversationDeps,
) {
  if (!ctx.from?.username) {
    await ctx.reply(
      "To use this bot, you need to have a Telegram username. Please set one in your Telegram settings and try again.",
    );
    return;
  }

  const user = await conv.external(() => deps.userDataSource.findUserByTelegramId(ctx.from!.id));

  if (user) {
    await ctx.reply("You are already registered!");
    return;
  }

  await ctx.reply("Welcome to ShowdownBot!. Please select your starter!");

  const nonce = await conv.external(() => randomUUID().slice(0, 8));
  const starters = await conv.external(() => deps.pokeApi.createStarterPokemon());
  const [photos, keyboard] = createStarterKeyboard(starters, nonce);

  const media = await ctx.api.sendMediaGroup(ctx.chat!.id, photos);
  const promptMsg = await ctx.reply("Please select one of the following:", {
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
    await ctx.reply("Registration cancelled!");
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

  await ctx.reply(
    `You're now registered as @${createdUser.username}! You received 10 🔴 Pokéballs and 2 🔵 Great Balls to begin your journey. Check your /bag or claim /daily rewards!`,
  );
}

export async function deleteAccountConversation(
  conv: AppConversation,
  ctx: AppContext,
  deps: AuthConversationDeps,
) {
  const userId = ctx.from?.id;
  if (!userId) {
    await ctx.reply("You are not registered!");
    return;
  }

  const isUserRegistered = await conv.external(() =>
    deps.userDataSource.findUserByTelegramId(userId),
  );

  if (!isUserRegistered) {
    await ctx.reply("You are not registered!");
    return;
  }

  const nonce = await conv.external(() => randomUUID().slice(0, 8));
  const keyboard = createDeleteAccountKeyboard(nonce);
  const choice = await ctx.reply("Are you sure you want to delete your account?", {
    reply_markup: keyboard,
  });

  const data = await conv
    .waitForCallbackQuery(new RegExp(`^delete-(?:account|cancelled):${nonce}$`), {
      maxMilliseconds: CONVERSATION_TIMEOUT_MS,
    })
    .andFrom(ctx.from!);

  await data.answerCallbackQuery().catch(() => {});

  if (data.callbackQuery.data !== `delete-account:${nonce}`) {
    const msg = "Account was not deleted";
    await ctx.api.deleteMessage(choice.chat.id, choice.message_id).catch(() => {});
    await ctx.reply(msg);
    return;
  }

  await conv.external(() => deps.userDataSource.deleteUserByTelegramId(userId));

  const msg = "Your account was deleted";
  await ctx.api.deleteMessage(choice.chat.id, choice.message_id).catch(() => {});
  return await data.reply(msg);
}
