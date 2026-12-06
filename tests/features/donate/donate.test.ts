import { describe, expect, it } from "vitest";

import { UserEntity } from "../../../src/domain/entities/users.entity.js";
import {
  buildStarsPayload,
  hasAnyDonationMethod,
  isValidStarsPayload,
  parseStarAmount,
  resolveDonationConfig,
} from "../../../src/features/donate/donate.config.js";
import { createTestBot } from "../../harness/testHarness.js";

interface InlineButton {
  text?: string;
  callback_data?: string;
  url?: string;
}

function getInlineButtons(replyMarkup: unknown): InlineButton[] {
  const markup = replyMarkup as { inline_keyboard?: InlineButton[][] } | undefined;
  return markup?.inline_keyboard?.flat() ?? [];
}

describe("Donation Configuration", () => {
  it("enables Telegram Stars by default and validates HTTPS URLs and Binance Pay ID", () => {
    const config = resolveDonationConfig({
      DONATE_PAYPAL_URL: "https://paypal.me/trainer/",
      DONATE_BINANCE_URL: "http://insecure.example.com",
      DONATE_BINANCE_PAY_ID: "123456789",
      DONATE_KOFI_URL: "https://ko-fi.com/trainer",
    });

    expect(config.starsEnabled).toBe(true);
    expect(config.paypalUrl).toBe("https://paypal.me/trainer");
    expect(config.binanceUrl).toBeUndefined();
    expect(config.binancePayId).toBe("123456789");
    expect(config.kofiUrl).toBe("https://ko-fi.com/trainer");
    expect(hasAnyDonationMethod(config)).toBe(true);
  });

  it("can disable all methods cleanly", () => {
    const config = resolveDonationConfig({ DONATE_STARS_ENABLED: "false" });
    expect(config.starsEnabled).toBe(false);
    expect(hasAnyDonationMethod(config)).toBe(false);
  });

  it("parses and validates star amounts and payloads", () => {
    expect(parseStarAmount("50")).toBe(50);
    expect(parseStarAmount("0")).toBeNull();
    expect(parseStarAmount("-5")).toBeNull();
    expect(parseStarAmount("10001")).toBeNull();
    expect(parseStarAmount("abc")).toBeNull();

    const payload = buildStarsPayload(150, 42);
    expect(isValidStarsPayload(payload, 150)).toBe(true);
    expect(isValidStarsPayload(payload, 50)).toBe(false);
    expect(isValidStarsPayload("other:150:42", 150)).toBe(false);
  });
});

describe("Donations Integration (/donate, /donar, Telegram Stars)", () => {
  const fullConfig = {
    starsEnabled: true,
    paypalUrl: "https://paypal.me/pokebotdev",
    binancePayId: "987654321",
    binanceUrl: "https://pay.binance.com/en/checkout/test",
    kofiUrl: "https://ko-fi.com/pokebotdev",
  };

  it("renders bilingual /donate and /donar panels with purpose, policy disclaimer, and configured buttons", async () => {
    const { dispatchCommand, client } = await createTestBot({ donationConfig: fullConfig });

    await dispatchCommand("/donate", { fromId: 701, username: "ash" });
    const enMsg = client.getSentMessages()[0];
    expect(enMsg?.text).toContain("Support PokeBotShowdown");
    expect(enMsg?.text).toContain("Where do donations go?");
    expect(enMsg?.text).toContain("100% voluntary");
    expect(enMsg?.text).toContain("do not grant any in-game advantage");

    const enButtons = getInlineButtons(enMsg?.reply_markup);
    expect(enButtons.some((b) => b.callback_data === "donate:stars:menu")).toBe(true);
    expect(enButtons.some((b) => b.url === "https://paypal.me/pokebotdev")).toBe(true);
    expect(enButtons.some((b) => b.url === "https://ko-fi.com/pokebotdev")).toBe(true);
    expect(enButtons.some((b) => b.callback_data === "donate:binance")).toBe(true);

    client.clear();

    await dispatchCommand("/donar", { fromId: 702, username: "misty" });
    const esMsg = client.getSentMessages()[0];
    expect(esMsg?.text).toContain("Apoya a PokeBotShowdown");
    expect(esMsg?.text).toContain("¿Para qué se utilizan los fondos?");
    expect(esMsg?.text).toContain("100% voluntarias");
    expect(esMsg?.text).toContain("no otorgan ninguna ventaja");
  });

  it("DMs the user directly when /donate is invoked in a group and sends a brief group confirmation", async () => {
    const { dispatchCommand, client } = await createTestBot({ donationConfig: fullConfig });

    await dispatchCommand("/donate", {
      fromId: 710,
      username: "brock",
      chatId: -100555,
      isGroup: true,
    });

    const messages = client.getSentMessages();
    const dm = messages.find((m) => m.chatId === 710);
    const groupReply = messages.find((m) => m.chatId === -100555);

    expect(dm?.text).toContain("Support PokeBotShowdown");
    expect(
      getInlineButtons(dm?.reply_markup).some((b) => b.callback_data === "donate:stars:menu"),
    ).toBe(true);
    expect(groupReply?.text).toContain("private message");
    expect(groupReply?.text).toContain("@brock");
  });

  it("falls back to a group prompt with private deep-link when the DM fails", async () => {
    const { dispatchCommand, client } = await createTestBot({ donationConfig: fullConfig });
    client.blockSendMessageTo(711);

    await dispatchCommand("/donar", {
      fromId: 711,
      username: "red",
      chatId: -100556,
      isGroup: true,
    });

    const groupReply = client.getSentMessages().find((m) => m.chatId === -100556);
    expect(groupReply?.text).toContain("No pude enviarte un mensaje privado");
    const buttons = getInlineButtons(groupReply?.reply_markup);
    expect(buttons.some((b) => b.url === "https://t.me/pokeshowdown_bot?start=donate")).toBe(true);
  });

  it("opens the donation panel via /start donate deep-link and via start:donate button", async () => {
    const { dispatchCommand, dispatchCallback, client } = await createTestBot({
      donationConfig: fullConfig,
    });

    await dispatchCommand("/start donate", { fromId: 712, username: "blue" });
    expect(client.getSentMessages()[0]?.text).toContain("Support PokeBotShowdown");

    client.clear();
    await dispatchCallback("start:donate", { fromId: 712, username: "blue" });
    expect(client.getSentMessages()[0]?.text).toContain("Support PokeBotShowdown");
  });

  it("navigates Stars menu, Binance Pay ID view, and sends native XTR invoice", async () => {
    const { dispatchCommand, dispatchCallback, client } = await createTestBot({
      donationConfig: fullConfig,
    });

    await dispatchCallback("donate:stars:menu", { fromId: 720, username: "gold" });
    const starsEdit = client.getEditedMessages()[0];
    expect(starsEdit?.text).toContain("Donate with Telegram Stars");
    const starButtons = getInlineButtons(starsEdit?.reply_markup);
    expect(starButtons.some((b) => b.callback_data === "donate:stars:50")).toBe(true);
    expect(starButtons.some((b) => b.callback_data === "donate:stars:custom")).toBe(true);
    expect(starButtons.some((b) => b.callback_data === "donate:menu")).toBe(true);

    client.clear();
    await dispatchCallback("donate:stars:50", { fromId: 720, username: "gold" });
    const invoices = client.getSentInvoices();
    expect(invoices).toHaveLength(1);
    expect(invoices[0]?.currency).toBe("XTR");
    expect(invoices[0]?.provider_token).toBe("");
    expect(invoices[0]?.prices).toEqual([{ label: "Voluntary Donation", amount: 50 }]);
    expect(isValidStarsPayload(invoices[0]!.payload, 50)).toBe(true);

    client.clear();
    await dispatchCommand("/donate 200", { fromId: 720, username: "gold" });
    expect(client.getSentInvoices()[0]?.prices[0]?.amount).toBe(200);

    client.clear();
    await dispatchCommand("/donate 0", { fromId: 720, username: "gold" });
    expect(client.getSentInvoices()).toHaveLength(0);
    expect(client.getSentMessages()[0]?.text).toContain("valid Stars amount");

    client.clear();
    await dispatchCallback("donate:binance", { fromId: 720, username: "gold" });
    const binanceEdit = client.getEditedMessages()[0];
    expect(binanceEdit?.text).toContain("`987654321`");
    expect(
      getInlineButtons(binanceEdit?.reply_markup).some(
        (b) => b.url === "https://pay.binance.com/en/checkout/test",
      ),
    ).toBe(true);
  });

  it("supports custom star amounts via conversation", async () => {
    const { dispatchCallback, dispatchText, client } = await createTestBot({
      donationConfig: fullConfig,
    });

    const convPromise = dispatchCallback("donate:stars:custom", {
      fromId: 730,
      username: "silver",
    });
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(
      client.getSentMessages().some((m) => m.text?.includes("how many *Telegram Stars*")),
    ).toBe(true);

    await dispatchText("75", { fromId: 730, username: "silver" });
    await convPromise;

    const invoices = client.getSentInvoices();
    expect(invoices).toHaveLength(1);
    expect(invoices[0]?.currency).toBe("XTR");
    expect(invoices[0]?.prices[0]?.amount).toBe(75);
  });

  it("validates pre_checkout_query and handles successful_payment with thanks, metrics, and admin alert", async () => {
    const { mainBot, userDataSource, dispatchPreCheckoutQuery, dispatchSuccessfulPayment, client } =
      await createTestBot({
        donationConfig: fullConfig,
        generateAllowedUsername: "bot_owner",
      });

    userDataSource.seedUser(
      new UserEntity({
        id: 1,
        telegramId: BigInt(9001),
        username: "bot_owner",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [],
      }),
    );

    const validPayload = buildStarsPayload(150, 740);
    await dispatchPreCheckoutQuery({
      id: "pcq_ok",
      fromId: 740,
      username: "cynthia",
      currency: "XTR",
      totalAmount: 150,
      invoicePayload: validPayload,
    });
    await dispatchPreCheckoutQuery({
      id: "pcq_bad",
      fromId: 740,
      username: "cynthia",
      currency: "USD",
      totalAmount: 150,
      invoicePayload: validPayload,
    });

    const answers = client.getPreCheckoutAnswers();
    expect(answers).toEqual([
      { pre_checkout_query_id: "pcq_ok", ok: true, error_message: undefined },
      {
        pre_checkout_query_id: "pcq_bad",
        ok: false,
        error_message: "This donation invoice is no longer valid. Please generate a new one.",
      },
    ]);

    client.clear();
    await dispatchSuccessfulPayment({
      fromId: 740,
      username: "cynthia",
      languageCode: "es",
      currency: "XTR",
      totalAmount: 150,
      invoicePayload: validPayload,
      chargeId: "stx_charge_123",
    });

    const sent = client.getSentMessages();
    const donorThanks = sent.find((m) => m.chatId === 740);
    const adminAlert = sent.find((m) => m.chatId === 9001);

    expect(donorThanks?.text).toContain("150 ⭐");
    expect(donorThanks?.text).toContain("Muchísimas gracias");
    expect(adminAlert?.text).toContain("New Telegram Stars Donation");
    expect(adminAlert?.text).toContain("@cynthia");
    expect(adminAlert?.text).toContain("150 XTR");
    expect(mainBot.deps.metrics.getSnapshot().events["donation.completed"]).toBe(1);
  });
});
