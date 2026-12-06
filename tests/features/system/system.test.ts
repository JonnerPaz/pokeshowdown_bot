import { describe, expect, it } from "vitest";
import { UserEntity } from "../../../src/domain/entities/users.entity.js";
import { createTestBot } from "../../harness/testHarness.js";

interface InlineButton {
  text?: string;
  callback_data?: string;
  url?: string;
  web_app?: { url: string };
}

function getInlineButtons(replyMarkup: unknown): InlineButton[] {
  const markup = replyMarkup as { inline_keyboard?: InlineButton[][] } | undefined;
  return markup?.inline_keyboard?.flat() ?? [];
}

describe("System Commands Integration (/start, /help)", () => {
  it("responds to /start and /comenzar with bilingual quick-start welcome", async () => {
    const { dispatchCommand, client } = await createTestBot();

    await dispatchCommand("/start", { fromId: 101, username: "ash" });
    const messagesAfterStart = client.getSentMessages();
    expect(messagesAfterStart.length).toBeGreaterThanOrEqual(1);
    expect(messagesAfterStart[0]?.text).toContain("Welcome to PokeBotShowdown!");
    expect(messagesAfterStart[0]?.text).toContain("Quick Start (3 Steps)");
    const startButtons = getInlineButtons(messagesAfterStart[0]?.reply_markup);
    expect(startButtons.some((b) => b.callback_data === "start:register")).toBe(true);
    expect(startButtons.some((b) => b.callback_data === "start:help")).toBe(true);
    expect(startButtons.some((b) => b.callback_data === "start:donate")).toBe(true);

    client.clear();

    await dispatchCommand("/comenzar", { fromId: 102, username: "gary" });
    const messagesAfterComenzar = client.getSentMessages();
    expect(messagesAfterComenzar.length).toBeGreaterThanOrEqual(1);
    expect(messagesAfterComenzar[0]?.text).toContain("¡Bienvenido a PokeBotShowdown!");
    expect(messagesAfterComenzar[0]?.text).toContain("Guía Rápida (3 pasos)");
  });

  it("shows personalized trainer snapshot and Arena button for registered private /start", async () => {
    const { dispatchCommand, userDataSource, client } = await createTestBot({
      webAppUrl: "https://arena.example.com",
    });

    await userDataSource.createUser(
      new UserEntity({
        id: null,
        telegramId: 201,
        username: "misty",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [],
      }),
    );

    await dispatchCommand("/start", { fromId: 201, username: "misty" });
    const messages = client.getSentMessages();
    expect(messages.length).toBeGreaterThanOrEqual(1);
    expect(messages[0]?.text).toContain("Welcome back to PokeBotShowdown, @misty");
    expect(messages[0]?.text).toContain("Active Party:");

    const buttons = getInlineButtons(messages[0]?.reply_markup);
    expect(buttons.some((b) => b.callback_data === "start:daily")).toBe(true);
    expect(buttons.some((b) => b.callback_data === "start:bag")).toBe(true);
    expect(buttons.some((b) => b.callback_data === "start:help")).toBe(true);
    expect(buttons.some((b) => b.callback_data === "start:donate")).toBe(true);
    expect(buttons.some((b) => b.web_app?.url === "https://arena.example.com")).toBe(true);
  });

  it("shows compact group overview with private deep-link button in group /start", async () => {
    const { dispatchCommand, client } = await createTestBot();

    await dispatchCommand("/start", {
      fromId: 301,
      username: "brock",
      chatId: -100123,
      isGroup: true,
    });

    const messages = client.getSentMessages();
    expect(messages.length).toBeGreaterThanOrEqual(1);
    expect(messages[0]?.text).toContain("PokeBotShowdown is ready in this group!");
    const buttons = getInlineButtons(messages[0]?.reply_markup);
    expect(buttons.some((b) => b.url === "https://t.me/pokeshowdown_bot?start=quickstart")).toBe(
      true,
    );
  });

  it("handles start:bag, start:daily, and start:register inline callbacks", async () => {
    const { dispatchCommand, dispatchCallback, userDataSource, client } = await createTestBot();

    await dispatchCommand("/start", { fromId: 401, username: "erika" });
    expect(client.getSentMessages().length).toBeGreaterThanOrEqual(1);

    client.clear();
    const registerPromise = dispatchCallback("start:register", {
      fromId: 401,
      username: "erika",
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(
      client.getSentMessages().some((m) => m.text?.includes("Please select one of the following")),
    ).toBe(true);
    await registerPromise.catch(() => undefined);

    await userDataSource.createUser(
      new UserEntity({
        id: null,
        telegramId: 402,
        username: "lt_surge",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [],
      }),
    );
    client.clear();
    await dispatchCallback("start:bag", {
      fromId: 402,
      username: "lt_surge",
    });
    expect(client.getSentMessages().some((m) => m.text?.includes("Trainer's Bag"))).toBe(true);

    client.clear();
    await dispatchCallback("start:daily", {
      fromId: 402,
      username: "lt_surge",
    });
    expect(client.getSentMessages().some((m) => m.text?.includes("Daily Reward Claimed"))).toBe(
      true,
    );
  });

  it("responds to /help and /ayuda with all registered commands", async () => {
    const { dispatchCommand, client } = await createTestBot();

    await dispatchCommand("/help", { fromId: 201 });
    const messages = client.getSentMessages();
    expect(messages.length).toBeGreaterThanOrEqual(1);

    const helpText = messages[0]?.text ?? "";
    expect(helpText).toContain("/start");
    expect(helpText).toContain("/register");
    expect(helpText).toContain("/battle");
    expect(helpText).toContain("/pokemons");
    expect(helpText).toContain("/evolve");
    expect(helpText).not.toContain("/generate_pokemon");
    expect(helpText).not.toContain("/generar_pokemon");
  });

  it("separates admin commands from /help and shows /adminhelp only to the developer in private", async () => {
    const { dispatchCommand, client } = await createTestBot({
      generateAllowedUsername: "@DevOwner",
    });

    await dispatchCommand("/help", { fromId: 202, username: "regular_user" });
    const regularHelp = client.getSentMessages()[0]?.text ?? "";
    expect(regularHelp).not.toContain("/generate_pokemon");
    expect(regularHelp).not.toContain("/generar_pokemon");
    expect(regularHelp).not.toContain("/adminhelp");

    client.clear();

    await dispatchCommand("/help", { fromId: 203, username: "devowner" });
    const devHelp = client.getSentMessages()[0]?.text ?? "";
    expect(devHelp).toContain("/adminhelp");
    expect(devHelp).not.toContain("/giveballs");

    client.clear();

    await dispatchCommand("/adminhelp", { fromId: 203, username: "devowner" });
    const adminHelp = client.getSentMessages()[0]?.text ?? "";
    expect(adminHelp).toContain("/generate_pokemon");
    expect(adminHelp).toContain("/generar_pokemon");
  });

  it("handles commands in both private chats and group chats", async () => {
    const { dispatchCommand, client } = await createTestBot();

    // Group chat command (chatId < 0)
    await dispatchCommand("/help", { fromId: 301, chatId: -10055555, isGroup: true });
    expect(client.getSentMessages().some((m) => m.chatId === -10055555)).toBe(true);

    client.clear();

    // Private chat command (chatId === fromId > 0)
    await dispatchCommand("/help", { fromId: 302, chatId: 302, isGroup: false });
    expect(client.getSentMessages().some((m) => m.chatId === 302)).toBe(true);
  });
});
