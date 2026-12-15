# Commands

Telegram command menus are registered in English by default and in Spanish for
clients using `language_code=es`. The command names below are the literal
commands sent to the bot.

Commands are lowercase and start with `/`. All commands live in
`src/presentation/controllers/commands.ts`.

## Account and setup

| English           | Spanish          | Description                                      |
| :---------------- | :--------------- | :----------------------------------------------- |
| `/start`          | `/comenzar`      | Start the bot and show the welcome message.      |
| `/register`       | `/registrarse`   | Register a trainer and choose a starter Pokémon. |
| `/help`           | `/ayuda`         | Show the command list and help.                  |
| `/delete_account` | `/borrar_cuenta` | Delete the trainer account and Pokémon data.     |

## Encounters, bag, and daily rewards

| English     | Spanish          | Description                                                                                  |
| :---------- | :--------------- | :------------------------------------------------------------------------------------------- |
| `/settings` | `/configuracion` | Open the admin-only tabbed settings panel for this group (language, spawns, rewards, rules). |
| `/spawns`   | `/apariciones`   | Check or toggle periodic wild spawns in a group (`on` / `off`, synced with `/settings`).     |
| `/bag`      | `/mochila`       | View Pokéballs and the item inventory.                                                       |
| `/daily`    | `/diario`        | Claim daily Pokéballs and the streak bonus.                                                  |
| `/shop`     | `/tienda`        | Exchange Pokéballs for Great, Ultra, Master Balls, Rare Candies, or Incense.                 |
| `/use`      | `/usar`          | Use a Rare Candy (`/use candy`) or Incense (`/use incense` in groups) from your bag.         |

## Collection and progression

| English           | Spanish            | Description                                                                    |
| :---------------- | :----------------- | :----------------------------------------------------------------------------- |
| `/pokemons`       | `/pokemons`        | Open the interactive carousel for the active party.                            |
| `/pokemonsummary` | `/resumen_pokemon` | View detailed stats, BST, and nicknames for a Pokémon.                         |
| `/box`            | `/caja`            | Browse PC storage (supports type, `shiny`, and name filters) and swap Pokémon. |
| `/team`           | `/equipo`          | Save, load, rename, or delete up to 3 battle team presets.                     |
| `/release`        | `/liberar`         | Release Pokémon (single or `batch [filters]`) for Pokéball rewards.            |
| `/evolve`         | `/evolucionar`     | Evolve a Pokémon when its catch threshold is met.                              |
| `/shiny`          | `/brillante`       | Convert a qualified Pokémon into its shiny form.                               |
| `/nickname`       | `/nickname`        | Set a custom nickname for a Pokémon.                                           |

## Battle and social

| English       | Spanish         | Description                                                                                |
| :------------ | :-------------- | :----------------------------------------------------------------------------------------- |
| `/battle`     | `/batalla`      | Create a Battle Arena room and open the Mini App.                                          |
| `/tournament` | `/torneo`       | Host or view a 4/8-player group bracket tournament (`status`, `start`, `cancel` in group). |
| `/trade`      | `/intercambiar` | Propose a trade in a group chat (supports `/trade <name>` shortcut).                       |

### `/battle` behavior

- **Group chat:** the bot creates a room and posts a `startapp` deep-link button.
  Another trainer taps it to join in the Mini App.
- **Private chat:** the bot creates a room and posts a `web_app` button that opens
  the Arena directly.
- **No web layer:** if `WEBAPP_URL` is empty or invalid, `/battle` replies that the
  Arena is unavailable.
- **One active room:** a trainer cannot create or join a second room while they
  are already in one.

See [Mini App Arena](mini-app-arena.md) for the full flow.

## Pokédex, profile, and information

| English        | Spanish      | Description                                                 |
| :------------- | :----------- | :---------------------------------------------------------- |
| `/pokedex`     | `/pokedex`   | Look up a Pokémon by name or national Dex number.           |
| `/profile`     | `/perfil`    | View your Trainer Card, battle record, rank, and buddy.     |
| `/leaderboard` | `/ranking`   | View the battle leaderboard for the current group (Top 10). |
| `/buddy`       | `/companero` | Choose the Pokémon that accompanies your profile.           |

## Inline mode

Inline queries work from any chat where the bot can be mentioned:

| Query            | Result                                               |
| :--------------- | :--------------------------------------------------- |
| `@bot <pokemon>` | Pokédex preview card with artwork, types, and stats. |
| `@bot buddy`     | The caller's buddy, rank, and win rate.              |
| `@bot team`      | The caller's active six-member party.                |

Inline responses are visible to the chat where they are shared. Do not use them
to expose private trainer details in an untrusted group.

---

## Restricted Admin Commands (`GENERATE_ALLOWED_USERNAME`)

The following commands are strictly separated from player commands. They are
excluded from public Telegram command menus and `/help`, and only the Telegram
username configured in `GENERATE_ALLOWED_USERNAME` can view (`/adminhelp` in
private chat) and execute them (fail-closed when unset):

| English                                       | Spanish                                           | Description                                                                                          |
| :-------------------------------------------- | :------------------------------------------------ | :--------------------------------------------------------------------------------------------------- |
| `/adminhelp`                                  | `/ayuda_admin`                                    | Show admin-only commands and usage (private chat only).                                              |
| `/generate_pokemon`                           | `/generar_pokemon`                                | Spawn a wild Pokémon encounter.                                                                      |
| `/giveballs <@user\|id> <ball\|all> <amount>` | `/regalar_bolas <@user\|id> <ball\|all> <amount>` | Gift Pokéballs (`pokeball`/`greatball`/`ultraball`/`masterball`/`all`, 1–999) or reply to a trainer. |
| `/givepokemon <@user\|id> <species> [shiny]`  | `/regalar_pokemon <@user\|id> <especie> [shiny]`  | Gift a specific Pokémon (or stack `timesCaught` if owned).                                           |
| `/userinfo <@user\|id>`                       | `/info_entrenador <@user\|id>`                    | Inspect trainer ID, W/L record, bag, streak, and Pokémon.                                            |
| `/resetdaily <@user\|id>`                     | `/reiniciar_diario <@user\|id>`                   | Reset a trainer's `/daily` cooldown immediately.                                                     |
| `/adminstats`                                 | `/estadisticas_admin`                             | View total trainers, Pokémon, groups, and active Arenas.                                             |
