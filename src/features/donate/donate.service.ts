import { InlineKeyboard } from "grammy";

import type { AppContext } from "../../presentation/data/types.js";
import { escapeMarkdown } from "../common/stringHelper.js";
import {
  buildStarsPayload,
  hasAnyDonationMethod,
  MAX_STAR_AMOUNT,
  MIN_STAR_AMOUNT,
  STAR_PRESET_AMOUNTS,
  type DonationConfig,
} from "./donate.config.js";

export type DonateLocale = "en" | "es";

export function resolveDonateLocale(ctx: AppContext): DonateLocale {
  const text = ctx.message?.text?.trim().toLowerCase() ?? "";
  if (text.startsWith("/donar") || text.startsWith("/comenzar")) {
    return "es";
  }
  const lang = ctx.from?.language_code?.toLowerCase() ?? "";
  if (lang.startsWith("es")) {
    return "es";
  }
  return "en";
}

export function formatDonateMainMessage(locale: DonateLocale, config: DonationConfig): string {
  if (!hasAnyDonationMethod(config)) {
    return locale === "es"
      ? "💖 Las donaciones no están habilitadas en este momento. ¡Gracias igualmente por jugar a PokeBotShowdown!"
      : "💖 Donations are currently disabled. Thank you for playing PokeBotShowdown!";
  }

  if (locale === "es") {
    return (
      `💖 *Apoya a PokeBotShowdown* ⚡\n\n` +
      `PokeBotShowdown es un proyecto independiente, gratuito y sin anuncios. Si disfrutas jugando, puedes contribuir de forma voluntaria para ayudar a mantenerlo activo.\n\n` +
      `🛠️ *¿Para qué se utilizan los fondos?*\n` +
      `• 🖥️ Servidores 24/7 y base de datos PostgreSQL\n` +
      `• ⚔️ Infraestructura y disponibilidad de la Battle Arena (Mini App)\n` +
      `• 🔧 Mantenimiento continuo, correcciones y nuevas funciones\n\n` +
      `📜 *Transparencia y política:*\n` +
      `Todas las donaciones son *100% voluntarias* y *no otorgan ninguna ventaja, objeto, Pokémon ni beneficio dentro del bot*. Todo el contenido sigue siendo completamente gratuito para todos los entrenadores.\n\n` +
      `Elige abajo el método que prefieras:`
    );
  }

  return (
    `💖 *Support PokeBotShowdown* ⚡\n\n` +
    `PokeBotShowdown is an independent, free, ad-free project. If you enjoy playing, you can voluntarily help keep the bot running.\n\n` +
    `🛠️ *Where do donations go?*\n` +
    `• 🖥️ 24/7 server hosting and PostgreSQL database\n` +
    `• ⚔️ Battle Arena (Mini App) infrastructure and uptime\n` +
    `• 🔧 Ongoing maintenance, bug fixes, and new features\n\n` +
    `📜 *Transparency & Policy:*\n` +
    `All donations are *100% voluntary* and *do not grant any in-game advantage, items, Pokémon, or perks*. Every feature stays completely free for all trainers.\n\n` +
    `Choose your preferred method below:`
  );
}

export function formatDonateStarsMenuMessage(locale: DonateLocale): string {
  if (locale === "es") {
    return (
      `⭐ *Donar con Telegram Stars*\n\n` +
      `Usa el sistema oficial de Telegram Stars para apoyar los servidores directamente desde Telegram.\n\n` +
      `• 100% voluntario — sin ventajas ni recompensas en el juego.\n` +
      `• También puedes escribir \`/donar <cantidad>\` (entre ${MIN_STAR_AMOUNT} y ${MAX_STAR_AMOUNT} ⭐).\n\n` +
      `Selecciona una cantidad:`
    );
  }

  return (
    `⭐ *Donate with Telegram Stars*\n\n` +
    `Use Telegram's native Stars system to support server hosting right inside Telegram.\n\n` +
    `• 100% voluntary — no in-game perks or advantages.\n` +
    `• You can also send \`/donate <amount>\` (${MIN_STAR_AMOUNT}–${MAX_STAR_AMOUNT} ⭐).\n\n` +
    `Select an amount:`
  );
}

export function formatDonateGroupDmSentMessage(
  locale: DonateLocale,
  username: string | undefined,
): string {
  const mention = username ? ` @${escapeMarkdown(username)}` : "";
  if (locale === "es") {
    return `💖 Te envié las opciones de donación por mensaje privado,${mention}. ¡Gracias por apoyar el proyecto!`;
  }
  return `💖 I sent you the donation options in a private message,${mention}. Thank you for supporting the project!`;
}

export function formatDonateGroupDmFailedMessage(
  locale: DonateLocale,
  username: string | undefined,
): string {
  const mention = username ? ` @${escapeMarkdown(username)}` : "";
  if (locale === "es") {
    return (
      `💖 No pude enviarte un mensaje privado,${mention}.\n` +
      `Abre primero el chat privado del bot con el botón de abajo y vuelve a intentar /donar.`
    );
  }
  return (
    `💖 I couldn't send you a private message,${mention}.\n` +
    `Please open a private chat with the bot using the button below and try /donate there.`
  );
}

export function formatBinanceInfoMessage(locale: DonateLocale, config: DonationConfig): string {
  const payId = config.binancePayId;
  if (locale === "es") {
    return (
      `🟡 *Donar con Binance Pay*\n\n` +
      (payId
        ? `Copia el siguiente *Binance Pay ID* (toca sobre el código para copiarlo):\n\`${payId}\`\n\n`
        : "") +
      `1️⃣ Abre la app de Binance → *Pay* → *Enviar*.\n` +
      `2️⃣ Selecciona *Pay ID* y pega el código.\n\n` +
      `📜 Recuerda que es una contribución *100% voluntaria* para mantener los servidores y no otorga ventajas en el bot.`
    );
  }

  return (
    `🟡 *Donate with Binance Pay*\n\n` +
    (payId ? `Tap the *Binance Pay ID* below to copy it:\n\`${payId}\`\n\n` : "") +
    `1️⃣ Open the Binance app → *Pay* → *Send*.\n` +
    `2️⃣ Choose *Pay ID* and paste the code.\n\n` +
    `📜 Please note this is a *100% voluntary* contribution toward server costs and grants no in-game perks.`
  );
}

export function formatDonationThankYouMessage(locale: DonateLocale, stars: number): string {
  if (locale === "es") {
    return (
      `💖 *¡Muchísimas gracias por tu donación de ${stars} ⭐!*\n\n` +
      `Tu apoyo voluntario ayuda directamente a mantener los servidores y el desarrollo de PokeBotShowdown. ¡A atraparlos todos! ⚡`
    );
  }

  return (
    `💖 *Thank you so much for your ${stars} ⭐ donation!*\n\n` +
    `Your voluntary support directly helps cover server hosting and keep PokeBotShowdown running. Catch 'em all! ⚡`
  );
}

export function formatDonationAdminNotice(params: {
  username?: string | undefined;
  userId?: number | undefined;
  stars: number;
  chargeId: string;
}): string {
  const donor = params.username
    ? `@${escapeMarkdown(params.username)}`
    : `ID \`${params.userId ?? "unknown"}\``;
  return (
    `⭐ *New Telegram Stars Donation*\n\n` +
    `• Donor: ${donor} (\`${params.userId ?? "unknown"}\`)\n` +
    `• Amount: *${params.stars} XTR*\n` +
    `• Charge ID: \`${escapeMarkdown(params.chargeId)}\``
  );
}

export function createDonateMainKeyboard(
  locale: DonateLocale,
  config: DonationConfig,
): InlineKeyboard {
  const kb = new InlineKeyboard();

  if (config.starsEnabled) {
    kb.text(
      locale === "es" ? "⭐ Donar con Telegram Stars" : "⭐ Donate with Telegram Stars",
      "donate:stars:menu",
    ).row();
  }

  const externalRowCount = Number(Boolean(config.paypalUrl)) + Number(Boolean(config.kofiUrl));
  if (config.paypalUrl) {
    kb.url("💙 PayPal.me", config.paypalUrl);
  }
  if (config.kofiUrl) {
    kb.url("☕ Ko-fi", config.kofiUrl);
  }
  if (externalRowCount > 0) {
    kb.row();
  }

  if (config.binancePayId) {
    kb.text("🟡 Binance Pay", "donate:binance");
  } else if (config.binanceUrl) {
    kb.url("🟡 Binance Pay", config.binanceUrl);
  }

  return kb;
}

export function createDonateStarsKeyboard(locale: DonateLocale): InlineKeyboard {
  const kb = new InlineKeyboard();

  kb.text(`⭐ ${STAR_PRESET_AMOUNTS[0]}`, `donate:stars:${STAR_PRESET_AMOUNTS[0]}`)
    .text(`⭐ ${STAR_PRESET_AMOUNTS[1]}`, `donate:stars:${STAR_PRESET_AMOUNTS[1]}`)
    .text(`⭐ ${STAR_PRESET_AMOUNTS[2]}`, `donate:stars:${STAR_PRESET_AMOUNTS[2]}`)
    .row();

  kb.text(`⭐ ${STAR_PRESET_AMOUNTS[3]}`, `donate:stars:${STAR_PRESET_AMOUNTS[3]}`)
    .text(`⭐ ${STAR_PRESET_AMOUNTS[4]}`, `donate:stars:${STAR_PRESET_AMOUNTS[4]}`)
    .text(locale === "es" ? "✏️ Otro monto" : "✏️ Custom", "donate:stars:custom")
    .row();

  kb.text(locale === "es" ? "⬅️ Volver" : "⬅️ Back", "donate:menu");

  return kb;
}

export function createDonateGroupKeyboard(
  locale: DonateLocale,
  botUsername: string,
): InlineKeyboard {
  return new InlineKeyboard().url(
    locale === "es" ? "💖 Abrir chat privado para donar" : "💖 Open Private Chat to Donate",
    `https://t.me/${botUsername}?start=donate`,
  );
}

export function createBinanceInfoKeyboard(
  locale: DonateLocale,
  config: DonationConfig,
): InlineKeyboard {
  const kb = new InlineKeyboard();
  if (config.binanceUrl) {
    kb.url(
      locale === "es" ? "🔗 Abrir enlace de Binance Pay" : "🔗 Open Binance Pay Link",
      config.binanceUrl,
    ).row();
  }
  kb.text(locale === "es" ? "⬅️ Volver" : "⬅️ Back", "donate:menu");
  return kb;
}

export async function sendStarsDonationInvoice(
  ctx: AppContext,
  locale: DonateLocale,
  amount: number,
): Promise<void> {
  const title =
    locale === "es"
      ? `Apoyo voluntario a PokeBotShowdown (${amount} ⭐)`
      : `Voluntary Support for PokeBotShowdown (${amount} ⭐)`;
  const description =
    locale === "es"
      ? "Donación 100% voluntaria para servidores y mantenimiento. No otorga ventajas ni objetos en el bot."
      : "100% voluntary donation for server hosting and maintenance. Grants no in-game items or advantages.";
  const label = locale === "es" ? "Donación voluntaria" : "Voluntary Donation";
  const payload = buildStarsPayload(amount, ctx.from?.id);

  await ctx.replyWithInvoice(title, description, payload, "XTR", [{ label, amount }], {
    provider_token: "",
  });
}
