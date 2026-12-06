import { InlineKeyboard } from "grammy";

import { CONVERSATION_TIMEOUT_MS } from "../../domain/data/constants.js";
import type { AppContext, AppConversation } from "../../presentation/data/types.js";
import { MAX_STAR_AMOUNT, MIN_STAR_AMOUNT, parseStarAmount } from "./donate.config.js";
import { resolveDonateLocale, sendStarsDonationInvoice } from "./donate.service.js";

export async function customStarsDonationConversation(
  conv: AppConversation,
  ctx: AppContext,
): Promise<void> {
  const userId = ctx.from?.id;
  if (!userId) return;

  const locale = resolveDonateLocale(ctx);
  const cancelKeyboard = new InlineKeyboard().text(
    locale === "es" ? "❌ Cancelar" : "❌ Cancel",
    "donate:stars:cancel",
  );

  const promptMsg = await ctx.reply(
    locale === "es"
      ? `✏️ Escribe cuántas *Telegram Stars* deseas donar (un número entero entre *${MIN_STAR_AMOUNT}* y *${MAX_STAR_AMOUNT}*):`
      : `✏️ Enter how many *Telegram Stars* you would like to donate (a whole number between *${MIN_STAR_AMOUNT}* and *${MAX_STAR_AMOUNT}*):`,
    {
      parse_mode: "Markdown",
      reply_markup: cancelKeyboard,
    },
  );

  const response = await conv
    .waitFrom(userId, { maxMilliseconds: CONVERSATION_TIMEOUT_MS })
    .andFor(["message:text", "callback_query:data"])
    .unless(
      (c) =>
        Boolean(c.message?.text?.startsWith("/")) ||
        Boolean(c.callbackQuery?.data && c.callbackQuery.data !== "donate:stars:cancel"),
      { next: true },
    );

  await ctx.api.deleteMessage(ctx.chat!.id, promptMsg.message_id).catch(() => {});

  if (response.callbackQuery?.data === "donate:stars:cancel") {
    await response.answerCallbackQuery().catch(() => {});
    await ctx.reply(locale === "es" ? "Donación cancelada." : "Donation cancelled.");
    return;
  }

  const rawText = response.message?.text?.trim() ?? "";
  if (rawText.toLowerCase() === "cancel" || rawText.toLowerCase() === "cancelar") {
    await ctx.reply(locale === "es" ? "Donación cancelada." : "Donation cancelled.");
    return;
  }

  const amount = parseStarAmount(rawText);
  if (amount === null) {
    await ctx.reply(
      locale === "es"
        ? `❌ Monto inválido. Usa /donar para intentarlo de nuevo con un número entero entre ${MIN_STAR_AMOUNT} y ${MAX_STAR_AMOUNT}.`
        : `❌ Invalid amount. Use /donate to try again with a whole number between ${MIN_STAR_AMOUNT} and ${MAX_STAR_AMOUNT}.`,
    );
    return;
  }

  await sendStarsDonationInvoice(ctx, locale, amount);
}
