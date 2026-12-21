import { InlineKeyboard } from "grammy";
import type { UserEntity } from "../../domain/entities/users.entity.js";

import type { PokemonEntity } from "../../domain/entities/pokemon.entity.js";
import { MAX_PKMN_PARTY } from "../../domain/data/constants.js";
import { t, type BotLocale } from "../common/i18n.js";
import {
  type BatchReleasePlan,
  type BoxFilter,
  encodeBoxFilter,
  EVOLVE_PAGE_SIZE,
  hasActiveBoxFilter,
  RELEASE_PAGE_SIZE,
  SHINY_PAGE_SIZE,
} from "./pokemon.service.js";

export function createCatchKeyboard(user?: UserEntity, locale: BotLocale = "en"): InlineKeyboard {
  const pokeCount = user ? ` (${user.pokeballs})` : "";
  const greatCount = user ? ` (${user.greatballs})` : "";
  const ultraCount = user ? ` (${user.ultraballs})` : "";
  const masterCount = user ? ` (${user.masterballs})` : "";

  return new InlineKeyboard()
    .text(`🔴 Pokéball${pokeCount}`, "catch:pokeball")
    .text(`🔵 Great Ball${greatCount}`, "catch:greatball")
    .row()
    .text(`🟡 Ultra Ball${ultraCount}`, "catch:ultraball")
    .text(`🟣 Master Ball${masterCount}`, "catch:masterball")
    .row()
    .text(t(locale, "pokemon.btnRun"), "catch:run");
}

export function createGroupCatchKeyboard(encounterId: string): InlineKeyboard {
  return new InlineKeyboard()
    .text("🔴 Pokéball", `gcatch:${encounterId}:pokeball`)
    .text("🔵 Great Ball", `gcatch:${encounterId}:greatball`)
    .row()
    .text("🟡 Ultra Ball", `gcatch:${encounterId}:ultraball`)
    .text("🟣 Master Ball", `gcatch:${encounterId}:masterball`);
}

export function createTradeInviteKeyboard(
  tradeId: string,
  locale: BotLocale = "en",
): InlineKeyboard {
  return new InlineKeyboard().text(t(locale, "pokemon.btnAccept"), `trade-accept:${tradeId}`);
}

export function createTradeConfirmKeyboard(
  tradeId: string,
  trainerId: number,
  locale: BotLocale = "en",
): InlineKeyboard {
  return new InlineKeyboard()
    .text(t(locale, "pokemon.btnAccept"), `trade-confirm:${tradeId}:${trainerId}`)
    .text(t(locale, "pokemon.btnReject"), `trade-reject:${tradeId}:${trainerId}`);
}

export function createPokemonCarouselKeyboard(
  user: UserEntity,
  currentIndex: number,
  viewMode: "party" | "box" = "party",
  filter?: BoxFilter,
  filteredList?: PokemonEntity[],
  locale: BotLocale = "en",
): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  const activeFilter = filter ?? {};
  const isFiltered = viewMode === "box" && hasActiveBoxFilter(activeFilter);
  const filterToken = encodeBoxFilter(activeFilter);
  const list =
    viewMode === "party"
      ? user.party.length > 0
        ? user.party
        : user.pokemons
      : (filteredList ?? user.box);
  const total = list.length;
  const currentPokemon = list[currentIndex];
  const userId = String(user.telegramId);

  // Row 1: Navigation
  if (total > 1) {
    const prevIndex = (currentIndex - 1 + total) % total;
    const nextIndex = (currentIndex + 1) % total;
    const prevCallback = isFiltered
      ? `pkmn:b:nav:${prevIndex}:${filterToken}:${userId}`
      : `pkmn:nav:${viewMode}:${prevIndex}:${userId}`;
    const nextCallback = isFiltered
      ? `pkmn:b:nav:${nextIndex}:${filterToken}:${userId}`
      : `pkmn:nav:${viewMode}:${nextIndex}:${userId}`;
    keyboard
      .text(t(locale, "pokemon.btnPrev"), prevCallback)
      .text(`${currentIndex + 1} / ${total}`, "pkmn:noop")
      .text(t(locale, "pokemon.btnNext"), nextCallback)
      .row();
  }

  // Row 2: Buddy Status & Storage Actions
  if (currentPokemon && currentPokemon.id !== null) {
    const isBuddy = user.buddyPokemonId === currentPokemon.id;
    if (isBuddy) {
      keyboard.text(t(locale, "pokemon.btnActiveBuddy"), "pkmn:noop");
    } else {
      keyboard.text(
        t(locale, "pokemon.btnSetBuddy"),
        `pkmn:buddy:${currentPokemon.id}:${currentIndex}:${viewMode}:${userId}`,
      );
    }

    if (viewMode === "party") {
      // Can deposit if party has > 1 member
      if (user.party.length > 1) {
        keyboard.text(
          t(locale, "pokemon.btnSendToBox"),
          `pkmn:deposit:${currentPokemon.id}:${userId}`,
        );
      }
    } else {
      // In box: withdraw or swap
      if (user.party.length < MAX_PKMN_PARTY) {
        keyboard.text(
          t(locale, "pokemon.btnMoveToParty"),
          `pkmn:withdraw:${currentPokemon.id}:${userId}`,
        );
      } else {
        keyboard.text(
          t(locale, "pokemon.btnSwapParty"),
          `pkmn:swap:pick:${currentPokemon.id}:${userId}`,
        );
      }
    }

    if (user.pokemons.length > 1) {
      keyboard.text(
        t(locale, "pokemon.btnRelease"),
        `pkmn:rel:ask:${currentPokemon.id}:${currentIndex}:${viewMode}:${userId}`,
      );
    }

    keyboard.row();
  }

  // Row 3: View Mode Switch & Roster
  if (viewMode === "party") {
    if (user.box.length > 0) {
      keyboard
        .text(
          t(locale, "pokemon.btnViewBox", { count: user.box.length }),
          `pkmn:switch:box:0:${userId}`,
        )
        .row();
    }
    keyboard.text(t(locale, "pokemon.btnViewRoster"), `pkmn:roster:${currentIndex}:${userId}`);
  } else {
    keyboard.text(
      t(locale, "pokemon.btnViewParty", { count: user.party.length, max: MAX_PKMN_PARTY }),
      `pkmn:switch:party:0:${userId}`,
    );

    keyboard.row();
    keyboard
      .text(
        activeFilter.shiny === true
          ? t(locale, "pokemon.btnShinyOn")
          : t(locale, "pokemon.btnShinyOnly"),
        `pkmn:b:sh:${filterToken}:${userId}`,
      )
      .text(
        activeFilter.type
          ? `🏷️ ${activeFilter.type.toUpperCase()}`
          : t(locale, "pokemon.btnFilterType"),
        `pkmn:b:types:${filterToken}:${userId}`,
      );
    if (isFiltered) {
      keyboard.text(t(locale, "pokemon.btnReset"), `pkmn:b:clr:${userId}`);
    }
    if (total > 0 && user.pokemons.length > 1) {
      keyboard
        .row()
        .text(
          t(locale, "pokemon.btnBatchRelease", { count: total }),
          `pkmn:b:rel:${filterToken}:${userId}`,
        );
    }
  }

  return keyboard;
}

export function createPartyRosterKeyboard(
  user: UserEntity,
  currentIndex: number,
  locale: BotLocale = "en",
): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  const userId = String(user.telegramId);
  const partyList = user.party.length > 0 ? user.party : user.pokemons;

  partyList.forEach((p, idx) => {
    const isBuddy = user.buddyPokemonId === p.id;
    const star = isBuddy ? " ⭐" : "";
    const pName = p.nickname ?? p.name.charAt(0).toUpperCase() + p.name.slice(1);
    keyboard.text(`${idx + 1}. ${pName}${star}`, `pkmn:nav:party:${idx}:${userId}`);
    if (idx % 2 === 1) {
      keyboard.row();
    }
  });

  if (partyList.length % 2 !== 0) {
    keyboard.row();
  }

  keyboard.text(t(locale, "pokemon.btnBackCarousel"), `pkmn:nav:party:${currentIndex}:${userId}`);
  return keyboard;
}

export function createSwapPartyKeyboard(
  boxPokemonId: number,
  partyPokemons: PokemonEntity[],
  userId: string,
  locale: BotLocale = "en",
): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  partyPokemons.forEach((p, idx) => {
    const pName = p.nickname ?? p.name.charAt(0).toUpperCase() + p.name.slice(1);
    keyboard.text(`${idx + 1}. ${pName}`, `pkmn:swap:do:${boxPokemonId}:${p.id}:${userId}`);
    if (idx % 2 === 1) {
      keyboard.row();
    }
  });

  if (partyPokemons.length % 2 !== 0) {
    keyboard.row();
  }

  keyboard.text(t(locale, "pokemon.btnCancelEmoji"), `pkmn:switch:box:0:${userId}`);
  return keyboard;
}

export type ReleaseOrigin = "party" | "box" | "list" | "direct";

export function createReleasePickKeyboard(
  user: UserEntity,
  locale: BotLocale = "en",
  page = 0,
): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  const userId = String(user.telegramId);
  const totalPages = Math.max(1, Math.ceil(user.pokemons.length / RELEASE_PAGE_SIZE));
  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const start = safePage * RELEASE_PAGE_SIZE;
  const slice = user.pokemons.slice(start, start + RELEASE_PAGE_SIZE);

  slice.forEach((p, idx) => {
    const isBuddy = user.buddyPokemonId === p.id;
    const star = isBuddy ? " ⭐" : "";
    const shiny = p.isShiny ? " ✨" : "";
    const pName = p.nickname ?? p.name.charAt(0).toUpperCase() + p.name.slice(1);
    const boxTag = !p.isInParty ? t(locale, "pokemon.boxTag") : "";
    keyboard.text(
      `${start + idx + 1}. ${pName}${shiny}${star}${boxTag}`,
      `pkmn:rel:ask:${p.id}:${safePage}:list:${userId}`,
    );
    if (idx % 2 === 1) {
      keyboard.row();
    }
  });

  if (slice.length % 2 !== 0) {
    keyboard.row();
  }

  if (totalPages > 1) {
    if (safePage > 0) {
      keyboard.text("⬅️ Prev", `pkmn:rel:page:${safePage - 1}:${userId}`);
    }
    keyboard.text(`${safePage + 1}/${totalPages}`, "noop");
    if (safePage < totalPages - 1) {
      keyboard.text("Next ➡️", `pkmn:rel:page:${safePage + 1}:${userId}`);
    }
    keyboard.row();
  }

  keyboard.text(t(locale, "pokemon.btnCancelEmoji"), `pkmn:rel:cancel:${userId}`);
  return keyboard;
}

export function createEvolvePickKeyboard(
  eligible: PokemonEntity[],
  page: number,
  callerId: number,
): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  const totalPages = Math.max(1, Math.ceil(eligible.length / EVOLVE_PAGE_SIZE));
  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const slice = eligible.slice(safePage * EVOLVE_PAGE_SIZE, (safePage + 1) * EVOLVE_PAGE_SIZE);

  slice.forEach((p, idx) => {
    const baseName = p.nickname ?? p.name.charAt(0).toUpperCase() + p.name.slice(1);
    const shiny = p.isShiny ? " ✨" : "";
    keyboard.text(
      `🧬 ${baseName}${shiny} (${p.timesCaught}x)`,
      `pkmn:evolve:go:${p.id}:${safePage}:${callerId}`,
    );
    if (idx % 2 === 1) {
      keyboard.row();
    }
  });

  if (slice.length % 2 !== 0) {
    keyboard.row();
  }

  if (totalPages > 1) {
    if (safePage > 0) {
      keyboard.text("⬅️ Prev", `pkmn:evolve:page:${safePage - 1}:${callerId}`);
    }
    keyboard.text(`${safePage + 1}/${totalPages}`, "noop");
    if (safePage < totalPages - 1) {
      keyboard.text("Next ➡️", `pkmn:evolve:page:${safePage + 1}:${callerId}`);
    }
    keyboard.row();
  }

  keyboard.text("❌ Close", `pkmn:evolve:close:${callerId}`);
  return keyboard;
}

export function createShinyPickKeyboard(
  eligible: PokemonEntity[],
  page: number,
  callerId: number,
): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  const totalPages = Math.max(1, Math.ceil(eligible.length / SHINY_PAGE_SIZE));
  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const slice = eligible.slice(safePage * SHINY_PAGE_SIZE, (safePage + 1) * SHINY_PAGE_SIZE);

  slice.forEach((p, idx) => {
    const baseName = p.nickname ?? p.name.charAt(0).toUpperCase() + p.name.slice(1);
    keyboard.text(
      `✨ ${baseName} (${p.timesCaught}x)`,
      `pkmn:shiny:go:${p.id}:${safePage}:${callerId}`,
    );
    if (idx % 2 === 1) {
      keyboard.row();
    }
  });

  if (slice.length % 2 !== 0) {
    keyboard.row();
  }

  if (totalPages > 1) {
    if (safePage > 0) {
      keyboard.text("⬅️ Prev", `pkmn:shiny:page:${safePage - 1}:${callerId}`);
    }
    keyboard.text(`${safePage + 1}/${totalPages}`, "noop");
    if (safePage < totalPages - 1) {
      keyboard.text("Next ➡️", `pkmn:shiny:page:${safePage + 1}:${callerId}`);
    }
    keyboard.row();
  }

  keyboard.text("❌ Close", `pkmn:shiny:close:${callerId}`);
  return keyboard;
}

export function createReleaseConfirmKeyboard(
  pokemonId: number,
  currentIndex: number,
  viewMode: ReleaseOrigin,
  userId: string,
  locale: BotLocale = "en",
): InlineKeyboard {
  const cancelCallback =
    viewMode === "list" || viewMode === "direct"
      ? `pkmn:rel:cancel:${userId}`
      : `pkmn:nav:${viewMode}:${currentIndex}:${userId}`;
  return new InlineKeyboard()
    .text(
      t(locale, "pokemon.btnConfirmRelease"),
      `pkmn:rel:do:${pokemonId}:${currentIndex}:${viewMode}:${userId}`,
    )
    .text(t(locale, "pokemon.btnCancelEmoji"), cancelCallback);
}

export function createBoxTypePickerKeyboard(
  user: UserEntity,
  currentFilter: BoxFilter,
  locale: BotLocale = "en",
): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  const userId = String(user.telegramId);
  const filterToken = encodeBoxFilter(currentFilter);

  const uniqueTypes = Array.from(
    new Set(user.box.flatMap((p) => p.types.map((tName) => tName.toLowerCase()))),
  ).sort();

  uniqueTypes.forEach((typeName, idx) => {
    const activeMark = currentFilter.type === typeName ? "✓ " : "";
    const label = `${activeMark}${typeName.charAt(0).toUpperCase() + typeName.slice(1)}`;
    keyboard.text(label, `pkmn:b:type:${typeName}:${filterToken}:${userId}`);
    if (idx % 3 === 2) {
      keyboard.row();
    }
  });

  if (uniqueTypes.length % 3 !== 0) {
    keyboard.row();
  }

  if (currentFilter.type) {
    keyboard.text(t(locale, "pokemon.btnAllTypes"), `pkmn:b:type::${filterToken}:${userId}`);
  }
  keyboard.text(t(locale, "pokemon.btnBackBox"), `pkmn:b:nav:0:${filterToken}:${userId}`);
  return keyboard;
}

export function createBatchReleaseKeyboard(
  plan: BatchReleasePlan,
  filter: BoxFilter,
  includeShinies: boolean,
  userId: string,
  locale: BotLocale = "en",
): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  const filterToken = encodeBoxFilter(filter);

  if (plan.releasable.length > 0) {
    const mode = includeShinies ? "all" : "safe";
    keyboard.text(
      t(locale, "pokemon.btnConfirmBatchRelease", { count: plan.releasable.length }),
      `pkmn:b:reldo:${mode}:${filterToken}:${userId}`,
    );
  }

  if (!includeShinies && plan.skippedShinies.length > 0) {
    keyboard
      .row()
      .text(
        t(locale, "pokemon.btnIncludeShinies", { count: plan.skippedShinies.length }),
        `pkmn:b:relall:${filterToken}:${userId}`,
      );
  }

  keyboard.row().text(t(locale, "pokemon.btnCancelEmoji"), `pkmn:b:nav:0:${filterToken}:${userId}`);
  return keyboard;
}
