import { Composer } from "grammy";
import { CommandGroup } from "@grammyjs/commands";
import type { AppContext } from "../../presentation/data/types.js";
import { getAllCommands } from "../../presentation/controllers/commands.js";
import { registerFeatureCommand } from "../common/commandHelper.js";
import { displayCommandError } from "../common/errorHandler.js";
import { isAllowedDeveloperUsername } from "../common/stringHelper.js";

export interface SystemFeatureDeps {
  generateAllowedUsername?: string | null | undefined;
}

export function createSystemFeature(deps: SystemFeatureDeps = {}): Composer<AppContext> {
  const feature = new Composer<AppContext>();
  const commandGroup = new CommandGroup<AppContext>();

  registerFeatureCommand(commandGroup, "HELP", async (ctx: AppContext) => {
    try {
      let msg = `List of commands of @${ctx.me.username}:\n`;
      const isAdminPrivate =
        ctx.chat?.type === "private" &&
        isAllowedDeveloperUsername(ctx.from?.username, deps.generateAllowedUsername);

      const engCommands = getAllCommands("en", { includeRestricted: false });
      const spaCommmands = getAllCommands("es", { includeRestricted: false });

      msg += "English Commands:\n";
      engCommands.forEach((command) => {
        msg += `/${command.command} - ${command.description}\n`;
      });

      msg += "\nSpanish Commands:\n";
      spaCommmands.forEach((command) => {
        msg += `/${command.command} - ${command.description}\n`;
      });

      if (isAdminPrivate) {
        msg += "\nAdmin commands (private only): /adminhelp (/ayuda_admin)\n";
      }

      await ctx.reply(
        msg +
          "\nFor more information, type /start\n" +
          "💖 Enjoying PokeBotShowdown? Support server costs voluntarily with /donate (/donar).",
      );
    } catch (error) {
      await displayCommandError(error as Error, ctx);
    }
  });

  feature.use(commandGroup.middleware());
  return feature;
}
