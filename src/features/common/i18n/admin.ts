export const EN_ADMIN_MESSAGES = {
  "admin.denied": "🚫 This command is restricted to bot administrators.",
  "admin.ballGiftAll":
    "{amount}x of each Pokéball tier (Pokéball, Great Ball, Ultra Ball, Master Ball)",
  "admin.neverReset": "Never / Reset",
  "admin.userInfoCard":
    "🪪 *Trainer Info*\n\n" +
    "• Username: @{username}\n" +
    "• DB ID: `{dbId}`\n" +
    "• Telegram ID: `{telegramId}`\n" +
    "• Record: *{wins}W / {losses}L* ({winRate}%)\n" +
    "• Pokémon: *{total}* (Party: {party}, Box: {box})\n" +
    "• Buddy: {buddyLabel}\n" +
    "• Bag: 🔴 {pokeballs} | 🔵 {greatballs} | 🟡 {ultraballs} | 🟣 {masterballs}\n" +
    "• Daily Streak: *{streak}* (Last: `{lastDaily}`)",
  "admin.arenaRoomsEnabled": "• Active Arena Rooms: *{count}*\n",
  "admin.arenaRoomsDisabled": "• Active Arena Rooms: _Disabled (no WEBAPP\\_URL)_\n",
  "admin.noneYet": "None yet",
  "admin.telemetrySection":
    "\n📈 *Session Telemetry* (uptime: {uptime})\n" +
    "• Commands: *{commands}* | Errors: *{errors}*\n" +
    "• Top: {topStr}\n" +
    "• Catches: *{catchOk}* ok / {catchMiss} miss / {catchFlee} flee\n" +
    "• Spawns: {spawns} | Trades: {trades} | Battles: {battles}",
  "admin.statsCard":
    "📊 *Bot Admin Statistics*\n\n" +
    "• Registered Trainers: *{usersCount}*\n" +
    "• Total Pokémon Owned: *{pokemonsCount}*\n" +
    "• Tracked Groups: *{totalGroups}* (🟢 {activeGroups} active, ⏸️ {pausedGroups} paused, 🔴 {disabledGroups} disabled)\n" +
    "• Live Group Encounters: *{encounters}*\n" +
    "{arenaLine}" +
    "{telemetrySection}",
  "admin.giveBallsUsage":
    "Usage: `/giveballs <@username|telegramId> <pokeball|greatball|ultraball|masterball|all> <amount>`\n" +
    "Or reply to a trainer's message with: `/giveballs <ballType> <amount>`",
  "admin.invalidBallType":
    "❌ Invalid ball type. Use `pokeball`, `greatball`, `ultraball`, `masterball`, or `all`.",
  "admin.invalidAmount": "❌ Amount must be a whole number between 1 and {max}.",
  "admin.targetNotFound": "❌ Target trainer not found or not registered.",
  "admin.giftedBallsReply":
    "🎁 Gifted *{giftLabel}* to @{username}!\n" +
    "New bag: 🔴 {pokeballs} | 🔵 {greatballs} | 🟡 {ultraballs} | 🟣 {masterballs}",
  "admin.giftedBallsDm": "🎁 An administrator gifted you *{giftLabel}*! Check /bag.",
  "admin.givePokemonUsage":
    "Usage: `/givepokemon <@username|telegramId> <pokemonName|dexId> [shiny]`\n" +
    "Or reply to a trainer's message with: `/givepokemon <pokemonName|dexId> [shiny]`",
  "admin.provideSpecies": "❌ Please provide a Pokémon name or Pokédex ID.",
  "admin.speciesNotFound": '❌ Could not find Pokémon "{species}" in PokéAPI.',
  "admin.destParty": "active party",
  "admin.destBox": "PC Storage Box 📦",
  "admin.giftedPokemonStacked":
    "🎁 Gifted *{name}*{shinyLabel} to @{username}! (Stacked catches: {catches})",
  "admin.giftedPokemonAdded": "🎁 Gifted *{name}*{shinyLabel} to @{username}! (Added to {dest})",
  "admin.giftedPokemonDm":
    "🎁 An administrator gifted you *{name}*{shinyLabel}! Check /pokemons or /box.",
  "admin.userInfoNotFound":
    "❌ Target trainer not found. Usage: `/userinfo <@username|telegramId>` (or reply to a message).",
  "admin.resetDailyNotFound":
    "❌ Target trainer not found. Usage: `/resetdaily <@username|telegramId>` (or reply to a message).",
  "admin.resetDailySuccess":
    "✅ Reset daily claim cooldown for @{username}. They can claim /daily right away.",
  "admin.btnOpenPanel": "🛠️ Open Admin Panel",
  "admin.helpPrivateOnly":
    "🔒 Please use /adminhelp in a private chat with the bot so admin commands are not exposed in groups.",
  "admin.helpCard":
    "🛡️ *Admin Commands (Private)*\n\n" +
    "*English:*\n{enList}\n\n" +
    "*Español:*\n{esList}\n\n" +
    "*Examples:*\n" +
    "• `/giveballs @ash ultraball 10`\n" +
    "• `/giveballs @ash all 5`\n" +
    "• `/givepokemon @ash pikachu shiny`\n" +
    "• `/userinfo @ash`\n" +
    "• `/resetdaily @ash`\n" +
    "• `/adminstats`",
} as const;

export type AdminMessageKey = keyof typeof EN_ADMIN_MESSAGES;

export const ES_ADMIN_MESSAGES: Record<AdminMessageKey, string> = {
  "admin.denied": "🚫 Este comando está restringido a administradores del bot.",
  "admin.ballGiftAll":
    "{amount}x de cada tipo de Pokéball (Pokéball, Great Ball, Ultra Ball, Master Ball)",
  "admin.neverReset": "Nunca / Reiniciado",
  "admin.userInfoCard":
    "🪪 *Información de Entrenador*\n\n" +
    "• Usuario: @{username}\n" +
    "• ID DB: `{dbId}`\n" +
    "• Telegram ID: `{telegramId}`\n" +
    "• Récord: *{wins}V / {losses}D* ({winRate}%)\n" +
    "• Pokémon: *{total}* (Equipo: {party}, Caja: {box})\n" +
    "• Compañero: {buddyLabel}\n" +
    "• Mochila: 🔴 {pokeballs} | 🔵 {greatballs} | 🟡 {ultraballs} | 🟣 {masterballs}\n" +
    "• Racha diaria: *{streak}* (Último: `{lastDaily}`)",
  "admin.arenaRoomsEnabled": "• Salas activas de Arena: *{count}*\n",
  "admin.arenaRoomsDisabled": "• Salas activas de Arena: _Desactivado (sin WEBAPP\\_URL)_\n",
  "admin.noneYet": "Ninguno aún",
  "admin.telemetrySection":
    "\n📈 *Telemetría de Sesión* (activo: {uptime})\n" +
    "• Comandos: *{commands}* | Errores: *{errors}*\n" +
    "• Top: {topStr}\n" +
    "• Capturas: *{catchOk}* ok / {catchMiss} fallos / {catchFlee} huidas\n" +
    "• Apariciones: {spawns} | Intercambios: {trades} | Combates: {battles}",
  "admin.statsCard":
    "📊 *Estadísticas de Administración*\n\n" +
    "• Entrenadores registrados: *{usersCount}*\n" +
    "• Pokémon totales obtenidos: *{pokemonsCount}*\n" +
    "• Grupos registrados: *{totalGroups}* (🟢 {activeGroups} activos, ⏸️ {pausedGroups} pausados, 🔴 {disabledGroups} desactivados)\n" +
    "• Encuentros activos en grupos: *{encounters}*\n" +
    "{arenaLine}" +
    "{telemetrySection}",
  "admin.giveBallsUsage":
    "Uso: `/regalar_bolas <@usuario|telegramId> <pokeball|greatball|ultraball|masterball|all> <cantidad>`\n" +
    "O responde al mensaje de un entrenador con: `/regalar_bolas <tipo> <cantidad>`",
  "admin.invalidBallType":
    "❌ Tipo de Pokéball inválido. Usa `pokeball`, `greatball`, `ultraball`, `masterball` o `all`.",
  "admin.invalidAmount": "❌ La cantidad debe ser un número entero entre 1 y {max}.",
  "admin.targetNotFound": "❌ Entrenador objetivo no encontrado o no registrado.",
  "admin.giftedBallsReply":
    "🎁 ¡Regalaste *{giftLabel}* a @{username}!\n" +
    "Nueva mochila: 🔴 {pokeballs} | 🔵 {greatballs} | 🟡 {ultraballs} | 🟣 {masterballs}",
  "admin.giftedBallsDm": "🎁 ¡Un administrador te regaló *{giftLabel}*! Revisa /mochila.",
  "admin.givePokemonUsage":
    "Uso: `/regalar_pokemon <@usuario|telegramId> <nombrePokemon|idPokedex> [shiny]`\n" +
    "O responde al mensaje de un entrenador con: `/regalar_pokemon <nombrePokemon|idPokedex> [shiny]`",
  "admin.provideSpecies": "❌ Por favor indica un nombre de Pokémon o ID de Pokédex.",
  "admin.speciesNotFound": '❌ No se encontró el Pokémon "{species}" en PokéAPI.',
  "admin.destParty": "equipo activo",
  "admin.destBox": "Caja PC 📦",
  "admin.giftedPokemonStacked":
    "🎁 ¡Regalaste *{name}*{shinyLabel} a @{username}! (Capturas acumuladas: {catches})",
  "admin.giftedPokemonAdded":
    "🎁 ¡Regalaste *{name}*{shinyLabel} a @{username}! (Añadido a {dest})",
  "admin.giftedPokemonDm":
    "🎁 ¡Un administrador te regaló *{name}*{shinyLabel}! Revisa /pokemons o /caja.",
  "admin.userInfoNotFound":
    "❌ Entrenador no encontrado. Uso: `/info_entrenador <@usuario|telegramId>` (o responde a un mensaje).",
  "admin.resetDailyNotFound":
    "❌ Entrenador no encontrado. Uso: `/reiniciar_diario <@usuario|telegramId>` (o responde a un mensaje).",
  "admin.resetDailySuccess":
    "✅ Se reinició el cooldown diario de @{username}. Ya puede reclamar /diario de inmediato.",
  "admin.btnOpenPanel": "🛠️ Abrir Panel Admin",
  "admin.helpPrivateOnly":
    "🔒 Usa /ayuda_admin en un chat privado con el bot para no exponer los comandos de administrador en grupos.",
  "admin.helpCard":
    "🛡️ *Comandos de Administrador (Privado)*\n\n" +
    "*Español:*\n{esList}\n\n" +
    "*English:*\n{enList}\n\n" +
    "*Ejemplos:*\n" +
    "• `/regalar_bolas @ash ultraball 10`\n" +
    "• `/regalar_bolas @ash all 5`\n" +
    "• `/regalar_pokemon @ash pikachu shiny`\n" +
    "• `/info_entrenador @ash`\n" +
    "• `/reiniciar_diario @ash`\n" +
    "• `/estadisticas_admin`",
};
