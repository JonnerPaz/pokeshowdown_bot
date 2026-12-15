import { Composer } from "grammy";
import { CommandGroup } from "@grammyjs/commands";
import type { AppContext } from "../../presentation/data/types.js";
import type { UserDataSource } from "../../domain/datasource/user.datasource.js";
import { isGroupChat } from "../common/chatHelper.js";
import { registerFeatureCommand } from "../common/commandHelper.js";
import { resolveLocale, t } from "../common/i18n.js";
import { escapeMarkdown } from "../common/stringHelper.js";
import {
  findPokemonForBuddy,
  formatLeaderboard,
  formatProfileCard,
  getBuddyPokemon,
} from "./profile.service.js";

export interface ProfileFeatureDeps {
  userDataSource: UserDataSource;
}

export function createProfileFeature(deps: ProfileFeatureDeps): Composer<AppContext> {
  const feature = new Composer<AppContext>();
  const commandGroup = new CommandGroup<AppContext>();

  registerFeatureCommand(commandGroup, "PROFILE", async (ctx) => {
    if (!ctx.from) return;
    const locale = resolveLocale(ctx);
    const user = await deps.userDataSource.findUserByTelegramId(ctx.from.id);
    if (!user) {
      await ctx.reply(t(locale, "common.notRegistered"));
      return;
    }

    const card = formatProfileCard(user, locale);
    if (card.spriteUrl) {
      await ctx.api
        .sendPhoto(ctx.chat!.id, card.spriteUrl, {
          caption: card.text,
          parse_mode: "Markdown",
        })
        .catch(async () => {
          await ctx.reply(card.text, { parse_mode: "Markdown" }).catch(async () => {
            await ctx.reply(card.text.replace(/[*_`\\[]/g, ""));
          });
        });
    } else {
      await ctx.reply(card.text, { parse_mode: "Markdown" }).catch(async () => {
        await ctx.reply(card.text.replace(/[*_`\\[]/g, ""));
      });
    }
  });

  registerFeatureCommand(commandGroup, "LEADERBOARD", async (ctx) => {
    const locale = resolveLocale(ctx);
    if (!isGroupChat(ctx) || !ctx.chat) {
      await ctx.reply(t(locale, "profile.leaderboardGroupOnly"), { parse_mode: "Markdown" });
      return;
    }

    const chatId = BigInt(ctx.chat.id);
    if (ctx.from?.id) {
      await deps.userDataSource.touchGroupMember(chatId, BigInt(ctx.from.id)).catch(() => {});
    }

    const groupTitle = "title" in ctx.chat ? ctx.chat.title : null;
    const topUsers = await deps.userDataSource.getGroupLeaderboard(chatId, 10);
    const text = formatLeaderboard(topUsers, ctx.from?.id, locale, groupTitle);
    await ctx.reply(text, { parse_mode: "Markdown" });
  });

  registerFeatureCommand(commandGroup, "BUDDY", async (ctx) => {
    if (!ctx.from) return;
    const locale = resolveLocale(ctx);
    const user = await deps.userDataSource.findUserByTelegramId(ctx.from.id);
    if (!user) {
      await ctx.reply(t(locale, "common.notRegistered"));
      return;
    }

    const rawText = ctx.message?.text ?? "";
    const parts = rawText.trim().split(/\s+/);
    const query = parts.slice(1).join(" ");

    if (!query) {
      const currentBuddy = getBuddyPokemon(user);
      const buddyInfo = currentBuddy
        ? escapeMarkdown(
            currentBuddy.nickname
              ? `${currentBuddy.nickname} (${currentBuddy.name})`
              : currentBuddy.name,
          )
        : t(locale, "common.none");
      await ctx.reply(t(locale, "profile.buddyCurrent", { buddyInfo }), {
        parse_mode: "Markdown",
      });
      return;
    }

    const result = findPokemonForBuddy(user, query, locale);
    if ("error" in result) {
      await ctx.reply(result.error);
      return;
    }

    await deps.userDataSource.updateUser(user, {
      buddyPokemonId: result.found.id,
    });

    const displayName = escapeMarkdown(
      result.found.nickname ? `${result.found.nickname} (${result.found.name})` : result.found.name,
    );
    const shinyStr = result.found.isShiny ? " ✨" : "";

    await ctx.reply(t(locale, "profile.buddySetSuccess", { displayName, shinyStr }), {
      parse_mode: "Markdown",
    });
  });

  feature.use(commandGroup.middleware());
  return feature;
}
