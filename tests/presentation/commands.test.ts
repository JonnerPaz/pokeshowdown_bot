import { describe, expect, it } from "vitest";
import {
  commands,
  getAllCommands,
  getCommandRegistrations,
} from "../../src/presentation/controllers/commands.js";

describe("Command Registrations", () => {
  it("registers public commands for default and group scopes while hiding restricted commands", () => {
    const registrations = getCommandRegistrations();

    const scopes = new Set(registrations.map((registration) => registration.scope.type));
    expect(scopes).toEqual(new Set(["default", "all_group_chats"]));

    const groupRegistrations = registrations.filter(
      (registration) => registration.scope.type === "all_group_chats",
    );
    expect(groupRegistrations).toHaveLength(2);
    expect(groupRegistrations.some((registration) => registration.language_code === "es")).toBe(
      true,
    );
    expect(
      groupRegistrations.some((registration) => registration.language_code === undefined),
    ).toBe(true);

    const expectedPublicCount = Object.keys(commands).length - 1;
    for (const registration of registrations) {
      expect(registration.commands).toHaveLength(expectedPublicCount);
      expect(
        registration.commands.some(
          (c) => c.command === "generate_pokemon" || c.command === "generar_pokemon",
        ),
      ).toBe(false);
      for (const command of registration.commands) {
        expect(command.command.length).toBeGreaterThan(0);
        expect(command.description.length).toBeGreaterThan(0);
      }
    }
  });

  it("adds chat-scoped registrations with restricted commands when developerChatId is provided", () => {
    const registrations = getCommandRegistrations({ developerChatId: 123456 });
    const devRegistrations = registrations.filter((r) => r.scope.type === "chat");

    expect(devRegistrations).toHaveLength(2);
    for (const reg of devRegistrations) {
      expect(reg.scope).toEqual({ type: "chat", chat_id: 123456 });
      expect(reg.commands).toHaveLength(Object.keys(commands).length);
    }
    expect(
      devRegistrations.some((r) => r.commands.some((c) => c.command === "generate_pokemon")),
    ).toBe(true);
    expect(
      devRegistrations.some((r) => r.commands.some((c) => c.command === "generar_pokemon")),
    ).toBe(true);
  });

  it("returns localized command metadata", () => {
    expect(getAllCommands("en")[0]?.command).toBe("start");
    expect(getAllCommands("es")[0]?.command).toBe("comenzar");
    expect(getAllCommands("en", { includeRestricted: true })).toHaveLength(
      Object.keys(commands).length,
    );
  });
});
