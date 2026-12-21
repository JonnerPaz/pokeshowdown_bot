import { CommandGroup } from "@grammyjs/commands";
import { Composer, InlineKeyboard } from "grammy";

import type { GroupChatDataSource } from "../../domain/datasource/groupChat.datasource.js";
import type { AppContext } from "../../presentation/data/types.js";
import { isGroupChat } from "../common/chatHelper.js";
import { registerFeatureCommand } from "../common/commandHelper.js";
import {
  createSettingsKeyboard,
  formatSettingsTabMessage,
  parseSettingMutation,
  resolveGroupLocale,
  SETTINGS_MENU_TIMEOUT_MS,
  type SettingsTab,
} from "./settings.service.js";

export interface SettingsFeatureDeps {
  groupChatDataSource: GroupChatDataSource;
}

async function isGroupAdmin(ctx: AppContext): Promise<boolean> {
  const chatId = ctx.chat?.id;
  const userId = ctx.from?.id;
  if (!chatId || !userId) return false;
  const member = await ctx.api.getChatMember(chatId, userId).catch(() => null);
  return member?.status === "administrator" || member?.status === "creator";
}

export function createSettingsFeature(deps: SettingsFeatureDeps): Composer<AppContext> {
  const feature = new Composer<AppContext>();
  const commandGroup = new CommandGroup<AppContext>();
  const menuTimers = new Map<string, ReturnType<typeof setTimeout>>();

  const clearAutoDelete = (chatId: number, messageId: number): void => {
    const key = `${chatId}:${messageId}`;
    const existing = menuTimers.get(key);
    if (existing) {
      clearTimeout(existing);
      menuTimers.delete(key);
    }
  };

  const scheduleAutoDelete = (api: AppContext["api"], chatId: number, messageId: number): void => {
    clearAutoDelete(chatId, messageId);
    const key = `${chatId}:${messageId}`;
    const timer = setTimeout(() => {
      menuTimers.delete(key);
      void api.deleteMessage(chatId, messageId).catch(() => {});
    }, SETTINGS_MENU_TIMEOUT_MS);
    timer.unref?.();
    menuTimers.set(key, timer);
  };

  registerFeatureCommand(commandGroup, "SETTINGS", async (ctx) => {
    if (!isGroupChat(ctx) || !ctx.chat) {
      const locale = resolveGroupLocale(ctx);
      await ctx.reply(
        locale === "es"
          ? "⚙️ La configuración solo aplica a grupos. Usa /configuracion dentro de un grupo."
          : "⚙️ Group settings only apply to group chats. Use /settings inside a group.",
      );
      return;
    }

    const chatId = BigInt(ctx.chat.id);
    const title = "title" in ctx.chat ? ctx.chat.title : undefined;
    const group = await deps.groupChatDataSource.upsertGroup(chatId, { title });
    const locale = resolveGroupLocale(ctx, group);

    const sent = await ctx.reply(formatSettingsTabMessage(locale, group, "spawns"), {
      parse_mode: "Markdown",
      reply_markup: createSettingsKeyboard(locale, group, "spawns"),
    });
    scheduleAutoDelete(ctx.api, sent.chat.id, sent.message_id);
  });

  feature.callbackQuery(/^settings:tab:(spawns|progression|community|general)$/, async (ctx) => {
    if (!isGroupChat(ctx) || !ctx.chat) return;
    const tab = ctx.match[1] as SettingsTab;
    const chatId = BigInt(ctx.chat.id);
    const title = "title" in ctx.chat ? ctx.chat.title : undefined;
    const group = await deps.groupChatDataSource.upsertGroup(chatId, { title });
    const locale = resolveGroupLocale(ctx, group);

    const msgId = ctx.callbackQuery.message?.message_id;
    if (msgId !== undefined) {
      scheduleAutoDelete(ctx.api, ctx.chat.id, msgId);
    }

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageText(formatSettingsTabMessage(locale, group, tab), {
        parse_mode: "Markdown",
        reply_markup: createSettingsKeyboard(locale, group, tab),
      })
      .catch(() => {});
  });

  feature.callbackQuery(/^settings:set:([a-zA-Z0-9_]+):([a-zA-Z0-9_]+)$/, async (ctx) => {
    if (!isGroupChat(ctx) || !ctx.chat) return;
    const key = ctx.match[1]!;
    const value = ctx.match[2]!;
    const mutation = parseSettingMutation(key, value);
    if (!mutation) {
      await ctx.answerCallbackQuery({ text: "Invalid setting.", show_alert: true });
      return;
    }

    const admin = await isGroupAdmin(ctx);
    if (!admin) {
      const existing = await deps.groupChatDataSource.findGroupByChatId(BigInt(ctx.chat.id));
      const locale = resolveGroupLocale(ctx, existing);
      await ctx.answerCallbackQuery({
        text:
          locale === "es"
            ? "🚫 Solo los administradores del grupo pueden cambiar la configuración."
            : "🚫 Only group administrators can change settings.",
        show_alert: true,
      });
      return;
    }

    const chatId = BigInt(ctx.chat.id);
    const title = "title" in ctx.chat ? ctx.chat.title : undefined;
    const updated = await deps.groupChatDataSource.updateGroupSettings(chatId, {
      ...mutation.patch,
      title,
    });
    const locale = resolveGroupLocale(ctx, updated);

    const msgId = ctx.callbackQuery.message?.message_id;
    if (msgId !== undefined) {
      scheduleAutoDelete(ctx.api, ctx.chat.id, msgId);
    }

    await ctx.answerCallbackQuery({
      text: locale === "es" ? "✅ Configuración guardada" : "✅ Setting updated",
    });
    await ctx
      .editMessageText(
        formatSettingsTabMessage(
          locale,
          updated,
          mutation.tab,
          locale === "es" ? "✅ *Ajuste actualizado.*" : "✅ *Setting updated.*",
        ),
        {
          parse_mode: "Markdown",
          reply_markup: createSettingsKeyboard(locale, updated, mutation.tab),
        },
      )
      .catch(() => {});
  });

  feature.callbackQuery("settings:reset", async (ctx) => {
    if (!isGroupChat(ctx) || !ctx.chat) return;

    const admin = await isGroupAdmin(ctx);
    if (!admin) {
      const existing = await deps.groupChatDataSource.findGroupByChatId(BigInt(ctx.chat.id));
      const locale = resolveGroupLocale(ctx, existing);
      await ctx.answerCallbackQuery({
        text:
          locale === "es"
            ? "🚫 Solo los administradores del grupo pueden restablecer la configuración."
            : "🚫 Only group administrators can reset settings.",
        show_alert: true,
      });
      return;
    }

    const chatId = BigInt(ctx.chat.id);
    const resetGroup = await deps.groupChatDataSource.resetGroupSettings(chatId);
    const locale = resolveGroupLocale(ctx, resetGroup);

    const msgId = ctx.callbackQuery.message?.message_id;
    if (msgId !== undefined) {
      scheduleAutoDelete(ctx.api, ctx.chat.id, msgId);
    }

    await ctx.answerCallbackQuery({
      text: locale === "es" ? "🔄 Valores restablecidos" : "🔄 Reset to defaults",
    });
    await ctx
      .editMessageText(
        formatSettingsTabMessage(
          locale,
          resetGroup,
          "general",
          locale === "es"
            ? "🔄 *Configuración restablecida a valores por defecto.*"
            : "🔄 *Settings reset to defaults.*",
        ),
        {
          parse_mode: "Markdown",
          reply_markup: createSettingsKeyboard(locale, resetGroup, "general"),
        },
      )
      .catch(() => {});
  });

  feature.callbackQuery("settings:close", async (ctx) => {
    if (!ctx.chat) return;
    const admin = isGroupChat(ctx) ? await isGroupAdmin(ctx) : true;
    if (!admin) {
      await ctx.answerCallbackQuery({
        text: "🚫 Only group administrators can close this panel.",
        show_alert: true,
      });
      return;
    }

    const msgId = ctx.callbackQuery.message?.message_id;
    if (msgId !== undefined) {
      clearAutoDelete(ctx.chat.id, msgId);
    }

    await ctx.answerCallbackQuery({ text: "Closed." });
    if (msgId !== undefined) {
      await ctx.api.deleteMessage(ctx.chat.id, msgId).catch(async () => {
        await ctx
          .editMessageText("⚙️ Settings closed.", { reply_markup: new InlineKeyboard() })
          .catch(() => {});
      });
    }
  });

  feature.use(commandGroup.middleware());
  return feature;
}
