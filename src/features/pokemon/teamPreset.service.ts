import { InlineKeyboard } from "grammy";

import type { BattleFormat } from "../../domain/battle/types.js";
import { MAX_PKMN_PARTY } from "../../domain/data/constants.js";
import {
  MAX_PRESET_NAME_LENGTH,
  MAX_TEAM_PRESETS,
  type TeamPresetEntity,
} from "../../domain/entities/teamPreset.entity.js";
import type { UserEntity } from "../../domain/entities/users.entity.js";
import { escapeMarkdown } from "../common/stringHelper.js";

export type ParsedTeamCommand =
  | { action: "list" }
  | { action: "save"; name: string; format?: BattleFormat | undefined }
  | { action: "load"; target: string }
  | { action: "rename"; target: string; newName: string }
  | { action: "delete"; target: string }
  | { action: "error"; message: string };

export function parseTeamCommand(rawText: string): ParsedTeamCommand {
  const parts = rawText.trim().split(/\s+/).slice(1);
  if (parts.length === 0) {
    return { action: "list" };
  }

  const sub = parts[0]?.toLowerCase() ?? "";
  const rest = parts.slice(1);

  if (sub === "save" || sub === "guardar") {
    if (rest.length === 0) {
      return {
        action: "error",
        message: "Please provide a preset name: `/team save <name> [3v3|6v6]`",
      };
    }

    let format: BattleFormat | undefined;
    const lastToken = rest.at(-1)?.toLowerCase();
    const nameTokens = [...rest];
    if (lastToken === "3v3" || lastToken === "6v6") {
      format = lastToken;
      nameTokens.pop();
    }

    const name = nameTokens.join(" ").trim();
    if (!name) {
      return {
        action: "error",
        message: "Please provide a preset name: `/team save <name> [3v3|6v6]`",
      };
    }
    if (name.length > MAX_PRESET_NAME_LENGTH) {
      return {
        action: "error",
        message: `Preset name must be ${MAX_PRESET_NAME_LENGTH} characters or fewer.`,
      };
    }
    return { action: "save", name, format };
  }

  if (sub === "load" || sub === "cargar") {
    const target = rest.join(" ").trim();
    if (!target) {
      return { action: "error", message: "Usage: `/team load <name|#>`" };
    }
    return { action: "load", target };
  }

  if (sub === "delete" || sub === "del" || sub === "eliminar" || sub === "borrar") {
    const target = rest.join(" ").trim();
    if (!target) {
      return { action: "error", message: "Usage: `/team delete <name|#>`" };
    }
    return { action: "delete", target };
  }

  if (sub === "rename" || sub === "renombrar") {
    const joined = rest.join(" ").trim();
    if (joined.includes("->")) {
      const [left = "", right = ""] = joined.split("->", 2);
      const target = left.trim();
      const newName = right.trim();
      if (!target || !newName) {
        return { action: "error", message: "Usage: `/team rename <old_name|#> -> <new_name>`" };
      }
      if (newName.length > MAX_PRESET_NAME_LENGTH) {
        return {
          action: "error",
          message: `Preset name must be ${MAX_PRESET_NAME_LENGTH} characters or fewer.`,
        };
      }
      return { action: "rename", target, newName };
    }

    if (rest.length < 2) {
      return { action: "error", message: "Usage: `/team rename <old_name|#> <new_name>`" };
    }
    const target = rest[0]!;
    const newName = rest.slice(1).join(" ").trim();
    if (newName.length > MAX_PRESET_NAME_LENGTH) {
      return {
        action: "error",
        message: `Preset name must be ${MAX_PRESET_NAME_LENGTH} characters or fewer.`,
      };
    }
    return { action: "rename", target, newName };
  }

  return {
    action: "error",
    message:
      "Unknown `/team` subcommand. Use `/team`, `/team save <name>`, `/team load <name|#>`, `/team rename <old|#> <new>`, or `/team delete <name|#>`. ",
  };
}

export function resolvePresetTarget(
  presets: TeamPresetEntity[],
  target: string,
): TeamPresetEntity | undefined {
  const clean = target.trim();
  if (/^\d+$/.test(clean)) {
    const idx = Number(clean) - 1;
    if (idx >= 0 && idx < presets.length) {
      return presets[idx];
    }
  }
  const lower = clean.toLowerCase();
  return presets.find((p) => p.name.toLowerCase() === lower);
}

export function formatTeamPresetsMessage(
  user: UserEntity,
  presets: TeamPresetEntity[],
  statusLine?: string,
): string {
  const party = user.party.length > 0 ? user.party : user.pokemons.slice(0, MAX_PKMN_PARTY);
  const partyNames = party.map((p) => {
    const cap = p.name.charAt(0).toUpperCase() + p.name.slice(1);
    return `${escapeMarkdown(p.nickname ?? cap)}${p.isShiny ? " ✨" : ""}`;
  });

  const pokemonById = new Map(user.pokemons.map((p) => [p.id, p]));
  const presetLines = presets.map((preset, idx) => {
    const members = preset.pokemonIds
      .map((id) => pokemonById.get(id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .map((p) => escapeMarkdown(p.nickname ?? p.name.charAt(0).toUpperCase() + p.name.slice(1)));
    const memberStr = members.length > 0 ? members.join(", ") : "_No available Pokémon_";
    return `${idx + 1}. *${escapeMarkdown(preset.name)}* [${preset.format}] — ${memberStr}`;
  });

  const presetsSection =
    presetLines.length > 0
      ? presetLines.join("\n")
      : `_No saved presets yet (0/${MAX_TEAM_PRESETS})._`;

  const footer = statusLine ? `\n\n${statusLine}` : "";

  return (
    `⚔️ *Battle Team Presets (${presets.length}/${MAX_TEAM_PRESETS})*\n\n` +
    `🎒 *Active Party (${party.length}/${MAX_PKMN_PARTY}):*\n${partyNames.join(", ") || "Empty"}\n\n` +
    `📋 *Saved Presets:*\n${presetsSection}\n\n` +
    `*Commands:*\n` +
    `• \`/team save <name> [3v3|6v6]\`\n` +
    `• \`/team load <name|#>\`\n` +
    `• \`/team rename <name|#> <new_name>\`\n` +
    `• \`/team delete <name|#>\`${footer}`
  );
}

export function createTeamPresetsKeyboard(
  presets: TeamPresetEntity[],
  userId: string,
): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  for (const preset of presets) {
    if (preset.id === null) continue;
    keyboard
      .text(`📥 Load ${preset.name}`, `pkmn:team:load:${preset.id}:${userId}`)
      .text("🗑️", `pkmn:team:del:${preset.id}:${userId}`)
      .row();
  }
  return keyboard;
}
