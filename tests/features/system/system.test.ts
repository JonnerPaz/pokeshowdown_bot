import { describe, expect, it } from "vitest";
import { createTestBot } from "../../harness/testHarness.js";

describe("System Commands Integration (/start, /help)", () => {
  it("responds to /start and /comenzar with welcome message", async () => {
    const { dispatchCommand, client } = await createTestBot();

    await dispatchCommand("/start", { fromId: 101, username: "ash" });
    const messagesAfterStart = client.getSentMessages();
    expect(messagesAfterStart.length).toBeGreaterThanOrEqual(1);
    expect(messagesAfterStart[0]?.text).toContain("Welcome to PokeBotShowdown");

    client.clear();

    await dispatchCommand("/comenzar", { fromId: 102, username: "gary" });
    const messagesAfterComenzar = client.getSentMessages();
    expect(messagesAfterComenzar.length).toBeGreaterThanOrEqual(1);
    expect(messagesAfterComenzar[0]?.text).toContain("Welcome to PokeBotShowdown");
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
