export const EN_POKEMON_MESSAGES = {
  // Team Presets (/team)
  "team.saveNeedName": "Please provide a preset name: `/team save <name> [3v3|6v6]`",
  "team.nameTooLong": "Preset name must be {max} characters or fewer.",
  "team.loadUsage": "Usage: `/team load <name|#>`",
  "team.deleteUsage": "Usage: `/team delete <name|#>`",
  "team.renameArrowUsage": "Usage: `/team rename <old_name|#> -> <new_name>`",
  "team.renameUsage": "Usage: `/team rename <old_name|#> <new_name>`",
  "team.unknownSub":
    "Unknown `/team` subcommand. Use `/team`, `/team save <name>`, `/team load <name|#>`, `/team rename <old|#> <new>`, or `/team delete <name|#>`. ",
  "team.noAvailablePokemon": "_No available Pokémon_",
  "team.noSavedPresets": "_No saved presets yet (0/{max})._",
  "team.empty": "Empty",
  "team.listMessage":
    "⚔️ *Battle Team Presets ({count}/{maxPresets})*\n\n" +
    "🎒 *Active Party ({partyCount}/{maxParty}):*\n{partyNames}\n\n" +
    "📋 *Saved Presets:*\n{presetsSection}\n\n" +
    "*Commands:*\n" +
    "• `/team save <name> [3v3|6v6]`\n" +
    "• `/team load <name|#>`\n" +
    "• `/team rename <name|#> <new_name>`\n" +
    "• `/team delete <name|#>`{footer}",
  "team.btnLoad": "📥 Load {name}",
  "team.notConfigured": "Team presets are not configured on this server.",
  "team.needOneInParty": "You need at least 1 Pokémon in your active party to save a preset.",
  "team.maxReached":
    "🚫 You already have {max}/{max} presets. Delete or overwrite an existing one first.",
  "team.savedStatus": "✅ Saved preset *{name}* [{format}]!",
  "team.notFound": "❌ Preset not found. Use `/team` to view your saved presets.",
  "team.noneInCollection":
    "⚠️ None of the Pokémon in that preset are still in your collection! Update or delete it.",
  "team.loadedStatus": "📥 Loaded preset *{name}* ({count} Pokémon active)!",
  "team.nameConflict": "🚫 You already have another preset with that name.",
  "team.renamedStatus": "✏️ Renamed preset to *{name}*!",
  "team.renameFailed": "❌ Failed to rename preset.",
  "team.deletedStatus": "🗑️ Deleted preset *{name}*.",
  "team.notYoursAlert":
    "🚫 These team presets belong to another trainer! Use /team to manage yours.",
  "team.unavailableAlert": "Team presets unavailable.",
  "team.notFoundAlert": "Preset not found.",
  "team.noValidLeftAlert": "No valid Pokémon left in this preset!",
  "team.loadedAlert": "Loaded {name}!",
  "team.deletedAlert": "Deleted {name}!",

  // Keyboards & Carousel
  "pokemon.btnRun": "🏃 Run",
  "pokemon.btnAccept": "Accept",
  "pokemon.btnReject": "Reject",
  "pokemon.btnPrev": "◀ Prev",
  "pokemon.btnNext": "Next ▶",
  "pokemon.btnActiveBuddy": "⭐ Active Buddy",
  "pokemon.btnSetBuddy": "⭐ Set as Buddy",
  "pokemon.btnSendToBox": "⬇️ Send to Box",
  "pokemon.btnMoveToParty": "⬆️ Move to Party",
  "pokemon.btnSwapParty": "🔄 Swap with Party",
  "pokemon.btnRelease": "👋 Release",
  "pokemon.btnViewBox": "📦 View Storage Box ({count})",
  "pokemon.btnViewRoster": "📋 View Party Roster",
  "pokemon.btnViewParty": "🎒 View Battle Party ({count}/{max})",
  "pokemon.btnShinyOn": "✨ Shiny: ON",
  "pokemon.btnShinyOnly": "✨ Shiny Only",
  "pokemon.btnFilterType": "🏷️ Filter Type",
  "pokemon.btnReset": "🔄 Reset",
  "pokemon.btnBatchRelease": "🧹 Batch Release ({count})",
  "pokemon.btnBackCarousel": "🖼️ Back to Carousel",
  "pokemon.btnCancelEmoji": "❌ Cancel",
  "pokemon.boxTag": " [Box]",
  "pokemon.btnConfirmRelease": "✅ Confirm Release",
  "pokemon.btnAllTypes": "🌐 All Types",
  "pokemon.btnBackBox": "⬅️ Back to Box",
  "pokemon.btnConfirmBatchRelease": "✅ Confirm Release ({count})",
  "pokemon.btnIncludeShinies": "✨⚠️ Include Shinies (+{count})",
  "pokemon.btnResetFilters": "🔄 Reset Filters",

  // Cards, Summary, Swap, Release & Filters (pokemon.service.ts)
  "pokemon.evolutionReady": "🧬 *Evolution:* Ready to evolve! (/evolve)",
  "pokemon.evolutionProgress": "🧬 *Evolution:* {caught}/{cap} catches ({remaining} more needed)",
  "pokemon.headerBox": "📦 *Your PC Storage Box*",
  "pokemon.headerParty": "🎒 *Your Pokémon Party*",
  "pokemon.statusBuddyBoxed": "⭐ Active Companion Buddy (Boxed)",
  "pokemon.statusBuddy": "⭐ Active Companion Buddy",
  "pokemon.statusBoxed": "📦 Stored in Box",
  "pokemon.statusParty": "🎒 Battle Party Member",
  "pokemon.carouselCard":
    "{headerTitle} ({pos}/{total})\n" +
    "{buddyPrefix}*{displayName}*{shinyBadge} ({lvLabel} {level})\n" +
    "────────────────────────\n" +
    "🏷️ *Type:* {types}\n" +
    "🛡️ *Ability:* {ability}\n" +
    "🎯 *Catches:* {timesCaught}x\n" +
    "{evolutionSection}\n" +
    "📌 *Status:* {statusDisplay}\n" +
    "────────────────────────",
  "pokemon.swapPrompt":
    "🔄 *Swap Pokémon with Battle Party*\n────────────────────────\n" +
    "Your battle party is currently full (6/6).\n\n" +
    "Which party member would you like to send to the *PC Storage Box* to make room for *{name}*?",
  "pokemon.rosterHeader":
    "🎒 *Trainer @{username}'s Party* ({total}/6)\n────────────────────────\n",
  "pokemon.rosterEvolveBadge": " • 🧬 Ready!",
  "pokemon.rosterCaught": "{count}x caught",
  "pokemon.rosterBoxNotice": "\n📦 *PC Storage Box:* {count} Pokémon stored (/box)",
  "pokemon.rosterFooter":
    "────────────────────────\n⭐ *Buddy:* {buddyName} • 🏆 *Record:* {wins}W - {losses}L{boxNotice}",
  "pokemon.summaryTitle": "📊 *POKÉMON SUMMARY*",
  "pokemon.summaryName": "*Name:* {name}",
  "pokemon.summaryNickname": "*Nickname:* {nickname}",
  "pokemon.summaryShiny": "*Shiny:* {value}",
  "pokemon.summaryShinyYes": "✨ Yes",
  "pokemon.summaryShinyNo": "No",
  "pokemon.summaryType": "*Type:* {types}",
  "pokemon.summaryAbility": "*Ability:* {ability}",
  "pokemon.summaryCaught": "*Caught:* {count}x",
  "pokemon.summaryLevel": "*Level:* {level}",
  "pokemon.summaryBaseStats": "📈 *Base Stats:*",
  "pokemon.summaryTotal": "*Total:* {total}",
  "pokemon.releaseRewardShiny": "+5 🔴 Pokéballs & +1 🔵 Great Ball ✨",
  "pokemon.releaseRewardNormal": "+3 🔴 Pokéballs",
  "pokemon.releaseConfirmPrompt":
    "👋 *Release Pokémon Confirmation*\n────────────────────────\n" +
    "Are you sure you want to release *{name}*{shinyMark} ({lvLabel} {level}) back into the wild?\n\n" +
    "🎁 *Professor Oak's Research Grant:* {rewardText}\n" +
    "⚠️ *Warning:* This action is irreversible! Once released, this Pokémon cannot be recovered.",
  "pokemon.releasePickPrompt":
    "👋 *Release Pokémon into the Wild*\n────────────────────────\n" +
    "Select which Pokémon you want to transfer to Professor Oak for research data.\n\n" +
    "🎁 *Rewards:* Freeing a Pokémon rewards you with Pokéballs (+3 for normal, +5 & Great Ball for shiny)!",
  "pokemon.filterType": "Type: {type}",
  "pokemon.filterShiny": "✨ Shiny",
  "pokemon.filterNonShiny": "Non-Shiny",
  "pokemon.filterSearch": 'Search: "{query}"',
  "pokemon.filterPrefix": "🔍 *Filter:* {summary}\n\n{base}",
  "pokemon.batchScopeFilter": "🔍 *Filter:* {filterLabel}\n",
  "pokemon.batchScopeAll": "📦 *Scope:* All Storage Box\n",
  "pokemon.batchAndMore": "• _...and {count} more_",
  "pokemon.batchProtectedBuddy": "⭐ Active Buddy protected",
  "pokemon.batchProtectedShinies": "✨ {count} Shiny Pokémon protected",
  "pokemon.batchProtectedLast": "🛡️ Kept 1 Pokémon as your companion",
  "pokemon.batchProtectedLine": "🛡️ *Protected:* {notes}\n",
  "pokemon.batchShinyWarning": "\n✨ *SHINY WARNING:* This batch includes Shiny Pokémon!",
  "pokemon.batchPreview":
    "🧹 *Batch Release Preview ({count})*\n────────────────────────\n" +
    "{filterLine}" +
    "\n{previewNames}\n\n" +
    "{protectedLine}" +
    "🎁 *Total Reward:* {rewards}\n" +
    "⚠️ *Warning:* Releasing {count} Pokémon is irreversible!{shinyWarning}",

  // Feature callbacks & commands (pokemon.feature.ts)
  "pokemon.notYourStorageBox": "🚫 This is not your Pokémon storage! Use /box to view your own.",
  "pokemon.notYourStorage": "🚫 This is not your Pokémon storage!",
  "pokemon.notYourStorageBoth":
    "🚫 This is not your Pokémon storage! Use /pokemons or /box to view your own.",
  "pokemon.notYourPartyBoth":
    "🚫 This is not your Pokémon party! Use /pokemons or /box to view your own.",
  "pokemon.notYourPartyPokemons":
    "🚫 This is not your Pokémon party! Use /pokemons to view your own.",
  "pokemon.notYourParty": "🚫 This is not your Pokémon party!",
  "pokemon.notYourBox": "🚫 This is not your Pokémon box!",
  "pokemon.noMatchFilterAlert": "📦 No Pokémon match the active filter.",
  "pokemon.noShinyMatchAlert": "✨ No Shiny Pokémon in your Box match the current filter!",
  "pokemon.selectTypeCaption": "🏷️ *Select a Type to filter your Storage Box:*",
  "pokemon.noTypeMatchAlert": "🏷️ No Pokémon match that type + filter combination!",
  "pokemon.boxEmptyAlert": "📦 Your Storage Box is empty!",
  "pokemon.boxEmptyShortAlert": "📦 Storage Box is empty!",
  "pokemon.boxEmptyCurrentlyAlert": "📦 Storage Box is currently empty!",
  "pokemon.partyEmptyAlert": "🎒 Party is empty!",
  "pokemon.filtersClearedAlert": "🔄 Filters cleared!",
  "pokemon.batchNoneEligibleAlert":
    "🛡️ No eligible Pokémon to release (Buddy and last Pokémon are protected).",
  "pokemon.batchNoneLeftAlert": "🛡️ No eligible Pokémon left to release.",
  "pokemon.alreadyReleasedAlert": "Pokémon already released or not found!",
  "pokemon.batchCompleteText":
    "👋 *Batch Release Complete!*\n\n" +
    "Released *{count}* Pokémon from your Storage Box.\n" +
    "🎁 *Professor Oak's Grant:* {rewards}",
  "pokemon.batchCompleteAlert": "Released {count} Pokémon!",
  "pokemon.userNotRegisteredAlert": "User not registered!",
  "pokemon.notInCollectionAlert": "Pokémon not found in your collection!",
  "pokemon.buddyNowAlert": "⭐ {name} is now your active companion buddy!",
  "pokemon.notInPartyAlert": "Pokémon not found in your battle party!",
  "pokemon.cannotDepositLastAlert":
    "🚫 You cannot deposit your last party Pokémon! Keep at least 1 in your party.",
  "pokemon.depositedAlert": "⬇️ Pokémon sent to your PC Storage Box! 📦",
  "pokemon.boxedNotFoundAlert": "Boxed Pokémon not found!",
  "pokemon.notInBoxAlert": "Pokémon not found in your Storage Box!",
  "pokemon.partyFullSwapAlert": "🚫 Your battle party is already full (6/6)! Use Swap instead.",
  "pokemon.withdrawnAlert": "⬆️ Pokémon moved into your active Battle Party! ✨",
  "pokemon.swapSlotsChangedAlert":
    "Selected Pokémon are no longer in the expected party/box slots!",
  "pokemon.swappedAlert": "🔄 Successfully swapped Pokémon! ✨",
  "pokemon.releaseCancelledAlert": "Release cancelled.",
  "pokemon.releaseCancelledMsg": "👋 Release cancelled.",
  "pokemon.cannotReleaseOnlyAlert":
    "🚫 You cannot release your only Pokémon! You must keep at least 1 companion with you.",
  "pokemon.cannotReleaseOnlyShortAlert": "🚫 You cannot release your only Pokémon!",
  "pokemon.releasedAlert": "👋 Bye-bye, {name}! Professor Oak rewarded you with {rewardText}! 🎒",
  "pokemon.releasedEditMsg": "👋 Released *{name}*! Professor Oak rewarded you with {rewardText}.",
  "pokemon.catchExpiredAlert":
    "💨 This wild Pokémon has already fled! Use /generate_pokemon to find another.",
  "pokemon.tradeExpiredAlert":
    "⌛ This trade button has expired or is not meant for you. Use /trade to start a new trade.",
  "pokemon.notRegisteredJourney":
    "You are not registered! Use /start or /register to begin your journey.",
  "pokemon.noPokemonsYetGenerate":
    "You don't have any pokemon yet! Use /generate_pokemon to find wild pokemon.",
  "pokemon.boxEmptyMsg":
    "📦 *Your PC Storage Box is empty!*\n\nWhen your battle party is full (6/6), newly caught Pokémon are automatically sent here. You can also send party members to your box using /pokemons.",
  "pokemon.boxNoFilterMatchMsg":
    "🔍 *No Pokémon in your Storage Box match that filter.*\n\nActive filter: {filterLabel}",
  "pokemon.cannotReleaseOnlyMsg":
    "🚫 *You cannot release your only Pokémon!*\nYou must always keep at least 1 companion with you on your journey.",
  "pokemon.batchBoxEmptyMsg":
    "📦 *Your PC Storage Box is empty!* Batch release only targets boxed Pokémon.",
  "pokemon.batchNoMatchMsg":
    "🛡️ *No eligible Pokémon in your Storage Box match that filter.*\n_(Active Buddy and your last Pokémon are always protected.)_",

  // Spawns (/spawns)
  "pokemon.spawnsGroupOnly":
    "🌿 Periodic wild spawns only apply to group chats. Use /spawns inside a group to check or configure them.",
  "pokemon.spawnsNotConfigured": "Periodic group spawns are not configured on this server.",
  "pokemon.spawnsDisabled": "🔴 Disabled",
  "pokemon.spawnsPaused": "⏸️ Paused (inactive group — send a message or run /spawns on)",
  "pokemon.spawnsActive": "🟢 Active",
  "pokemon.spawnsStatus":
    "🌿 *Group Periodic Spawns*\n\n" +
    "• Status: {statusLabel}\n" +
    "• Interval: every ~{hours}h\n" +
    "• Unattended streak: {missed}/{maxMissed}\n\n" +
    "Admins can toggle with `/spawns on` or `/spawns off`.",
  "pokemon.spawnsUsage": "Usage: `/spawns`, `/spawns on`, or `/spawns off`.",
  "pokemon.spawnsAdminOnly": "🚫 Only group administrators can change periodic spawn settings.",
  "pokemon.spawnsEnabledMsg": "🟢 Periodic wild Pokémon spawns are now *enabled* for this group!",
  "pokemon.spawnsDisabledMsg":
    "🔴 Periodic wild Pokémon spawns are now *disabled* for this group. Message-triggered spawns remain active.",

  // Conversations (pokemon.conversations.ts)
  "pokemon.generateRestricted":
    "This command is only available for developers. Please avoid using it",
  "pokemon.yourPokemonsAre": "Your pokemons are:",
  "pokemon.summaryAsk":
    "Which pokemon do you want a summary of? Send its name or nickname.\nYour pokemons: {roster}",
  "pokemon.summaryCancelled": "Pokemon summary cancelled.",
  "pokemon.summaryNotOwned": 'You don\'t have a pokemon named "{target}".',
  "pokemon.spawnRateLimited": "Slow down! You're spawning too many pokemon.",
  "pokemon.wildAppearedSolo":
    "A wild *{name}* appeared! Choose a Pokéball to throw (⏳ {timeoutSec}s):",
  "pokemon.fledSafelyAlert": "You fled safely!",
  "pokemon.ranAwayMsg": "🏃 You ran away safely from the wild {name}!",
  "pokemon.noBallsLeftAlert": "You don't have any {ballName}s left!",
  "pokemon.catchRateLimitedAlert":
    "Slow down! You're throwing balls too quickly. Try again in a moment.",
  "pokemon.shinyAdjective": "a shiny ",
  "pokemon.caughtStackedMsg":
    "🎉 Gotcha! @{username} caught {shinyPrefix}{name} using a {ballName}! (Catches: {timesCaught})",
  "pokemon.caughtPartyMsg":
    "🎉 Gotcha! @{username} caught {shinyPrefix}{name} using a {ballName}! Added to your battle party ({partySize}/{maxParty})! ✨",
  "pokemon.caughtBoxMsg":
    "🎉 Gotcha! @{username} caught {shinyPrefix}{name} using a {ballName}!\n\n📦 Your battle party is full ({maxParty}/{maxParty}), so {name} was safely sent to your PC Storage Box! Use /box to view and manage your storage.",
  "pokemon.fledSoloMsg":
    "💥 Oh no! The wild {name} broke free from the {ballName} and fled into the wild! 💨",
  "pokemon.brokeFreeSoloMsg":
    "💥 The wild *{name}* broke free! It's watching you cautiously.\nChoose another Pokéball to throw (⏳ {timeoutSec}s):",
  "pokemon.evolveAsk":
    "Which pokemon do you want to evolve? send a message with the name of the pokemon you want to evolve. Your pokemons: {names}",
  "pokemon.evolveFailed":
    "Unsuccessful evolution. Wether you haven't caught that pokemon or you haven't caught it enough times, you can't evolve it now.",
  "pokemon.evolveMaxed": "Your pokemon can't evolve anymore",
  "pokemon.evolveSuccess": "Your {from} evolved to {to}",
  "pokemon.shinyAsk":
    "Which pokemon do you want to make shiny? send a message with the name of the pokemon. Your pokemons: {names}",
  "pokemon.dontHavePokemon": "You don't have that pokemon",
  "pokemon.alreadyShiny": "{name} is already shiny.",
  "pokemon.shinyNeedMore": "You need at least {cap} catches to make {name} shiny.",
  "pokemon.shinySuccess": "✨ {name} is now shiny!",
  "pokemon.noPokemonsYet": "You don't have any pokemon yet!",
  "pokemon.tradeAsk":
    "@{username}, which Pokémon do you want to trade? Send its name or nickname (use /pokemons or /box to check your collection).",
  "pokemon.tradeConfirmPrompt":
    "@{username}, would you like to trade your {myLabel} for @{partner}'s {partnerLabel}?",
  "pokemon.tradeCancelled": "Trade cancelled!",
  "pokemon.tradeGroupOnly":
    "🔄 Trades need a group chat! Invite a friend and send /trade from a group to trade Pokemon.",
  "pokemon.tradeOffer":
    "@{username} wants to trade {label}. Click the button below to accept the trade.",
  "pokemon.tradeSelfError": "You can't trade with yourself!",
  "pokemon.tradePreview":
    "🔄 *Trade Preview*\n" + "@{reqUser} offers *{reqLabel}*\n" + "@{resUser} offers *{resLabel}*",
  "pokemon.tradeSuccess": "Trade successful!",
  "pokemon.nicknameAsk": "Which pokemon do you want to give a nickname? ({names}):",
  "pokemon.nicknameEnter": "Enter the nickname you want to give to {name} (max 20 characters):",
  "pokemon.nicknameInvalid": "Invalid nickname! It must be between 1 and 20 characters.",
  "pokemon.nicknameConfirm":
    'Are you sure you want to give {name} the nickname "{nick}"? (yes/no):',
  "pokemon.nicknameNotChanged": "Nickname not changed!",
  "pokemon.nicknameSuccess": "Success! {name} is now known as {nick}.",

  // Group encounter per-user callback alerts (groupEncounter.service.ts)
  "pokemon.groupAlreadyCaughtAlert": "This Pokémon was already caught or fled!",
  "pokemon.groupBusyAlert": "Someone is already throwing a Pokéball — try again in a moment!",
  "pokemon.groupRegisterFirstAlert": "You must register first with /register to catch Pokémon!",
  "pokemon.groupTooLateAlert": "Too late! Someone else just caught or scared it away!",
  "pokemon.groupNoBallsAlert": "You don't have any {ballName}s left! Check /bag or /daily.",
  "pokemon.groupDestParty": " (Added to party: {partySize}/{maxParty})",
  "pokemon.groupDestBox": " (Sent to PC Storage Box 📦)",
  "pokemon.groupCaughtAlert": "🎉 Gotcha! You caught {name}!{destination}",
  "pokemon.groupFledAlert": "💥 It broke free and fled into the wild! 💨",
  "pokemon.groupMissedAlert": "💥 Oh no! {name} broke free from the {ballName}! Throw again!",
} as const;

export type PokemonMessageKey = keyof typeof EN_POKEMON_MESSAGES;

export const ES_POKEMON_MESSAGES: Record<PokemonMessageKey, string> = {
  // Team Presets (/team)
  "team.saveNeedName": "Indica un nombre para el preset: `/equipo guardar <nombre> [3v3|6v6]`",
  "team.nameTooLong": "El nombre del preset debe tener {max} caracteres o menos.",
  "team.loadUsage": "Uso: `/equipo cargar <nombre|#>`",
  "team.deleteUsage": "Uso: `/equipo eliminar <nombre|#>`",
  "team.renameArrowUsage": "Uso: `/equipo renombrar <nombre_actual|#> -> <nuevo_nombre>`",
  "team.renameUsage": "Uso: `/equipo renombrar <nombre_actual|#> <nuevo_nombre>`",
  "team.unknownSub":
    "Subcomando de `/equipo` desconocido. Usa `/equipo`, `/equipo guardar <nombre>`, `/equipo cargar <nombre|#>`, `/equipo renombrar <actual|#> <nuevo>` o `/equipo eliminar <nombre|#>`. ",
  "team.noAvailablePokemon": "_Sin Pokémon disponibles_",
  "team.noSavedPresets": "_Aún no tienes presets guardados (0/{max})._",
  "team.empty": "Vacío",
  "team.listMessage":
    "⚔️ *Presets de Equipo ({count}/{maxPresets})*\n\n" +
    "🎒 *Equipo activo ({partyCount}/{maxParty}):*\n{partyNames}\n\n" +
    "📋 *Presets guardados:*\n{presetsSection}\n\n" +
    "*Comandos:*\n" +
    "• `/equipo guardar <nombre> [3v3|6v6]`\n" +
    "• `/equipo cargar <nombre|#>`\n" +
    "• `/equipo renombrar <nombre|#> <nuevo_nombre>`\n" +
    "• `/equipo eliminar <nombre|#>`{footer}",
  "team.btnLoad": "📥 Cargar {name}",
  "team.notConfigured": "Los presets de equipo no están configurados en este servidor.",
  "team.needOneInParty": "Necesitas al menos 1 Pokémon en tu equipo activo para guardar un preset.",
  "team.maxReached":
    "🚫 Ya tienes {max}/{max} presets. Elimina o sobrescribe uno existente primero.",
  "team.savedStatus": "✅ ¡Preset *{name}* [{format}] guardado!",
  "team.notFound": "❌ Preset no encontrado. Usa `/equipo` para ver tus presets guardados.",
  "team.noneInCollection":
    "⚠️ Ninguno de los Pokémon de ese preset sigue en tu colección. Actualízalo o elimínalo.",
  "team.loadedStatus": "📥 ¡Preset *{name}* cargado ({count} Pokémon activos)!",
  "team.nameConflict": "🚫 Ya tienes otro preset con ese nombre.",
  "team.renamedStatus": "✏️ ¡Preset renombrado a *{name}*!",
  "team.renameFailed": "❌ No se pudo renombrar el preset.",
  "team.deletedStatus": "🗑️ Preset *{name}* eliminado.",
  "team.notYoursAlert":
    "🚫 ¡Estos presets pertenecen a otro entrenador! Usa /equipo para gestionar los tuyos.",
  "team.unavailableAlert": "Presets de equipo no disponibles.",
  "team.notFoundAlert": "Preset no encontrado.",
  "team.noValidLeftAlert": "¡No quedan Pokémon válidos en este preset!",
  "team.loadedAlert": "¡{name} cargado!",
  "team.deletedAlert": "¡{name} eliminado!",

  // Keyboards & Carousel
  "pokemon.btnRun": "🏃 Huir",
  "pokemon.btnAccept": "Aceptar",
  "pokemon.btnReject": "Rechazar",
  "pokemon.btnPrev": "◀ Ant.",
  "pokemon.btnNext": "Sig. ▶",
  "pokemon.btnActiveBuddy": "⭐ Compañero activo",
  "pokemon.btnSetBuddy": "⭐ Hacer compañero",
  "pokemon.btnSendToBox": "⬇️ Enviar a Caja",
  "pokemon.btnMoveToParty": "⬆️ Mover al equipo",
  "pokemon.btnSwapParty": "🔄 Intercambiar",
  "pokemon.btnRelease": "👋 Liberar",
  "pokemon.btnViewBox": "📦 Ver Caja PC ({count})",
  "pokemon.btnViewRoster": "📋 Ver lista del equipo",
  "pokemon.btnViewParty": "🎒 Ver equipo ({count}/{max})",
  "pokemon.btnShinyOn": "✨ Shiny: SÍ",
  "pokemon.btnShinyOnly": "✨ Solo Shiny",
  "pokemon.btnFilterType": "🏷️ Filtrar tipo",
  "pokemon.btnReset": "🔄 Limpiar",
  "pokemon.btnBatchRelease": "🧹 Liberar lote ({count})",
  "pokemon.btnBackCarousel": "🖼️ Volver al carrusel",
  "pokemon.btnCancelEmoji": "❌ Cancelar",
  "pokemon.boxTag": " [Caja]",
  "pokemon.btnConfirmRelease": "✅ Confirmar liberación",
  "pokemon.btnAllTypes": "🌐 Todos los tipos",
  "pokemon.btnBackBox": "⬅️ Volver a Caja",
  "pokemon.btnConfirmBatchRelease": "✅ Confirmar liberación ({count})",
  "pokemon.btnIncludeShinies": "✨⚠️ Incluir Shinies (+{count})",
  "pokemon.btnResetFilters": "🔄 Limpiar filtros",

  // Cards, Summary, Swap, Release & Filters (pokemon.service.ts)
  "pokemon.evolutionReady": "🧬 *Evolución:* ¡Listo para evolucionar! (/evolucionar)",
  "pokemon.evolutionProgress": "🧬 *Evolución:* {caught}/{cap} capturas (faltan {remaining})",
  "pokemon.headerBox": "📦 *Tu Caja de Almacenamiento PC*",
  "pokemon.headerParty": "🎒 *Tu Equipo Pokémon*",
  "pokemon.statusBuddyBoxed": "⭐ Compañero activo (en Caja)",
  "pokemon.statusBuddy": "⭐ Compañero activo",
  "pokemon.statusBoxed": "📦 Guardado en Caja",
  "pokemon.statusParty": "🎒 Miembro del equipo de combate",
  "pokemon.carouselCard":
    "{headerTitle} ({pos}/{total})\n" +
    "{buddyPrefix}*{displayName}*{shinyBadge} ({lvLabel} {level})\n" +
    "────────────────────────\n" +
    "🏷️ *Tipo:* {types}\n" +
    "🛡️ *Habilidad:* {ability}\n" +
    "🎯 *Capturas:* {timesCaught}x\n" +
    "{evolutionSection}\n" +
    "📌 *Estado:* {statusDisplay}\n" +
    "────────────────────────",
  "pokemon.swapPrompt":
    "🔄 *Intercambiar Pokémon con el Equipo*\n────────────────────────\n" +
    "Tu equipo de combate está lleno (6/6).\n\n" +
    "¿Qué miembro del equipo quieres enviar a la *Caja PC* para hacer espacio a *{name}*?",
  "pokemon.rosterHeader": "🎒 *Equipo de @{username}* ({total}/6)\n────────────────────────\n",
  "pokemon.rosterEvolveBadge": " • 🧬 ¡Listo!",
  "pokemon.rosterCaught": "{count}x capturado",
  "pokemon.rosterBoxNotice": "\n📦 *Caja PC:* {count} Pokémon guardados (/caja)",
  "pokemon.rosterFooter":
    "────────────────────────\n⭐ *Compañero:* {buddyName} • 🏆 *Récord:* {wins}V - {losses}D{boxNotice}",
  "pokemon.summaryTitle": "📊 *RESUMEN DEL POKÉMON*",
  "pokemon.summaryName": "*Nombre:* {name}",
  "pokemon.summaryNickname": "*Apodo:* {nickname}",
  "pokemon.summaryShiny": "*Shiny:* {value}",
  "pokemon.summaryShinyYes": "✨ Sí",
  "pokemon.summaryShinyNo": "No",
  "pokemon.summaryType": "*Tipo:* {types}",
  "pokemon.summaryAbility": "*Habilidad:* {ability}",
  "pokemon.summaryCaught": "*Capturado:* {count}x",
  "pokemon.summaryLevel": "*Nivel:* {level}",
  "pokemon.summaryBaseStats": "📈 *Estadísticas base:*",
  "pokemon.summaryTotal": "*Total:* {total}",
  "pokemon.releaseRewardShiny": "+5 🔴 Pokéballs y +1 🔵 Great Ball ✨",
  "pokemon.releaseRewardNormal": "+3 🔴 Pokéballs",
  "pokemon.releaseConfirmPrompt":
    "👋 *Confirmación de Liberación*\n────────────────────────\n" +
    "¿Seguro que quieres liberar a *{name}*{shinyMark} ({lvLabel} {level}) de vuelta a la naturaleza?\n\n" +
    "🎁 *Beca del Profesor Oak:* {rewardText}\n" +
    "⚠️ *Advertencia:* ¡Esta acción es irreversible! Una vez liberado, no podrás recuperar este Pokémon.",
  "pokemon.releasePickPrompt":
    "👋 *Liberar Pokémon a la Naturaleza*\n────────────────────────\n" +
    "Elige qué Pokémon deseas transferir al Profesor Oak para investigación.\n\n" +
    "🎁 *Recompensas:* Liberar un Pokémon otorga Pokéballs (+3 por normal, +5 y Great Ball por shiny).",
  "pokemon.filterType": "Tipo: {type}",
  "pokemon.filterShiny": "✨ Shiny",
  "pokemon.filterNonShiny": "No Shiny",
  "pokemon.filterSearch": 'Búsqueda: "{query}"',
  "pokemon.filterPrefix": "🔍 *Filtro:* {summary}\n\n{base}",
  "pokemon.batchScopeFilter": "🔍 *Filtro:* {filterLabel}\n",
  "pokemon.batchScopeAll": "📦 *Alcance:* Toda la Caja PC\n",
  "pokemon.batchAndMore": "• _...y {count} más_",
  "pokemon.batchProtectedBuddy": "⭐ Compañero activo protegido",
  "pokemon.batchProtectedShinies": "✨ {count} Pokémon Shiny protegidos",
  "pokemon.batchProtectedLast": "🛡️ Se conservó 1 Pokémon como tu compañero",
  "pokemon.batchProtectedLine": "🛡️ *Protegidos:* {notes}\n",
  "pokemon.batchShinyWarning": "\n✨ *AVISO SHINY:* ¡Este lote incluye Pokémon Shiny!",
  "pokemon.batchPreview":
    "🧹 *Vista previa de liberación en lote ({count})*\n────────────────────────\n" +
    "{filterLine}" +
    "\n{previewNames}\n\n" +
    "{protectedLine}" +
    "🎁 *Recompensa total:* {rewards}\n" +
    "⚠️ *Advertencia:* ¡Liberar {count} Pokémon es irreversible!{shinyWarning}",

  // Feature callbacks & commands (pokemon.feature.ts)
  "pokemon.notYourStorageBox": "🚫 ¡Esta no es tu Caja Pokémon! Usa /caja para ver la tuya.",
  "pokemon.notYourStorage": "🚫 ¡Esta no es tu Caja Pokémon!",
  "pokemon.notYourStorageBoth":
    "🚫 ¡Esta no es tu Caja Pokémon! Usa /pokemons o /caja para ver la tuya.",
  "pokemon.notYourPartyBoth":
    "🚫 ¡Este no es tu equipo Pokémon! Usa /pokemons o /caja para ver el tuyo.",
  "pokemon.notYourPartyPokemons":
    "🚫 ¡Este no es tu equipo Pokémon! Usa /pokemons para ver el tuyo.",
  "pokemon.notYourParty": "🚫 ¡Este no es tu equipo Pokémon!",
  "pokemon.notYourBox": "🚫 ¡Esta no es tu Caja Pokémon!",
  "pokemon.noMatchFilterAlert": "📦 Ningún Pokémon coincide con el filtro activo.",
  "pokemon.noShinyMatchAlert": "✨ ¡Ningún Pokémon Shiny en tu Caja coincide con el filtro actual!",
  "pokemon.selectTypeCaption": "🏷️ *Selecciona un Tipo para filtrar tu Caja PC:*",
  "pokemon.noTypeMatchAlert": "🏷️ ¡Ningún Pokémon coincide con ese tipo y filtro!",
  "pokemon.boxEmptyAlert": "📦 ¡Tu Caja PC está vacía!",
  "pokemon.boxEmptyShortAlert": "📦 ¡La Caja PC está vacía!",
  "pokemon.boxEmptyCurrentlyAlert": "📦 ¡La Caja PC está vacía en este momento!",
  "pokemon.partyEmptyAlert": "🎒 ¡El equipo está vacío!",
  "pokemon.filtersClearedAlert": "🔄 ¡Filtros limpiados!",
  "pokemon.batchNoneEligibleAlert":
    "🛡️ No hay Pokémon elegibles para liberar (tu compañero y último Pokémon están protegidos).",
  "pokemon.batchNoneLeftAlert": "🛡️ No quedan Pokémon elegibles para liberar.",
  "pokemon.alreadyReleasedAlert": "¡El Pokémon ya fue liberado o no se encontró!",
  "pokemon.batchCompleteText":
    "👋 *¡Liberación en lote completada!*\n\n" +
    "Se liberaron *{count}* Pokémon de tu Caja PC.\n" +
    "🎁 *Beca del Profesor Oak:* {rewards}",
  "pokemon.batchCompleteAlert": "¡Se liberaron {count} Pokémon!",
  "pokemon.userNotRegisteredAlert": "¡Usuario no registrado!",
  "pokemon.notInCollectionAlert": "¡Pokémon no encontrado en tu colección!",
  "pokemon.buddyNowAlert": "⭐ ¡{name} es ahora tu Pokémon compañero activo!",
  "pokemon.notInPartyAlert": "¡Pokémon no encontrado en tu equipo de combate!",
  "pokemon.cannotDepositLastAlert":
    "🚫 ¡No puedes guardar tu último Pokémon del equipo! Conserva al menos 1 en tu equipo.",
  "pokemon.depositedAlert": "⬇️ ¡Pokémon enviado a tu Caja PC! 📦",
  "pokemon.boxedNotFoundAlert": "¡Pokémon en Caja no encontrado!",
  "pokemon.notInBoxAlert": "¡Pokémon no encontrado en tu Caja PC!",
  "pokemon.partyFullSwapAlert":
    "🚫 ¡Tu equipo de combate está lleno (6/6)! Usa Intercambiar en su lugar.",
  "pokemon.withdrawnAlert": "⬆️ ¡Pokémon movido a tu equipo de combate activo! ✨",
  "pokemon.swapSlotsChangedAlert":
    "¡Los Pokémon seleccionados ya no están en los espacios esperados!",
  "pokemon.swappedAlert": "🔄 ¡Pokémon intercambiados con éxito! ✨",
  "pokemon.releaseCancelledAlert": "Liberación cancelada.",
  "pokemon.releaseCancelledMsg": "👋 Liberación cancelada.",
  "pokemon.cannotReleaseOnlyAlert":
    "🚫 ¡No puedes liberar tu único Pokémon! Debes conservar al menos 1 compañero.",
  "pokemon.cannotReleaseOnlyShortAlert": "🚫 ¡No puedes liberar tu único Pokémon!",
  "pokemon.releasedAlert": "👋 ¡Adiós, {name}! El Profesor Oak te recompensó con {rewardText} 🎒",
  "pokemon.releasedEditMsg":
    "👋 ¡Liberaste a *{name}*! El Profesor Oak te recompensó con {rewardText}.",
  "pokemon.catchExpiredAlert":
    "💨 ¡Este Pokémon salvaje ya huyó! Usa /generar_pokemon para encontrar otro.",
  "pokemon.tradeExpiredAlert":
    "⌛ Este botón de intercambio expiró o no es para ti. Usa /intercambiar para iniciar uno nuevo.",
  "pokemon.notRegisteredJourney":
    "¡No estás registrado! Usa /comenzar o /registrarse para empezar tu aventura.",
  "pokemon.noPokemonsYetGenerate":
    "¡Aún no tienes Pokémon! Captura en grupos o usa /generar_pokemon.",
  "pokemon.boxEmptyMsg":
    "📦 *¡Tu Caja PC está vacía!*\n\nCuando tu equipo de combate está lleno (6/6), los nuevos Pokémon capturados se envían aquí automáticamente. También puedes enviar miembros desde /pokemons.",
  "pokemon.boxNoFilterMatchMsg":
    "🔍 *Ningún Pokémon en tu Caja PC coincide con ese filtro.*\n\nFiltro activo: {filterLabel}",
  "pokemon.cannotReleaseOnlyMsg":
    "🚫 *¡No puedes liberar tu único Pokémon!*\nDebes conservar siempre al menos 1 compañero en tu aventura.",
  "pokemon.batchBoxEmptyMsg":
    "📦 *¡Tu Caja PC está vacía!* La liberación en lote solo aplica a Pokémon en la Caja.",
  "pokemon.batchNoMatchMsg":
    "🛡️ *Ningún Pokémon elegible en tu Caja coincide con ese filtro.*\n_(Tu compañero activo y tu último Pokémon siempre están protegidos.)_",

  // Spawns (/spawns)
  "pokemon.spawnsGroupOnly":
    "🌿 Las apariciones periódicas solo aplican a chats grupales. Usa /apariciones dentro de un grupo.",
  "pokemon.spawnsNotConfigured":
    "Las apariciones periódicas en grupos no están configuradas en este servidor.",
  "pokemon.spawnsDisabled": "🔴 Desactivadas",
  "pokemon.spawnsPaused": "⏸️ En pausa (grupo inactivo — envía un mensaje o usa /apariciones on)",
  "pokemon.spawnsActive": "🟢 Activas",
  "pokemon.spawnsStatus":
    "🌿 *Apariciones Periódicas del Grupo*\n\n" +
    "• Estado: {statusLabel}\n" +
    "• Intervalo: cada ~{hours}h\n" +
    "• Racha sin atención: {missed}/{maxMissed}\n\n" +
    "Los administradores pueden cambiarlo con `/apariciones on` o `/apariciones off`.",
  "pokemon.spawnsUsage": "Uso: `/apariciones`, `/apariciones on` o `/apariciones off`.",
  "pokemon.spawnsAdminOnly":
    "🚫 Solo los administradores del grupo pueden cambiar las apariciones periódicas.",
  "pokemon.spawnsEnabledMsg":
    "🟢 ¡Las apariciones periódicas de Pokémon salvajes están ahora *activadas* en este grupo!",
  "pokemon.spawnsDisabledMsg":
    "🔴 Las apariciones periódicas de Pokémon salvajes están ahora *desactivadas* en este grupo. Las apariciones por mensajes siguen activas.",

  // Conversations (pokemon.conversations.ts)
  "pokemon.generateRestricted":
    "Este comando solo está disponible para desarrolladores. Por favor evita usarlo.",
  "pokemon.yourPokemonsAre": "Tus Pokémon son:",
  "pokemon.summaryAsk":
    "¿De qué Pokémon quieres ver el resumen? Envía su nombre o apodo.\nTus Pokémon: {roster}",
  "pokemon.summaryCancelled": "Resumen de Pokémon cancelado.",
  "pokemon.summaryNotOwned": 'No tienes ningún Pokémon llamado "{target}".',
  "pokemon.spawnRateLimited": "¡Más despacio! Estás generando demasiados Pokémon.",
  "pokemon.wildAppearedSolo":
    "¡Apareció un *{name}* salvaje! Elige una Pokéball para lanzar (⏳ {timeoutSec}s):",
  "pokemon.fledSafelyAlert": "¡Huiste a salvo!",
  "pokemon.ranAwayMsg": "🏃 ¡Huiste a salvo del {name} salvaje!",
  "pokemon.noBallsLeftAlert": "¡No te quedan {ballName}s!",
  "pokemon.catchRateLimitedAlert":
    "¡Más despacio! Estás lanzando Pokéballs muy rápido. Inténtalo en un momento.",
  "pokemon.shinyAdjective": "un shiny ",
  "pokemon.caughtStackedMsg":
    "🎉 ¡Atrapado! @{username} capturó a {shinyPrefix}{name} con una {ballName} (Capturas: {timesCaught})",
  "pokemon.caughtPartyMsg":
    "🎉 ¡Atrapado! @{username} capturó a {shinyPrefix}{name} con una {ballName}. ¡Añadido a tu equipo de combate ({partySize}/{maxParty})! ✨",
  "pokemon.caughtBoxMsg":
    "🎉 ¡Atrapado! @{username} capturó a {shinyPrefix}{name} con una {ballName}.\n\n📦 Tu equipo está lleno ({maxParty}/{maxParty}), así que {name} fue enviado a tu Caja PC. Usa /caja para gestionarla.",
  "pokemon.fledSoloMsg":
    "💥 ¡Oh no! El {name} salvaje escapó de la {ballName} y huyó a la naturaleza. 💨",
  "pokemon.brokeFreeSoloMsg":
    "💥 ¡El *{name}* salvaje se liberó! Te observa con cautela.\nElige otra Pokéball para lanzar (⏳ {timeoutSec}s):",
  "pokemon.evolveAsk":
    "¿Qué Pokémon quieres evolucionar? Envía un mensaje con su nombre. Tus Pokémon: {names}",
  "pokemon.evolveFailed":
    "Evolución fallida. No tienes ese Pokémon o aún no lo has capturado suficientes veces para evolucionarlo.",
  "pokemon.evolveMaxed": "Tu Pokémon ya no puede evolucionar más.",
  "pokemon.evolveSuccess": "¡Tu {from} evolucionó a {to}!",
  "pokemon.shinyAsk":
    "¿Qué Pokémon quieres hacer shiny? Envía un mensaje con su nombre. Tus Pokémon: {names}",
  "pokemon.dontHavePokemon": "No tienes ese Pokémon.",
  "pokemon.alreadyShiny": "{name} ya es shiny.",
  "pokemon.shinyNeedMore": "Necesitas al menos {cap} capturas para hacer shiny a {name}.",
  "pokemon.shinySuccess": "✨ ¡{name} ahora es shiny!",
  "pokemon.noPokemonsYet": "¡Todavía no tienes ningún Pokémon!",
  "pokemon.tradeAsk":
    "@{username}, ¿qué Pokémon quieres intercambiar? Envía su nombre o apodo (usa /pokemons o /caja para ver tu colección).",
  "pokemon.tradeConfirmPrompt":
    "@{username}, ¿quieres intercambiar tu {myLabel} por el {partnerLabel} de @{partner}?",
  "pokemon.tradeCancelled": "¡Intercambio cancelado!",
  "pokemon.tradeGroupOnly":
    "🔄 ¡Los intercambios requieren un chat grupal! Invita a un amigo y usa /intercambiar en un grupo.",
  "pokemon.tradeOffer":
    "@{username} quiere intercambiar {label}. Pulsa el botón de abajo para aceptar el intercambio.",
  "pokemon.tradeSelfError": "¡No puedes intercambiar contigo mismo!",
  "pokemon.tradePreview":
    "🔄 *Vista previa del intercambio*\n" +
    "@{reqUser} ofrece *{reqLabel}*\n" +
    "@{resUser} ofrece *{resLabel}*",
  "pokemon.tradeSuccess": "¡Intercambio realizado con éxito!",
  "pokemon.nicknameAsk": "¿A qué Pokémon quieres ponerle un apodo? ({names}):",
  "pokemon.nicknameEnter": "Escribe el apodo que quieres darle a {name} (máximo 20 caracteres):",
  "pokemon.nicknameInvalid": "¡Apodo inválido! Debe tener entre 1 y 20 caracteres.",
  "pokemon.nicknameConfirm": '¿Seguro que quieres ponerle a {name} el apodo "{nick}"? (sí/no):',
  "pokemon.nicknameNotChanged": "¡El apodo no se cambió!",
  "pokemon.nicknameSuccess": "¡Listo! {name} ahora se llama {nick}.",

  // Group encounter per-user callback alerts (groupEncounter.service.ts)
  "pokemon.groupAlreadyCaughtAlert": "¡Este Pokémon ya fue capturado o huyó!",
  "pokemon.groupBusyAlert": "¡Alguien ya está lanzando una Pokéball — inténtalo en un momento!",
  "pokemon.groupRegisterFirstAlert":
    "¡Debes registrarte primero con /registrarse para capturar Pokémon!",
  "pokemon.groupTooLateAlert": "¡Demasiado tarde! ¡Alguien más lo capturó o lo ahuyentó!",
  "pokemon.groupNoBallsAlert": "¡No te quedan {ballName}s! Revisa /mochila o /diario.",
  "pokemon.groupDestParty": " (Añadido al equipo: {partySize}/{maxParty})",
  "pokemon.groupDestBox": " (Enviado a la Caja PC 📦)",
  "pokemon.groupCaughtAlert": "🎉 ¡Atrapado! ¡Capturaste a {name}!{destination}",
  "pokemon.groupFledAlert": "💥 ¡Escapó y huyó a la naturaleza! 💨",
  "pokemon.groupMissedAlert": "💥 ¡Oh no! ¡{name} escapó de la {ballName}! ¡Lanza de nuevo!",
};
