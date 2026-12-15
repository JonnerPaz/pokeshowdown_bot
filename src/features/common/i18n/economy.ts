export const EN_ECONOMY_MESSAGES = {
  // Inventory (/bag, /daily, /shop)
  "inventory.dailyReady": "Ready to claim! (/daily)",
  "inventory.dailyClaimedCooldown": "Claimed (Next in {remaining})",
  "inventory.bagMessage":
    "🎒 *Trainer's Bag* — @{username}\n\n" +
    "*Pokéballs:*\n" +
    "🔴 Pokéball: {pokeballs}\n" +
    "🔵 Great Ball: {greatballs}\n" +
    "🟡 Ultra Ball: {ultraballs}\n" +
    "🟣 Master Ball: {masterballs}\n\n" +
    "*Items:*\n" +
    "🍬 Rare Candy: {rareCandies}\n" +
    "🌿 Incense: {incenses}\n\n" +
    "*Daily Reward:*\n" +
    "🎁 Status: {dailyStatus}\n" +
    "🔥 Streak: {streak} day(s)",
  "inventory.dailyInFlight": "⏳ Your daily reward claim is already being processed.",
  "inventory.dailyCooldownAlert": "⏳ Next daily claim in {remaining}.",
  "inventory.dailyAlreadyClaimedAlert": "⏳ You've already claimed your daily bonus today!",
  "inventory.dailyAlreadyClaimedMsg":
    "⏳ You've already claimed your daily bonus today! Next claim available in {remaining}.",
  "inventory.dailyClaimedAlert": "🎁 Daily reward claimed!",
  "inventory.dailyUltraBonus": "+{count} 🟡 Ultra Ball(s) (Streak Bonus!)",
  "inventory.dailyMasterBonus": "+{count} 🟣 Master Ball! (Milestone Reward!)",
  "inventory.dailyClaimedMessage":
    "🎁 *Daily Reward Claimed!*\n" +
    "🔥 *Current Streak: {streak} day(s)*\n\n" +
    "*Received:*\n" +
    "+{pokeballs} 🔴 Pokéballs\n" +
    "+{greatballs} 🔵 Great Balls{bonusText}\n\n" +
    "Come back tomorrow to keep your streak going!",
  "inventory.shopUnknownItemArg":
    "Unknown shop item. Available items: great, ultra, master, candy, incense. Use /shop to view prices.",
  "inventory.shopQtyNotNumber": "Quantity must be a positive whole number (1–{max}).",
  "inventory.shopQtyOutOfRange": "Quantity must be between 1 and {max}.",
  "inventory.shopCanBuy": "_(can buy {count})_",
  "inventory.shopNeedBalls": "_(need {amount} {emoji})_",
  "inventory.shopMessage":
    "🏪 *Poké Mart* — @{username}\n" +
    "━━━━━━━━━━━━━━━━━━\n" +
    "🎒 *Your Balance*\n" +
    "🔴 Pokéball: *{pokeballs}*  |  🔵 Great: *{greatballs}*\n" +
    "🟡 Ultra: *{ultraballs}*  |  🟣 Master: *{masterballs}*\n" +
    "🍬 Rare Candy: *{rareCandies}*  |  🌿 Incense: *{incenses}*\n\n" +
    "💱 *Exchange & Items*\n" +
    "{catalogLines}\n" +
    "━━━━━━━━━━━━━━━━━━" +
    "{statusBlock}\n" +
    "💡 Quick buy: `/shop <great|ultra|master|candy|incense> [qty]`",
  "inventory.shopReceipt":
    "✅ *Purchase Complete!* — @{username}\n" +
    "Exchanged *{costAmount} {costEmoji} → {rewardAmount} {rewardEmoji} {itemLabel}*\n\n" +
    "🎒 *Balance:* 🔴 *{pokeballs}*  |  🔵 *{greatballs}*  |  🟡 *{ultraballs}*  |  🟣 *{masterballs}*  |  🍬 *{rareCandies}*  |  🌿 *{incenses}*",
  "inventory.shopCloseBtn": "❌ Cancel / Close",
  "inventory.bagBtnUseCandy": "🍬 Use Rare Candy ({count})",
  "inventory.bagBtnUseIncense": "🌿 Use Incense ({count})",
  "inventory.useUsage":
    "🎒 *Use Items*\n• `/use candy <pokemon>` — Give +1 catch & level boost to a Pokémon\n• `/use incense` — Attract a wild Pokémon in this group",
  "inventory.useNotYoursAlert": "This item menu belongs to another trainer!",
  "inventory.useNoCandy": "❌ You don't have any 🍬 Rare Candies! Buy some in /shop.",
  "inventory.useNoIncense": "❌ You don't have any 🌿 Incenses! Buy some in /shop.",
  "inventory.useIncenseGroupOnly": "🌿 Incenses can only be used inside a Telegram group chat!",
  "inventory.useIncenseActiveEncounter":
    "⚠️ There is already a wild Pokémon active in this group! Catch or wait for it first.",
  "inventory.useIncenseCooldown":
    "⏳ Incense is on cooldown in this group! Try again in *{remaining}*.",
  "inventory.useIncenseSuccess": "🌿 You lit an Incense! A wild Pokémon is approaching...",
  "inventory.useCandyNoPokemon": "You don't own any Pokémon yet!",
  "inventory.useCandyPickPrompt":
    "🍬 *Use Rare Candy* ({count} left)\nSelect a Pokémon to grant +1 catch (`timesCaught`) and boost its level:",
  "inventory.useCandyNotFound":
    '❌ You don\'t own any Pokémon named "{query}". Check /pokemons or /box.',
  "inventory.useCandySuccess":
    "🍬 *{name}* ate a Rare Candy!\n📈 Level: *Lv. {level}* · Catches: *{timesCaught}x*{evolveNote}",
  "inventory.useCandyEvolveNote": "\n🧬 Ready to evolve with /evolve or turn shiny with /shiny!",
  "inventory.useCandyCancelBtn": "❌ Cancel",
  "inventory.useCandyCancelled": "🍬 Rare Candy use cancelled.",
  "inventory.shopNotEnoughCmd":
    "❌ Not enough {emoji} {name}s! You need {costAmount}, but you have {current}.",
  "inventory.shopNotYoursAlert":
    "This shop menu belongs to another trainer! Use /shop to open your own.",
  "inventory.shopUnknownItemAlert": "Unknown shop item.",
  "inventory.shopInvalidQtyAlert": "Invalid quantity.",
  "inventory.shopNotEnoughAlert": "Not enough {name}s! You need {costAmount} {emoji}.",
  "inventory.shopPurchasedAlert": "Purchased {rewardAmount} {itemName}!",
  "inventory.shopExchangedStatus":
    "✅ Exchanged *{costAmount} {costEmoji} → {rewardAmount} {rewardEmoji} {itemLabel}*!",
  "inventory.shopClosedAlert": "Shop closed.",
  "inventory.shopClosedMsg": "🏪 *Poké Mart closed.*",

  // Profile (/profile, /leaderboard, /buddy)
  "profile.rankChampion": "👑 Champion",
  "profile.rankMaster": "⭐ Pokémon Master",
  "profile.rankAce": "🥇 Ace Trainer",
  "profile.rankGym": "🥈 Gym Challenger",
  "profile.rankRookie": "🥉 Rookie Trainer",
  "profile.noBuddySection": "_No buddy Pokémon assigned._ (Set one with /buddy <name>)",
  "profile.buddySection":
    "⭐ *Buddy:* {buddyName}{shinyMarker}\nLevel {level} • Caught {timesCaught}x",
  "profile.card":
    "🪪 *Trainer Card* — @{username}\n" +
    "{title}\n\n" +
    "⚔️ *Battle Record:*\n" +
    "• Total Battles: {totalBattles}\n" +
    "• Record: {wins}W - {losses}L\n" +
    "• Win Rate: {winRate}%\n\n" +
    "🎒 *Collection:*\n" +
    "• Owned: {owned} ({unique} unique)\n" +
    "• Shinies: {shinies} ✨\n\n" +
    "{buddySection}",
  "profile.leaderboardGroupOnly":
    "🏆 The battle leaderboard is *per group*! Run `/leaderboard` inside a Telegram group chat to see that group's Top 10.",
  "profile.leaderboardEmpty":
    "🏆 *Battle Leaderboard — {groupTitle}* 🏆\n\n" +
    "No battles recorded in this group yet! Challenge a friend with /battle to claim the #1 spot!",
  "profile.leaderboardLine":
    "{rankLabel} *@{username}* — {wins}W / {losses}L ({winRate}% WR){buddyStr}",
  "profile.leaderboardFooter": "\n\n📍 *Your Position:* #{rank} (@{username})",
  "profile.leaderboard":
    "🏆 *Battle Leaderboard — {groupTitle}* 🏆\n" +
    "Top trainers in this group ranked by battle victories:\n\n" +
    "{lines}{footer}",
  "profile.buddyPromptEmpty":
    "Please provide the name or nickname of the Pokémon you want as buddy!",
  "profile.buddyNotFound": 'You don\'t own any Pokémon named "{query}". Check your /pokemons bag!',
  "profile.buddyCurrent":
    "⭐ *Your current buddy:* {buddyInfo}\n\nTo set or change your buddy, use:\n`/buddy <pokemon_name>`",
  "profile.buddySetSuccess":
    "⭐ Great choice! You set *{displayName}*{shinyStr} as your buddy Pokémon!",

  // Pokedex (/pokedex)
  "pokedex.askPrompt": "Which Pokemon do you want to look up? Send its name or Pokédex number:",
  "pokedex.cancelled": "Pokédex search cancelled.",
  "pokedex.notFound":
    '❌ Could not find Pokédex data for "{target}". Check the spelling and try again!',
  "pokedex.ownedStatus": "✅ In your bag (Caught: {timesCaught}x{shinyTag})",
  "pokedex.shinyTag": " ✨Shiny",
  "pokedex.notOwnedStatus": "⚪ Not yet in your collection",
  "pokedex.entryTitle": "📖 *Pokédex Entry #{id}*",
  "pokedex.typeLabel": "*Type:* {types}",
  "pokedex.heightWeightLabel": "*Height:* {height}m | *Weight:* {weight}kg",
  "pokedex.abilityLabel": "*Ability:* {ability}",
  "pokedex.statusLabel": "*Status:* {status}",
  "pokedex.baseStatsHeader": "📊 *Base Stats:*",
  "pokedex.statHp": "HP",
  "pokedex.statAttack": "Attack",
  "pokedex.statDefense": "Defense",
  "pokedex.statSpAtk": "Sp.Atk",
  "pokedex.statSpDef": "Sp.Def",
  "pokedex.statSpeed": "Speed",
  "pokedex.totalLabel": "*Total:* {total}",

  // Inline (@bot queries)
  "inline.noFlavorText": "No Pokédex description available.",
  "inline.pokedexCard":
    "📖 *Pokédex Entry #{id}: {titleName}*\n" +
    "────────────────────────\n" +
    "🏷️ *Type:* {types}\n" +
    "🛡️ *Ability:* {ability}\n" +
    "📏 *Height:* {height} m | ⚖️ *Weight:* {weight} kg\n" +
    "────────────────────────\n" +
    "📊 *Base Stats:*\n" +
    "• HP: `{hp}` | Atk: `{atk}` | Def: `{def}`\n" +
    "• Sp.Atk: `{spa}` | Sp.Def: `{spd}` | Spe: `{spe}`\n" +
    "────────────────────────\n" +
    "💬 *Lore:*\n" +
    "_{flavorText}_\n\n" +
    "🎮 _Play with Pokémon on @PokeShowdownBot!_",
  "inline.winRateNone": "N/A (0 battles)",
  "inline.buddyCard":
    "⭐ *Trainer {username}'s Companion Buddy* ⭐\n" +
    "────────────────────────\n" +
    "🐾 *{displayName}*{shinyBadge} (Lv. {level})\n" +
    "🏷️ *Type:* {types}\n" +
    "🛡️ *Ability:* {ability}\n" +
    "🎯 *Times Caught:* {timesCaught}x\n" +
    "────────────────────────\n" +
    "⚔️ *Trainer Battle Record:*\n" +
    "🏆 Wins: `{wins}` | ❌ Losses: `{losses}` | 📈 Win Rate: `{winRate}`\n\n" +
    "🎮 _Battle and collect with @PokeShowdownBot!_",
  "inline.teamEmpty": "🎒 *Trainer {username}'s Party*\n\n_No Pokémon caught yet!_",
  "inline.teamNoActive": "🎒 *Trainer {username}'s Party*\n\n_No active Pokémon in battle party!_",
  "inline.teamCard":
    "🎒 *Trainer {username}'s Active Party* ({owned} owned)\n" +
    "────────────────────────\n" +
    "{lines}\n" +
    "────────────────────────\n" +
    "🎮 _Play on Telegram: @PokeShowdownBot_",
  "inline.unregisteredTitle": "⚠️ You are not registered yet!",
  "inline.unregisteredDesc": "Start your adventure with @PokeShowdownBot first.",
  "inline.unregisteredText":
    "Please open @PokeShowdownBot and use /register to choose your starter Pokémon!",
  "inline.noBuddyTitle": "⭐ No Companion Buddy Selected",
  "inline.noBuddyDesc": "Use /buddy inside the bot to set your active companion.",
  "inline.noBuddyText":
    "You don't have an active companion buddy yet! Use /buddy in chat to pick your favorite Pokémon.",
  "inline.buddyResultDesc": "{username}'s active companion buddy",
  "inline.teamResultTitle": "🎒 {username}'s Pokémon Party",
  "inline.teamResultDesc": "View full roster ({owned} Pokémon owned)",
  "inline.pokedexResultDesc": "{types} | Ability: {ability}",
  "inline.notFoundTitle": '🔍 No Pokémon found for "{query}"',
  "inline.notFoundDesc": "Try searching by exact name (e.g. 'pikachu') or national ID (e.g. '25').",
  "inline.notFoundText":
    'Could not find a Pokémon matching "*{escapedQuery}*".\nTry searching for names like `pikachu`, `charizard`, or ID numbers like `25`.',
  "inline.quickBuddyTitle": "⭐ Share Companion: {name}",
  "inline.quickBuddyDesc": "Lv. {level} • Tap to share into chat",
  "inline.quickTeamTitle": "🎒 Share Party ({owned} Pokémon)",
  "inline.quickTeamDesc": "Tap to share your Pokémon roster in this chat",
  "inline.guideTitle": "🔍 Search Any Pokémon in Pokédex",
  "inline.guideDesc": "Type '@PokeShowdownBot <name>' (e.g. @PokeShowdownBot pikachu)",
  "inline.guideText":
    "💡 *How to use Pokédex Inline Search:*\n\nType `@PokeShowdownBot <name>` in any chat to preview and share stats!\n\nExamples:\n• `@PokeShowdownBot pikachu`\n• `@PokeShowdownBot charizard`\n• `@PokeShowdownBot buddy`",
} as const;

export type EconomyMessageKey = keyof typeof EN_ECONOMY_MESSAGES;

export const ES_ECONOMY_MESSAGES: Record<EconomyMessageKey, string> = {
  // Inventory (/bag, /daily, /shop)
  "inventory.dailyReady": "¡Lista para reclamar! (/diario)",
  "inventory.dailyClaimedCooldown": "Reclamada (Siguiente en {remaining})",
  "inventory.bagMessage":
    "🎒 *Mochila de Entrenador* — @{username}\n\n" +
    "*Pokéballs:*\n" +
    "🔴 Pokéball: {pokeballs}\n" +
    "🔵 Great Ball: {greatballs}\n" +
    "🟡 Ultra Ball: {ultraballs}\n" +
    "🟣 Master Ball: {masterballs}\n\n" +
    "*Objetos:*\n" +
    "🍬 Caramelo Raro: {rareCandies}\n" +
    "🌿 Incienso: {incenses}\n\n" +
    "*Recompensa diaria:*\n" +
    "🎁 Estado: {dailyStatus}\n" +
    "🔥 Racha: {streak} día(s)",
  "inventory.dailyInFlight": "⏳ Tu recompensa diaria ya se está procesando.",
  "inventory.dailyCooldownAlert": "⏳ Próxima recompensa diaria en {remaining}.",
  "inventory.dailyAlreadyClaimedAlert": "⏳ ¡Ya reclamaste tu bono diario hoy!",
  "inventory.dailyAlreadyClaimedMsg":
    "⏳ ¡Ya reclamaste tu bono diario hoy! Próximo reclamo disponible en {remaining}.",
  "inventory.dailyClaimedAlert": "🎁 ¡Recompensa diaria reclamada!",
  "inventory.dailyUltraBonus": "+{count} 🟡 Ultra Ball(s) (¡Bono de racha!)",
  "inventory.dailyMasterBonus": "+{count} 🟣 Master Ball! (¡Recompensa de hito!)",
  "inventory.dailyClaimedMessage":
    "🎁 *¡Recompensa diaria reclamada!*\n" +
    "🔥 *Racha actual: {streak} día(s)*\n\n" +
    "*Recibido:*\n" +
    "+{pokeballs} 🔴 Pokéballs\n" +
    "+{greatballs} 🔵 Great Balls{bonusText}\n\n" +
    "¡Vuelve mañana para mantener tu racha!",
  "inventory.shopUnknownItemArg":
    "Artículo desconocido. Disponibles: great, ultra, master, candy, incense. Usa /tienda para ver precios.",
  "inventory.shopQtyNotNumber": "La cantidad debe ser un número entero positivo (1–{max}).",
  "inventory.shopQtyOutOfRange": "La cantidad debe estar entre 1 y {max}.",
  "inventory.shopCanBuy": "_(puedes comprar {count})_",
  "inventory.shopNeedBalls": "_(necesitas {amount} {emoji})_",
  "inventory.shopMessage":
    "🏪 *Tienda Poké* — @{username}\n" +
    "━━━━━━━━━━━━━━━━━━\n" +
    "🎒 *Tu saldo*\n" +
    "🔴 Pokéball: *{pokeballs}*  |  🔵 Great: *{greatballs}*\n" +
    "🟡 Ultra: *{ultraballs}*  |  🟣 Master: *{masterballs}*\n" +
    "🍬 Caramelo Raro: *{rareCandies}*  |  🌿 Incienso: *{incenses}*\n\n" +
    "💱 *Canje de Pokéballs y Objetos*\n" +
    "{catalogLines}\n" +
    "━━━━━━━━━━━━━━━━━━" +
    "{statusBlock}\n" +
    "💡 Compra rápida: `/tienda <great|ultra|master|candy|incense> [cant]`",
  "inventory.shopReceipt":
    "✅ *¡Compra completada!* — @{username}\n" +
    "Canjeaste *{costAmount} {costEmoji} → {rewardAmount} {rewardEmoji} {itemLabel}*\n\n" +
    "🎒 *Saldo:* 🔴 *{pokeballs}*  |  🔵 *{greatballs}*  |  🟡 *{ultraballs}*  |  🟣 *{masterballs}*  |  🍬 *{rareCandies}*  |  🌿 *{incenses}*",
  "inventory.shopCloseBtn": "❌ Cancelar / Cerrar",
  "inventory.bagBtnUseCandy": "🍬 Usar Caramelo Raro ({count})",
  "inventory.bagBtnUseIncense": "🌿 Usar Incienso ({count})",
  "inventory.useUsage":
    "🎒 *Usar Objetos*\n• `/usar caramelo <pokemon>` — Da +1 captura y sube nivel a un Pokémon\n• `/usar incienso` — Atrae un Pokémon salvaje en este grupo",
  "inventory.useNotYoursAlert": "¡Este menú de objetos pertenece a otro entrenador!",
  "inventory.useNoCandy": "❌ ¡No tienes 🍬 Caramelos Raros! Cómpralos en /tienda.",
  "inventory.useNoIncense": "❌ ¡No tienes 🌿 Inciensos! Cómpralos en /tienda.",
  "inventory.useIncenseGroupOnly":
    "🌿 ¡El Incienso solo se puede usar dentro de un chat grupal de Telegram!",
  "inventory.useIncenseActiveEncounter":
    "⚠️ ¡Ya hay un Pokémon salvaje activo en este grupo! Atrápalo o espera primero.",
  "inventory.useIncenseCooldown":
    "⏳ ¡El Incienso está en enfriamiento en este grupo! Inténtalo de nuevo en *{remaining}*.",
  "inventory.useIncenseSuccess": "🌿 ¡Encendiste un Incienso! Un Pokémon salvaje se acerca...",
  "inventory.useCandyNoPokemon": "¡Todavía no tienes ningún Pokémon!",
  "inventory.useCandyPickPrompt":
    "🍬 *Usar Caramelo Raro* ({count} disponibles)\nElige un Pokémon para darle +1 captura (`timesCaught`) y subir su nivel:",
  "inventory.useCandyNotFound":
    '❌ No tienes ningún Pokémon llamado "{query}". Revisa /pokemons o /caja.',
  "inventory.useCandySuccess":
    "🍬 ¡*{name}* comió un Caramelo Raro!\n📈 Nivel: *Nv. {level}* · Capturas: *{timesCaught}x*{evolveNote}",
  "inventory.useCandyEvolveNote":
    "\n🧬 ¡Listo para evolucionar con /evolucionar o hacerlo shiny con /brillante!",
  "inventory.useCandyCancelBtn": "❌ Cancelar",
  "inventory.useCandyCancelled": "🍬 Uso de Caramelo Raro cancelado.",
  "inventory.shopNotEnoughCmd":
    "❌ ¡No tienes suficientes {emoji} {name}s! Necesitas {costAmount}, pero tienes {current}.",
  "inventory.shopNotYoursAlert":
    "¡Este menú de tienda pertenece a otro entrenador! Usa /tienda para abrir el tuyo.",
  "inventory.shopUnknownItemAlert": "Artículo de tienda desconocido.",
  "inventory.shopInvalidQtyAlert": "Cantidad inválida.",
  "inventory.shopNotEnoughAlert": "¡No tienes suficientes {name}s! Necesitas {costAmount} {emoji}.",
  "inventory.shopPurchasedAlert": "¡Compraste {rewardAmount} {itemName}!",
  "inventory.shopExchangedStatus":
    "✅ ¡Canjeaste *{costAmount} {costEmoji} → {rewardAmount} {rewardEmoji} {itemLabel}*!",
  "inventory.shopClosedAlert": "Tienda cerrada.",
  "inventory.shopClosedMsg": "🏪 *Tienda Poké cerrada.*",

  // Profile (/profile, /leaderboard, /buddy)
  "profile.rankChampion": "👑 Campeón",
  "profile.rankMaster": "⭐ Maestro Pokémon",
  "profile.rankAce": "🥇 Entrenador Guay",
  "profile.rankGym": "🥈 Retador de Gimnasio",
  "profile.rankRookie": "🥉 Entrenador Novato",
  "profile.noBuddySection":
    "_Sin Pokémon compañero asignado._ (Asigna uno con /companero <nombre>)",
  "profile.buddySection":
    "⭐ *Compañero:* {buddyName}{shinyMarker}\nNivel {level} • Capturado {timesCaught}x",
  "profile.card":
    "🪪 *Tarjeta de Entrenador* — @{username}\n" +
    "{title}\n\n" +
    "⚔️ *Historial de Combates:*\n" +
    "• Combates totales: {totalBattles}\n" +
    "• Récord: {wins}V - {losses}D\n" +
    "• Porcentaje de victoria: {winRate}%\n\n" +
    "🎒 *Colección:*\n" +
    "• Obtenidos: {owned} ({unique} únicos)\n" +
    "• Shinies: {shinies} ✨\n\n" +
    "{buddySection}",
  "profile.leaderboardGroupOnly":
    "🏆 ¡La tabla de clasificación es *por grupo*! Ejecuta `/ranking` dentro de un grupo de Telegram para ver el Top 10 de ese grupo.",
  "profile.leaderboardEmpty":
    "🏆 *Clasificación — {groupTitle}* 🏆\n\n" +
    "¡Aún no hay combates registrados en este grupo! Reta a un amigo con /batalla para tomar el puesto #1.",
  "profile.leaderboardLine":
    "{rankLabel} *@{username}* — {wins}V / {losses}D ({winRate}% WR){buddyStr}",
  "profile.leaderboardFooter": "\n\n📍 *Tu posición:* #{rank} (@{username})",
  "profile.leaderboard":
    "🏆 *Clasificación — {groupTitle}* 🏆\n" +
    "Mejores entrenadores del grupo ordenados por victorias:\n\n" +
    "{lines}{footer}",
  "profile.buddyPromptEmpty":
    "¡Por favor indica el nombre o apodo del Pokémon que quieres como compañero!",
  "profile.buddyNotFound":
    'No tienes ningún Pokémon llamado "{query}". ¡Revisa tu equipo en /pokemons!',
  "profile.buddyCurrent":
    "⭐ *Tu compañero actual:* {buddyInfo}\n\nPara asignar o cambiar tu compañero, usa:\n`/companero <nombre_pokemon>`",
  "profile.buddySetSuccess":
    "⭐ ¡Gran elección! Has elegido a *{displayName}*{shinyStr} como tu Pokémon compañero.",

  // Pokedex (/pokedex)
  "pokedex.askPrompt": "¿Qué Pokémon quieres consultar? Envía su nombre o número de Pokédex:",
  "pokedex.cancelled": "Búsqueda en la Pokédex cancelada.",
  "pokedex.notFound":
    '❌ No se encontraron datos de Pokédex para "{target}". ¡Revisa el nombre e inténtalo de nuevo!',
  "pokedex.ownedStatus": "✅ En tu colección (Capturado: {timesCaught}x{shinyTag})",
  "pokedex.shinyTag": " ✨Shiny",
  "pokedex.notOwnedStatus": "⚪ Aún no está en tu colección",
  "pokedex.entryTitle": "📖 *Entrada Pokédex #{id}*",
  "pokedex.typeLabel": "*Tipo:* {types}",
  "pokedex.heightWeightLabel": "*Altura:* {height}m | *Peso:* {weight}kg",
  "pokedex.abilityLabel": "*Habilidad:* {ability}",
  "pokedex.statusLabel": "*Estado:* {status}",
  "pokedex.baseStatsHeader": "📊 *Estadísticas base:*",
  "pokedex.statHp": "PS",
  "pokedex.statAttack": "Ataque",
  "pokedex.statDefense": "Defensa",
  "pokedex.statSpAtk": "At.Esp",
  "pokedex.statSpDef": "Def.Esp",
  "pokedex.statSpeed": "Veloc.",
  "pokedex.totalLabel": "*Total:* {total}",

  // Inline (@bot queries)
  "inline.noFlavorText": "No hay descripción de Pokédex disponible.",
  "inline.pokedexCard":
    "📖 *Entrada Pokédex #{id}: {titleName}*\n" +
    "────────────────────────\n" +
    "🏷️ *Tipo:* {types}\n" +
    "🛡️ *Habilidad:* {ability}\n" +
    "📏 *Altura:* {height} m | ⚖️ *Peso:* {weight} kg\n" +
    "────────────────────────\n" +
    "📊 *Estadísticas base:*\n" +
    "• PS: `{hp}` | Atq: `{atk}` | Def: `{def}`\n" +
    "• At.Esp: `{spa}` | Def.Esp: `{spd}` | Vel: `{spe}`\n" +
    "────────────────────────\n" +
    "💬 *Descripción:*\n" +
    "_{flavorText}_\n\n" +
    "🎮 _¡Juega con Pokémon en @PokeShowdownBot!_",
  "inline.winRateNone": "N/D (0 combates)",
  "inline.buddyCard":
    "⭐ *Compañero del Entrenador {username}* ⭐\n" +
    "────────────────────────\n" +
    "🐾 *{displayName}*{shinyBadge} (Nv. {level})\n" +
    "🏷️ *Tipo:* {types}\n" +
    "🛡️ *Habilidad:* {ability}\n" +
    "🎯 *Veces capturado:* {timesCaught}x\n" +
    "────────────────────────\n" +
    "⚔️ *Historial de Combates:*\n" +
    "🏆 Victorias: `{wins}` | ❌ Derrotas: `{losses}` | 📈 Win Rate: `{winRate}`\n\n" +
    "🎮 _¡Combate y colecciona en @PokeShowdownBot!_",
  "inline.teamEmpty": "🎒 *Equipo de {username}*\n\n_¡Aún no ha capturado Pokémon!_",
  "inline.teamNoActive":
    "🎒 *Equipo de {username}*\n\n_¡Sin Pokémon activos en el equipo de combate!_",
  "inline.teamCard":
    "🎒 *Equipo activo de {username}* ({owned} obtenidos)\n" +
    "────────────────────────\n" +
    "{lines}\n" +
    "────────────────────────\n" +
    "🎮 _Juega en Telegram: @PokeShowdownBot_",
  "inline.unregisteredTitle": "⚠️ ¡Aún no estás registrado!",
  "inline.unregisteredDesc": "Comienza tu aventura con @PokeShowdownBot primero.",
  "inline.unregisteredText":
    "¡Abre @PokeShowdownBot y usa /registrarse para elegir tu Pokémon inicial!",
  "inline.noBuddyTitle": "⭐ Sin Pokémon compañero seleccionado",
  "inline.noBuddyDesc": "Usa /companero dentro del bot para elegir tu compañero activo.",
  "inline.noBuddyText":
    "¡Todavía no tienes un Pokémon compañero activo! Usa /companero en el chat para elegir tu favorito.",
  "inline.buddyResultDesc": "Compañero activo de {username}",
  "inline.teamResultTitle": "🎒 Equipo Pokémon de {username}",
  "inline.teamResultDesc": "Ver equipo completo ({owned} Pokémon obtenidos)",
  "inline.pokedexResultDesc": "{types} | Habilidad: {ability}",
  "inline.notFoundTitle": '🔍 No se encontró Pokémon para "{query}"',
  "inline.notFoundDesc":
    "Prueba buscando por nombre exacto (ej. 'pikachu') o ID nacional (ej. '25').",
  "inline.notFoundText":
    'No se encontró ningún Pokémon para "*{escapedQuery}*".\nPrueba buscando nombres como `pikachu`, `charizard`, o números de ID como `25`.',
  "inline.quickBuddyTitle": "⭐ Compartir compañero: {name}",
  "inline.quickBuddyDesc": "Nv. {level} • Toca para compartir en el chat",
  "inline.quickTeamTitle": "🎒 Compartir equipo ({owned} Pokémon)",
  "inline.quickTeamDesc": "Toca para compartir tu equipo Pokémon en este chat",
  "inline.guideTitle": "🔍 Buscar cualquier Pokémon en la Pokédex",
  "inline.guideDesc": "Escribe '@PokeShowdownBot <nombre>' (ej. @PokeShowdownBot pikachu)",
  "inline.guideText":
    "💡 *Cómo usar la Pokédex Inline:*\n\nEscribe `@PokeShowdownBot <nombre>` en cualquier chat para ver y compartir estadísticas.\n\nEjemplos:\n• `@PokeShowdownBot pikachu`\n• `@PokeShowdownBot charizard`\n• `@PokeShowdownBot companero`",
};
