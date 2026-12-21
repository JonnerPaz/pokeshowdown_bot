import { Composer } from "grammy";
import { CommandGroup } from "@grammyjs/commands";
import type { AppContext } from "../../presentation/data/types.js";
import { getAllCommands } from "../../presentation/controllers/commands.js";
import { registerFeatureCommand } from "../common/commandHelper.js";
import { displayCommandError } from "../common/errorHandler.js";
import { resolveLocale, t } from "../common/i18n.js";
import { isAllowedDeveloperUsername } from "../common/stringHelper.js";

export interface SystemFeatureDeps {
  generateAllowedUsername?: string | null | undefined;
}

export function createSystemFeature(deps: SystemFeatureDeps = {}): Composer<AppContext> {
  const feature = new Composer<AppContext>();
  const commandGroup = new CommandGroup<AppContext>();

  registerFeatureCommand(commandGroup, "HELP", async (ctx: AppContext) => {
    try {
      const locale = resolveLocale(ctx);
      let msg = t(locale, "system.helpHeader", { botUsername: ctx.me.username });
      const isAdminPrivate =
        ctx.chat?.type === "private" &&
        isAllowedDeveloperUsername(ctx.from?.username, deps.generateAllowedUsername);

      const engCommands = getAllCommands("en", { includeRestricted: false });
      const spaCommmands = getAllCommands("es", { includeRestricted: false });

      if (locale === "es") {
        msg += t(locale, "system.spanishCommands").trimStart();
        spaCommmands.forEach((command) => {
          msg += `/${command.command} - ${command.description}\n`;
        });
        msg += `\n${t(locale, "system.englishCommands")}`;
        engCommands.forEach((command) => {
          msg += `/${command.command} - ${command.description}\n`;
        });
      } else {
        msg += t(locale, "system.englishCommands");
        engCommands.forEach((command) => {
          msg += `/${command.command} - ${command.description}\n`;
        });

        msg += t(locale, "system.spanishCommands");
        spaCommmands.forEach((command) => {
          msg += `/${command.command} - ${command.description}\n`;
        });
      }

      if (isAdminPrivate) {
        msg += t(locale, "system.adminNote");
      }

      await ctx.reply(msg + t(locale, "system.helpFooter"));
    } catch (error) {
      await displayCommandError(error as Error, ctx);
    }
  });

  feature.use(commandGroup.middleware());
  return feature;
}
