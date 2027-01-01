import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, Put, Query, UseGuards } from "@nestjs/common";
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from "@nestjs/swagger";
import {
  changeMessageSchema,
  channelSchema,
  chatsSchema,
  messageSchema,
  messagesSchema,
  newMessageSchema,
  reactionSchema,
  readSchema,
  seenSchema,
  type Channel,
  type Chat,
  type Message,
  type Messages,
  type NewMessage,
  type ReactionEmoji,
  type Seen,
} from "@life-pulse/shared";
import { z } from "zod";
import { IdPipe } from "../common/request/id.pipe.ts";
import { Network } from "../common/request/network.pipe.ts";
import { CurrentGroup, GroupRoleGuard } from "../groups/group-role.guard.ts";
import { LiveService } from "../live/live.service.ts";
import type { OwnGroup } from "../ports/group-repository.ts";
import { Current } from "../sessions/session.guard.ts";
import type { CurrentSession } from "../sessions/sessions.service.ts";
import { ChatService } from "./chat.service.ts";

const number = z.coerce.number().int().min(0).max(2_147_483_647);
const messagesQuery = z.object({ before: number.optional(), since: number.optional() });

@ApiTags("Chat")
@Controller()
export class ChatController {
  constructor(
    private readonly chat: ChatService,
    private readonly live: LiveService,
  ) {}

  @Get("chats")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "For each group: how many messages are new, and the last one" })
  @ApiOkResponse({ standardSchema: chatsSchema })
  async list(@Current() { user }: CurrentSession): Promise<{ chats: Chat[] }> {
    return { chats: await this.chat.list(user) };
  }

  @Get("groups/:id/messages")
  @UseGuards(GroupRoleGuard)
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "The newest 50 messages, or the ones before a number, or everything that has changed since a change" })
  @ApiQuery({ name: "before", required: false })
  @ApiQuery({ name: "since", required: false })
  @ApiOkResponse({ standardSchema: messagesSchema })
  messages(@CurrentGroup() group: OwnGroup, @Query({ schema: messagesQuery }) { before, since }: z.infer<typeof messagesQuery>): Promise<Messages> {
    return since === undefined ? this.chat.listBefore(group, before ?? null) : this.chat.listSince(group, since);
  }

  @Post("groups/:id/messages")
  @UseGuards(GroupRoleGuard)
  @ApiOperation({ summary: "Sends a message. With the same id, it is there once" })
  @ApiCreatedResponse({ standardSchema: messageSchema })
  send(@Current() { user }: CurrentSession, @CurrentGroup() group: OwnGroup, @Body({ schema: newMessageSchema }) input: NewMessage, @Network() network: string): Promise<Message> {
    return this.chat.send(user, group, input, network);
  }

  @Patch("groups/:id/messages/:messageId")
  @UseGuards(GroupRoleGuard)
  @ApiOperation({ summary: "Changes an own message, for 24 hours" })
  @ApiOkResponse({ standardSchema: messageSchema })
  edit(
    @Current() { user }: CurrentSession,
    @CurrentGroup() group: OwnGroup,
    @Param("messageId", IdPipe) id: string,
    @Body({ schema: changeMessageSchema }) { text }: z.infer<typeof changeMessageSchema>,
    @Network() network: string,
  ): Promise<Message> {
    return this.chat.edit(user, group, id, text, network);
  }

  @Delete("groups/:id/messages/:messageId")
  @UseGuards(GroupRoleGuard)
  @ApiOperation({ summary: "Deletes an own message, or any message for the owner of the group. Its place stays" })
  @ApiOkResponse({ standardSchema: messageSchema })
  remove(@Current() { user }: CurrentSession, @CurrentGroup() group: OwnGroup, @Param("messageId", IdPipe) id: string, @Network() network: string): Promise<Message> {
    return this.chat.remove(user, group, id, network);
  }

  @Put("groups/:id/messages/:messageId/reactions/:emoji")
  @UseGuards(GroupRoleGuard)
  @ApiOperation({ summary: "Adds a reaction" })
  @ApiOkResponse({ standardSchema: messageSchema })
  react(
    @Current() { user }: CurrentSession,
    @CurrentGroup() group: OwnGroup,
    @Param("messageId", IdPipe) id: string,
    @Param("emoji", { schema: reactionSchema }) emoji: ReactionEmoji,
    @Network() network: string,
  ): Promise<Message> {
    return this.chat.react(user, group, id, emoji, true, network);
  }

  @Delete("groups/:id/messages/:messageId/reactions/:emoji")
  @UseGuards(GroupRoleGuard)
  @ApiOperation({ summary: "Takes a reaction back" })
  @ApiOkResponse({ standardSchema: messageSchema })
  takeBack(
    @Current() { user }: CurrentSession,
    @CurrentGroup() group: OwnGroup,
    @Param("messageId", IdPipe) id: string,
    @Param("emoji", { schema: reactionSchema }) emoji: ReactionEmoji,
    @Network() network: string,
  ): Promise<Message> {
    return this.chat.react(user, group, id, emoji, false, network);
  }

  @Put("groups/:id/read")
  @UseGuards(GroupRoleGuard)
  @HttpCode(204)
  @ApiOperation({ summary: "Everything up to this message is read" })
  @ApiNoContentResponse()
  read(@Current() { user }: CurrentSession, @CurrentGroup() group: OwnGroup, @Body({ schema: readSchema }) { number: last }: z.infer<typeof readSchema>, @Network() network: string): Promise<void> {
    return this.chat.read(user, group, last, network);
  }

  @Post("groups/:id/channel")
  @UseGuards(GroupRoleGuard)
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "A pass to listen on the live channel of this group for 10 minutes" })
  @ApiOkResponse({ standardSchema: channelSchema })
  channel(@Current() { user }: CurrentSession, @CurrentGroup() group: OwnGroup): Promise<Channel> {
    return this.live.open(user, group);
  }

  @Post("groups/:id/seen")
  @UseGuards(GroupRoleGuard)
  @HttpCode(200)
  @ApiOperation({ summary: "Once a minute while the chat is on the screen. Says who else is there, and how far everybody has read" })
  @ApiOkResponse({ standardSchema: seenSchema })
  seen(@Current() { user }: CurrentSession, @CurrentGroup() group: OwnGroup): Promise<Seen> {
    return this.chat.seen(user, group);
  }

  @Post("groups/:id/typing")
  @UseGuards(GroupRoleGuard)
  @HttpCode(204)
  @ApiOperation({ summary: "This person is writing a message right now" })
  @ApiNoContentResponse()
  typing(@Current() { user }: CurrentSession, @CurrentGroup() group: OwnGroup, @Network() network: string): Promise<void> {
    return this.chat.typing(user, group, network);
  }
}
