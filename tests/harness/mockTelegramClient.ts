export interface CapturedTelegramCall {
  method: string;
  payload: Record<string, unknown>;
  timestamp: number;
}

export interface SentMessageSummary {
  chatId: number;
  text?: string | undefined;
  reply_markup?: unknown;
}

export interface EditedMessageSummary {
  chatId: number;
  messageId?: number | undefined;
  text?: string | undefined;
  reply_markup?: unknown;
}

export class MockTelegramClient {
  public calls: CapturedTelegramCall[] = [];
  private nextMessageId = 1000;
  private chatMemberStatuses = new Map<string, string>();
  private blockedSendChatIds = new Set<number>();

  public setChatMemberStatus(chatId: number, userId: number, status: string): void {
    this.chatMemberStatuses.set(`${chatId}:${userId}`, status);
  }

  public blockSendMessageTo(chatId: number): void {
    this.blockedSendChatIds.add(chatId);
  }

  public createFetch(): typeof fetch {
    return async (
      input: Parameters<typeof fetch>[0],
      init?: Parameters<typeof fetch>[1],
    ): Promise<Response> => {
      const urlStr = input.toString();
      const method = urlStr.split("/").pop() ?? "unknown";

      let payload: Record<string, unknown> = {};
      if (init?.body) {
        if (typeof init.body === "string") {
          try {
            payload = JSON.parse(init.body);
          } catch {
            payload = { raw: init.body };
          }
        } else if (typeof (init.body as FormData)?.forEach === "function") {
          const form = init.body as FormData;
          form.forEach((value, key) => {
            try {
              payload[key] = typeof value === "string" ? JSON.parse(value) : value;
            } catch {
              payload[key] = value;
            }
          });
        }
      }

      this.calls.push({
        method,
        payload,
        timestamp: Date.now(),
      });

      if (payload.parse_mode === "Markdown") {
        const textToCheck =
          typeof payload.text === "string"
            ? payload.text
            : typeof payload.caption === "string"
              ? payload.caption
              : null;
        if (textToCheck) {
          let inBold = false;
          let inItalic = false;
          let inCode = false;

          for (let i = 0; i < textToCheck.length; i++) {
            const char = textToCheck[i];
            if (char === "\\") {
              i++;
              continue;
            }
            if (char === "`") {
              inCode = !inCode;
            } else if (!inCode) {
              if (char === "*") {
                inBold = !inBold;
              } else if (char === "_") {
                inItalic = !inItalic;
              }
            }
          }

          if (inBold || inItalic || inCode) {
            return new Response(
              JSON.stringify({
                ok: false,
                error_code: 400,
                description: `Bad Request: can't parse entities: unclosed formatting`,
                parameters: {},
              }),
              {
                status: 400,
                headers: { "Content-Type": "application/json" },
              },
            );
          }
        }
      }

      if (method === "sendMessage" && this.blockedSendChatIds.has(Number(payload.chat_id))) {
        return new Response(
          JSON.stringify({
            ok: false,
            error_code: 403,
            description: "Forbidden: bot can't initiate conversation with a user",
            parameters: {},
          }),
          {
            status: 403,
            headers: { "Content-Type": "application/json" },
          },
        );
      }

      const responseBody = this.resolveResponse(method, payload);
      return new Response(JSON.stringify(responseBody), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };
  }

  private resolveResponse(
    method: string,
    payload: Record<string, unknown>,
  ): Record<string, unknown> {
    const now = Math.floor(Date.now() / 1000);
    const chatId = Number(payload.chat_id) || -100123456789;

    switch (method) {
      case "getMe":
        return {
          ok: true,
          result: {
            id: 123456789,
            is_bot: true,
            first_name: "PokeShowdownBot",
            username: "pokeshowdown_bot",
            can_join_groups: true,
            can_read_all_group_messages: true,
            supports_inline_queries: false,
            can_connect_to_business: false,
            has_main_web_app: false,
          },
        };

      case "sendMessage":
        return {
          ok: true,
          result: {
            message_id: this.nextMessageId++,
            date: now,
            chat: { id: chatId, type: "group", title: "Test Chat" },
            text: payload.text,
            reply_markup: payload.reply_markup,
          },
        };

      case "sendPhoto":
        return {
          ok: true,
          result: {
            message_id: this.nextMessageId++,
            date: now,
            chat: { id: chatId, type: "group", title: "Test Chat" },
            caption: payload.caption,
            photo: [{ file_id: "photo_1", file_unique_id: "u1", width: 300, height: 300 }],
            reply_markup: payload.reply_markup,
          },
        };

      case "sendMediaGroup":
        return {
          ok: true,
          result: [
            {
              message_id: this.nextMessageId++,
              date: now,
              chat: { id: chatId, type: "group" },
              photo: [{ file_id: "media_1", file_unique_id: "m1", width: 300, height: 300 }],
            },
          ],
        };

      case "editMessageText":
        return {
          ok: true,
          result: {
            message_id: payload.message_id ?? this.nextMessageId++,
            date: now,
            chat: { id: chatId, type: "group", title: "Test Chat" },
            text: payload.text,
            reply_markup: payload.reply_markup,
          },
        };

      case "getChatMember": {
        const userId = Number(payload.user_id) || 0;
        const status = this.chatMemberStatuses.get(`${chatId}:${userId}`) ?? "member";
        return {
          ok: true,
          result: {
            status,
            user: {
              id: userId,
              is_bot: false,
              first_name: `User_${userId}`,
            },
          },
        };
      }

      case "sendInvoice":
        return {
          ok: true,
          result: {
            message_id: this.nextMessageId++,
            date: now,
            chat: { id: chatId, type: "private", first_name: "Test User" },
            invoice: {
              title: String(payload.title ?? ""),
              description: String(payload.description ?? ""),
              start_parameter: "",
              currency: String(payload.currency ?? "XTR"),
              total_amount: Array.isArray(payload.prices)
                ? (payload.prices as Array<{ amount?: number }>).reduce(
                    (sum, item) => sum + Number(item.amount ?? 0),
                    0,
                  )
                : 0,
            },
          },
        };

      case "deleteMessage":
      case "answerCallbackQuery":
      case "answerPreCheckoutQuery":
      case "setMyCommands":
      case "deleteMyCommands":
        return {
          ok: true,
          result: true,
        };

      default:
        return {
          ok: true,
          result: true,
        };
    }
  }

  public getCalls(method?: string): CapturedTelegramCall[] {
    if (!method) return [...this.calls];
    return this.calls.filter((c) => c.method === method);
  }

  public getLastCall(method?: string): CapturedTelegramCall | undefined {
    const list = this.getCalls(method);
    return list.at(-1);
  }

  public getSentMessages(): SentMessageSummary[] {
    return this.calls
      .filter((c) => c.method === "sendMessage" || c.method === "sendPhoto")
      .map((c) => ({
        chatId: Number(c.payload.chat_id),
        text:
          typeof c.payload.text === "string"
            ? c.payload.text
            : typeof c.payload.caption === "string"
              ? c.payload.caption
              : undefined,
        reply_markup: c.payload.reply_markup,
      }));
  }

  public getEditedMessages(): EditedMessageSummary[] {
    return this.getCalls("editMessageText").map((c) => ({
      chatId: Number(c.payload.chat_id),
      messageId: Number(c.payload.message_id) || undefined,
      text: typeof c.payload.text === "string" ? c.payload.text : undefined,
      reply_markup: c.payload.reply_markup,
    }));
  }

  public getAnsweredCallbacks(): Array<{
    callback_query_id?: string | undefined;
    text?: string | undefined;
    show_alert?: boolean | undefined;
  }> {
    return this.getCalls("answerCallbackQuery").map((c) => ({
      callback_query_id:
        typeof c.payload.callback_query_id === "string" ? c.payload.callback_query_id : undefined,
      text: typeof c.payload.text === "string" ? c.payload.text : undefined,
      show_alert: typeof c.payload.show_alert === "boolean" ? c.payload.show_alert : undefined,
    }));
  }

  public getSentInvoices(): Array<{
    chatId: number;
    title: string;
    description: string;
    payload: string;
    currency: string;
    provider_token?: string | undefined;
    prices: Array<{ label: string; amount: number }>;
  }> {
    return this.getCalls("sendInvoice").map((c) => ({
      chatId: Number(c.payload.chat_id),
      title: String(c.payload.title ?? ""),
      description: String(c.payload.description ?? ""),
      payload: String(c.payload.payload ?? ""),
      currency: String(c.payload.currency ?? ""),
      provider_token:
        typeof c.payload.provider_token === "string" ? c.payload.provider_token : undefined,
      prices: Array.isArray(c.payload.prices)
        ? (c.payload.prices as Array<{ label: string; amount: number }>)
        : [],
    }));
  }

  public getPreCheckoutAnswers(): Array<{
    pre_checkout_query_id: string;
    ok: boolean;
    error_message?: string | undefined;
  }> {
    return this.getCalls("answerPreCheckoutQuery").map((c) => ({
      pre_checkout_query_id: String(c.payload.pre_checkout_query_id ?? ""),
      ok: Boolean(c.payload.ok),
      error_message:
        typeof c.payload.error_message === "string" ? c.payload.error_message : undefined,
    }));
  }

  public clear(): void {
    this.calls = [];
  }
}
