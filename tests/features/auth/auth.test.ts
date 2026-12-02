import { describe, expect, it, vi } from "vitest";
import { createTestBot } from "../../harness/testHarness.js";
import { UserEntity } from "../../../src/domain/entities/users.entity.js";

function getCallbackButtonData(replyMarkup: unknown, buttonIndex: number): string | undefined {
  const markup = replyMarkup as
    { inline_keyboard?: Array<Array<{ callback_data?: string }>> } | undefined;
  return markup?.inline_keyboard?.flat()[buttonIndex]?.callback_data;
}

describe("Auth & Registration Integration (/register, /delete_account)", () => {
  it("rejects registration when user has no telegram username", async () => {
    const { dispatchCommand, client } = await createTestBot();

    await dispatchCommand("/register", { fromId: 401, username: "" });

    const sent = client.getSentMessages();
    expect(sent.length).toBeGreaterThanOrEqual(1);
    expect(sent.some((m) => m.text?.includes("need to have a Telegram username"))).toBe(true);
  });

  it("completes full registration flow with nonced starter selection and ignores stale callbacks", async () => {
    const { dispatchCommand, dispatchCallback, client, userDataSource } = await createTestBot();

    const userId = 501;
    const username = "misty_water";

    // 1. Initiate registration
    const registerPromise = dispatchCommand("/register", { fromId: userId, username });

    // Let the conversation render starters
    await new Promise((resolve) => setTimeout(resolve, 50));

    // Stale unnamespaced / wrong-nonce callbacks must be ignored
    await dispatchCallback("starter0", { fromId: userId, username });
    await dispatchCallback("starter:deadbeef:2", { fromId: userId, username });
    expect(await userDataSource.findUserByTelegramId(userId)).toBeNull();

    // 2. Click starter 0 (Bulbasaur) using the prompt's actual nonced callback data
    const promptMsg = client
      .getSentMessages()
      .find((m) => m.text?.includes("Please select one of the following"));
    const starter0Data = getCallbackButtonData(promptMsg?.reply_markup, 0);
    expect(starter0Data).toMatch(/^starter:[a-f0-9-]+:0$/);

    await dispatchCallback(starter0Data!, { fromId: userId, username });
    await registerPromise;

    // 3. Verify user was created in datasource
    const createdUser = await userDataSource.findUserByTelegramId(userId);
    expect(createdUser).toBeDefined();
    expect(createdUser?.username).toBe(username);
    expect(createdUser?.pokemons.length).toBe(1);
    expect(createdUser?.pokemons[0]?.name).toBe("bulbasaur");
    expect(createdUser?.pokeballs).toBe(10);
    expect(createdUser?.greatballs).toBe(2);

    // 4. Verify confirmation reply was sent
    const sent = client.getSentMessages();
    expect(sent.some((m) => m.text?.includes("registered as @"))).toBe(true);
  });

  it("warns user if they are already registered", async () => {
    const { dispatchCommand, client, userDataSource } = await createTestBot();

    const userId = 601;
    userDataSource.seedUser(
      new UserEntity({
        id: 1,
        telegramId: BigInt(userId),
        username: "already_registered",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [],
      }),
    );

    await dispatchCommand("/register", { fromId: userId, username: "already_registered" });

    const sent = client.getSentMessages();
    expect(sent.some((m) => m.text?.includes("already registered"))).toBe(true);
  });

  it("deletes user account when confirmed via nonced /delete_account even if deleteMessage fails", async () => {
    const { mainBot, dispatchCommand, dispatchCallback, client, userDataSource } =
      await createTestBot();

    const userId = 701;
    userDataSource.seedUser(
      new UserEntity({
        id: 10,
        telegramId: BigInt(userId),
        username: "user_to_delete",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [],
      }),
    );

    vi.spyOn(mainBot.bot.api, "deleteMessage").mockRejectedValue(
      new Error("Bad Request: message to delete not found"),
    );

    // Initiate deletion
    const deletePromise = dispatchCommand("/delete_account", { fromId: userId });
    await new Promise((resolve) => setTimeout(resolve, 50));

    // Stale/wrong-nonce callback must NOT delete the account
    await dispatchCallback("delete-account", { fromId: userId });
    await dispatchCallback("delete-account:deadbeef", { fromId: userId });
    expect(await userDataSource.findUserByTelegramId(userId)).not.toBeNull();

    // Confirm deletion using the rendered nonced button
    const confirmMsg = client
      .getSentMessages()
      .find((m) => m.text?.includes("Are you sure you want to delete your account"));
    const confirmData = getCallbackButtonData(confirmMsg?.reply_markup, 0);
    expect(confirmData).toMatch(/^delete-account:[a-f0-9-]+$/);

    await dispatchCallback(confirmData!, { fromId: userId });
    await deletePromise;

    // Verify user is deleted and confirmation reply succeeded despite deleteMessage throwing
    const deletedUser = await userDataSource.findUserByTelegramId(userId);
    expect(deletedUser).toBeNull();
    expect(client.getSentMessages().some((m) => m.text === "Your account was deleted")).toBe(true);
  });
});
