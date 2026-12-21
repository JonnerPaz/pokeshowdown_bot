import { Composer } from "grammy";
import { CommandGroup } from "@grammyjs/commands";
import { createConversation } from "@grammyjs/conversations";
import type { AppContext } from "../../presentation/data/types.js";
import type { GroupChatDataSource } from "../../domain/datasource/groupChat.datasource.js";
import type { UserDataSource } from "../../domain/datasource/user.datasource.js";
import type { PokeApiService } from "../../presentation/services/pokeapi.service.js";
import { getAllCommands } from "../../presentation/controllers/commands.js";
import { isGroupChat } from "../common/chatHelper.js";
import {
  registerFeatureCommand,
  registerFeatureConversationCommand,
} from "../common/commandHelper.js";
import {
  DAILY_COOLDOWN_MS,
  formatBagMessage,
  processDailyClaim,
} from "../inventory/inventory.service.js";
import {
  hasAnyDonationMethod,
  resolveDonationConfig,
  type DonationConfig,
} from "../donate/donate.config.js";
import { createDonateMainKeyboard, formatDonateMainMessage } from "../donate/donate.service.js";
import { registerConversation, deleteAccountConversation } from "./auth.conversations.js";
import {
  createGroupStartKeyboard,
  createPrivateStartKeyboard,
  formatGroupStartMessage,
  formatPrivateStartMessage,
  resolveStartLocale,
} from "./start.service.js";

export interface AuthFeatureDeps {
  userDataSource: UserDataSource;
  groupChatDataSource?: GroupChatDataSource | undefined;
  pokeApi: PokeApiService;
  webAppUrl?: string | undefined;
  donationConfig?: DonationConfig | undefined;
}

export function createAuthFeature(deps: AuthFeatureDeps): Composer<AppContext> {
  const feature = new Composer<AppContext>();
  const commandGroup = new CommandGroup<AppContext>();
  const donationConfig = deps.donationConfig ?? resolveDonationConfig({});

  // Mount conversations
  feature.use(
    createConversation<AppContext, AppContext>(
      (conv, ctx) => registerConversation(conv, ctx, deps),
      { id: "register", parallel: true },
    ),
  );
  feature.use(
    createConversation<AppContext, AppContext>(
      (conv, ctx) => deleteAccountConversation(conv, ctx, deps),
      { id: "deleteAccount", parallel: true },
    ),
  );

  // Mount /start (/comenzar) quick-start command
  registerFeatureCommand(commandGroup, "START", async (ctx) => {
    const locale = resolveStartLocale(ctx);

    if (isGroupChat(ctx)) {
      let groupLocale = locale;
      if (ctx.chat && deps.groupChatDataSource) {
        const group = await deps.groupChatDataSource.findGroupByChatId(BigInt(ctx.chat.id));
        if (group?.language === "es" || group?.language === "en") {
          groupLocale = group.language;
        }
      }
      await ctx.reply(formatGroupStartMessage(groupLocale), {
        parse_mode: "Markdown",
        reply_markup: createGroupStartKeyboard(groupLocale, ctx.me.username),
      });
      return;
    }

    const startArg = ctx.message?.text?.trim().split(/\s+/).slice(1)[0]?.toLowerCase();
    if (startArg === "donate") {
      await ctx.reply(formatDonateMainMessage(locale, donationConfig), {
        parse_mode: "Markdown",
        reply_markup: createDonateMainKeyboard(locale, donationConfig),
      });
      return;
    }

    const userId = ctx.from?.id;
    const user = userId ? await deps.userDataSource.findUserByTelegramId(userId) : null;
    await ctx.reply(formatPrivateStartMessage(locale, user, ctx.me.username), {
      parse_mode: "Markdown",
      reply_markup: createPrivateStartKeyboard(locale, {
        isRegistered: Boolean(user),
        webAppUrl: deps.webAppUrl,
        showDonate: hasAnyDonationMethod(donationConfig),
      }),
    });
  });

  // Quick-start inline button handlers
  feature.callbackQuery("start:register", async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.conversation.enter("register");
  });

  feature.callbackQuery("start:bag", async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;
    const user = await deps.userDataSource.findUserByTelegramId(userId);
    if (!user) {
      await ctx.answerCallbackQuery({
        text: "You are not registered! Use /register to get started.",
        show_alert: true,
      });
      return;
    }
    await ctx.answerCallbackQuery();
    await ctx.reply(formatBagMessage(user), { parse_mode: "Markdown" });
  });

  feature.callbackQuery("start:daily", async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;
    const user = await deps.userDataSource.findUserByTelegramId(userId);
    if (!user) {
      await ctx.answerCallbackQuery({
        text: "You are not registered! Use /register to get started.",
        show_alert: true,
      });
      return;
    }

    const now = new Date();
    const result = processDailyClaim(user, now);
    if (!result.claimed) {
      await ctx.answerCallbackQuery({
        text: `⏳ Next daily claim in ${result.formattedRemaining}.`,
        show_alert: true,
      });
      return;
    }

    const claimed = await deps.userDataSource.claimDaily(userId, {
      now,
      cooldownMs: DAILY_COOLDOWN_MS,
      newStreak: result.newStreak,
      rewards: result.rewards,
    });
    if (!claimed) {
      await ctx.answerCallbackQuery({
        text: "⏳ You've already claimed your daily bonus today!",
        show_alert: true,
      });
      return;
    }

    await ctx.answerCallbackQuery({ text: "🎁 Daily reward claimed!" });
    const { rewards, newStreak } = result;
    const bonusLines: string[] = [];
    if (rewards.ultraballs > 0) {
      bonusLines.push(`+${rewards.ultraballs} 🟡 Ultra Ball(s) (Streak Bonus!)`);
    }
    if (rewards.masterballs > 0) {
      bonusLines.push(`+${rewards.masterballs} 🟣 Master Ball! (Milestone Reward!)`);
    }
    const bonusText = bonusLines.length > 0 ? `\n${bonusLines.join("\n")}` : "";

    await ctx.reply(
      `🎁 *Daily Reward Claimed!*\n` +
        `🔥 *Current Streak: ${newStreak} day(s)*\n\n` +
        `*Received:*\n` +
        `+${rewards.pokeballs} 🔴 Pokéballs\n` +
        `+${rewards.greatballs} 🔵 Great Balls${bonusText}\n\n` +
        `Come back tomorrow to keep your streak going!`,
      { parse_mode: "Markdown" },
    );
  });

  feature.callbackQuery("start:help", async (ctx) => {
    await ctx.answerCallbackQuery();
    const locale = resolveStartLocale(ctx);
    const cmds = getAllCommands(locale);
    const header =
      locale === "es"
        ? `Comandos disponibles de @${ctx.me.username}:`
        : `Available commands for @${ctx.me.username}:`;
    const list = cmds.map((c) => `/${c.command} - ${c.description}`).join("\n");
    await ctx.reply(`${header}\n\n${list}`);
  });

  feature.callbackQuery("start:donate", async (ctx) => {
    await ctx.answerCallbackQuery();
    const locale = resolveStartLocale(ctx);
    await ctx.reply(formatDonateMainMessage(locale, donationConfig), {
      parse_mode: "Markdown",
      reply_markup: createDonateMainKeyboard(locale, donationConfig),
    });
  });

  // Mount conversation commands
  registerFeatureConversationCommand(commandGroup, "REGISTER", "register");
  registerFeatureConversationCommand(commandGroup, "DELETE_ACCOUNT", "deleteAccount");

  feature.use(commandGroup.middleware());
  return feature;
}
