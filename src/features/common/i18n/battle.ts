export const EN_BATTLE_MESSAGES = {
  // Battle (/battle)
  "battle.milestoneNote": " · 🏅 *{wins}-Win Milestone!*",
  "battle.rewardSummary": "\n🎁 *Rewards:* {items}{milestoneNote}",
  "battle.resultForfeit":
    "🏆 *{winnerName}* ({winnerPokemon}) defeated *{loserName}* ({loserPokemon}) by forfeit in Arena `#{code}`!{rewardLine}",
  "battle.resultAbandoned":
    "🏆 *{winnerName}* ({winnerPokemon}) won against *{loserName}* ({loserPokemon}) by abandonment in Arena `#{code}`!{rewardLine}",
  "battle.resultDefault":
    "🏆 *{winnerName}* ({winnerPokemon}) defeated *{loserName}* ({loserPokemon}) in Arena `#{code}`!{rewardLine}",
  "battle.resultDraw":
    "🤝 The Arena battle (`#{code}`) between *{nameA}* ({pokemonA}) and *{nameB}* ({pokemonB}) ended in a draw!",
  "battle.btnJoin": "⚔️ Join the battle",
  "battle.btnOpenArena": "⚔️ Open Arena",
  "battle.unavailable": "⚔️ The Battle Arena is not available right now.",
  "battle.notRegistered": "You are not registered! Use /register first.",
  "battle.roomOpened":
    "⚔️ *{trainerName}* opened a Battle Arena room (`#{code}`)!\n\nTap below to join and pick your Pokémon:",
  "battle.emptyParty": "Move at least one Pokémon to your active party with /box before battling!",
  "battle.alreadyInRoom":
    "⚔️ You are already in an active Battle Arena room (`#{code}`). Finish or leave it first:",

  // Tournament (/tournament)
  "tournament.adminOnly": "🚫 Only Telegram group administrators can manage group tournaments.",
  "tournament.creatorOnlyStart":
    "🚫 Only the group admin who created this tournament can start it early.",
  "tournament.trainerFallback": "Trainer #{id}",
  "tournament.tbd": "TBD",
  "tournament.roundFinal": "🏆 Final",
  "tournament.roundSemifinals": "⚔️ Semifinals",
  "tournament.roundQuarterfinals": "🥊 Quarterfinals",
  "tournament.noTrainersYet": "_No trainers joined yet._",
  "tournament.statusLocked": "🔒 Team Locked",
  "tournament.statusDeclaring": "⏳ Declaring in DM",
  "tournament.earlyHint8":
    "Admins can start early once 4+ teams are locked (auto-adjusts to 4-player bracket if < 8).",
  "tournament.earlyHint4": "Admins can start once all 4 teams are locked.",
  "tournament.lobby":
    "🏟️ *Group Tournament Registration* (`#{id}`)\n" +
    "📋 Format: *{format}* · Slots: *{joined}/{maxPlayers}* ({locked} locked)\n" +
    "⏳ Time left: *{mins}:{secs}*\n\n" +
    "*Registered Trainers:*\n{playerLines}\n\n" +
    "_{earlyHint}_",
  "tournament.walkoverTag": " (walkover)",
  "tournament.matchInBattle": "• {a} vs {b} → ⚔️ In Battle (`#{code}`)",
  "tournament.matchCheckIn": "• {a} vs {b} → ⏳ Check-in (`#{code}`)",
  "tournament.matchPending": "• {a} vs {b} → ⏳ Pending",
  "tournament.bracketChampionFooter": "\n\n👑 *Champion:* {champion}!",
  "tournament.bracket": "🏆 *Tournament Bracket* (`#{id}` · {format})\n\n{sections}{footer}",
  "tournament.groupFallback": "the group",
  "tournament.yourGroupFallback": "your group",
  "tournament.dmPresetNote": "\nSaved presets available below ({count}).",
  "tournament.dmNoPresetNote":
    "\nTip: You can also save presets with /team for future tournaments.",
  "tournament.dmDeclarationPrompt":
    "🔒 *Declare & Lock Tournament Team*\n" +
    "Tournament `#{id}` in *{groupName}* ({format})\n\n" +
    "Current Active Party: {partyPreview}\n" +
    "Once locked, your team stays fixed for the entire bracket so rivals cannot scout it in group chat.{presetNote}",
  "tournament.matchReadyGroup":
    "{title} — *Match Ready!*\n" +
    "{a} 🆚 {b}\n" +
    "Room: `#{code}` ({format})\n" +
    "⏳ Both trainers have 3 minutes to open the Arena and check in!",
  "tournament.matchReadyDm":
    "⚔️ *Your Tournament Match is Ready!*\n" +
    "{title} in *{groupName}* (`#{id}`)\n" +
    "Opponent: {opponent}\n" +
    "Room: `#{code}`\n\n" +
    "Tap below within 3 minutes to check in and battle!",
  "tournament.noneSelected": "_None selected yet._",
  "tournament.leadTag": " (Lead)",
  "tournament.dmCustomPrompt":
    "🎯 *Pick Your Tournament Team* (`#{id}` · {format})\n" +
    "Tap up to *{maxSize}* Pokémon from your active party (first picked is your lead):\n\n" +
    "{pickedList}",
  "tournament.upNextDm":
    "🔜 *You're Up Next!*\n" +
    "You advanced to *{title}* in *{groupName}* (`#{id}`).\n\n" +
    "Stay ready — you'll get your Arena match link here as soon as your opponent finishes their match!",
  "tournament.walkoverSuffix": " by walkover",
  "tournament.matchFinishedGroup": "✅ {title}: *{winner}* advances{suffix}!",
  "tournament.championPrizeLine": "\n🎁 *Champion Prize:* {items}\n",
  "tournament.championAnnouncement":
    "👑 *TOURNAMENT CHAMPION!* 👑\n\n" +
    "Congratulations to {champion} for winning Tournament `#{id}` ({format})!" +
    "{rewardLine}\n" +
    "{bracket}",
  "tournament.registrationExpired":
    "⌛ Tournament `#{id}` registration expired without enough locked-in players.",
  "tournament.checkInTimeoutAdmin":
    "⏳ Check-in timed out for match `#{code}` with no players present. A group admin can award a walkover using the match buttons.",

  // Tournament Keyboards
  "tournament.btnSetupPlayers": "{size} Players · {format}",
  "tournament.btnJoin": "✅ Join",
  "tournament.btnLeave": "🚪 Leave",
  "tournament.btnStartEarly": "🚀 Start Early",
  "tournament.btnCancel": "❌ Cancel",
  "tournament.btnDeclareDm": "🔒 Declare Team in DM",
  "tournament.btnUseActiveParty": "🎒 Use Current Active Party",
  "tournament.btnPickCustom": "🎯 Pick Custom Team",
  "tournament.btnLockTeam": "🔒 Lock Team ({selected}/{maxSize})",
  "tournament.btnBack": "⬅️ Back",
  "tournament.btnOpenMatch": "⚔️ Open Arena Match",
  "tournament.btnWalkover": "🏆 Walkover @{username}",

  // Tournament Command / Callback Feedback
  "tournament.noLongerAccepting": "⌛ That tournament is no longer accepting team declarations.",
  "tournament.joinFailed": "Could not join the tournament.",
  "tournament.requiresMiniApp": "🏟️ Group Tournaments require the Mini App Arena to be enabled.",
  "tournament.groupOnly":
    "🏟️ Tournaments are hosted in Telegram group chats!\nAdd me to a group and have a group admin run `/tournament`.",
  "tournament.noActiveStatus": "No active tournament in this group right now.",
  "tournament.noActiveCancel": "There is no active tournament to cancel in this group.",
  "tournament.cancelledByAdmin": "❌ Tournament `#{id}` was cancelled by an admin.",
  "tournament.noActiveStart": "There is no active tournament in registration.",
  "tournament.startFailed": "Failed to start.",
  "tournament.hostPrompt":
    "🏟️ *Host a Group Tournament*\nSelect the bracket size and battle format:",
  "tournament.usage": "Usage: `/tournament [4|8] [3v3|6v6]` or `/tournament status|start|cancel`",
  "tournament.createFailed": "Could not create tournament.",
  "tournament.createdAlert": "🏟️ Tournament created!",
  "tournament.registerInDmAlert": "You must register first with /register in DM!",
  "tournament.joinedDmSentAlert": "✅ Joined! Check your DM with me to declare & lock your team.",
  "tournament.joinedDmFallbackAlert":
    "✅ Joined! Tap '🔒 Declare Team in DM' below to lock your team privately.",
  "tournament.leftAlert": "🚪 You left the tournament.",
  "tournament.leaveFailed": "Could not leave tournament.",
  "tournament.startedAlert": "🚀 Tournament started!",
  "tournament.startAlertFailed": "Could not start tournament.",
  "tournament.cancelledAlert": "❌ Tournament cancelled.",
  "tournament.cancelFailed": "Could not cancel tournament.",
  "tournament.notFoundOrExpired": "Tournament not found or expired.",
  "tournament.notRegisteredAlert": "You are not registered.",
  "tournament.labelActiveParty": "Active Party",
  "tournament.labelPreset": "Preset: {name}",
  "tournament.labelCustomSelection": "Custom Selection",
  "tournament.teamLockedAlert": "🔒 Team locked for the tournament!",
  "tournament.presetLockedAlert": '🔒 Preset "{name}" locked!',
  "tournament.customTeamLockedAlert": "🔒 Custom team locked!",
  "tournament.teamLockedMessage":
    "🔒 *Team Locked!* ({label})\n\nYour {count} Pokémon are frozen for Tournament `#{id}`. You'll be notified here when your match is ready.",
  "tournament.lockFailed": "Failed to lock team.",
  "tournament.lockPresetFailed": "Failed to lock preset.",
  "tournament.lockCustomFailed": "Failed to lock custom team.",
  "tournament.presetNotFound": "Team preset not found.",
  "tournament.declarationClosed": "Team declaration is closed.",
  "tournament.activePartyEmpty": "Your active party is empty!",
  "tournament.maxPickAlert": "You can pick at most {maxSize} Pokémon for {format}.",
  "tournament.pickAtLeastOne": "Select at least 1 Pokémon first!",
  "tournament.walkoverRecorded": "🏆 Walkover recorded!",
  "tournament.walkoverFailed": "Could not record walkover.",

  // TournamentError codes
  "tournament.err.tournament_exists":
    "This group already has an active tournament in progress or registration.",
  "tournament.err.tournament_not_found": "Tournament not found or expired.",
  "tournament.err.invalid_state": "This action is not valid for the tournament's current state.",
  "tournament.err.invalid_size": "Tournament size must be 4 or 8 players.",
  "tournament.err.invalid_format": "Format must be 3v3 or 6v6.",
  "tournament.err.tournament_full": "This tournament lobby is already full.",
  "tournament.err.already_joined": "You have already joined this tournament.",
  "tournament.err.not_joined": "You are not registered in this tournament.",
  "tournament.err.empty_party": "Move at least one Pokémon to your party first.",
  "tournament.err.not_enough_players":
    "At least 4 players with locked teams are required to start.",
  "tournament.err.invalid_team": "Selected team does not match the tournament format.",
  "tournament.err.pokemon_not_owned": "You do not own all selected Pokémon.",
  "tournament.err.match_not_found": "Tournament match not found.",
  "tournament.err.invalid_winner": "Winner must be one of the scheduled players.",
} as const;

export type BattleMessageKey = keyof typeof EN_BATTLE_MESSAGES;

export const ES_BATTLE_MESSAGES: Record<BattleMessageKey, string> = {
  // Battle (/battle)
  "battle.milestoneNote": " · 🏅 *¡Hito de {wins} victorias!*",
  "battle.rewardSummary": "\n🎁 *Recompensas:* {items}{milestoneNote}",
  "battle.resultForfeit":
    "🏆 *{winnerName}* ({winnerPokemon}) derrotó a *{loserName}* ({loserPokemon}) por rendición en la Arena `#{code}`!{rewardLine}",
  "battle.resultAbandoned":
    "🏆 *{winnerName}* ({winnerPokemon}) venció a *{loserName}* ({loserPokemon}) por abandono en la Arena `#{code}`!{rewardLine}",
  "battle.resultDefault":
    "🏆 *{winnerName}* ({winnerPokemon}) derrotó a *{loserName}* ({loserPokemon}) en la Arena `#{code}`!{rewardLine}",
  "battle.resultDraw":
    "🤝 El combate en la Arena (`#{code}`) entre *{nameA}* ({pokemonA}) y *{nameB}* ({pokemonB}) terminó en empate.",
  "battle.btnJoin": "⚔️ Unirse al combate",
  "battle.btnOpenArena": "⚔️ Abrir Arena",
  "battle.unavailable": "⚔️ La Battle Arena no está disponible en este momento.",
  "battle.notRegistered": "¡No estás registrado! Usa /registrarse primero.",
  "battle.roomOpened":
    "⚔️ *{trainerName}* abrió una sala de Battle Arena (`#{code}`)!\n\nToca abajo para unirte y elegir tus Pokémon:",
  "battle.emptyParty": "¡Mueve al menos un Pokémon a tu equipo activo con /caja antes de combatir!",
  "battle.alreadyInRoom":
    "⚔️ Ya estás en una sala activa de Battle Arena (`#{code}`). Termínala o sal primero:",

  // Tournament (/tournament)
  "tournament.adminOnly":
    "🚫 Solo los administradores del grupo de Telegram pueden gestionar torneos grupales.",
  "tournament.creatorOnlyStart":
    "🚫 Solo el administrador del grupo que creó este torneo puede iniciarlo antes de tiempo.",
  "tournament.trainerFallback": "Entrenador #{id}",
  "tournament.tbd": "Por definir",
  "tournament.roundFinal": "🏆 Final",
  "tournament.roundSemifinals": "⚔️ Semifinales",
  "tournament.roundQuarterfinals": "🥊 Cuartos de final",
  "tournament.noTrainersYet": "_Aún no se ha unido ningún entrenador._",
  "tournament.statusLocked": "🔒 Equipo confirmado",
  "tournament.statusDeclaring": "⏳ Declarando en DM",
  "tournament.earlyHint8":
    "El admin creador puede iniciar antes con 4+ equipos confirmados (se ajusta a bracket de 4 si hay < 8).",
  "tournament.earlyHint4": "El admin creador puede iniciar en cuanto haya 4 equipos confirmados.",
  "tournament.lobby":
    "🏟️ *Inscripción de Torneo Grupal* (`#{id}`)\n" +
    "📋 Formato: *{format}* · Cupos: *{joined}/{maxPlayers}* ({locked} confirmados)\n" +
    "⏳ Tiempo restante: *{mins}:{secs}*\n\n" +
    "*Entrenadores inscritos:*\n{playerLines}\n\n" +
    "_{earlyHint}_",
  "tournament.walkoverTag": " (walkover)",
  "tournament.matchInBattle": "• {a} vs {b} → ⚔️ En combate (`#{code}`)",
  "tournament.matchCheckIn": "• {a} vs {b} → ⏳ Check-in (`#{code}`)",
  "tournament.matchPending": "• {a} vs {b} → ⏳ Pendiente",
  "tournament.bracketChampionFooter": "\n\n👑 *Campeón:* {champion}!",
  "tournament.bracket": "🏆 *Bracket del Torneo* (`#{id}` · {format})\n\n{sections}{footer}",
  "tournament.groupFallback": "el grupo",
  "tournament.yourGroupFallback": "tu grupo",
  "tournament.dmPresetNote": "\nPresets guardados disponibles abajo ({count}).",
  "tournament.dmNoPresetNote":
    "\nConsejo: También puedes guardar presets con /equipo para futuros torneos.",
  "tournament.dmDeclarationPrompt":
    "🔒 *Declarar y Bloquear Equipo del Torneo*\n" +
    "Torneo `#{id}` en *{groupName}* ({format})\n\n" +
    "Equipo activo actual: {partyPreview}\n" +
    "Al confirmarlo, tu equipo queda fijo para todo el bracket para que tus rivales no puedan verlo en el grupo.{presetNote}",
  "tournament.matchReadyGroup":
    "{title} — *¡Combate listo!*\n" +
    "{a} 🆚 {b}\n" +
    "Sala: `#{code}` ({format})\n" +
    "⏳ ¡Ambos entrenadores tienen 3 minutos para abrir la Arena y hacer check-in!",
  "tournament.matchReadyDm":
    "⚔️ *¡Tu combate del torneo está listo!*\n" +
    "{title} en *{groupName}* (`#{id}`)\n" +
    "Rival: {opponent}\n" +
    "Sala: `#{code}`\n\n" +
    "¡Toca abajo en los próximos 3 minutos para entrar y combatir!",
  "tournament.noneSelected": "_Ninguno seleccionado aún._",
  "tournament.leadTag": " (Líder)",
  "tournament.dmCustomPrompt":
    "🎯 *Elige tu equipo del torneo* (`#{id}` · {format})\n" +
    "Toca hasta *{maxSize}* Pokémon de tu equipo activo (el primero será tu líder):\n\n" +
    "{pickedList}",
  "tournament.upNextDm":
    "🔜 *¡Te toca pronto!*\n" +
    "Avanzaste a *{title}* en *{groupName}* (`#{id}`).\n\n" +
    "Prepárate: recibirás aquí el enlace de la Arena en cuanto tu rival termine su combate.",
  "tournament.walkoverSuffix": " por walkover",
  "tournament.matchFinishedGroup": "✅ {title}: *¡{winner}* avanza{suffix}!",
  "tournament.championPrizeLine": "\n🎁 *Premio de campeón:* {items}\n",
  "tournament.championAnnouncement":
    "👑 *¡CAMPEÓN DEL TORNEO!* 👑\n\n" +
    "¡Felicidades a {champion} por ganar el Torneo `#{id}` ({format})!" +
    "{rewardLine}\n" +
    "{bracket}",
  "tournament.registrationExpired":
    "⌛ La inscripción del Torneo `#{id}` expiró sin suficientes jugadores con equipo confirmado.",
  "tournament.checkInTimeoutAdmin":
    "⏳ Expiró el check-in del combate `#{code}` sin jugadores presentes. Un administrador del grupo puede otorgar un walkover usando los botones del combate.",

  // Tournament Keyboards
  "tournament.btnSetupPlayers": "{size} Jugadores · {format}",
  "tournament.btnJoin": "✅ Unirse",
  "tournament.btnLeave": "🚪 Salir",
  "tournament.btnStartEarly": "🚀 Iniciar ahora",
  "tournament.btnCancel": "❌ Cancelar",
  "tournament.btnDeclareDm": "🔒 Declarar equipo en DM",
  "tournament.btnUseActiveParty": "🎒 Usar equipo activo actual",
  "tournament.btnPickCustom": "🎯 Elegir equipo personalizado",
  "tournament.btnLockTeam": "🔒 Confirmar equipo ({selected}/{maxSize})",
  "tournament.btnBack": "⬅️ Volver",
  "tournament.btnOpenMatch": "⚔️ Abrir combate en Arena",
  "tournament.btnWalkover": "🏆 Walkover @{username}",

  // Tournament Command / Callback Feedback
  "tournament.noLongerAccepting": "⌛ Ese torneo ya no acepta declaraciones de equipo.",
  "tournament.joinFailed": "No se pudo unir al torneo.",
  "tournament.requiresMiniApp":
    "🏟️ Los torneos grupales requieren tener habilitada la Mini App Arena.",
  "tournament.groupOnly":
    "🏟️ ¡Los torneos se organizan en grupos de Telegram!\nAñádeme a un grupo y pide a un administrador que ejecute `/torneo`.",
  "tournament.noActiveStatus": "No hay ningún torneo activo en este grupo en este momento.",
  "tournament.noActiveCancel": "No hay ningún torneo activo para cancelar en este grupo.",
  "tournament.cancelledByAdmin": "❌ El Torneo `#{id}` fue cancelado por un administrador.",
  "tournament.noActiveStart": "No hay ningún torneo activo en fase de inscripción.",
  "tournament.startFailed": "No se pudo iniciar el torneo.",
  "tournament.hostPrompt":
    "🏟️ *Crear un Torneo Grupal*\nSelecciona el tamaño del bracket y el formato de combate:",
  "tournament.usage": "Uso: `/torneo [4|8] [3v3|6v6]` o `/torneo estado|iniciar|cancelar`",
  "tournament.createFailed": "No se pudo crear el torneo.",
  "tournament.createdAlert": "🏟️ ¡Torneo creado!",
  "tournament.registerInDmAlert": "¡Debes registrarte primero con /registrarse en mensaje privado!",
  "tournament.joinedDmSentAlert":
    "✅ ¡Inscrito! Revisa tu chat privado conmigo para declarar y bloquear tu equipo.",
  "tournament.joinedDmFallbackAlert":
    "✅ ¡Inscrito! Toca '🔒 Declarar equipo en DM' abajo para confirmar tu equipo en privado.",
  "tournament.leftAlert": "🚪 Saliste del torneo.",
  "tournament.leaveFailed": "No se pudo salir del torneo.",
  "tournament.startedAlert": "🚀 ¡Torneo iniciado!",
  "tournament.startAlertFailed": "No se pudo iniciar el torneo.",
  "tournament.cancelledAlert": "❌ Torneo cancelado.",
  "tournament.cancelFailed": "No se pudo cancelar el torneo.",
  "tournament.notFoundOrExpired": "Torneo no encontrado o expirado.",
  "tournament.notRegisteredAlert": "No estás registrado.",
  "tournament.labelActiveParty": "Equipo activo",
  "tournament.labelPreset": "Preset: {name}",
  "tournament.labelCustomSelection": "Selección personalizada",
  "tournament.teamLockedAlert": "🔒 ¡Equipo bloqueado para el torneo!",
  "tournament.presetLockedAlert": '🔒 ¡Preset "{name}" bloqueado!',
  "tournament.customTeamLockedAlert": "🔒 ¡Equipo personalizado bloqueado!",
  "tournament.teamLockedMessage":
    "🔒 *¡Equipo confirmado!* ({label})\n\nTus {count} Pokémon quedaron fijados para el Torneo `#{id}`. Te avisaré por aquí cuando tu combate esté listo.",
  "tournament.lockFailed": "No se pudo bloquear el equipo.",
  "tournament.lockPresetFailed": "No se pudo bloquear el preset.",
  "tournament.lockCustomFailed": "No se pudo bloquear el equipo personalizado.",
  "tournament.presetNotFound": "Preset de equipo no encontrado.",
  "tournament.declarationClosed": "La declaración de equipos está cerrada.",
  "tournament.activePartyEmpty": "¡Tu equipo activo está vacío!",
  "tournament.maxPickAlert": "Puedes elegir como máximo {maxSize} Pokémon para {format}.",
  "tournament.pickAtLeastOne": "¡Selecciona al menos 1 Pokémon primero!",
  "tournament.walkoverRecorded": "🏆 ¡Walkover registrado!",
  "tournament.walkoverFailed": "No se pudo registrar el walkover.",

  // TournamentError codes
  "tournament.err.tournament_exists":
    "Este grupo ya tiene un torneo activo en inscripción o en curso.",
  "tournament.err.tournament_not_found": "Torneo no encontrado o expirado.",
  "tournament.err.invalid_state": "Esta acción no es válida en el estado actual del torneo.",
  "tournament.err.invalid_size": "El tamaño del torneo debe ser de 4 u 8 jugadores.",
  "tournament.err.invalid_format": "El formato debe ser 3v3 o 6v6.",
  "tournament.err.tournament_full": "Este torneo ya está lleno.",
  "tournament.err.already_joined": "Ya estás inscrito en este torneo.",
  "tournament.err.not_joined": "No estás inscrito en este torneo.",
  "tournament.err.empty_party": "Mueve al menos un Pokémon a tu equipo activo primero.",
  "tournament.err.not_enough_players":
    "Se necesitan al menos 4 jugadores con equipo confirmado para iniciar.",
  "tournament.err.invalid_team": "El equipo seleccionado no coincide con el formato del torneo.",
  "tournament.err.pokemon_not_owned": "No posees todos los Pokémon seleccionados.",
  "tournament.err.match_not_found": "Combate de torneo no encontrado.",
  "tournament.err.invalid_winner": "El ganador debe ser uno de los jugadores programados.",
};
