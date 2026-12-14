import type { CommandsFlavor } from "@grammyjs/commands";
import type { Conversation, ConversationFlavor } from "@grammyjs/conversations";
import { Context } from "grammy";

import type { GroupChatEntity } from "../../domain/entities/groupChat.entity.js";

export type AppContext = CommandsFlavor<Context> &
  ConversationFlavor<Context> & {
    groupLocale?: "en" | "es" | undefined;
    groupSettings?: GroupChatEntity | undefined;
  };
export type AppConversation = Conversation<AppContext, AppContext>;
