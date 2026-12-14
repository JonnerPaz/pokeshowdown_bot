import { CommandGroup } from "@grammyjs/commands";
import { Composer, InlineKeyboard } from "grammy";

import type { BattleFormat } from "../../domain/battle/types.js";
import type { TeamPresetDataSource } from "../../domain/datasource/teamPreset.datasource.js";
import type { UserDataSource } from "../../domain/datasource/user.datasource.js";
import type { UserEntity } from "../../domain/entities/users.entity.js";
import type { AppContext } from "../../presentation/data/types.js";
import { maxTeamSizeForFormat } from "../arena/arena.service.js";
import { isGroupChat } from "../common/chatHelper.js";
import { registerFeatureCommand } from "../common/commandHelper.js";
import { escapeMarkdown } from "../common/stringHelper.js";
import {
  formatDmCustomTeamPrompt,
  formatDmTeamDeclarationPrompt,
  formatTournamentBracket,
  formatTournamentLobby,
} from "./tournament.format.js";
import {
  createDmCustomTeamKeyboard,
  createDmTeamPickerKeyboard,
  createTournamentLobbyKeyboard,
  createTournamentSetupKeyboard,
} from "./tournament.keyboards.js";
import type { TournamentService } from "./tournament.service.js";
import { TournamentError, type Tournament } from "./tournament.types.js";

export interface TournamentFeatureDeps {
  userDataSource: UserDataSource;
  teamPresetDataSource?: TeamPresetDataSource | undefined;
  tournamentService?: TournamentService | null | undefined;
  webAppUrl?: string | undefined;
}

const ADMIN_ONLY_MESSAGE = "🚫 Only Telegram group administrators can manage group tournaments.";
const CREATOR_ONLY_START_MESSAGE =
  "🚫 Only the group admin who created this tournament can start it early.";

async function isGroupAdmin(ctx: AppContext, chatId: number, userId: number): Promise<boolean> {
  try {
    const member = await ctx.api.getChatMember(chatId, userId);
    return member.status === "creator" || member.status === "administrator";
  } catch {
    return false;
  }
}

function parseCreateArgs(args: string[]): { maxPlayers?: number; format?: BattleFormat } | null {
  let maxPlayers: number | undefined;
  let format: BattleFormat | undefined;

  for (const token of args) {
    const lower = token.toLowerCase();
    if (lower === "4" || lower === "8") {
      maxPlayers = Number(lower);
    } else if (lower === "3v3" || lower === "6v6") {
      format = lower;
    } else {
      return null;
    }
  }

  return {
    ...(maxPlayers !== undefined ? { maxPlayers } : {}),
    ...(format !== undefined ? { format } : {}),
  };
}

async function sendDmTeamDeclaration(
  ctx: AppContext,
  deps: TournamentFeatureDeps,
  tournament: Tournament,
  user: UserEntity,
  userId: number,
): Promise<boolean> {
  const presets =
    deps.teamPresetDataSource && user.id !== null
      ? await deps.teamPresetDataSource.findByUserId(user.id)
      : [];
  const text = formatDmTeamDeclarationPrompt(tournament, user, presets);
  const reply_markup = createDmTeamPickerKeyboard(tournament.id, presets);

  try {
    await ctx.api.sendMessage(userId, text, {
      parse_mode: "Markdown",
      reply_markup,
    });
    return true;
  } catch {
    return false;
  }
}

async function refreshGroupLobbyMessage(ctx: AppContext, tournament: Tournament): Promise<void> {
  if (!tournament.messageId) return;
  const text = formatTournamentLobby(tournament);
  const reply_markup = createTournamentLobbyKeyboard(tournament, ctx.me.username);
  await ctx.api
    .editMessageText(tournament.chatId, tournament.messageId, text, {
      parse_mode: "Markdown",
      reply_markup,
    })
    .catch(() => {});
}

export function createTournamentFeature(deps: TournamentFeatureDeps): Composer<AppContext> {
  const feature = new Composer<AppContext>();
  const commandGroup = new CommandGroup<AppContext>();
  const customDrafts = new Map<string, number[]>();

  // Intercept `/start tourney_<id>` deep links in DM before authFeature's `/start`
  feature.command("start", async (ctx, next) => {
    const payload = ctx.match?.trim() ?? "";
    if (!payload.startsWith("tourney_") || isGroupChat(ctx)) {
      await next();
      return;
    }

    const tournamentId = payload.slice("tourney_".length).trim();
    const userId = ctx.from?.id;
    if (!userId || !deps.tournamentService) return;

    const tournament = deps.tournamentService.getTournament(tournamentId);
    if (!tournament || tournament.status !== "registration") {
      await ctx.reply("⌛ That tournament is no longer accepting team declarations.");
      return;
    }

    const user = await deps.userDataSource.findUserByTelegramId(userId);
    if (!user) {
      await ctx.reply("You are not registered! Use /register first.");
      return;
    }

    const isJoined = tournament.players.some((p) => p.telegramId === userId);
    if (!isJoined) {
      try {
        deps.tournamentService.joinTournament(tournament.id, user);
        await refreshGroupLobbyMessage(ctx, tournament);
      } catch (err) {
        await ctx.reply(
          err instanceof TournamentError ? err.message : "Could not join the tournament.",
        );
        return;
      }
    }

    await sendDmTeamDeclaration(ctx, deps, tournament, user, userId);
  });

  // Main /tournament (/torneo) command
  registerFeatureCommand(commandGroup, "TOURNAMENT", async (ctx) => {
    if (!deps.tournamentService || !deps.webAppUrl) {
      await ctx.reply("🏟️ Group Tournaments require the Mini App Arena to be enabled.");
      return;
    }

    const userId = ctx.from?.id;
    if (!userId) return;

    if (!isGroupChat(ctx)) {
      await ctx.reply(
        "🏟️ Tournaments are hosted in Telegram group chats!\nAdd me to a group and have a group admin run `/tournament`.",
        { parse_mode: "Markdown" },
      );
      return;
    }

    const chatId = ctx.chat!.id;
    const args = (ctx.message?.text ?? "").trim().split(/\s+/).slice(1);
    const sub = args[0]?.toLowerCase() ?? "";
    const active = deps.tournamentService.getActiveForChat(chatId);

    if (sub === "status" || sub === "estado") {
      if (!active) {
        await ctx.reply("No active tournament in this group right now.");
        return;
      }
      if (active.status === "registration") {
        await ctx.reply(formatTournamentLobby(active), {
          parse_mode: "Markdown",
          reply_markup: createTournamentLobbyKeyboard(active, ctx.me.username),
        });
      } else {
        await ctx.reply(formatTournamentBracket(active), { parse_mode: "Markdown" });
      }
      return;
    }

    if (sub === "cancel" || sub === "cancelar") {
      if (!(await isGroupAdmin(ctx, chatId, userId))) {
        await ctx.reply(ADMIN_ONLY_MESSAGE);
        return;
      }
      if (!active) {
        await ctx.reply("There is no active tournament to cancel in this group.");
        return;
      }
      await deps.tournamentService.cancelTournament(active.id);
      await ctx.reply(`❌ Tournament \`#${active.id}\` was cancelled by an admin.`, {
        parse_mode: "Markdown",
      });
      return;
    }

    if (sub === "start" || sub === "iniciar") {
      if (!(await isGroupAdmin(ctx, chatId, userId))) {
        await ctx.reply(ADMIN_ONLY_MESSAGE);
        return;
      }
      if (!active) {
        await ctx.reply("There is no active tournament in registration.");
        return;
      }
      if (active.creatorTelegramId !== userId) {
        await ctx.reply(CREATOR_ONLY_START_MESSAGE);
        return;
      }
      try {
        const started = await deps.tournamentService.startTournament(active.id);
        await ctx.reply(formatTournamentBracket(started), { parse_mode: "Markdown" });
      } catch (err) {
        await ctx.reply(err instanceof TournamentError ? err.message : "Failed to start.");
      }
      return;
    }

    if (active) {
      if (active.status === "registration") {
        await ctx.reply(formatTournamentLobby(active), {
          parse_mode: "Markdown",
          reply_markup: createTournamentLobbyKeyboard(active, ctx.me.username),
        });
      } else {
        await ctx.reply(formatTournamentBracket(active), { parse_mode: "Markdown" });
      }
      return;
    }

    if (!(await isGroupAdmin(ctx, chatId, userId))) {
      await ctx.reply(ADMIN_ONLY_MESSAGE);
      return;
    }

    if (args.length === 0) {
      await ctx.reply("🏟️ *Host a Group Tournament*\nSelect the bracket size and battle format:", {
        parse_mode: "Markdown",
        reply_markup: createTournamentSetupKeyboard(userId),
      });
      return;
    }

    const parsedArgs = parseCreateArgs(args);
    if (!parsedArgs) {
      await ctx.reply("Usage: `/tournament [4|8] [3v3|6v6]` or `/tournament status|start|cancel`", {
        parse_mode: "Markdown",
      });
      return;
    }

    try {
      const chatTitle = "title" in ctx.chat! ? ctx.chat.title : null;
      const tournament = deps.tournamentService.createTournament({
        chatId,
        chatTitle,
        creatorTelegramId: userId,
        maxPlayers: parsedArgs.maxPlayers ?? 4,
        format: parsedArgs.format ?? "3v3",
      });
      const sent = await ctx.reply(formatTournamentLobby(tournament), {
        parse_mode: "Markdown",
        reply_markup: createTournamentLobbyKeyboard(tournament, ctx.me.username),
      });
      deps.tournamentService.setLobbyMessageId(tournament.id, sent.message_id);
    } catch (err) {
      await ctx.reply(
        err instanceof TournamentError ? err.message : "Could not create tournament.",
      );
    }
  });

  // Admin setup picker callback
  feature.callbackQuery(/^tny:create:(4|8):(3v3|6v6):(\d+)$/, async (ctx) => {
    const size = Number(ctx.match[1]) as 4 | 8;
    const format = ctx.match[2] as BattleFormat;
    const callerId = ctx.from?.id;
    const chatId = ctx.chat?.id;
    if (!callerId || !chatId || !deps.tournamentService) return;

    if (!(await isGroupAdmin(ctx, chatId, callerId))) {
      await ctx.answerCallbackQuery({ text: ADMIN_ONLY_MESSAGE, show_alert: true });
      return;
    }

    try {
      const chatTitle = ctx.chat && "title" in ctx.chat ? ctx.chat.title : null;
      const tournament = deps.tournamentService.createTournament({
        chatId,
        chatTitle,
        creatorTelegramId: callerId,
        maxPlayers: size,
        format,
      });
      await ctx.answerCallbackQuery({ text: "🏟️ Tournament created!" });
      const msg = await ctx.editMessageText(formatTournamentLobby(tournament), {
        parse_mode: "Markdown",
        reply_markup: createTournamentLobbyKeyboard(tournament, ctx.me.username),
      });
      if (typeof msg === "object" && msg && "message_id" in msg) {
        deps.tournamentService.setLobbyMessageId(tournament.id, msg.message_id);
      } else if (ctx.callbackQuery.message?.message_id) {
        deps.tournamentService.setLobbyMessageId(
          tournament.id,
          ctx.callbackQuery.message.message_id,
        );
      }
    } catch (err) {
      await ctx.answerCallbackQuery({
        text: err instanceof TournamentError ? err.message : "Could not create tournament.",
        show_alert: true,
      });
    }
  });

  // Join tournament callback
  feature.callbackQuery(/^tny:join:([a-zA-Z0-9_-]+)$/, async (ctx) => {
    const tournamentId = ctx.match[1]!;
    const userId = ctx.from?.id;
    if (!userId || !deps.tournamentService) return;

    const user = await deps.userDataSource.findUserByTelegramId(userId);
    if (!user) {
      await ctx.answerCallbackQuery({
        text: "You must register first with /register in DM!",
        show_alert: true,
      });
      return;
    }

    try {
      deps.tournamentService.joinTournament(tournamentId, user);
      const tournament = deps.tournamentService.getTournament(tournamentId)!;
      const dmSent = await sendDmTeamDeclaration(ctx, deps, tournament, user, userId);

      await ctx.answerCallbackQuery({
        text: dmSent
          ? "✅ Joined! Check your DM with me to declare & lock your team."
          : "✅ Joined! Tap '🔒 Declare Team in DM' below to lock your team privately.",
        show_alert: true,
      });
      await refreshGroupLobbyMessage(ctx, tournament);
    } catch (err) {
      await ctx.answerCallbackQuery({
        text: err instanceof TournamentError ? err.message : "Could not join tournament.",
        show_alert: true,
      });
    }
  });

  // Leave tournament callback
  feature.callbackQuery(/^tny:leave:([a-zA-Z0-9_-]+)$/, async (ctx) => {
    const tournamentId = ctx.match[1]!;
    const userId = ctx.from?.id;
    if (!userId || !deps.tournamentService) return;

    try {
      const tournament = deps.tournamentService.leaveTournament(tournamentId, userId);
      await ctx.answerCallbackQuery({ text: "🚪 You left the tournament." });
      await refreshGroupLobbyMessage(ctx, tournament);
    } catch (err) {
      await ctx.answerCallbackQuery({
        text: err instanceof TournamentError ? err.message : "Could not leave tournament.",
        show_alert: true,
      });
    }
  });

  // Admin start tournament callback
  feature.callbackQuery(/^tny:start:([a-zA-Z0-9_-]+)$/, async (ctx) => {
    const tournamentId = ctx.match[1]!;
    const userId = ctx.from?.id;
    const chatId = ctx.chat?.id;
    if (!userId || !chatId || !deps.tournamentService) return;

    if (!(await isGroupAdmin(ctx, chatId, userId))) {
      await ctx.answerCallbackQuery({ text: ADMIN_ONLY_MESSAGE, show_alert: true });
      return;
    }

    const existing = deps.tournamentService.getTournament(tournamentId);
    if (existing && existing.creatorTelegramId !== userId) {
      await ctx.answerCallbackQuery({ text: CREATOR_ONLY_START_MESSAGE, show_alert: true });
      return;
    }

    try {
      const started = await deps.tournamentService.startTournament(tournamentId);
      await ctx.answerCallbackQuery({ text: "🚀 Tournament started!" });
      await ctx
        .editMessageText(formatTournamentBracket(started), {
          parse_mode: "Markdown",
          reply_markup: new InlineKeyboard(),
        })
        .catch(() => {});
    } catch (err) {
      await ctx.answerCallbackQuery({
        text: err instanceof TournamentError ? err.message : "Could not start tournament.",
        show_alert: true,
      });
    }
  });

  // Admin cancel tournament callback
  feature.callbackQuery(/^tny:cancel:([a-zA-Z0-9_-]+)$/, async (ctx) => {
    const tournamentId = ctx.match[1]!;
    const userId = ctx.from?.id;
    const chatId = ctx.chat?.id;
    if (!userId || !chatId || !deps.tournamentService) return;

    if (!(await isGroupAdmin(ctx, chatId, userId))) {
      await ctx.answerCallbackQuery({ text: ADMIN_ONLY_MESSAGE, show_alert: true });
      return;
    }

    try {
      const cancelled = await deps.tournamentService.cancelTournament(tournamentId);
      await ctx.answerCallbackQuery({ text: "❌ Tournament cancelled." });
      await ctx
        .editMessageText(`❌ Tournament \`#${cancelled.id}\` was cancelled by an admin.`, {
          parse_mode: "Markdown",
          reply_markup: new InlineKeyboard(),
        })
        .catch(() => {});
    } catch (err) {
      await ctx.answerCallbackQuery({
        text: err instanceof TournamentError ? err.message : "Could not cancel tournament.",
        show_alert: true,
      });
    }
  });

  // DM: Lock Current Active Party
  feature.callbackQuery(/^tny:dm:party:([a-zA-Z0-9_-]+)$/, async (ctx) => {
    const tournamentId = ctx.match[1]!;
    const userId = ctx.from?.id;
    if (!userId || !deps.tournamentService) return;

    const tournament = deps.tournamentService.getTournament(tournamentId);
    if (!tournament) {
      await ctx.answerCallbackQuery({ text: "Tournament not found or expired.", show_alert: true });
      return;
    }

    const user = await deps.userDataSource.findUserByTelegramId(userId);
    if (!user) {
      await ctx.answerCallbackQuery({ text: "You are not registered.", show_alert: true });
      return;
    }

    const maxSize = maxTeamSizeForFormat(tournament.format);
    const pokemonIds = user.party
      .map((p) => p.id)
      .filter((id): id is number => id !== null)
      .slice(0, maxSize);

    try {
      const player = await deps.tournamentService.lockPlayerTeam(
        tournamentId,
        user,
        pokemonIds,
        "Active Party",
      );
      await ctx.answerCallbackQuery({ text: "🔒 Team locked for the tournament!" });
      await ctx
        .editMessageText(
          `🔒 *Team Locked!* (${escapeMarkdown(player.teamLabel ?? "Active Party")})\n\nYour ${pokemonIds.length} Pokémon are frozen for Tournament \`#${tournament.id}\`. You'll be notified here when your match is ready.`,
          { parse_mode: "Markdown", reply_markup: new InlineKeyboard() },
        )
        .catch(() => {});
      await refreshGroupLobbyMessage(ctx, tournament);
    } catch (err) {
      await ctx.answerCallbackQuery({
        text: err instanceof TournamentError ? err.message : "Failed to lock team.",
        show_alert: true,
      });
    }
  });

  // DM: Lock Saved Team Preset
  feature.callbackQuery(/^tny:dm:preset:([a-zA-Z0-9_-]+):(\d+)$/, async (ctx) => {
    const tournamentId = ctx.match[1]!;
    const presetId = Number(ctx.match[2]);
    const userId = ctx.from?.id;
    if (!userId || !deps.tournamentService || !deps.teamPresetDataSource) return;

    const tournament = deps.tournamentService.getTournament(tournamentId);
    if (!tournament) {
      await ctx.answerCallbackQuery({ text: "Tournament not found or expired.", show_alert: true });
      return;
    }

    const user = await deps.userDataSource.findUserByTelegramId(userId);
    if (!user || user.id === null) {
      await ctx.answerCallbackQuery({ text: "You are not registered.", show_alert: true });
      return;
    }

    const preset = await deps.teamPresetDataSource.findById(presetId, user.id);
    if (!preset) {
      await ctx.answerCallbackQuery({ text: "Team preset not found.", show_alert: true });
      return;
    }

    const maxSize = maxTeamSizeForFormat(tournament.format);
    const pokemonIds = preset.pokemonIds.slice(0, maxSize);

    try {
      const player = await deps.tournamentService.lockPlayerTeam(
        tournamentId,
        user,
        pokemonIds,
        `Preset: ${preset.name}`,
      );
      await ctx.answerCallbackQuery({ text: `🔒 Preset "${preset.name}" locked!` });
      await ctx
        .editMessageText(
          `🔒 *Team Locked!* (${escapeMarkdown(player.teamLabel ?? preset.name)})\n\nYour ${pokemonIds.length} Pokémon are frozen for Tournament \`#${tournament.id}\`. You'll be notified here when your match is ready.`,
          { parse_mode: "Markdown", reply_markup: new InlineKeyboard() },
        )
        .catch(() => {});
      await refreshGroupLobbyMessage(ctx, tournament);
    } catch (err) {
      await ctx.answerCallbackQuery({
        text: err instanceof TournamentError ? err.message : "Failed to lock preset.",
        show_alert: true,
      });
    }
  });

  // DM: Open custom team picker
  feature.callbackQuery(/^tny:dm:pick:([a-zA-Z0-9_-]+)$/, async (ctx) => {
    const tournamentId = ctx.match[1]!;
    const userId = ctx.from?.id;
    if (!userId || !deps.tournamentService) return;

    const tournament = deps.tournamentService.getTournament(tournamentId);
    if (!tournament || tournament.status !== "registration") {
      await ctx.answerCallbackQuery({ text: "Team declaration is closed.", show_alert: true });
      return;
    }

    const user = await deps.userDataSource.findUserByTelegramId(userId);
    if (!user || user.party.length === 0) {
      await ctx.answerCallbackQuery({ text: "Your active party is empty!", show_alert: true });
      return;
    }

    const draftKey = `${tournamentId}:${userId}`;
    const selectedIds = customDrafts.get(draftKey) ?? [];
    const maxSize = maxTeamSizeForFormat(tournament.format);

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageText(formatDmCustomTeamPrompt(tournament, user, selectedIds, maxSize), {
        parse_mode: "Markdown",
        reply_markup: createDmCustomTeamKeyboard(tournamentId, user.party, selectedIds, maxSize),
      })
      .catch(() => {});
  });

  // DM: Toggle a Pokémon in the custom team picker
  feature.callbackQuery(/^tny:dm:tog:([a-zA-Z0-9_-]+):(\d+)$/, async (ctx) => {
    const tournamentId = ctx.match[1]!;
    const pokemonId = Number(ctx.match[2]);
    const userId = ctx.from?.id;
    if (!userId || !deps.tournamentService) return;

    const tournament = deps.tournamentService.getTournament(tournamentId);
    if (!tournament || tournament.status !== "registration") {
      await ctx.answerCallbackQuery({ text: "Team declaration is closed.", show_alert: true });
      return;
    }

    const user = await deps.userDataSource.findUserByTelegramId(userId);
    if (!user) return;

    const maxSize = maxTeamSizeForFormat(tournament.format);
    const draftKey = `${tournamentId}:${userId}`;
    const current = [...(customDrafts.get(draftKey) ?? [])];
    const existingIdx = current.indexOf(pokemonId);

    if (existingIdx !== -1) {
      current.splice(existingIdx, 1);
    } else if (current.length < maxSize) {
      current.push(pokemonId);
    } else {
      await ctx.answerCallbackQuery({
        text: `You can pick at most ${maxSize} Pokémon for ${tournament.format.toUpperCase()}.`,
        show_alert: true,
      });
      return;
    }

    customDrafts.set(draftKey, current);
    await ctx.answerCallbackQuery();
    await ctx
      .editMessageText(formatDmCustomTeamPrompt(tournament, user, current, maxSize), {
        parse_mode: "Markdown",
        reply_markup: createDmCustomTeamKeyboard(tournamentId, user.party, current, maxSize),
      })
      .catch(() => {});
  });

  // DM: Confirm & lock custom team selection
  feature.callbackQuery(/^tny:dm:confirm:([a-zA-Z0-9_-]+)$/, async (ctx) => {
    const tournamentId = ctx.match[1]!;
    const userId = ctx.from?.id;
    if (!userId || !deps.tournamentService) return;

    const tournament = deps.tournamentService.getTournament(tournamentId);
    if (!tournament) {
      await ctx.answerCallbackQuery({ text: "Tournament not found or expired.", show_alert: true });
      return;
    }

    const user = await deps.userDataSource.findUserByTelegramId(userId);
    if (!user) return;

    const draftKey = `${tournamentId}:${userId}`;
    const selectedIds = customDrafts.get(draftKey) ?? [];
    if (selectedIds.length === 0) {
      await ctx.answerCallbackQuery({ text: "Select at least 1 Pokémon first!", show_alert: true });
      return;
    }

    try {
      const player = await deps.tournamentService.lockPlayerTeam(
        tournamentId,
        user,
        selectedIds,
        "Custom Selection",
      );
      customDrafts.delete(draftKey);
      await ctx.answerCallbackQuery({ text: "🔒 Custom team locked!" });
      await ctx
        .editMessageText(
          `🔒 *Team Locked!* (${escapeMarkdown(player.teamLabel ?? "Custom Selection")})\n\nYour ${selectedIds.length} Pokémon are frozen for Tournament \`#${tournament.id}\`. You'll be notified here when your match is ready.`,
          { parse_mode: "Markdown", reply_markup: new InlineKeyboard() },
        )
        .catch(() => {});
      await refreshGroupLobbyMessage(ctx, tournament);
    } catch (err) {
      await ctx.answerCallbackQuery({
        text: err instanceof TournamentError ? err.message : "Failed to lock custom team.",
        show_alert: true,
      });
    }
  });

  // DM: Back from custom team picker to main declaration menu
  feature.callbackQuery(/^tny:dm:back:([a-zA-Z0-9_-]+)$/, async (ctx) => {
    const tournamentId = ctx.match[1]!;
    const userId = ctx.from?.id;
    if (!userId || !deps.tournamentService) return;

    const tournament = deps.tournamentService.getTournament(tournamentId);
    if (!tournament || tournament.status !== "registration") {
      await ctx.answerCallbackQuery({ text: "Team declaration is closed.", show_alert: true });
      return;
    }

    const user = await deps.userDataSource.findUserByTelegramId(userId);
    if (!user) return;

    const presets =
      deps.teamPresetDataSource && user.id !== null
        ? await deps.teamPresetDataSource.findByUserId(user.id)
        : [];

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageText(formatDmTeamDeclarationPrompt(tournament, user, presets), {
        parse_mode: "Markdown",
        reply_markup: createDmTeamPickerKeyboard(tournament.id, presets),
      })
      .catch(() => {});
  });

  // Group Admin: Walkover override for a stuck/no-show match
  feature.callbackQuery(/^tny:wo:([a-zA-Z0-9_-]+):([^:]+):(\d+)$/, async (ctx) => {
    const tournamentId = ctx.match[1]!;
    const matchId = ctx.match[2]!;
    const winnerId = Number(ctx.match[3]);
    const callerId = ctx.from?.id;
    const chatId = ctx.chat?.id;
    if (!callerId || !chatId || !deps.tournamentService) return;

    if (!(await isGroupAdmin(ctx, chatId, callerId))) {
      await ctx.answerCallbackQuery({ text: ADMIN_ONLY_MESSAGE, show_alert: true });
      return;
    }

    try {
      await deps.tournamentService.adminWalkover(tournamentId, matchId, winnerId);
      await ctx.answerCallbackQuery({ text: "🏆 Walkover recorded!" });
      await ctx.editMessageReplyMarkup({ reply_markup: new InlineKeyboard() }).catch(() => {});
    } catch (err) {
      await ctx.answerCallbackQuery({
        text: err instanceof TournamentError ? err.message : "Could not record walkover.",
        show_alert: true,
      });
    }
  });

  feature.use(commandGroup.middleware());
  return feature;
}
