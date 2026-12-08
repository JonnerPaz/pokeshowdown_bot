import { createHash } from "node:crypto";

import "dotenv/config";
import type { Bot } from "grammy";
import { prisma } from "./data/postgres/index.js";
import {
  GROUP_SCHEDULED_ENCOUNTER_TIMEOUT_MS,
  GROUP_SCHEDULED_MAX_MISSED,
  GROUP_SCHEDULED_SPAWN_INTERVAL_MS,
} from "./domain/data/constants.js";
import { ARENA_DEFAULT_TURN_TIMEOUT_MS } from "./features/arena/arena.service.js";
import { normalizeTelegramUsername } from "./features/common/stringHelper.js";
import { resolveDonationConfig } from "./features/donate/donate.config.js";
import { ScheduledGroupSpawnService } from "./features/pokemon/scheduledSpawn.service.js";
import type { AppContext } from "./presentation/data/types.js";
import { MainBot } from "./presentation/mainbot.js";
import { Server } from "./presentation/server.js";
import { createWebApp } from "./presentation/web/app.js";

const WEBAPP_MENU_TEXT = "Open Arena";
const TELEGRAM_WEBHOOK_SECRET_PATTERN = /^[A-Za-z0-9_-]{1,256}$/;

function normalizeWebhookSecret(raw: string | undefined): string | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  if (TELEGRAM_WEBHOOK_SECRET_PATTERN.test(value)) {
    return value;
  }
  // Auto-generated PaaS secrets (e.g. Render base64) may contain +, /, = which
  // Telegram rejects in setWebhook. Derive a deterministic Telegram-safe hex token.
  return createHash("sha256").update(value).digest("hex");
}

function resolveWebAppUrl(raw: string | undefined): string | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  if (!value.startsWith("https://")) {
    console.error("WEBAPP_URL must start with https://; the web layer stays disabled");
    return undefined;
  }
  return value.replace(/\/+$/, "");
}

function readMaxAgeSeconds(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return undefined;
  return Math.floor(value);
}

function readSecondsAsMs(raw: string | undefined, fallbackMs: number): number {
  if (!raw) return fallbackMs;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return fallbackMs;
  return Math.floor(value * 1000);
}

function readHoursAsMsAllowZero(raw: string | undefined, fallbackMs: number): number {
  if (raw === undefined || raw.trim() === "") return fallbackMs;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return fallbackMs;
  return Math.floor(value * 60 * 60 * 1000);
}

function readPositiveInt(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return Math.floor(value);
}

async function registerArenaMenuButton(bot: Bot<AppContext>, url: string): Promise<void> {
  try {
    await bot.api.setChatMenuButton({
      menu_button: { type: "web_app", text: WEBAPP_MENU_TEXT, web_app: { url } },
    });
    console.log(`Arena menu button registered for ${url}`);
  } catch (error) {
    // A failed menu button must never prevent the bot from starting.
    console.error("failed to register the arena menu button", { error });
  }
}

async function startup() {
  const {
    API_KEY: apiKey,
    WEBHOOK_URL: webhookUrl,
    WEBHOOK_SECRET: rawWebhookSecret,
    BOT_MODE: rawBotMode,
    DROP_PENDING_UPDATES: rawDropPending,
  } = process.env;
  const webhookSecret = normalizeWebhookSecret(rawWebhookSecret);
  const port = process.env.PORT ? Number(process.env.PORT) : 5000;
  if (!apiKey) throw new Error("API_KEY is not defined");

  const mode =
    rawBotMode?.toLowerCase() === "webhook"
      ? "webhook"
      : rawBotMode?.toLowerCase() === "polling" || !webhookUrl
        ? "polling"
        : "webhook";

  const dropPendingUpdates = rawDropPending === "true";

  if (mode === "webhook") {
    if (!webhookUrl) throw new Error("WEBHOOK_URL is not defined");
    if (!webhookSecret) throw new Error("WEBHOOK_SECRET is not defined");
  }

  const webAppUrl = resolveWebAppUrl(process.env.WEBAPP_URL);
  const turnTimeoutMs = readSecondsAsMs(
    process.env.ARENA_TURN_TIMEOUT_SEC,
    ARENA_DEFAULT_TURN_TIMEOUT_MS,
  );
  const generateAllowedUsername = normalizeTelegramUsername(process.env.GENERATE_ALLOWED_USERNAME);
  const donationConfig = resolveDonationConfig(process.env);

  const botInstance = new MainBot(apiKey, {
    webAppUrl,
    turnTimeoutMs,
    generateAllowedUsername,
    donationConfig,
  });
  await botInstance.registerControllers();

  const arena = botInstance.deps.arena;
  const webApp =
    webAppUrl && arena
      ? createWebApp({
          deps: botInstance.deps,
          botToken: apiKey,
          botUsername: botInstance.bot.botInfo.username,
          maxAgeSeconds: readMaxAgeSeconds(process.env.WEBAPP_AUTH_MAX_AGE_SEC),
          arena,
        })
      : undefined;

  const server = new Server({
    port,
    bot: botInstance.bot,
    mode,
    ...(webApp ? { webApp } : {}),
    ...(mode === "webhook" ? { webhookUrl, webhookSecret } : {}),
  });
  await server.setup();

  if (webAppUrl) {
    await registerArenaMenuButton(botInstance.bot, webAppUrl);
  }

  if (mode === "polling") {
    await botInstance.bot.api.deleteWebhook({ drop_pending_updates: dropPendingUpdates });
    void botInstance.bot.start({
      drop_pending_updates: dropPendingUpdates,
      onStart: (info) => {
        console.log(`Bot @${info.username} started in polling mode`);
      },
    });
  }

  const scheduledIntervalMs = readHoursAsMsAllowZero(
    process.env.GROUP_SPAWN_INTERVAL_HOURS,
    GROUP_SCHEDULED_SPAWN_INTERVAL_MS,
  );
  const scheduledTimeoutMs =
    readPositiveInt(
      process.env.GROUP_SCHEDULED_TIMEOUT_MIN,
      Math.round(GROUP_SCHEDULED_ENCOUNTER_TIMEOUT_MS / 60_000),
    ) * 60_000;
  const scheduledMaxMissed = readPositiveInt(
    process.env.GROUP_SCHEDULED_MAX_MISSED,
    GROUP_SCHEDULED_MAX_MISSED,
  );

  const scheduledSpawns = new ScheduledGroupSpawnService({
    api: botInstance.bot.api,
    groupChatDataSource: botInstance.deps.groupChatDataSource,
    groupEncounterService: botInstance.deps.groupEncounterService,
    pokeApi: botInstance.deps.pokeApi,
    intervalMs: scheduledIntervalMs,
    encounterTimeoutMs: scheduledTimeoutMs,
    maxConsecutiveMissed: scheduledMaxMissed,
  });
  scheduledSpawns.start();

  const shutdown = async (signal: string) => {
    console.log(`\nReceived ${signal}. Shutting down gracefully...`);
    try {
      scheduledSpawns.stop();
      botInstance.deps.groupEncounterService.clearActiveEncounters();
      botInstance.deps.tournamentService?.destroy();
      if (mode === "polling") {
        await botInstance.bot.stop();
      }
      arena?.destroy();
      await server.close();
      await prisma.$disconnect();
      console.log("Cleanup complete. Process exiting.");
      process.exit(0);
    } catch (err) {
      console.error("Error during graceful shutdown:", err);
      process.exit(1);
    }
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

await startup();
