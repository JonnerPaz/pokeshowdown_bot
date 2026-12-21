export const EN_SETTINGS_MESSAGES = {
  // Guards & errors
  "settings.groupOnly":
    "⚙️ Group settings can only be configured inside a Telegram group chat.\nAdd me to a group and have a group admin run `/settings`.",
  "settings.adminOnly": "🚫 Only Telegram group administrators can view or change group settings.",
  "settings.notConfigured": "⚙️ Group settings are not available on this server.",
  "settings.savedAlert": "✅ Settings updated!",
  "settings.resetDoneAlert": "🔄 Group settings restored to defaults!",
  "settings.closedAlert": "Settings closed.",
  "settings.closedMsg": "⚙️ *Group settings closed.*",
  "settings.invalidValueAlert": "❌ Invalid setting value.",

  // Feature-disabled messages (when an admin turns off a module in this group)
  "settings.disabled.battles": "🚫 Arena battles (`/battle`) are disabled by admins in this group.",
  "settings.disabled.trades": "🚫 Pokémon trades (`/trade`) are disabled by admins in this group.",
  "settings.disabled.tournaments":
    "🚫 Group tournaments (`/tournament`) are disabled by admins in this group.",

  // Localized group spawn captions (used when group language is set)
  "settings.spawn.scheduledHeadline": "🌿 *A wild Pokémon wandered into the group!*",
  "settings.spawn.messageHeadline": "🌿 *A wild Pokémon appeared!*",
  "settings.spawn.incenseHeadline": "🌿 *@{username} lit an Incense and attracted a wild Pokémon!*",
  "settings.spawn.body":
    "{headline}\n\nA wild *{name}*{shinyMark} jumped out of the tall grass!\nAny trainer in this group can throw a Pokéball to catch it!",
  "settings.spawn.unattendedFlee":
    "💨 The wild *{name}*{shinyMark} got tired of waiting and fled into the wild!",
  "settings.spawn.victory":
    "🎉 *Gotcha!* @{username} caught the wild *{name}*{shinyMark} using a {ballName}!{destination}",
  "settings.spawn.fled":
    "💨 *Oh no!* The wild *{name}* broke free from @{username}'s throw and fled into the wild!",

  // Labels & value names
  "settings.val.on": "🟢 ON",
  "settings.val.off": "🔴 OFF",
  "settings.val.langAuto": "🌐 Auto (per user)",
  "settings.val.langEn": "🇺🇸 English",
  "settings.val.langEs": "🇪🇸 Español",
  "settings.val.rateNormal": "Normal (20–40 msgs)",
  "settings.val.rateRelaxed": "Relaxed (40–70 msgs)",
  "settings.val.rateQuiet": "Quiet (70–120 msgs)",
  "settings.val.rewardOff": "🔴 Off (Title only)",
  "settings.val.rewardStandard": "🎁 Standard",
  "settings.val.rewardGenerous": "💎 Generous (24h cap)",
  "settings.groupTitleFallback": "This Group",

  // Tab views
  "settings.home":
    "⚙️ *Group Settings* — *{groupTitle}*\n" +
    "━━━━━━━━━━━━━━━━━━\n" +
    "🌐 *Language:* {language}\n" +
    "🌿 *Periodic Spawns:* {periodic} (every *{interval}h*)\n" +
    "💬 *Activity Spawns:* {activity} ({rate})\n" +
    "⏱️ *Encounter Timeout:* *{timeout}m*\n" +
    "🎁 *Tournament Prize:* {rewardTier}\n" +
    "🏅 *Battle Rewards:* {battleRewards}\n" +
    "🏟️ *Tournaments:* {tournaments} (default *{defaultFormat}*)\n" +
    "⚔️ *Battles:* {battles} · *Announce:* {announce}\n" +
    "🔄 *Trades:* {trades}\n" +
    "✨ *Shiny Cost:* *{shinyCap}* · 🧬 *Evolve Cost:* *{evolveCap}*\n" +
    "━━━━━━━━━━━━━━━━━━\n" +
    "_Select a tab below to customize this group:_",

  "settings.tabLang":
    "🌐 *Group Language* — *{groupTitle}*\n" +
    "━━━━━━━━━━━━━━━━━━\n" +
    "Current: *{language}*\n\n" +
    "• *Auto:* Each member gets replies in their own Telegram language.\n" +
    "• *English / Español:* All bot messages in this group (spawns, tournaments, battle results, and replies) use the chosen language. Private DMs still follow each trainer's personal language.",

  "settings.tabSpawns":
    "🌿 *Wild Spawns* — *{groupTitle}*\n" +
    "━━━━━━━━━━━━━━━━━━\n" +
    "• Periodic Spawns: *{periodic}*\n" +
    "• Periodic Interval: *every {interval}h* _(minimum 3h)_\n" +
    "• Activity Spawns: *{activity}*\n" +
    "• Activity Pace: *{rate}*\n" +
    "• Encounter Despawn: *{timeout} min*\n\n" +
    "_Tap any option below to update:_",

  "settings.tabRewards":
    "🎁 *Group Rewards* — *{groupTitle}*\n" +
    "━━━━━━━━━━━━━━━━━━\n" +
    "• Tournament Champion Prize: *{rewardTier}*\n" +
    "  – _Off:_ Prestige & champion title only\n" +
    "  – _Standard:_ 4p `5🔴 2🔵 1🟡` · 8p `10🔴 4🔵 2🟡`\n" +
    "  – _Generous:_ 4p `8🔴 3🔵 2🟡` · 8p `15🔴 6🔵 3🟡` _(24h cooldown per winner)_\n" +
    "• Arena Battle Rewards: *{battleRewards}*\n\n" +
    "_Reward caps protect global trainer balance across all Telegram groups._",

  "settings.tabGameplay":
    "⚔️ *Gameplay & Modules* — *{groupTitle}*\n" +
    "━━━━━━━━━━━━━━━━━━\n" +
    "• Group Tournaments (`/tournament`): *{tournaments}*\n" +
    "• Default Tournament Format: *{defaultFormat}*\n" +
    "• Arena Battles (`/battle`): *{battles}*\n" +
    "• Announce Battle Results: *{announce}*\n" +
    "• Pokémon Trades (`/trade`): *{trades}*\n" +
    "• Shiny Cost (`/shiny`): *{shinyCap}* catches/candies\n" +
    "• Evolution Cost (`/evolve`): *{evolveCap}* catches/candies\n\n" +
    "_Toggle modules or adjust progression costs for this group:_",

  "settings.resetConfirm":
    "🔄 *Reset Group Settings?*\n\n" +
    "This will restore *{groupTitle}* to all default values (Auto language, 6h periodic spawns, Standard rewards, all modules enabled).",

  // Buttons
  "settings.btnTabLang": "🌐 Language",
  "settings.btnTabSpawns": "🌿 Spawns",
  "settings.btnTabRewards": "🎁 Rewards",
  "settings.btnTabGameplay": "⚔️ Gameplay",
  "settings.btnReset": "🔄 Reset Defaults",
  "settings.btnClose": "❌ Close",
  "settings.btnBack": "⬅️ Back",
  "settings.btnConfirmReset": "✅ Confirm Reset",
  "settings.btnCancel": "❌ Cancel",
  "settings.btnPeriodic": "Periodic Spawns: {state}",
  "settings.btnActivity": "Activity Spawns: {state}",
  "settings.btnRateNormal": "Normal (20-40)",
  "settings.btnRateRelaxed": "Relaxed (40-70)",
  "settings.btnRateQuiet": "Quiet (70-120)",
  "settings.btnRewardOff": "Off",
  "settings.btnRewardStandard": "Standard",
  "settings.btnRewardGenerous": "Generous",
  "settings.btnBattleRewards": "Arena Battle Rewards: {state}",
  "settings.btnTournaments": "Tournaments: {state}",
  "settings.btnDefaultFormat": "Default Format: {format}",
  "settings.btnBattles": "Battles (/battle): {state}",
  "settings.btnAnnounce": "Announce Results: {state}",
  "settings.btnTrades": "Trades (/trade): {state}",
} as const;

export type SettingsMessageKey = keyof typeof EN_SETTINGS_MESSAGES;

export const ES_SETTINGS_MESSAGES: Record<SettingsMessageKey, string> = {
  // Guards & errors
  "settings.groupOnly":
    "⚙️ La configuración de grupo solo se puede usar dentro de un chat grupal de Telegram.\nAñádeme a un grupo y pide a un administrador que ejecute `/configuracion`.",
  "settings.adminOnly":
    "🚫 Solo los administradores del grupo de Telegram pueden ver o cambiar la configuración del grupo.",
  "settings.notConfigured": "⚙️ La configuración por grupo no está disponible en este servidor.",
  "settings.savedAlert": "✅ ¡Configuración actualizada!",
  "settings.resetDoneAlert": "🔄 ¡Configuración del grupo restablecida!",
  "settings.closedAlert": "Configuración cerrada.",
  "settings.closedMsg": "⚙️ *Configuración del grupo cerrada.*",
  "settings.invalidValueAlert": "❌ Valor de configuración inválido.",

  // Feature-disabled messages
  "settings.disabled.battles":
    "🚫 Los combates de Arena (`/batalla`) están desactivados por los administradores en este grupo.",
  "settings.disabled.trades":
    "🚫 Los intercambios Pokémon (`/intercambiar`) están desactivados por los administradores en este grupo.",
  "settings.disabled.tournaments":
    "🚫 Los torneos grupales (`/torneo`) están desactivados por los administradores en este grupo.",

  // Localized group spawn captions
  "settings.spawn.scheduledHeadline": "🌿 *¡Un Pokémon salvaje entró al grupo!*",
  "settings.spawn.messageHeadline": "🌿 *¡Apareció un Pokémon salvaje!*",
  "settings.spawn.incenseHeadline":
    "🌿 *¡@{username} encendió un Incienso y atrajo a un Pokémon salvaje!*",
  "settings.spawn.body":
    "{headline}\n\n¡Un *{name}*{shinyMark} salvaje saltó de la hierba alta!\n¡Cualquier entrenador de este grupo puede lanzar una Pokéball para atraparlo!",
  "settings.spawn.unattendedFlee":
    "💨 ¡El *{name}*{shinyMark} salvaje se cansó de esperar y huyó a la naturaleza!",
  "settings.spawn.victory":
    "🎉 *¡Atrapado!* @{username} capturó al *{name}*{shinyMark} salvaje usando una {ballName}!{destination}",
  "settings.spawn.fled":
    "💨 *¡Oh no!* ¡El *{name}* salvaje escapó del lanzamiento de @{username} y huyó a la naturaleza!",

  // Labels & value names
  "settings.val.on": "🟢 ACTIVADO",
  "settings.val.off": "🔴 DESACTIVADO",
  "settings.val.langAuto": "🌐 Automático (por usuario)",
  "settings.val.langEn": "🇺🇸 English",
  "settings.val.langEs": "🇪🇸 Español",
  "settings.val.rateNormal": "Normal (20–40 msgs)",
  "settings.val.rateRelaxed": "Moderado (40–70 msgs)",
  "settings.val.rateQuiet": "Tranquilo (70–120 msgs)",
  "settings.val.rewardOff": "🔴 Sin premio (solo título)",
  "settings.val.rewardStandard": "🎁 Estándar",
  "settings.val.rewardGenerous": "💎 Generoso (tope 24h)",
  "settings.groupTitleFallback": "Este grupo",

  // Tab views
  "settings.home":
    "⚙️ *Configuración del Grupo* — *{groupTitle}*\n" +
    "━━━━━━━━━━━━━━━━━━\n" +
    "🌐 *Idioma:* {language}\n" +
    "🌿 *Spawns periódicos:* {periodic} (cada *{interval}h*)\n" +
    "💬 *Spawns por actividad:* {activity} ({rate})\n" +
    "⏱️ *Duración del encuentro:* *{timeout}m*\n" +
    "🎁 *Premio de torneo:* {rewardTier}\n" +
    "🏅 *Recompensas de combate:* {battleRewards}\n" +
    "🏟️ *Torneos:* {tournaments} (formato *{defaultFormat}*)\n" +
    "⚔️ *Combates:* {battles} · *Anuncios:* {announce}\n" +
    "🔄 *Intercambios:* {trades}\n" +
    "✨ *Costo Shiny:* *{shinyCap}* · 🧬 *Costo Evolución:* *{evolveCap}*\n" +
    "━━━━━━━━━━━━━━━━━━\n" +
    "_Selecciona una pestaña abajo para personalizar este grupo:_",

  "settings.tabLang":
    "🌐 *Idioma del Grupo* — *{groupTitle}*\n" +
    "━━━━━━━━━━━━━━━━━━\n" +
    "Actual: *{language}*\n\n" +
    "• *Automático:* Cada miembro recibe respuestas en el idioma de su Telegram.\n" +
    "• *English / Español:* Todos los mensajes del bot en este grupo (spawns, torneos, resultados y respuestas) usan el idioma elegido. Los mensajes privados (DM) siguen el idioma personal de cada entrenador.",

  "settings.tabSpawns":
    "🌿 *Apariciones Salvajes* — *{groupTitle}*\n" +
    "━━━━━━━━━━━━━━━━━━\n" +
    "• Spawns periódicos: *{periodic}*\n" +
    "• Intervalo periódico: *cada {interval}h* _(mínimo 3h)_\n" +
    "• Spawns por mensajes: *{activity}*\n" +
    "• Ritmo por actividad: *{rate}*\n" +
    "• Tiempo de huida: *{timeout} min*\n\n" +
    "_Toca cualquier opción abajo para actualizar:_",

  "settings.tabRewards":
    "🎁 *Recompensas del Grupo* — *{groupTitle}*\n" +
    "━━━━━━━━━━━━━━━━━━\n" +
    "• Premio al campeón de torneo: *{rewardTier}*\n" +
    "  – _Sin premio:_ Solo título y prestigio\n" +
    "  – _Estándar:_ 4p `5🔴 2🔵 1🟡` · 8p `10🔴 4🔵 2🟡`\n" +
    "  – _Generoso:_ 4p `8🔴 3🔵 2🟡` · 8p `15🔴 6🔵 3🟡` _(cooldown 24h por ganador)_\n" +
    "• Recompensas en combates Arena: *{battleRewards}*\n\n" +
    "_Los topes protegen el balance global entre todos los grupos de Telegram._",

  "settings.tabGameplay":
    "⚔️ *Reglas y Módulos* — *{groupTitle}*\n" +
    "━━━━━━━━━━━━━━━━━━\n" +
    "• Torneos grupales (`/torneo`): *{tournaments}*\n" +
    "• Formato por defecto de torneo: *{defaultFormat}*\n" +
    "• Combates Arena (`/batalla`): *{battles}*\n" +
    "• Anunciar resultados en el grupo: *{announce}*\n" +
    "• Intercambios (`/intercambiar`): *{trades}*\n" +
    "• Costo para Shiny (`/brillante`): *{shinyCap}* caramelos/capturas\n" +
    "• Costo para Evolución (`/evolucionar`): *{evolveCap}* caramelos/capturas\n\n" +
    "_Activa o desactiva módulos o ajusta costos de progresión en este grupo:_",

  "settings.resetConfirm":
    "🔄 *¿Restablecer configuración del grupo?*\n\n" +
    "Esto restaurará *{groupTitle}* a los valores por defecto (idioma automático, spawns cada 6h, premios estándar y todos los módulos activados).",

  // Buttons
  "settings.btnTabLang": "🌐 Idioma",
  "settings.btnTabSpawns": "🌿 Spawns",
  "settings.btnTabRewards": "🎁 Recompensas",
  "settings.btnTabGameplay": "⚔️ Reglas",
  "settings.btnReset": "🔄 Restablecer",
  "settings.btnClose": "❌ Cerrar",
  "settings.btnBack": "⬅️ Volver",
  "settings.btnConfirmReset": "✅ Confirmar",
  "settings.btnCancel": "❌ Cancelar",
  "settings.btnPeriodic": "Spawns periódicos: {state}",
  "settings.btnActivity": "Spawns por mensajes: {state}",
  "settings.btnRateNormal": "Normal (20-40)",
  "settings.btnRateRelaxed": "Moderado (40-70)",
  "settings.btnRateQuiet": "Tranquilo (70-120)",
  "settings.btnRewardOff": "Sin premio",
  "settings.btnRewardStandard": "Estándar",
  "settings.btnRewardGenerous": "Generoso",
  "settings.btnBattleRewards": "Recompensas combate: {state}",
  "settings.btnTournaments": "Torneos: {state}",
  "settings.btnDefaultFormat": "Formato torneo: {format}",
  "settings.btnBattles": "Combates (/batalla): {state}",
  "settings.btnAnnounce": "Anunciar resultados: {state}",
  "settings.btnTrades": "Intercambios: {state}",
};
