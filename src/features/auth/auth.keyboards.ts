import { InlineKeyboard, InputMediaBuilder } from "grammy";
import type { InputMediaPhoto } from "grammy/types";
import type { PokemonEntity } from "../../domain/entities/pokemon.entity.js";

export function createStarterKeyboard(
  pokemons: PokemonEntity[],
  nonce: string,
): [InputMediaPhoto[], InlineKeyboard] {
  const photos = pokemons.map((el) => InputMediaBuilder.photo(el.sprites.frontDefault));

  const keyboard = new InlineKeyboard()
    .text(pokemons[0]?.name ?? "Starter 1", `starter:${nonce}:0`)
    .text(pokemons[1]?.name ?? "Starter 2", `starter:${nonce}:1`)
    .text(pokemons[2]?.name ?? "Starter 3", `starter:${nonce}:2`)
    .text("Cancel", `starter:${nonce}:cancel`);

  return [photos, keyboard];
}

export function createDeleteAccountKeyboard(nonce: string): InlineKeyboard {
  return new InlineKeyboard()
    .text("Yes", `delete-account:${nonce}`)
    .text("No", `delete-cancelled:${nonce}`);
}
