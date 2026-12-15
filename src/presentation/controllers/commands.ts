import { LanguageCodes } from "@grammyjs/commands";
import type { LanguageCode } from "grammy/types";

export const userCommands = {
  START: {
    [LanguageCodes.English]: {
      command: "start",
      description: "Starts the bot",
    },
    [LanguageCodes.Spanish]: {
      command: "comenzar",
      description: "Comienza el bot",
    },
  },
  REGISTER: {
    [LanguageCodes.English]: {
      command: "register",
      description: "register a user into the bot",
    },
    [LanguageCodes.Spanish]: {
      command: "registrarse",
      description: "registrarse en el bot",
    },
  },
  DELETE_ACCOUNT: {
    [LanguageCodes.English]: {
      command: "delete_account",
      description: "Delete your account from PokeBotShowdown",
    },
    [LanguageCodes.Spanish]: {
      command: "borrar_cuenta",
      description: "Borrar tu cuenta de PokeBotShowdown",
    },
  },
  HELP: {
    [LanguageCodes.English]: {
      command: "help",
      description: "Show all commands",
    },
    [LanguageCodes.Spanish]: {
      command: "ayuda",
      description: "Muestra todos los comandos",
    },
  },
  MY_POKEMONS: {
    [LanguageCodes.English]: {
      command: "pokemons",
      description: "get an info of all your pokemons",
    },
    [LanguageCodes.Spanish]: {
      command: "pokemons",
      description: "obtener informacion de todos tus pokemons",
    },
  },
  POKEMON_SUMMARY: {
    [LanguageCodes.English]: {
      command: "pokemonsummary",
      description: "View detailed stats of one of your pokemons",
    },
    [LanguageCodes.Spanish]: {
      command: "resumen_pokemon",
      description: "Ver estadisticas detalladas de uno de tus pokemons",
    },
  },
  EVOLVE: {
    [LanguageCodes.English]: {
      command: "evolve",
      description: "Evolve one of your pokemons!",
    },
    [LanguageCodes.Spanish]: {
      command: "evolucionar",
      description: "Evoluciona uno de tus pokemons!",
    },
  },
  SHINY: {
    [LanguageCodes.English]: {
      command: "shiny",
      description: "Make one of your pokemons shiny",
    },
    [LanguageCodes.Spanish]: {
      command: "brillante",
      description: "Haz brillante a uno de tus pokemons",
    },
  },
  TRADE: {
    [LanguageCodes.English]: {
      command: "trade",
      description: "Trade pokemons with your friends",
    },
    [LanguageCodes.Spanish]: {
      command: "intercambiar",
      description: "Intercambia pokemons con tus amigos",
    },
  },
  TEAM: {
    [LanguageCodes.English]: {
      command: "team",
      description: "Save, load, rename, or delete up to 3 battle team presets",
    },
    [LanguageCodes.Spanish]: {
      command: "equipo",
      description: "Guarda, carga, renombra o elimina hasta 3 presets de equipo",
    },
  },
  NICKNAME: {
    [LanguageCodes.English]: {
      command: "nickname",
      description: "Add a nickname to your pokemon",
    },
    [LanguageCodes.Spanish]: {
      command: "nickname",
      description: "Añade un nickname a tu pokemon",
    },
  },
  BATTLE: {
    [LanguageCodes.English]: {
      command: "battle",
      description: "Open a battle room in the Arena",
    },
    [LanguageCodes.Spanish]: {
      command: "batalla",
      description: "Abre una sala de combate en la Arena",
    },
  },
  TOURNAMENT: {
    [LanguageCodes.English]: {
      command: "tournament",
      description: "Host or view a group bracket tournament (4 or 8 players)",
    },
    [LanguageCodes.Spanish]: {
      command: "torneo",
      description: "Crea o consulta un torneo grupal (4 u 8 jugadores)",
    },
  },
  POKEDEX: {
    [LanguageCodes.English]: {
      command: "pokedex",
      description: "Look up a Pokemon in the national Pokedex",
    },
    [LanguageCodes.Spanish]: {
      command: "pokedex",
      description: "Consulta un Pokemon en la Pokedex nacional",
    },
  },
  BAG: {
    [LanguageCodes.English]: {
      command: "bag",
      description: "View your Pokeballs and item inventory",
    },
    [LanguageCodes.Spanish]: {
      command: "mochila",
      description: "Ver tus Pokeballs y mochila de objetos",
    },
  },
  DAILY: {
    [LanguageCodes.English]: {
      command: "daily",
      description: "Claim your daily Pokeballs and streak bonus",
    },
    [LanguageCodes.Spanish]: {
      command: "diario",
      description: "Reclama tus Pokeballs diarias y bono de racha",
    },
  },
  SHOP: {
    [LanguageCodes.English]: {
      command: "shop",
      description: "Exchange Pokeballs for Great, Ultra, Master Balls, or items",
    },
    [LanguageCodes.Spanish]: {
      command: "tienda",
      description: "Intercambia Pokeballs por Great, Ultra, Master Balls o items",
    },
  },
  USE_ITEM: {
    [LanguageCodes.English]: {
      command: "use",
      description: "Use a Rare Candy or Incense from your bag",
    },
    [LanguageCodes.Spanish]: {
      command: "usar",
      description: "Usa un Caramelo Raro o Incienso de tu mochila",
    },
  },
  PROFILE: {
    [LanguageCodes.English]: {
      command: "profile",
      description: "View your Trainer Card, battle records, and buddy",
    },
    [LanguageCodes.Spanish]: {
      command: "perfil",
      description: "Ver tu Tarjeta de Entrenador, historial de batallas y companero",
    },
  },
  LEADERBOARD: {
    [LanguageCodes.English]: {
      command: "leaderboard",
      description: "View the battle leaderboard and top trainers",
    },
    [LanguageCodes.Spanish]: {
      command: "ranking",
      description: "Ver la tabla de clasificacion y mejores entrenadores",
    },
  },
  BUDDY: {
    [LanguageCodes.English]: {
      command: "buddy",
      description: "Set your favorite buddy Pokemon",
    },
    [LanguageCodes.Spanish]: {
      command: "companero",
      description: "Establece tu Pokemon companero favorito",
    },
  },
  BOX: {
    [LanguageCodes.English]: {
      command: "box",
      description: "View and manage your PC Pokemon Storage Box",
    },
    [LanguageCodes.Spanish]: {
      command: "caja",
      description: "Ver y gestionar tu Caja de Almacenamiento Pokemon",
    },
  },
  RELEASE: {
    [LanguageCodes.English]: {
      command: "release",
      description: "Release a Pokemon and receive Pokeballs from Professor Oak",
    },
    [LanguageCodes.Spanish]: {
      command: "liberar",
      description: "Liberar un Pokemon y recibir Pokebolas del Profesor Oak",
    },
  },
  GROUP_SPAWNS: {
    [LanguageCodes.English]: {
      command: "spawns",
      description: "Check or toggle periodic wild Pokemon spawns in this group",
    },
    [LanguageCodes.Spanish]: {
      command: "apariciones",
      description: "Ver o activar/desactivar apariciones periodicas en este grupo",
    },
  },
  GROUP_SETTINGS: {
    [LanguageCodes.English]: {
      command: "settings",
      description: "Configure bot settings for this group (admins only)",
    },
    [LanguageCodes.Spanish]: {
      command: "configuracion",
      description: "Configura las opciones del bot en este grupo (solo admins)",
    },
  },
  DONATE: {
    [LanguageCodes.English]: {
      command: "donate",
      description: "Support server hosting with a voluntary donation",
    },
    [LanguageCodes.Spanish]: {
      command: "donar",
      description: "Apoya los servidores con una donacion voluntaria",
    },
  },
} as const;

export const adminCommands = {
  POKEMON_GENERATE: {
    [LanguageCodes.English]: {
      command: "generate_pokemon",
      description: "Generates a random pokemon",
    },
    [LanguageCodes.Spanish]: {
      command: "generar_pokemon",
      description: "Genera un pokemon aleatorio",
    },
  },
  ADMIN_GIVE_BALLS: {
    [LanguageCodes.English]: {
      command: "giveballs",
      description: "[Admin] Gift Pokeballs to a trainer",
    },
    [LanguageCodes.Spanish]: {
      command: "regalar_bolas",
      description: "[Admin] Regalar Pokeballs a un entrenador",
    },
  },
  ADMIN_GIVE_POKEMON: {
    [LanguageCodes.English]: {
      command: "givepokemon",
      description: "[Admin] Gift a specific Pokemon to a trainer",
    },
    [LanguageCodes.Spanish]: {
      command: "regalar_pokemon",
      description: "[Admin] Regalar un Pokemon especifico a un entrenador",
    },
  },
  ADMIN_USER_INFO: {
    [LanguageCodes.English]: {
      command: "userinfo",
      description: "[Admin] Inspect a trainer account and inventory",
    },
    [LanguageCodes.Spanish]: {
      command: "info_entrenador",
      description: "[Admin] Inspeccionar cuenta e inventario de un entrenador",
    },
  },
  ADMIN_RESET_DAILY: {
    [LanguageCodes.English]: {
      command: "resetdaily",
      description: "[Admin] Reset a trainer daily claim cooldown",
    },
    [LanguageCodes.Spanish]: {
      command: "reiniciar_diario",
      description: "[Admin] Reiniciar el cooldown diario de un entrenador",
    },
  },
  ADMIN_STATS: {
    [LanguageCodes.English]: {
      command: "adminstats",
      description: "[Admin] View bot-wide operational statistics",
    },
    [LanguageCodes.Spanish]: {
      command: "estadisticas_admin",
      description: "[Admin] Ver estadisticas operativas del bot",
    },
  },
  ADMIN_HELP: {
    [LanguageCodes.English]: {
      command: "adminhelp",
      description: "[Admin] Show admin-only commands and usage",
    },
    [LanguageCodes.Spanish]: {
      command: "ayuda_admin",
      description: "[Admin] Mostrar comandos exclusivos de administrador",
    },
  },
} as const;

export const commands = {
  ...userCommands,
  ...adminCommands,
} as const;

export type CommandKeys = keyof typeof commands;
export type Languages = keyof (typeof commands)[CommandKeys];

export function getCommand(command: CommandKeys, language: Languages = "en") {
  return commands[command][language].command;
}

export function getCommandInfo(command: CommandKeys, language: Languages = "en") {
  return commands[command][language];
}

export function getDescription(command: CommandKeys, language: Languages = "en") {
  return commands[command][language].description;
}

export const RESTRICTED_COMMANDS = new Set<CommandKeys>(
  Object.keys(adminCommands) as Array<keyof typeof adminCommands>,
);

export function getAdminCommands(language: Languages = "en") {
  return (
    Object.values(adminCommands) as Array<(typeof adminCommands)[keyof typeof adminCommands]>
  ).map((command) => ({
    command: command[language].command,
    description: command[language].description,
  }));
}

export function getAllCommands(
  language: Languages = "en",
  options: { includeRestricted?: boolean } = {},
) {
  const includeRestricted = options.includeRestricted ?? false;
  return (Object.entries(commands) as Array<[CommandKeys, (typeof commands)[CommandKeys]]>)
    .filter(([key]) => includeRestricted || !RESTRICTED_COMMANDS.has(key))
    .map(([, command]) => {
      return {
        command: command[language].command,
        description: command[language].description,
      };
    });
}

export interface CommandRegistration {
  scope: { type: "default" | "all_group_chats" } | { type: "chat"; chat_id: number };
  language_code?: LanguageCode;
  commands: Array<{ command: string; description: string }>;
}

/**
 * Builds the full list of `setMyCommands` payloads: public scopes
 * (default + group chats) exclude restricted developer commands, while an
 * optional private developer chat scope receives the complete list.
 */
export function getCommandRegistrations(
  options: { developerChatId?: number | null } = {},
): CommandRegistration[] {
  const publicScopes: Array<{ type: "default" | "all_group_chats" }> = [
    { type: "default" },
    { type: "all_group_chats" },
  ];
  const languages: Array<{ key: Languages; language_code?: LanguageCode }> = [
    { key: LanguageCodes.English },
    { key: LanguageCodes.Spanish, language_code: LanguageCodes.Spanish },
  ];

  const registrations: CommandRegistration[] = publicScopes.flatMap((scope) =>
    languages.map((language) => ({
      scope,
      ...(language.language_code ? { language_code: language.language_code } : {}),
      commands: getAllCommands(language.key, { includeRestricted: false }),
    })),
  );

  const developerChatId = options.developerChatId;
  if (
    typeof developerChatId === "number" &&
    Number.isInteger(developerChatId) &&
    developerChatId > 0
  ) {
    for (const language of languages) {
      registrations.push({
        scope: { type: "chat", chat_id: developerChatId },
        ...(language.language_code ? { language_code: language.language_code } : {}),
        commands: getAllCommands(language.key, { includeRestricted: true }),
      });
    }
  }

  return registrations;
}

export default commands;
