import { InlineKeyboard, InputMediaBuilder } from "grammy";
import type { InputMediaPhoto } from "grammy/types";
import type { PokemonEntity } from "../../domain/entities/pokemon.entity.js";
import { t, type BotLocale } from "../common/i18n.js";

export function createStarterKeyboard(
  pokemons: PokemonEntity[],
  nonce: string,
  locale: BotLocale = "en",
): [InputMediaPhoto[], InlineKeyboard] {
  const photos = pokemons.map((el) => InputMediaBuilder.photo(el.sprites.frontDefault));

  const keyboard = new InlineKeyboard()
    .text(
      pokemons[0]?.name ?? t(locale, "auth.starterFallback", { index: 1 }),
      `starter:${nonce}:0`,
    )
    .text(
      pokemons[1]?.name ?? t(locale, "auth.starterFallback", { index: 2 }),
      `starter:${nonce}:1`,
    )
    .text(
      pokemons[2]?.name ?? t(locale, "auth.starterFallback", { index: 3 }),
      `starter:${nonce}:2`,
    )
    .text(t(locale, "common.cancel"), `starter:${nonce}:cancel`);

  return [photos, keyboard];
}

export function createDeleteAccountKeyboard(
  nonce: string,
  locale: BotLocale = "en",
): InlineKeyboard {
  return new InlineKeyboard()
    .text(t(locale, "common.yes"), `delete-account:${nonce}`)
    .text(t(locale, "common.no"), `delete-cancelled:${nonce}`);
}
