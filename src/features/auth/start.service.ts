import { InlineKeyboard } from "grammy";

import type { UserEntity } from "../../domain/entities/users.entity.js";
import type { AppContext } from "../../presentation/data/types.js";
import { escapeMarkdown } from "../common/stringHelper.js";

export type StartLocale = "en" | "es";

export function resolveStartLocale(ctx: AppContext): StartLocale {
  const text = ctx.message?.text?.trim().toLowerCase() ?? "";
  if (text.startsWith("/comenzar")) {
    return "es";
  }
  const lang = ctx.from?.language_code?.toLowerCase() ?? "";
  if (lang.startsWith("es")) {
    return "es";
  }
  return "en";
}

export function formatPrivateStartMessage(
  locale: StartLocale,
  user: UserEntity | null,
  botUsername: string,
): string {
  const botTag = `@${escapeMarkdown(botUsername)}`;

  if (!user) {
    if (locale === "es") {
      return (
        `🎮 *¡Bienvenido a PokeBotShowdown!* ⚡\n\n` +
        `Captura, entrena, intercambia y combate con tus Pokémon directamente en Telegram.\n\n` +
        `✨ *Características principales:*\n` +
        `• 🌿 *Capturas salvajes en grupos:* Atrapa Pokémon que aparecen en tus chats grupales con Pokéballs, Great, Ultra y Master Balls.\n` +
        `• 🎒 *Equipo y Caja PC:* Gestiona tu equipo de 6 Pokémon (/pokemons) y tu Caja (/box), evoluciona (/evolve) o hazlos Shiny (/shiny).\n` +
        `• 🎁 *Economía diaria:* Reclama suministros con /daily y mejora tus balls en /shop.\n` +
        `• ⚔️ *Battle Arena (Mini App):* Combates \`3v3\` / \`6v6\` en tiempo real contra amigos, Quick Match, CPU o en *Torneos Grupales* (/tournament).\n` +
        `• 🔄 *Intercambios y Pokédex:* Cambia Pokémon en grupos (/trade) o consulta stats al instante con \`${botTag} pikachu\`.\n\n` +
        `🚀 *Guía Rápida (3 pasos):*\n` +
        `1️⃣ Pulsa *Registrarme* abajo (o escribe /register) para elegir tu Pokémon inicial y recibir *10 Pokéballs + 2 Great Balls*.\n` +
        `2️⃣ Usa /daily para reclamar tus primeras recompensas diarias.\n` +
        `3️⃣ Añádeme a un grupo para capturar Pokémon salvajes, intercambiar o abrir combates en la Arena (/battle).\n\n` +
        `💖 ¿Te gusta el proyecto? Puedes apoyar los servidores de forma voluntaria con /donar.`
      );
    }

    return (
      `🎮 *Welcome to PokeBotShowdown!* ⚡\n\n` +
      `Catch, train, trade, and battle Pokémon right inside Telegram.\n\n` +
      `✨ *Core Features:*\n` +
      `• 🌿 *Wild Group Spawns:* Catch wild Pokémon that appear in your group chats using Pokéballs, Great, Ultra, and Master Balls.\n` +
      `• 🎒 *Party & PC Box:* Manage your 6-slot battle party (/pokemons) and PC storage (/box), evolve (/evolve), or unlock Shinies (/shiny).\n` +
      `• 🎁 *Daily Rewards & Shop:* Claim daily supplies with /daily and upgrade balls in /shop.\n` +
      `• ⚔️ *Battle Arena (Mini App):* Real-time \`3v3\` / \`6v6\` battles vs friends, Quick Match, CPU, or *Group Tournaments* (/tournament).\n` +
      `• 🔄 *Trading & Inline Pokédex:* Trade with friends in groups (/trade) or look up stats anywhere with \`${botTag} pikachu\`.\n\n` +
      `🚀 *Quick Start (3 Steps):*\n` +
      `1️⃣ Tap *Register & Pick Starter* below (or send /register) to choose your starter and receive *10 Pokéballs + 2 Great Balls*.\n` +
      `2️⃣ Claim your first daily supplies with /daily.\n` +
      `3️⃣ Add me to a group chat to catch wild spawns, trade, or start Arena battles (/battle).\n\n` +
      `💖 Enjoying the bot? You can voluntarily help cover server costs with /donate.`
    );
  }

  const trainer = escapeMarkdown(user.username);
  const partyCount = user.party.length;
  const totalCount = user.pokemons.length;

  if (locale === "es") {
    return (
      `👋 *¡Hola de nuevo, @${trainer}!* ⚡\n\n` +
      `📊 *Tu resumen:*\n` +
      `• 🐾 Equipo activo: *${partyCount}/6* (${totalCount} en total)\n` +
      `• 🔴 Pokéballs: *${user.pokeballs}* | 🔵 Great: *${user.greatballs}* | 🟡 Ultra: *${user.ultraballs}* | 🟣 Master: *${user.masterballs}*\n` +
      `• 🏆 Récord en Arena: *${user.wins}V - ${user.losses}D*\n\n` +
      `🚀 *Accesos rápidos:*\n` +
      `• /daily — Reclama tus Pokéballs diarias\n` +
      `• /pokemons y /box — Gestiona tu equipo, presets (/team) y Caja PC\n` +
      `• /battle — Abre una sala \`3v3\` / \`6v6\` en la Arena\n` +
      `• /pokedex \`<nombre>\` — Consulta estadísticas base y lore\n\n` +
      `Usa los botones de abajo o /help para ver todos los comandos.\n` +
      `💖 ¿Quieres ayudar a mantener los servidores? Usa /donar.`
    );
  }

  return (
    `👋 *Welcome back to PokeBotShowdown, @${trainer}!* ⚡\n\n` +
    `📊 *Trainer Snapshot:*\n` +
    `• 🐾 Active Party: *${partyCount}/6* (${totalCount} owned)\n` +
    `• 🔴 Pokéballs: *${user.pokeballs}* | 🔵 Great: *${user.greatballs}* | 🟡 Ultra: *${user.ultraballs}* | 🟣 Master: *${user.masterballs}*\n` +
    `• 🏆 Arena Record: *${user.wins}W - ${user.losses}L*\n\n` +
    `🚀 *Quick Actions:*\n` +
    `• /daily — Claim your daily Pokéballs & streak bonus\n` +
    `• /pokemons & /box — Manage your party, presets (/team), and PC Box\n` +
    `• /battle — Open a \`3v3\` / \`6v6\` Battle Arena room\n` +
    `• /pokedex \`<name>\` — Look up base stats and lore\n\n` +
    `Use the buttons below or /help to explore every command.\n` +
    `💖 Want to help cover server costs? Use /donate.`
  );
}

export function formatGroupStartMessage(locale: StartLocale): string {
  if (locale === "es") {
    return (
      `🎮 *PokeBotShowdown está listo en este grupo!* ⚡\n\n` +
      `🌿 Mientras conversan aparecerán Pokémon salvajes para capturar.\n` +
      `⚔️ Reta a otros entrenadores con /battle, organiza torneos con /tournament o intercambia con /trade.\n\n` +
      `👉 ¿Eres nuevo? Abre el chat privado abajo y usa /register para elegir tu inicial.`
    );
  }

  return (
    `🎮 *PokeBotShowdown is ready in this group!* ⚡\n\n` +
    `🌿 Wild Pokémon will spawn as trainers chat here.\n` +
    `⚔️ Challenge friends with /battle, host brackets with /tournament, or trade with /trade.\n\n` +
    `👉 New trainer? Open a private chat below and send /register to pick your starter!`
  );
}

export function createPrivateStartKeyboard(
  locale: StartLocale,
  options: { isRegistered: boolean; webAppUrl?: string | undefined; showDonate?: boolean },
): InlineKeyboard {
  const kb = new InlineKeyboard();

  if (!options.isRegistered) {
    kb.text(
      locale === "es" ? "🎮 Registrarme y elegir inicial" : "🎮 Register & Pick Starter",
      "start:register",
    ).row();
    kb.text(locale === "es" ? "📖 Comandos (/help)" : "📖 Commands (/help)", "start:help");
    if (options.showDonate) {
      kb.text(locale === "es" ? "💖 Apoyar el proyecto" : "💖 Support the Project", "start:donate");
    }
    return kb;
  }

  kb.text(locale === "es" ? "🎁 Reclamar Diario" : "🎁 Claim Daily", "start:daily")
    .text(locale === "es" ? "🎒 Mochila" : "🎒 Bag", "start:bag")
    .row();

  if (options.webAppUrl) {
    kb.webApp(locale === "es" ? "⚔️ Abrir Arena" : "⚔️ Open Arena", options.webAppUrl);
  }
  kb.text(locale === "es" ? "📖 Comandos (/help)" : "📖 Commands (/help)", "start:help");

  if (options.showDonate) {
    kb.row().text(
      locale === "es" ? "💖 Apoyar el proyecto" : "💖 Support the Project",
      "start:donate",
    );
  }

  return kb;
}

export function createGroupStartKeyboard(locale: StartLocale, botUsername: string): InlineKeyboard {
  return new InlineKeyboard().url(
    locale === "es" ? "🚀 Ir al chat privado" : "🚀 Start in Private Chat",
    `https://t.me/${botUsername}?start=quickstart`,
  );
}
