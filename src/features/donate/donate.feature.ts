import { CommandGroup } from "@grammyjs/commands";
import { createConversation } from "@grammyjs/conversations";
import { Composer } from "grammy";

import type { UserDataSource } from "../../domain/datasource/user.datasource.js";
import type { AppContext } from "../../presentation/data/types.js";
import type { MetricsService } from "../../presentation/services/metrics.service.js";
import { isGroupChat } from "../common/chatHelper.js";
import { registerFeatureCommand } from "../common/commandHelper.js";
import { logInfo, logWarn } from "../common/logger.js";
import {
  DONATE_PAYLOAD_PREFIX,
  hasAnyDonationMethod,
  isValidStarsPayload,
  MAX_STAR_AMOUNT,
  MIN_STAR_AMOUNT,
  parseStarAmount,
  type DonationConfig,
} from "./donate.config.js";
import { customStarsDonationConversation } from "./donate.conversations.js";
import {
  createBinanceInfoKeyboard,
  createDonateGroupKeyboard,
  createDonateMainKeyboard,
  createDonateStarsKeyboard,
  formatBinanceInfoMessage,
  formatDonateGroupDmFailedMessage,
  formatDonateGroupDmSentMessage,
  formatDonateMainMessage,
  formatDonateStarsMenuMessage,
  formatDonationAdminNotice,
  formatDonationThankYouMessage,
  resolveDonateLocale,
  sendStarsDonationInvoice,
} from "./donate.service.js";

export interface DonateFeatureDeps {
  donationConfig: DonationConfig;
  userDataSource: UserDataSource;
  metrics: MetricsService;
  generateAllowedUsername?: string | null | undefined;
}

export function createDonateFeature(deps: DonateFeatureDeps): Composer<AppContext> {
  const feature = new Composer<AppContext>();
  const commandGroup = new CommandGroup<AppContext>();
  const { donationConfig } = deps;

  feature.use(
    createConversation<AppContext, AppContext>(
      (conv, ctx) => customStarsDonationConversation(conv, ctx),
      { id: "donateCustomStars", parallel: true },
    ),
  );

  registerFeatureCommand(commandGroup, "DONATE", async (ctx) => {
    const locale = resolveDonateLocale(ctx);

    if (!hasAnyDonationMethod(donationConfig)) {
      await ctx.reply(formatDonateMainMessage(locale, donationConfig));
      return;
    }

    if (isGroupChat(ctx)) {
      const userId = ctx.from?.id;
      const username = ctx.from?.username;

      if (userId) {
        try {
          await ctx.api.sendMessage(userId, formatDonateMainMessage(locale, donationConfig), {
            parse_mode: "Markdown",
            reply_markup: createDonateMainKeyboard(locale, donationConfig),
          });
          await ctx.reply(formatDonateGroupDmSentMessage(locale, username), {
            parse_mode: "Markdown",
          });
          return;
        } catch (error) {
          logWarn("donate.group_dm_failed", { userId, error });
        }
      }

      await ctx.reply(formatDonateGroupDmFailedMessage(locale, username), {
        parse_mode: "Markdown",
        reply_markup: createDonateGroupKeyboard(locale, ctx.me.username),
      });
      return;
    }

    const arg = ctx.message?.text?.trim().split(/\s+/).slice(1)[0];
    if (arg) {
      if (!donationConfig.starsEnabled) {
        await ctx.reply(formatDonateMainMessage(locale, donationConfig), {
          parse_mode: "Markdown",
          reply_markup: createDonateMainKeyboard(locale, donationConfig),
        });
        return;
      }

      const amount = parseStarAmount(arg);
      if (amount === null) {
        await ctx.reply(
          locale === "es"
            ? `❌ Indica una cantidad válida de Estrellas entre ${MIN_STAR_AMOUNT} y ${MAX_STAR_AMOUNT} (ej. \`/donar 50\`).`
            : `❌ Please enter a valid Stars amount between ${MIN_STAR_AMOUNT} and ${MAX_STAR_AMOUNT} (e.g. \`/donate 50\`).`,
          { parse_mode: "Markdown" },
        );
        return;
      }

      await sendStarsDonationInvoice(ctx, locale, amount);
      return;
    }

    await ctx.reply(formatDonateMainMessage(locale, donationConfig), {
      parse_mode: "Markdown",
      reply_markup: createDonateMainKeyboard(locale, donationConfig),
    });
  });

  feature.callbackQuery("donate:menu", async (ctx) => {
    const locale = resolveDonateLocale(ctx);
    await ctx.answerCallbackQuery();
    const text = formatDonateMainMessage(locale, donationConfig);
    const reply_markup = createDonateMainKeyboard(locale, donationConfig);
    await ctx.editMessageText(text, { parse_mode: "Markdown", reply_markup }).catch(async () => {
      await ctx.reply(text, { parse_mode: "Markdown", reply_markup });
    });
  });

  feature.callbackQuery("donate:stars:menu", async (ctx) => {
    const locale = resolveDonateLocale(ctx);
    if (!donationConfig.starsEnabled) {
      await ctx.answerCallbackQuery({
        text:
          locale === "es"
            ? "Telegram Stars no está habilitado."
            : "Telegram Stars is currently disabled.",
        show_alert: true,
      });
      return;
    }
    if (isGroupChat(ctx)) {
      await ctx.answerCallbackQuery({
        text:
          locale === "es"
            ? "Abre el chat privado del bot para donar con Estrellas."
            : "Please open a private chat with the bot to donate with Stars.",
        show_alert: true,
      });
      return;
    }

    await ctx.answerCallbackQuery();
    const text = formatDonateStarsMenuMessage(locale);
    const reply_markup = createDonateStarsKeyboard(locale);
    await ctx.editMessageText(text, { parse_mode: "Markdown", reply_markup }).catch(async () => {
      await ctx.reply(text, { parse_mode: "Markdown", reply_markup });
    });
  });

  feature.callbackQuery("donate:stars:custom", async (ctx) => {
    const locale = resolveDonateLocale(ctx);
    if (!donationConfig.starsEnabled) {
      await ctx.answerCallbackQuery({
        text:
          locale === "es"
            ? "Telegram Stars no está habilitado."
            : "Telegram Stars is currently disabled.",
        show_alert: true,
      });
      return;
    }
    if (isGroupChat(ctx)) {
      await ctx.answerCallbackQuery({
        text:
          locale === "es"
            ? "Usa el chat privado del bot para donar con Estrellas."
            : "Please use private chat with the bot to donate with Stars.",
        show_alert: true,
      });
      return;
    }

    await ctx.answerCallbackQuery();
    await ctx.conversation.enter("donateCustomStars");
  });

  feature.callbackQuery(/^donate:stars:(\d+)$/, async (ctx) => {
    const locale = resolveDonateLocale(ctx);
    if (!donationConfig.starsEnabled) {
      await ctx.answerCallbackQuery({
        text:
          locale === "es"
            ? "Telegram Stars no está habilitado."
            : "Telegram Stars is currently disabled.",
        show_alert: true,
      });
      return;
    }
    if (isGroupChat(ctx)) {
      await ctx.answerCallbackQuery({
        text:
          locale === "es"
            ? "Usa el chat privado del bot para donar con Estrellas."
            : "Please use private chat with the bot to donate with Stars.",
        show_alert: true,
      });
      return;
    }

    const amount = parseStarAmount(ctx.match[1] ?? "");
    if (amount === null) {
      await ctx.answerCallbackQuery({
        text: locale === "es" ? "Monto inválido." : "Invalid amount.",
        show_alert: true,
      });
      return;
    }

    await ctx.answerCallbackQuery();
    await sendStarsDonationInvoice(ctx, locale, amount);
  });

  feature.callbackQuery("donate:binance", async (ctx) => {
    const locale = resolveDonateLocale(ctx);
    if (!donationConfig.binancePayId && !donationConfig.binanceUrl) {
      await ctx.answerCallbackQuery({
        text:
          locale === "es" ? "Binance Pay no está configurado." : "Binance Pay is not configured.",
        show_alert: true,
      });
      return;
    }

    await ctx.answerCallbackQuery();
    const text = formatBinanceInfoMessage(locale, donationConfig);
    const reply_markup = createBinanceInfoKeyboard(locale, donationConfig);
    await ctx.editMessageText(text, { parse_mode: "Markdown", reply_markup }).catch(async () => {
      await ctx.reply(text, { parse_mode: "Markdown", reply_markup });
    });
  });

  feature.on("pre_checkout_query", async (ctx) => {
    const query = ctx.preCheckoutQuery;
    const isValid =
      donationConfig.starsEnabled &&
      query.currency === "XTR" &&
      isValidStarsPayload(query.invoice_payload, query.total_amount);

    if (!isValid) {
      await ctx.answerPreCheckoutQuery(false, {
        error_message: "This donation invoice is no longer valid. Please generate a new one.",
      });
      return;
    }

    await ctx.answerPreCheckoutQuery(true);
  });

  feature.on("message:successful_payment", async (ctx) => {
    const payment = ctx.message.successful_payment;
    if (!payment.invoice_payload.startsWith(DONATE_PAYLOAD_PREFIX)) {
      return;
    }

    const locale = resolveDonateLocale(ctx);
    const stars = payment.total_amount;
    const userId = ctx.from?.id;
    const username = ctx.from?.username;

    deps.metrics.recordEvent("donation.completed");
    logInfo("donation.completed", {
      userId,
      username,
      stars,
      currency: payment.currency,
      chargeId: payment.telegram_payment_charge_id,
    });

    await ctx.reply(formatDonationThankYouMessage(locale, stars), {
      parse_mode: "Markdown",
    });

    if (deps.generateAllowedUsername) {
      const adminUser = await deps.userDataSource
        .findUserByUsername(deps.generateAllowedUsername)
        .catch(() => null);
      const adminChatId =
        adminUser?.telegramId !== null && adminUser?.telegramId !== undefined
          ? Number(adminUser.telegramId)
          : null;

      if (adminChatId && Number.isInteger(adminChatId) && adminChatId > 0) {
        await ctx.api
          .sendMessage(
            adminChatId,
            formatDonationAdminNotice({
              username,
              userId,
              stars,
              chargeId: payment.telegram_payment_charge_id,
            }),
            { parse_mode: "Markdown" },
          )
          .catch(() => {});
      }
    }
  });

  feature.use(commandGroup.middleware());
  return feature;
}
